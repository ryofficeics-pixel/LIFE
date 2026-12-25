import { mapExtent } from './hex';

/** World point at the centre of the view, and CSS pixels per cell width. */
export interface Camera {
  x: number;
  y: number;
  scale: number;
}

export interface View {
  width: number;
  height: number;
}

const MAX_SCALE = 64;

function fitScale(size: number, view: View) {
  const { width, height } = mapExtent(size);
  return Math.min(view.width / width, view.height / height);
}

export function fitCamera(size: number, view: View): Camera {
  const { width, height } = mapExtent(size);
  return { x: width / 2, y: height / 2, scale: fitScale(size, view) };
}

export function clampCamera(camera: Camera, view: View, size: number): Camera {
  const extent = mapExtent(size);
  const smallest = fitScale(size, view);
  const scale = Math.min(Math.max(camera.scale, smallest), Math.max(MAX_SCALE, smallest));
  const clampAxis = (center: number, length: number, pixels: number) => {
    const half = pixels / scale / 2;
    return half * 2 >= length ? length / 2 : Math.min(Math.max(center, half), length - half);
  };
  return {
    scale,
    x: clampAxis(camera.x, extent.width, view.width),
    y: clampAxis(camera.y, extent.height, view.height),
  };
}

export function toWorld(camera: Camera, view: View, px: number, py: number) {
  return {
    x: camera.x + (px - view.width / 2) / camera.scale,
    y: camera.y + (py - view.height / 2) / camera.scale,
  };
}

/** Zooms by `factor` while the world point under the pixel stays put where the limits allow. */
export function zoomAt(
  camera: Camera,
  view: View,
  size: number,
  factor: number,
  px: number,
  py: number,
): Camera {
  const anchor = toWorld(camera, view, px, py);
  const { scale } = clampCamera({ ...camera, scale: camera.scale * factor }, view, size);
  return clampCamera(
    {
      scale,
      x: anchor.x - (px - view.width / 2) / scale,
      y: anchor.y - (py - view.height / 2) / scale,
    },
    view,
    size,
  );
}
