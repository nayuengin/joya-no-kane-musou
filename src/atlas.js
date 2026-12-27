import * as T from "three";

export const px = (x, y) => [x / 1024, 1 - y / 1024];
export const PLAIN = [.998, .002];

// One sheet of line art per character: face, crests and hems. The corner stays clear for plain surfaces.
export function atlas(paint) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext("2d");
  paint(c);
  c.clearRect(1012, 1012, 12, 12);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
