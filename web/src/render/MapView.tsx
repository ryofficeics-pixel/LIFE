import { type KeyboardEvent, useEffect, useRef } from 'react';
import { client } from '../app/instance';
import { SPEEDS } from '../sim/protocol';
import { type Camera, clampCamera, fitCamera, toWorld, type View, zoomAt } from './camera';
import { type ArrowKey, cellAt, cellCenter, neighbourToward } from './hex';
import { type Overlay, Painter } from './painter';

interface MapViewProps {
  overlay: Overlay;
  speed: number;
  still: boolean;
  onPick: (cell: number) => void;
  onSelect: (cell: number) => void;
  onEscape: () => void;
}

const TAP_PX = 8;
const KEY_ZOOM = 1.4;

/** Fills most of a narrow screen instead of leaving the island as a thin band. */
function startCamera(size: number, view: View): Camera {
  const fit = fitCamera(size, view);
  return clampCamera({ ...fit, scale: fit.scale * (view.height > view.width ? 1.6 : 1) }, view, size);
}

export function MapView(props: MapViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  const map = useRef<ReturnType<typeof attach>>(null);

  useEffect(() => {
    map.current = attach(canvas.current!, () => latest.current);
    return () => map.current?.detach();
  }, []);

  useEffect(() => {
    latest.current = props;
    map.current?.redraw();
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (map.current?.key(event.key)) event.preventDefault();
  };

  return (
    <div className="map">
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label="Map. Arrow keys move the selection, Enter uses the current tool, plus and minus zoom."
        onKeyDown={onKeyDown}
      />
      <div className="zoom">
        <button type="button" aria-label="Zoom in" onClick={() => map.current?.key('+')}>
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => map.current?.key('-')}>
          −
        </button>
      </div>
    </div>
  );
}

function attach(canvas: HTMLCanvasElement, props: () => MapViewProps) {
  const painter = new Painter(canvas);
  const view: View = { width: 0, height: 0 };
  let camera: Camera | null = null;
  let { land, frame, opened } = client.getState();
  let pending = 0;

  const size = () => land?.size ?? 0;
  const redraw = () => {
    pending ||= requestAnimationFrame(draw);
  };
  const move = (next: Camera) => {
    camera = clampCamera(next, view, size());
    redraw();
  };

  function draw(now: number) {
    pending = 0;
    if (view.width === 0) return;
    if (land && !camera) camera = startCamera(land.size, view);
    const moving = painter.draw(camera ?? { x: 0, y: 0, scale: 1 }, view, props().overlay, now);
    if (moving) redraw();
  }

  function show() {
    const next = client.getState();
    if (next.opened !== opened) {
      opened = next.opened;
      camera = null;
    }
    if (next.land !== land) {
      if (next.land) painter.setLand(next.land);
      land = next.land;
      frame = null;
    }
    if (next.frame && next.frame !== frame) {
      const days = SPEEDS[props().speed]!;
      const glide = next.running && !props().still && days <= 5;
      painter.setFrame(next.frame, performance.now(), glide ? 1000 / days : 0);
      frame = next.frame;
    }
    redraw();
  }
  if (land) painter.setLand(land);
  frame = null;
  show();
  const unsubscribe = client.subscribe(show);

  const observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry!.contentRect;
    // Zero while another screen is shown: keep the camera for the way back.
    if (width === 0 || height === 0) return;
    Object.assign(view, { width, height });
    if (camera) camera = clampCamera(camera, view, size());
    redraw();
  });
  observer.observe(canvas.parentElement!);

  const pointers = new Map<number, { x: number; y: number }>();
  let travel = 0;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return a && b
      ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) }
      : null;
  };
  const place = (event: MouseEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, place(event));
    // A second finger is never a tap.
    travel = pointers.size === 1 ? 0 : TAP_PX + 1;
  };
  const drag = (event: PointerEvent) => {
    const from = pointers.get(event.pointerId);
    if (!from || !camera) return;
    const before = spread();
    const to = place(event);
    pointers.set(event.pointerId, to);
    travel += Math.hypot(to.x - from.x, to.y - from.y);
    const after = spread();
    if (before && after) {
      const zoomed = zoomAt(camera, view, size(), after.gap / Math.max(before.gap, 1), before.x, before.y);
      move({
        ...zoomed,
        x: zoomed.x - (after.x - before.x) / zoomed.scale,
        y: zoomed.y - (after.y - before.y) / zoomed.scale,
      });
    } else if (travel > TAP_PX) {
      move({
        ...camera,
        x: camera.x - (to.x - from.x) / camera.scale,
        y: camera.y - (to.y - from.y) / camera.scale,
      });
    }
  };
  const up = (event: PointerEvent) => {
    const at = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if (!at || !camera || travel > TAP_PX || event.type === 'pointercancel') return;
    const world = toWorld(camera, view, at.x, at.y);
    const cell = cellAt(world.x, world.y, size());
    if (cell !== null) props().onPick(cell);
  };
  const wheel = (event: WheelEvent) => {
    if (!camera) return;
    event.preventDefault();
    const { x, y } = place(event);
    // Firefox may report lines instead of pixels.
    const pixels = event.deltaY * (event.deltaMode === 1 ? 24 : 1);
    camera = zoomAt(camera, view, size(), Math.exp(-pixels * 0.0022), x, y);
    redraw();
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', drag);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });

  /** Brings a cell chosen by keyboard into view. */
  const reveal = (cell: number) => {
    if (!camera) return;
    const { x, y } = cellCenter(cell, size());
    const halfWidth = view.width / camera.scale / 2 - 2;
    const halfHeight = view.height / camera.scale / 2 - 2;
    move({
      ...camera,
      x: Math.min(Math.max(camera.x, x - halfWidth), x + halfWidth),
      y: Math.min(Math.max(camera.y, y - halfHeight), y + halfHeight),
    });
  };

  /** Returns true when the key did something. */
  function key(name: string): boolean {
    if (!camera || !land) return false;
    const { overlay, onPick, onSelect, onEscape } = props();
    const { selected } = overlay;
    switch (name) {
      case '+':
      case '=':
      case '-':
        camera = zoomAt(
          camera,
          view,
          size(),
          name === '-' ? 1 / KEY_ZOOM : KEY_ZOOM,
          view.width / 2,
          view.height / 2,
        );
        redraw();
        return true;
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowDown': {
        const middle = cellAt(camera.x, camera.y, size()) ?? 0;
        const next =
          selected === null ? middle : neighbourToward(selected, name as ArrowKey, size());
        onSelect(next);
        reveal(next);
        return true;
      }
      case 'Enter':
        if (selected !== null) onPick(selected);
        return selected !== null;
      case 'Escape':
        onEscape();
        return true;
      default:
        return false;
    }
  }

  return {
    redraw,
    key,
    detach() {
      cancelAnimationFrame(pending);
      unsubscribe();
      observer.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', drag);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
    },
  };
}
