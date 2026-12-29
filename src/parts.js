import { Vector3 } from "three";
import { FACE, METAL, PI, SKIN, TAU, abs, chain, cos, curve, ease, max, min, mix, power, sin } from "./form.js";

// Pieces every figure shares. `f` is the Form, `w` the weight readers of its rig, `i` the side (-1 right, 1 left).
// Thickness of a plate that closes to an edge at its border.
export const rimmed = thick => (u, v) => thick * min(1, 12 * min(u, 1 - u, v, 1 - v));
export const both = make => [-1, 1].forEach((i, k) => make(i, k));

// Open hand of the T-pose, palm down, thumb forward. Rows of the palm are read from the sheet; fingers fold through three joints.
export function hand(f, w, i, k, { y, z = 0, size = 1, palm, thumb, girth = 1, cover = {}, skin, fingers = [[.04, .8], [.0205, .812], [.0015, .803], [-.016, .786]], root = .7, reach = 1, tall = 1, taper = .36, thumbnail = {}, wide = 1, spread = -.2, relax = 0, touch, gap = 0xd9957c, paint = { solid: skin } }) {
  const a = f.rig.anatomy, wrist = a.shoulder[0] + a.upper + a.fore, knuckle = wrist + a.hand * .36, second = knuckle + a.hand * .245, last = second + a.hand * .145, s = a.hand / .165;
  const fold = chain([["wrist" + k, -1], ["curl" + k, knuckle], ["grip" + k, second], ["tip" + k, last]], .006 * s);
  f.limb("palm" + k, i, palm, { sides: 16, cap: true, kind: SKIN, paint: cover, skin: p => abs(p.x) > knuckle - .004 ? ["wrist" + k, .75, "curl" + k, .25] : abs(p.x) < wrist - .012 ? w.arm(p) : ["wrist" + k, 1] });
  // Dark seam where neighbouring fingers touch: [colour, start, softness, seams].
  const row = fingers.map(([fz]) => z + mix(.0135, fz, 1 + spread) * s), crease = [gap, knuckle, .0024 * s, ...row.slice(1).map((q, n) => (q + row[n]) / 2)];
  fingers.forEach(([fz, end, thickness = 1], n) => {
    const r = [.0105, .0108, .0104, .0092][n] * size * thickness, tip = wrist + (end - .658) * s * reach, from = root;
    const near = touch && { touch: [[n - 1, n + 1].map(m => `finger${k}${m}`), ...touch] };
    const glove = cover.thumb === undefined ? {} : { cover: cover.thumb, until: (cover.edge - from) / (tip - from) };
    f.tube(`finger${k}${n}`, [0, .3, .6, .85, 1].map((t, j) => [i * mix(from, tip, t), y - .004 * s * t - (.003 * s + relax * (n - 1) / 2) * t * t, z + mix(.0135, fz, 1 + spread * t) * s]),
      t => { const q = r * (1 - taper * t ** 1.3) * (t > .86 ? Math.sqrt(max(.05, 1 - ((t - .86) / .15) ** 2)) : 1); return [q * mix(tall, 1, t), q * mix(1, wide, t)]; },
      { sides: 14, rings: 15, up: [0, 1, 0], kind: SKIN, paint: paint.solid === undefined ? { nail: true, ...paint, ...glove } : { shade: .3, nail: true, crease, ...near, ...paint, ...glove }, skin: p => fold(abs(p.x)) });
  });
  const joint = wrist + a.hand * .1;
  f.tube("thumb" + k, thumb.map(([x, ty, tz]) => [i * x, ty, tz]), t => mix(.0155, .0088, t) * size * girth * (t > .88 ? Math.sqrt(max(.08, 1 - ((t - .88) / .13) ** 2)) : 1),
    { sides: 14, rings: 14, up: [0, 1, 0], kind: SKIN, paint: paint.solid === undefined ? { nail: true, ...paint, ...(cover.bare ? { cover: cover.thumb, until: cover.bare } : {}) } : { shade: .3, nail: true, ...paint, ...thumbnail, cover: cover.thumb, until: cover.bare ?? .55 }, skin: p => {
      const e = ease(abs(p.x), joint - .008 * s, joint + .016 * s);
      if (f.rig.limbs[k].thumbTip && e === 1) {
        const tip = ease(abs(p.x), joint + .077, joint + .093);
        return ["thumbTip" + k, tip, "thumb" + k, 1 - tip];
      }
      return ["thumb" + k, e + 1e-4, "wrist" + k, 1 - e];
    } });
}

// Cord, rope or trim closed around a point list.
export function hoop(f, name, at, r, o) {
  const n = o.points ?? 12;
  f.tube(name, Array.from({ length: n }, (_, j) => at(j / n * TAU)), r, { loop: true, rings: o.rings ?? n * 2, sides: 8, ...o });
}

// Shell of a face: smooth normals, so the toon shadow never draws the mesh of nose and lids.
export const calm = (centre, k = .75) => (n, p) => { const x = p.x, y = p.y - centre[0], z = p.z - centre[1], l = Math.hypot(x, y, z) || 1; n.x = mix(n.x, x / l, k); n.y = mix(n.y, y / l, k); n.z = mix(n.z, z / l, k); n.normalize(); };

// Front of a head as an open shell. Outline from the front view, brow (profile beside the nose), snout and rear rim from the side view;
// `wedge(t, y)` says how fast the face falls back from the middle, which is where the two views meet on the eyes.
export function visage(f, name, { outline, brow, snout, rim, from, to, wedge, nose = .034 }, o) {
  f.grid(name, o.sides ?? 34, o.rows ?? 40, (u, v, p) => {
    const y = mix(from, to, .5 - .5 * cos(PI * v)), s = sin((u * 2 - 1) * PI / 2), x = outline(y)[0] * s, back = rim(y)[0], t = Math.hypot(s, .1) - .1;
    p.set(x, y, back + (brow(y)[0] - back) * (1 - wedge(t, y)) * Math.sqrt(max(0, 1 - abs(s) ** 7)) + snout(y)[0] * Math.exp(-((x / nose) ** 2)));
  }, { closed: false, flip: false, kind: FACE, ...o });
}

// Cross-sections of a ring as a function of height and angle, for pieces that lie on it: straps, bands, the inside of a leg.
export function loft(rows) {
  const at = curve(rows.map(([y, cx, w, f, b, n = 2, m = (f + b) / 2]) => [y, cx, w, f, b, n, m]));
  return (y, g, p, { extra = 0, inner } = {}) => {
    const [cx, w, f, b, n0, m] = at(y), s = sin(g), c = cos(g), n = inner && s * cx < 0 ? inner(y, n0) : n0;
    return p.set(cx + power(s, 2 / n) * (w + extra), y, m + power(c, 2 / n) * ((c > 0 ? f - m : m - b) + extra));
  };
}

// Nearest point of a lofted surface at the height of [x, y, z], lifted by `extra`: keeps cords and trim lying on the cloth.
export function cling(on, [x, y, z], extra = 0) {
  const p = new Vector3(), best = new Vector3();
  let near = Infinity;
  for (let n = 0; n <= 180; n++) {
    on(y, n / 180 * PI, p, { extra });
    const d = (p.x - abs(x)) ** 2 + (p.z - z) ** 2;
    if (d < near) { near = d; best.copy(p); }
  }
  return [x < 0 ? -best.x : best.x, y, best.z];
}
