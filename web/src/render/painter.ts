import { type Frame, type Land, SPECIES } from '../sim/protocol';
import { type Camera, toWorld, type View } from './camera';
import { cellAt, cellCenter, HEX_RADIUS, mapExtent, ROW_HEIGHT } from './hex';
import { noise } from './noise';
import { cellColours, SPECIES_COLOUR } from './palette';
import { DEER, OUTLINE, OUTLINES, SPECIES_SHAPE, SPECIES_SIZE, WOLF } from './shapes';

const NO_CELL = 0xffffffff;
/** Grass changes slowly, and repainting it costs more than drawing the animals. */
const REPAINT_MS = 200;
/** Below this many cells in view they are drawn one by one, with trees and peaks. */
const DETAIL_CELLS = 4500;
const SELECTION = '#f2b441';

/** Terrain code, share of its cells that carry a glyph, and glyph size in cells. */
const LANDMARKS = [
  [1, 0.12, 2.6],
  [5, 0.05, 5.5],
  [10, 1, 2.4],
  [11, 1, 3],
] as const;

export interface Overlay {
  selected: number | null;
  /** Cells the paint tool would change. */
  brush: readonly number[];
}

function layer(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext('2d')! };
}

export class Painter {
  private context: CanvasRenderingContext2D;
  private land: Land | null = null;
  private frame: Frame | null = null;
  private colours: Uint32Array = new Uint32Array();
  private coloured = 0;
  private stale = false;
  private textureStale = false;
  private sprites = new Map<string, HTMLCanvasElement>();

  private texture: ReturnType<typeof layer> | null = null;
  private image: ImageData | null = null;
  private lookup: Uint32Array = new Uint32Array();
  private edge = new Uint8Array();

  private ground = layer(1, 1);
  private groundKey = '';

  private to: Float32Array = new Float32Array();
  private from: Float32Array = new Float32Array();
  private moved = 0;
  private duration = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.context = canvas.getContext('2d')!;
  }

  setLand(land: Land) {
    if (land.size !== this.land?.size) this.buildLookup(land.size);
    this.land = land;
    this.frame = null;
    this.stale = true;
    this.coloured = 0;
  }

  /** Animals move from the last frame to this one within `duration` ms. */
  setFrame(frame: Frame, now: number, duration: number) {
    const { land, frame: before } = this;
    if (!land) return;
    const { animalCells, animalIds } = frame;
    const to = new Float32Array(animalCells.length * 2);
    for (let i = 0; i < animalCells.length; i++) {
      const { x, y } = cellCenter(animalCells[i]!, land.size);
      // A fixed place in the cell per animal, so a herd is visible as a herd.
      const angle = noise(animalIds[i]!) * Math.PI * 2;
      const reach = 0.3 * Math.sqrt(noise(animalIds[i]!, 1));
      to[2 * i] = x + Math.cos(angle) * reach;
      to[2 * i + 1] = y + Math.sin(angle) * reach;
    }
    this.from = to.slice();
    if (duration > 0 && before) {
      let j = 0;
      for (let i = 0; i < animalIds.length; i++) {
        while (j < before.animalIds.length && before.animalIds[j]! < animalIds[i]!) j++;
        if (before.animalIds[j] !== animalIds[i]) continue;
        this.from[2 * i] = this.to[2 * j]!;
        this.from[2 * i + 1] = this.to[2 * j + 1]!;
      }
    }
    this.to = to;
    this.moved = now;
    this.duration = duration;
    if (before?.day !== frame.day || before.grass !== frame.grass) this.stale = true;
    this.frame = frame;
  }

  /** Draws everything. Returns true while something still moves or waits for a repaint. */
  draw(camera: Camera, view: View, overlay: Overlay, now: number): boolean {
    const { land, frame, context } = this;
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(view.width * ratio);
    const height = Math.round(view.height * ratio);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    if (!land || !frame) {
      context.clearRect(0, 0, width, height);
      return false;
    }
    if (this.stale && now - this.coloured >= REPAINT_MS) {
      this.colours = cellColours(land, frame.grass, frame.temperature);
      this.coloured = now;
      this.stale = false;
      this.textureStale = true;
      this.groundKey = '';
    }
    this.drawGround(camera, view, ratio);
    context.drawImage(this.ground.canvas, 0, 0);

    const origin = toWorld(camera, view, 0, 0);
    const scale = camera.scale * ratio;
    const progress = this.duration > 0 ? Math.min((now - this.moved) / this.duration, 1) : 1;
    this.drawAnimals(frame, origin, scale, ratio, progress);
    this.drawOverlay(overlay, origin, scale, ratio);
    return progress < 1 || this.stale;
  }

  private buildLookup(size: number) {
    const cellPixels = 4;
    const extent = mapExtent(size);
    const width = Math.ceil(extent.width * cellPixels);
    const height = Math.ceil(extent.height * cellPixels);
    this.texture = layer(width, height);
    this.image = this.texture.context.createImageData(width, height);
    this.lookup = new Uint32Array(width * height);
    this.edge = new Uint8Array(width * height);
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const cell = cellAt((x + 0.5) / cellPixels, (y + 0.5) / cellPixels, size) ?? NO_CELL;
        this.lookup[i] = cell;
        const left = x > 0 ? this.lookup[i - 1] : cell;
        const above = y > 0 ? this.lookup[i - width] : cell;
        this.edge[i] = left !== cell || above !== cell ? 1 : 0;
      }
    }
  }

  private paintTexture() {
    if (!this.texture || !this.image) return;
    const { lookup, edge, colours } = this;
    const pixels = new Uint32Array(this.image.data.buffer);
    const dark = colours.map(
      (c) => (((c & 0xff00ff) * 230) >>> 8 & 0xff00ff) | ((((c & 0xff00) * 230) >>> 8) & 0xff00) | 0xff000000,
    );
    for (let i = 0; i < pixels.length; i++) {
      const cell = lookup[i]!;
      pixels[i] = cell === NO_CELL ? 0 : edge[i] ? dark[cell]! : colours[cell]!;
    }
    this.texture.context.putImageData(this.image, 0, 0);
    this.paintLandmarks(this.texture.context);
  }

  /** From afar single cells are too small for their glyphs, so a few large ones stand for many. */
  private paintLandmarks(context: CanvasRenderingContext2D) {
    const { size, terrain } = this.land!;
    const cellPixels = context.canvas.width / Math.ceil(mapExtent(size).width);
    for (const [code, share, scale] of LANDMARKS) {
      for (let cell = 0; cell < terrain.length; cell++) {
        if (terrain[cell] !== code || noise(cell, 2) > share) continue;
        const { x, y } = cellCenter(cell, size);
        const zoom = cellPixels * scale * (0.7 + 0.6 * noise(cell, 3));
        context.setTransform(zoom, 0, 0, zoom, x * cellPixels, y * cellPixels);
        glyph(context, code, 0, 0, cell);
      }
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  private drawGround(camera: Camera, view: View, ratio: number) {
    const { canvas } = this;
    const key = [camera.x, camera.y, camera.scale, canvas.width, canvas.height].join();
    if (key === this.groundKey) return;
    this.groundKey = key;
    const land = this.land!;
    const { canvas: target, context } = this.ground;
    if (target.width !== canvas.width || target.height !== canvas.height) {
      target.width = canvas.width;
      target.height = canvas.height;
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, target.width, target.height);
    const origin = toWorld(camera, view, 0, 0);
    const scale = camera.scale * ratio;
    context.setTransform(scale, 0, 0, scale, -origin.x * scale, -origin.y * scale);

    const inView = (view.width / camera.scale) * (view.height / camera.scale / ROW_HEIGHT);
    if (inView > DETAIL_CELLS) {
      const extent = mapExtent(land.size);
      if (this.textureStale) this.paintTexture();
      this.textureStale = false;
      const { canvas: texture } = this.texture!;
      context.drawImage(texture, 0, 0, extent.width, extent.height);
      return;
    }
    const firstRow = Math.max(Math.floor(origin.y / ROW_HEIGHT) - 1, 0);
    const lastRow = Math.min(
      Math.ceil((origin.y + view.height / camera.scale) / ROW_HEIGHT) + 1,
      land.size - 1,
    );
    const firstCol = Math.max(Math.floor(origin.x) - 1, 0);
    const lastCol = Math.min(Math.ceil(origin.x + view.width / camera.scale) + 1, land.size - 1);
    context.lineWidth = 0.04;
    context.strokeStyle = 'rgba(16, 42, 51, 0.28)';
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        const cell = row * land.size + col;
        const { x, y } = cellCenter(cell, land.size);
        const c = this.colours[cell]!;
        context.fillStyle = `rgb(${c & 255} ${(c >> 8) & 255} ${(c >> 16) & 255})`;
        hexagon(context, x, y);
        context.fill();
        context.stroke();
      }
    }
    // A second pass, so no glyph is cut by the next cell.
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        const cell = row * land.size + col;
        const { x, y } = cellCenter(cell, land.size);
        glyph(context, land.terrain[cell]!, x, y, cell);
      }
    }
  }

  private drawAnimals(
    frame: Frame,
    origin: { x: number; y: number },
    scale: number,
    ratio: number,
    progress: number,
  ) {
    const { context, from, to } = this;
    const { width, height } = this.canvas;
    const ease = progress * progress * (3 - 2 * progress);
    for (let species = 0; species < SPECIES.length; species++) {
      if (frame.away & (1 << species)) continue;
      const [size, smallest] = SPECIES_SIZE[SPECIES[species]!];
      const radius = Math.max(size * scale, smallest * ratio);
      const sprite = this.sprite(species, radius, ratio);
      const half = sprite.width / 2;
      for (let i = 0; i < frame.animalSpecies.length; i++) {
        if (frame.animalSpecies[i] !== species) continue;
        const wx = from[2 * i]! + (to[2 * i]! - from[2 * i]!) * ease;
        const wy = from[2 * i + 1]! + (to[2 * i + 1]! - from[2 * i + 1]!) * ease;
        const x = (wx - origin.x) * scale;
        const y = (wy - origin.y) * scale;
        const out = radius * 2;
        if (x < -out || y < -out || x > width + out || y > height + out) continue;
        context.drawImage(sprite, Math.round(x - half), Math.round(y - half));
      }
    }
  }

  /** Copying a small picture is far cheaper than filling thousands of outlines. */
  private sprite(species: number, radius: number, ratio: number): HTMLCanvasElement {
    const key = `${species} ${radius} ${ratio}`;
    const known = this.sprites.get(key);
    if (known) return known;
    if (this.sprites.size > 4 * SPECIES.length) this.sprites.clear();
    const side = 2 * Math.ceil(radius * 2.4);
    const { canvas, context } = layer(side, side);
    context.beginPath();
    body(context, species, side / 2, side / 2, radius, radius > 7 * ratio);
    context.lineWidth = Math.max(radius * 0.3, ratio * 0.8);
    context.lineJoin = 'round';
    context.strokeStyle = OUTLINE;
    context.stroke();
    context.fillStyle = SPECIES_COLOUR[SPECIES[species]!];
    context.fill();
    this.sprites.set(key, canvas);
    return canvas;
  }

  private drawOverlay(
    { selected, brush }: Overlay,
    origin: { x: number; y: number },
    scale: number,
    ratio: number,
  ) {
    const { context } = this;
    const { size } = this.land!;
    context.setTransform(scale, 0, 0, scale, -origin.x * scale, -origin.y * scale);
    const outline = (cells: readonly number[], dashed: boolean) => {
      context.beginPath();
      for (const cell of cells) {
        const { x, y } = cellCenter(cell, size);
        hexagon(context, x, y, false);
      }
      context.setLineDash(dashed ? [(4 * ratio) / scale, (3 * ratio) / scale] : []);
      context.lineWidth = (4 * ratio) / scale;
      context.strokeStyle = OUTLINE;
      context.stroke();
      context.lineWidth = (2 * ratio) / scale;
      context.strokeStyle = SELECTION;
      context.stroke();
    };
    if (brush.length > 0) outline(brush, true);
    if (selected !== null) outline([selected], false);
    context.setLineDash([]);
  }
}

function hexagon(context: CanvasRenderingContext2D, x: number, y: number, begin = true) {
  if (begin) context.beginPath();
  context.moveTo(x, y - HEX_RADIUS);
  context.lineTo(x + 0.5, y - HEX_RADIUS / 2);
  context.lineTo(x + 0.5, y + HEX_RADIUS / 2);
  context.lineTo(x, y + HEX_RADIUS);
  context.lineTo(x - 0.5, y + HEX_RADIUS / 2);
  context.lineTo(x - 0.5, y - HEX_RADIUS / 2);
  context.closePath();
}

function polygon(
  context: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[],
  x: number,
  y: number,
  r: number,
) {
  points.forEach(([px, py], i) => {
    if (i === 0) context.moveTo(x + px * r, y + py * r);
    else context.lineTo(x + px * r, y + py * r);
  });
  context.closePath();
}

function body(
  context: CanvasRenderingContext2D,
  species: number,
  x: number,
  y: number,
  r: number,
  detailed: boolean,
) {
  const shape = SPECIES_SHAPE[SPECIES[species]!];
  if (shape === 'circle') {
    context.moveTo(x + r, y);
    context.arc(x, y, r, 0, Math.PI * 2);
    if (!detailed || SPECIES[species] !== 'rabbit') return;
    for (const side of [-1, 1]) {
      const ear = x + side * r * 0.45;
      context.moveTo(ear + r * 0.24, y - r * 1.35);
      context.ellipse(ear, y - r * 1.35, r * 0.24, r * 0.7, 0, 0, Math.PI * 2);
    }
    return;
  }
  polygon(context, OUTLINES[shape], x, y, r);
  const horned = OUTLINES[shape] === DEER && SPECIES[species] === 'deer';
  const eared = OUTLINES[shape] === WOLF;
  if (!detailed || !(horned || eared)) return;
  for (const side of [-1, 1]) {
    if (horned) {
      const horn = [
        [side * 0.12, -0.9],
        [side * 0.75, -1.75],
        [side * 0.45, -1.7],
      ] as const;
      polygon(context, horn, x, y, r);
    } else {
      const ear = [
        [side * 0.2, -0.95],
        [side * 0.75, -1.45],
        [side * 0.75, -0.4],
      ] as const;
      polygon(context, ear, x, y, r);
    }
  }
}

/** Small drawings that name the biome without colour. World units. */
function glyph(
  context: CanvasRenderingContext2D,
  terrain: number,
  x: number,
  y: number,
  cell: number,
) {
  const a = noise(cell);
  const b = noise(cell, 1);
  switch (terrain) {
    case 8:
    case 9: {
      // Furrows for a field, rows of crowns for a plantation.
      context.strokeStyle = terrain === 8 ? 'rgba(70, 48, 20, 0.5)' : '#2a4020';
      context.lineWidth = terrain === 8 ? 0.05 : 0.18;
      context.lineCap = 'round';
      context.setLineDash(terrain === 8 ? [] : [0.01, 0.26]);
      context.beginPath();
      for (const dy of [-0.2, 0.02, 0.24]) {
        context.moveTo(x - 0.26, y + dy);
        context.lineTo(x + 0.27, y + dy);
      }
      context.stroke();
      context.setLineDash([]);
      return;
    }
    case 10:
      for (const [dx, dy] of [
        [-0.17, -0.02],
        [0.16, 0.12],
      ] as const) {
        context.fillStyle = '#efe4d2';
        context.fillRect(x + dx - 0.12, y + dy, 0.24, 0.18);
        context.fillStyle = '#8e3b2c';
        context.beginPath();
        context.moveTo(x + dx - 0.17, y + dy);
        context.lineTo(x + dx, y + dy - 0.17);
        context.lineTo(x + dx + 0.17, y + dy);
        context.fill();
      }
      return;
    case 11:
      context.strokeStyle = '#2b2119';
      context.lineWidth = 0.09;
      context.beginPath();
      context.arc(x, y - 0.24, 0.07, 0, Math.PI * 2);
      context.moveTo(x, y - 0.17);
      context.lineTo(x, y + 0.27);
      context.moveTo(x + 0.24, y + 0.06);
      context.arc(x, y + 0.04, 0.24, 0.1, Math.PI - 0.1);
      context.stroke();
      return;
    case 1: {
      for (const [dx, dy, size] of [
        [-0.2, -0.02, 0.8],
        [0.2, 0.02, 0.9],
        [(a - 0.5) * 0.2, 0.24, 1],
      ] as const) {
        const cx = x + dx + (b - 0.5) * 0.08;
        const base = y + dy + 0.14;
        context.fillStyle = '#2a4f33';
        context.beginPath();
        context.moveTo(cx, base - 0.42 * size);
        context.lineTo(cx + 0.15 * size, base);
        context.lineTo(cx - 0.15 * size, base);
        context.fill();
        context.fillStyle = 'rgba(180, 208, 130, 0.22)';
        context.beginPath();
        context.moveTo(cx, base - 0.42 * size);
        context.lineTo(cx, base);
        context.lineTo(cx - 0.15 * size, base);
        context.fill();
      }
      return;
    }
    case 2:
      context.strokeStyle = '#2f5a4c';
      context.lineWidth = 0.05;
      context.beginPath();
      for (const dx of [-0.22, -0.1, 0.14, 0.26]) {
        const top = y - 0.12 - 0.14 * noise(cell, Math.round(dx * 100));
        context.moveTo(x + dx, y + 0.12);
        context.lineTo(x + dx + 0.04, top);
      }
      context.moveTo(x - 0.3, y + 0.24);
      context.lineTo(x + 0.05, y + 0.24);
      context.stroke();
      return;
    case 4:
      context.strokeStyle = 'rgba(60, 60, 36, 0.55)';
      context.lineWidth = 0.05;
      context.beginPath();
      context.arc(x - 0.1, y + 0.16, 0.22, Math.PI * 1.1, Math.PI * 1.9);
      context.moveTo(x + 0.32, y + 0.05);
      context.arc(x + 0.14, y + 0.08, 0.18, Math.PI * 1.95, Math.PI * 1.1, true);
      context.stroke();
      return;
    case 5: {
      const peak = y - 0.4 - a * 0.12;
      const px = x + (b - 0.5) * 0.12;
      context.fillStyle = '#5d5a5b';
      context.beginPath();
      context.moveTo(px, peak);
      context.lineTo(x + 0.42, y + 0.28);
      context.lineTo(x - 0.42, y + 0.28);
      context.fill();
      context.fillStyle = '#a5a19b';
      context.beginPath();
      context.moveTo(px, peak);
      context.lineTo(px - 0.04, y + 0.28);
      context.lineTo(x - 0.42, y + 0.28);
      context.fill();
      context.fillStyle = '#eef3f1';
      context.beginPath();
      context.moveTo(px, peak);
      context.lineTo(px + 0.13, peak + 0.21);
      context.lineTo(px + 0.02, peak + 0.15);
      context.lineTo(px - 0.13, peak + 0.21);
      context.fill();
      return;
    }
    case 6:
    case 7:
      if (a > 0.3) return;
      context.strokeStyle = 'rgba(237, 242, 233, 0.28)';
      context.lineWidth = 0.04;
      context.beginPath();
      context.moveTo(x - 0.24, y + (b - 0.5) * 0.4);
      context.quadraticCurveTo(x - 0.12, y + (b - 0.5) * 0.4 - 0.09, x, y + (b - 0.5) * 0.4);
      context.quadraticCurveTo(x + 0.12, y + (b - 0.5) * 0.4 + 0.09, x + 0.24, y + (b - 0.5) * 0.4);
      context.stroke();
  }
}
