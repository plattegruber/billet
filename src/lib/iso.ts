/**
 * Isometric projection maths. World space is a grid: +x runs down-right, +y runs down-left, +z is up.
 * One world unit is `unit` pixels along z.
 */
export type Vec3 = [x: number, y: number, z: number];
export type Vec2 = [x: number, y: number];

export const ISO_COS = Math.cos(Math.PI / 6);
export const ISO_SIN = 0.5;

/** World → screen. */
export function project([x, y, z]: Vec3, unit: number): Vec2 {
  return [(x - y) * ISO_COS * unit, (x + y) * ISO_SIN * unit - z * unit];
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export type IsoPlaneName = "top" | "left" | "right";

/**
 * SVG matrix that maps a face's flat local pixel space onto the screen, so anything drawn inside
 * (textures, text, gauges) lies on that face.
 */
export function planeMatrix(plane: IsoPlaneName, origin: Vec2) {
  const [e, f] = origin.map((n) => +n.toFixed(2));
  const c = +ISO_COS.toFixed(5);
  if (plane === "top") return `matrix(${c} ${ISO_SIN} ${-c} ${ISO_SIN} ${e} ${f})`;
  if (plane === "left") return `matrix(${c} ${ISO_SIN} 0 1 ${e} ${f})`;
  return `matrix(${c} ${-ISO_SIN} 0 1 ${e} ${f})`;
}
