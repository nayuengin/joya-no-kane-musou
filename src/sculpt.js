export const { sin, cos, abs, min, max, sqrt, PI } = Math;
export const TAU = PI * 2;
export const SIDES = [-1, 1];
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, k) => a + (b - a) * k;
export const ease = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const power = (x, n) => Math.sign(x) * abs(x) ** n;

// Smooth interpolation of rows [x, ...values] with ascending x and no overshoot.
export function curve(rows) {
  const last = rows.length - 1, slope = (i, k) => (rows[i + 1][k] - rows[i][k]) / (rows[i + 1][0] - rows[i][0]);
  const tangent = (i, k) => {
    if (!i || i === last) return slope(i ? last - 1 : 0, k);
    const a = slope(i - 1, k), b = slope(i, k);
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  };
  return x => {
    let i = 0;
    while (i < last - 1 && x > rows[i + 1][0]) i++;
    const h = rows[i + 1][0] - rows[i][0], t = clamp((x - rows[i][0]) / h), out = [];
    for (let k = 1; k < rows[0].length; k++) {
      out.push(rows[i][k] * (1 + 2 * t) * (1 - t) ** 2 + rows[i + 1][k] * t * t * (3 - 2 * t)
        + h * tangent(i, k) * t * (1 - t) ** 2 - h * tangent(i + 1, k) * t * t * (1 - t));
    }
    return out;
  };
}

// Even divisions, plus doubled rows at `cuts` so a trim colour changes on a crisp line.
export function steps(n, ...cuts) {
  if (Array.isArray(n)) return n;
  const list = Array.from({ length: n + 1 }, (_, i) => i / n);
  for (const c of cuts) list.push(c - 1e-4, c + 1e-4);
  return list.sort((a, b) => a - b);
}

// Blend weights down a limb: joints are [bone, distance from the first joint].
export function chain(joints, soft) {
  return s => {
    for (let k = joints.length - 1; k > 0; k--) {
      const w = joints[k][2] ?? soft;
      const e = ease(s, joints[k][1] - w, joints[k][1] + w);
      if (e >= 1) return [joints[k][0], 1];
      if (e > 0) return [joints[k][0], e, joints[k - 1][0], 1 - e];
    }
    return [joints[0][0], 1];
  };
}
