import * as T from "three";
import { FLESH } from "./anatomy.js";
import {
  CLOTH, GOLD, HAIR, SIDES, SILK, SKIN, TAU, PI, abs, bump, chain, clamp, cos, curve, dye, ease, max, min, mix, move, power, sin, steps, tint,
} from "./sculpt.js";

const flesh = Object.fromEntries(Object.entries(FLESH).map(([k, rows]) => [k, curve(rows)]));

// Torso cross-sections from the anatomy table. Angle 0 faces forward, positive toward the character's left.
export function trunk(a, shoulders) {
  const rows = curve(shoulders ? dressed(a) : a.trunk);
  return (angle, y, extra = 0, p = new T.Vector3()) => {
    const [w, f, b, n] = rows(y), s = sin(angle), c = cos(angle);
    return p.set(power(s, 2 / n) * (w + extra), y, power(c, 2 / n) * ((c > 0 ? f : b) + extra));
  };
}

// Cloth spans from the collar to the outside of the shoulder joint, so sleeves emerge from under it.
function dressed(a) {
  const [sx, sy] = a.shoulder, out = a.trunk.filter(r => r[0] < sy - .08).map(r => [...r]);
  const top = a.trunk.filter(r => r[0] > a.neck - .002);
  const r = .046 * a.build.arm;
  return [...out, [sy - .05, sx + r * .55, .098, .108, 2.5], [sy - .004, sx + r * .62, .076, .09, 2.2], [sy + .026, sx * .9, .06, .084, 2.1], ...top];
}

// Point and outward normal on any angle/height surface, for straps, crests and studs.
export function on(surface, angle, y, lift = 0) {
  const p = surface(angle, y), q = surface(angle + .02, y), r = surface(angle, y + .004);
  const n = q.sub(p).cross(r.sub(p)).normalize();
  return { p: p.addScaledVector(n, lift), n };
}

export function trunkSkin(a) {
  const column = chain([["hips", 0], ["spine", a.spine - a.pelvis, .05], ["chest", a.chest - a.pelvis, .055],
    ["neck", a.neck - a.pelvis, .022], ["head", a.skull - a.pelvis, .018]]);
  return (u, v, p) => {
    const list = column(p.y - a.pelvis);
    // The collar bone carries the outer third of the chest and the top of the shoulder.
    const k = .7 * ease(abs(p.x), a.shoulder[0] * .3, a.shoulder[0]) * ease(p.y, a.shoulder[1] - .17, a.shoulder[1] - .01) * ease(a.neck + .02 - p.y, 0, .03);
    if (k < .01) return list;
    const side = p.x > 0 ? 1 : 0, lift = .45 * ease(abs(p.x), a.shoulder[0] * .82, a.shoulder[0] * 1.15);
    const out = ["clav" + side, k * (1 - lift), "arm" + side, k * lift];
    for (let i = 0; i < min(4, list.length); i += 2) out.push(list[i], list[i + 1] * (1 - k));
    return out;
  };
}

export const armSkin = (a, k) => {
  const at = chain([["clav" + k, -1], ["arm" + k, -.005, .055], ["elbow" + k, a.upper, .042],
    ["roll" + k, a.upper + a.fore * .56, .06], ["wrist" + k, a.upper + a.fore, .014]]);
  return (u, v, p) => at(-p.y);
};
export const legSkin = (a, k) => {
  const at = chain([["hips", -1], ["leg" + k, 0, .07], ["shin" + k, a.thigh, .05], ["foot" + k, a.thigh + a.shin, .02]]);
  return (u, v, p) => at(-p.y);
};

// Relaxed limb radii at a distance from the shoulder or the hip.
export function armFlesh(a, s) {
  const [t, table] = s < a.upper ? [s / a.upper, flesh.upper] : [(s - a.upper) / a.fore, flesh.fore];
  return table(clamp(t)).map(r => r * a.build.arm);
}
export function legFlesh(a, s) {
  const [t, table] = s < a.thigh ? [s / a.thigh, flesh.thigh] : [(s - a.thigh) / a.shin, flesh.calf];
  return table(clamp(t)).map(r => r * a.build.leg);
}

// A sleeve or skin section between two distances down the arm (k: 0 right, 1 left).
export function armTube(s, rig, k, from, to, pad, o) {
  const a = rig.anatomy;
  s.grid(o.sides ?? 14, o.rings ?? 8, (u, v, p) => {
    const d = mix(from, to, v), g = u * TAU, [x, f, b] = armFlesh(a, d);
    const e = typeof pad === "function" ? pad(v, g) : pad;
    const cap = o.cap && d < .03 ? Math.sqrt(max(0, 1 - ((.03 - d) / (.03 - from)) ** 2)) : 1;
    p.set(sin(g) * (x + e) * cap, -d, cos(g) * ((cos(g) > 0 ? f : b) + e) * cap);
  }, { matrix: rig.bind["arm" + k], skin: armSkin(a, k), ...o });
}
export function legTube(s, rig, k, from, to, pad, o) {
  const a = rig.anatomy;
  s.grid(o.sides ?? 14, o.rings ?? 8, (u, v, p) => {
    const d = mix(from, to, v), g = u * TAU, [x, f, b] = legFlesh(a, d);
    const e = typeof pad === "function" ? pad(v, g) : pad;
    p.set(sin(g) * (x + e), -d, cos(g) * ((cos(g) > 0 ? f : b) + e));
  }, { matrix: rig.bind["leg" + k], skin: legSkin(a, k), ...o });
}

// Closed band around a limb: cuffs, cords, gold rims. `d` is the distance down the limb.
export function band(s, rig, k, limb, d, pad, height, o) {
  const table = limb === "arm" ? armFlesh : legFlesh, a = rig.anatomy, shape = [[0, -.5], [1, -.38], [1.12, 0], [1, .38], [0, .5]];
  s.grid(o.sides ?? 14, 4, (u, v, p) => {
    const g = u * TAU, [t, h] = shape[Math.round(v * 4)], [x, f, b] = table(a, d);
    const r = (typeof pad === "function" ? pad(g) : pad) + t * (o.thick ?? .006) - .002;
    p.set(sin(g) * (x + r), -d + h * height + (o.slope ?? 0) * sin(g), cos(g) * ((cos(g) > 0 ? f : b) + r));
  }, { matrix: rig.bind[limb + k], skin: (limb === "arm" ? armSkin : legSkin)(a, k), trait: GOLD, ...o });
}

// Palm from the wrist to the knuckles, thumb muscle included, on any angle: 0 toward the thumb, PI / 2 toward the back of the hand.
const palmRows = curve([[.016, .0185, .0185, .0245, .0235], [-.008, .018, .019, .0285, .0265], [-.032, .018, .0215, .0355, .032], [-.056, .0175, .0195, .041, .0365], [-.076, .0155, .012, .041, .0385], [-.088, .008, .005, .034, .033]].map(([y, ...r]) => [-y, ...r]));
export function palmAt(rig, k) {
  const i = SIDES[k], z = rig.anatomy.hand / .178, bulk = rig.anatomy.build.arm > 1.4 ? 1.08 : 1;
  return (angle, y, extra = 0, p = new T.Vector3()) => {
    const [back, inner, thumb, little] = palmRows(-y), s = sin(angle), c = cos(angle);
    const ball = .0095 * bump(y, -.036, .021) * bump(angle, TAU - .85, .62);
    return p.set(i * power(s, .85) * ((s > 0 ? back : inner + ball) * bulk * z + extra), y * z, power(c, .85) * ((c > 0 ? thumb : little) * bulk * z + extra));
  };
}
function palm(s, rig, k, color) {
  const at = palmAt(rig, k);
  s.grid(16, 11, (u, v, p) => { at(u * TAU, mix(.016, -.088, clamp(v * 11 - 1, 0, 9) / 9), 0, p); if (v === 0 || v === 1) p.x = p.z = 0; },
    { matrix: rig.bind["wrist" + k], skin: "wrist" + k, color, trait: SKIN });
}
// The glove or skin covers the thumb to its first joint; the free part grows out of it.
function thumb(s, k, z, points, palm, finger, o) {
  const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(-SIDES[k] * p[0], p[1], p[2]).multiplyScalar(z)), false, "centripetal");
  const part = (a, b) => [0, .5, 1].map(t => path.getPoint(mix(a, b, t)));
  s.tube(part(0, .56), t => mix(.0168, .0128, t) * z * o.bulk, { ...o, color: palm, sides: 8, rings: 5 });
  s.tube(part(.5, 1), t => curve([[0, .012], [.45, .0112], [.8, .0108], [1, .0072]])(t)[0] * z * o.bulk, { ...o, color: finger, sides: 8, rings: 6 });
}

// Fingers close around the weapon at the wrist's grip socket, thumb across the first two.
export function fist(s, rig, k, { skin = 0xf6cfb4, palm: cover = skin, finger = skin, claw } = {}) {
  const i = SIDES[k], z = rig.anatomy.hand / .178, m = rig.bind["wrist" + k], bulk = rig.anatomy.build.arm > 1.4 ? 1.08 : 1;
  const w = "wrist" + k, tone = c => (u, t) => tint(c, c, 0, mix(1, .72, ease(t, .6, 1)));
  palm(s, rig, k, cover);
  [[.0305, .0102], [.0105, .0108], [-.0095, .0104], [-.0285, .0094]].forEach(([fz, r]) => {
    const path = [-48, -5, 40, 90, 140, 190, 232].map(d => {
      const g = d * PI / 180, out = .0262 + .0025 * bump(d, 20, 40);
      return [(-.026 + out * cos(g)) * i * z, (-.083 - out * sin(g)) * z, fz * z];
    });
    s.tube(path, t => r * (1 + .06 * bump(t, .3, .08) - .1 * t) * z * bulk, { matrix: m, skin: w, color: tone(finger), trait: SKIN, sides: 7, rings: 11, up: [0, 0, 1] });
    if (claw) s.tube([path[6], [path[6][0] + i * .012 * z, path[6][1] + .008 * z, fz * z]], t => mix(.0065, .001, t) * z, { matrix: m, skin: w, color: claw, sides: 5, rings: 2 });
  });
  thumb(s, k, z, [[.006, -.024, .02], [.02, -.05, .037], [.041, -.068, .0455], [.058, -.08, .042], [.067, -.092, .031]], cover, tone(finger), { matrix: m, skin: w, trait: SKIN, bulk });
}

// Relaxed hand whose fingers can close through the two finger joints.
export function openHand(s, rig, k, { skin = 0xf6cfb4, palm: cover = skin, finger = skin, claw } = {}) {
  const i = SIDES[k], z = rig.anatomy.hand / .178, m = rig.bind["wrist" + k], bulk = rig.anatomy.build.arm > 1.4 ? 1.08 : 1;
  palm(s, rig, k, cover);
  [[.029, .07, .0092], [.0098, .079, .0097], [-.0098, .074, .0094], [-.028, .058, .0084]].forEach(([fz, len, r], n) => {
    let x = i * .002, y = -.078, bend = .06;
    const path = [[x, y, fz]];
    for (const [part, turn] of [[.46, .16], [.32, .3], [.26, .26]]) {
      bend += turn + n * .035;
      x -= i * sin(bend) * len * part;
      y -= cos(bend) * len * part;
      path.push([x, y, fz * (1 + .06 * path.length)]);
    }
    s.tube(path.map(p => p.map(q => q * z)), t => r * (1 - .22 * t) * z * bulk, {
      matrix: m, color: finger, trait: SKIN, sides: 7, rings: 8,
      skin: (u, t) => t < .14 ? ["wrist" + k, .6, "curl" + k, .4] : t < .38 ? ["curl" + k, 1] : t < .52 ? ["curl" + k, .5, "grip" + k, .5] : ["grip" + k, 1],
    });
    if (claw) {
      const e = path[3];
      s.tube([e, [e[0] - i * .008, e[1] - .016, e[2]]].map(p => p.map(q => q * z)), t => mix(.0062, .001, t) * z, { matrix: m, skin: "grip" + k, color: claw, sides: 5, rings: 2 });
    }
  });
  thumb(s, k, z, [[.006, -.024, .02], [.014, -.048, .037], [.022, -.07, .048], [.029, -.092, .053]], cover, finger, { matrix: m, skin: "wrist" + k, trait: SKIN, bulk });
}

// Foot from heel to toe over a flat sole. `lift` is footwear height under the skin or sock.
const last = curve([[0, .016, .03], [.07, .0285, .056], [.22, .0325, .094], [.36, .034, .086], [.55, .041, .058], [.74, .047, .04], [.9, .041, .03], [1, .02, .02]]);
export function foot(s, rig, k, { color, trait = CLOTH, lift = .012, bulk = 1 }) {
  const a = rig.anatomy, i = SIDES[k], [heel, toe] = a.foot, len = heel + toe, z = len / .248;
  s.grid(14, 12, (u, v, p) => {
    const t = clamp(v * 1.04 - .02), g = u * TAU, [w, h] = last(t);
    const end = v === 0 || v === 1 ? 0 : 1;
    const y = cos(g) > 0 ? h * z * cos(g) ** .8 : -.002;
    p.set(sin(g) * w * z * bulk * end - i * .008 * z * ease(t, .5, 1), -a.ankle + lift + y * end + (1 - end) * .012, -heel + t * len);
  }, { matrix: rig.bind["foot" + k], skin: "foot" + k, color, trait });
}

// Point on the instep: `t` heel to toe, `g` across from -PI / 2 (right edge) to PI / 2, raised by the cord's own radius.
export function instep(rig, k, { lift, bulk = 1, r = .005 }) {
  const a = rig.anatomy, [heel, toe] = a.foot, len = heel + toe, z = len / .248;
  return (t, g) => {
    const [w, h] = last(t);
    return [sin(g) * (w * z * bulk + r * .5) - SIDES[k] * .008 * z * ease(t, .5, 1), -a.ankle + lift + h * z * max(0, cos(g)) ** .8 + r * .5 * cos(g), -heel + t * len];
  };
}
// V-shaped thong: up between the toes, then over the instep to both edges of the sole.
export function thong(s, rig, k, { lift, bulk, r = .005, ...o }) {
  const at = instep(rig, k, { lift, bulk, r }), cleft = -SIDES[k] * .1;
  const rest = { matrix: rig.bind["foot" + k], skin: "foot" + k, trait: SILK, sides: 6, ...o }, knot = at(.75, cleft);
  s.tube([[knot[0], -rig.anatomy.ankle + lift, at(.8, cleft)[2]], at(.79, cleft), knot], r, { ...rest, rings: 4 });
  for (const e of SIDES) s.tube([0, .2, .4, .6, .8, 1].map(q => at(mix(.75, .36, q), mix(cleft, e * PI / 2, q ** .85))), r, { ...rest, rings: 14 });
}

// Five toes on a bare foot, big toe on the inside.
export function toes(s, rig, k, { color, claw, lift = .012, bulk = 1 }) {
  const a = rig.anatomy, i = SIDES[k], [heel, toe] = a.foot, z = (heel + toe) / .248, y = -a.ankle + lift;
  [[-.029, .176, .0135], [-.009, .18, .0098], [.007, .173, .0094], [.022, .163, .009], [.036, .15, .0085]].forEach(([x, end, r]) => {
    x = (x - .004) * i * z * bulk; end *= z; r *= z * bulk;
    s.tube([[x, y + .02 * z, end - .05 * z], [x, y + r * 1.25, end - .012 * z], [x, y + r * .95, end + .006 * z]], t => r * (1 - .1 * t), { matrix: rig.bind["foot" + k], skin: "foot" + k, color, trait: SKIN, sides: 7, rings: 4 });
    if (claw) s.tube([[x, y + r * 1.95, end - .004 * z], [x, y + r * 1.75, end + .008 * z], [x, y + r * .75, end + .021 * z]], t => [r * .3 * (1 - .8 * t), r * .74 * (1 - .85 * t)], { matrix: rig.bind["foot" + k], skin: "foot" + k, color: claw, trait: [.5, 0, 0, 0], sides: 6, rings: 4, up: [0, 1, 0], ink: .5 });
  });
}

// Flat sole following the outline of the foot.
export function sole(s, rig, k, { color, trait = CLOTH, thick = .014, wide = 1.12, drop = 0, top = color }) {
  const a = rig.anatomy, i = SIDES[k], [heel, toe] = a.foot, len = heel + toe + .012, z = len / .248;
  const shape = curve([[0, .012], [.06, .028], [.25, .033], [.45, .036], [.72, .0475], [.9, .042], [1, .016]]);
  s.grid(steps(18), [0, .001, .999, 1], (u, v, p) => {
    const g = u * TAU, t = .5 - .5 * cos(g), side = sin(g) >= 0 ? 1 : -1;
    const w = shape(t)[0] * z * wide, inner = v === 0 || v === 1 ? 0 : 1;
    p.set(inner * side * w * min(1, abs(sin(g)) * 3) - i * .008 * z * ease(t, .5, 1), -a.ankle + drop + (v < .5 ? 0 : thick), mix(len * .5, t * len, inner) - heel - .006);
  }, { matrix: rig.bind["foot" + k], skin: "foot" + k, color: (u, v) => dye(v > .5 ? top : color), trait });
}

// Skull and face, in head heights above the chin.
const skull = curve([
  [0, .034, .312, .235], [.03, .078, .344, .16], [.08, .13, .352, .05], [.15, .19, .343, -.06], [.22, .238, .346, -.16],
  [.3, .273, .35, -.25], [.4, .297, .352, -.335], [.5, .311, .352, -.39], [.6, .322, .36, -.42], [.7, .32, .355, -.42],
  [.8, .29, .325, -.385], [.89, .228, .262, -.31], [.96, .135, .155, -.19], [1, 0, -.01, -.01],
]);
const bridge = curve([[.26, 0], [.315, .042], [.345, .062], [.4, .04], [.5, .016], [.57, 0]]);

export function head(a, { wide = 1, jaw = 0, nose = 1, broad = .15, brow = 0, lips = 1 } = {}) {
  const H = a.head, chin = a.stature - H;
  return (angle, h, extra = 0, p = new T.Vector3()) => {
    const g = Math.atan2(sin(angle), cos(angle)), t = clamp(h);
    let [w, f, b] = skull(t);
    w = w * wide + jaw * bump(t, .1, .13);
    let push = nose * (t > .26 && t < .57 ? bridge(t)[0] : 0) * bump(g, 0, mix(.15, broad, ease(t, .42, .32)));
    push -= .02 * bump(abs(g), .43, .24) * bump(t, .45, .075);
    push += lips * (.014 * bump(t, .225, .022) + .012 * bump(t, .18, .02) - .008 * bump(t, .135, .02)) * bump(g, 0, .26);
    push += brow * bump(t, .53, .045) * bump(abs(g), .35, .34);
    // Padding follows the dome upward near the crown instead of only widening it.
    const c = cos(g), s = sin(g), r = .93 + .07 * abs(c), up = ease(t, .62, 1), out = extra * Math.sqrt(1 - up * up);
    return p.set((power(s, r) * w) * H + s * out, chin + h * H + extra * up, ((f + b) / 2 + (f - b) / 2 * power(c, r) + max(0, c) * push) * H + .004 + c * out);
  };
}

// Face decals live in the left half of the atlas: 620 px per head height, centred on the nose line.
export const faceUV = a => (u, v, p) => [
  clamp(256 + p.x / a.head * 620, 2, 510) / 1024, 1 - clamp(500 - (p.y - (a.stature - a.head)) / a.head * 620, 2, 510) / 1024];

export function face(s, rig, shape, color, o = {}) {
  const a = rig.anatomy, H = a.head, chin = a.stature - H;
  const centre = new T.Vector3(0, chin + H * .22, -.06);
  const divisions = Array.from({ length: 37 }, (_, i) => { const t = i / 18 - 1; return .5 + .5 * Math.sign(t) * abs(t) ** 1.45; });
  s.grid(o.coarse ? 16 : divisions, o.coarse ? 12 : 30, (u, v, p) => shape((u - .5) * TAU, v ** 1.05 * .98, 0, p), {
    skin: "head", color, trait: SKIN, uv: faceUV(a),
    // A broad face shades in two clean planes; the sculpted normals only break the line at nose and lips.
    soften: (n, p) => {
      const front = ease(p.z, -.01, .05);
      n.lerp(p.clone().sub(centre).normalize(), .82 * front).normalize();
    },
    ...o,
  });
}

export function ear(s, rig, shape, k, color, { point = 0, size = 1, splay = .1 } = {}) {
  const a = rig.anatomy, i = SIDES[k], H = a.head, at = shape(i * 1.62, .43);
  const tilt = move(at.x - i * .002, at.y, at.z, -.12, i * -.42, -i * splay, H / .247 * size);
  // Hollow, rim, then back to the skull: [share of the outline, distance from the head].
  const bowl = [[0, .003], [.45, .0035], [.8, .0125], [1, .012], [.8, -.004]];
  s.grid(16, bowl.length - 1, (u, v, p) => {
    const g = u * TAU, n = Math.round(v * (bowl.length - 1)), up = max(0, cos(g)), tip = point ? bump(g, 0, .9) + bump(g, TAU, .9) : 0;
    // The back leaves the skull early under a pointed tip, so the point thins out instead of ending in a cut slab.
    const [r, out] = n === 4 ? [mix(.8, .22, tip), -.004] : n === 2 ? [mix(.8, .62, tip), mix(.0125, .0105, tip)] : bowl[n];
    p.set(i * out, cos(g) * r * (up ? .033 + point * (bump(g, 0, .5) + bump(g, TAU, .5)) : .027), sin(g) * .0185 * r * (1 - .25 * (1 - up) * (cos(g) < 0 ? 1 : 0)) - .006 - point * .55 * r * (bump(g, 0, .5) + bump(g, TAU, .5)));
  }, { matrix: tilt, skin: "head", color: (u, v) => tint(color, color, 0, v < .3 ? .35 : 1), trait: SKIN, ink: .7 });
}

// Scalp shell with a painted hairline; locks grow out of it.
export function scalp(s, rig, shape, line, color, { lift = .013, rows = 9 } = {}) {
  s.grid(32, rows, (u, v, p) => {
    const g = (u - .5) * TAU;
    shape(g, mix(line(g), 1, v), lift * mix(.35, 1, ease(v, 0, .25)), p);
  }, { skin: "head", trait: HAIR, color: (u, v) => tint(color, color, 0, mix(.62, 1, ease(v, 0, .3))) });
}

// Weights for anything hung on a chain of joints spaced `gap` apart.
export const strand = (names, gap, soft = gap * .4) => {
  const at = chain(names.map((n, j) => [n, j * gap]), soft);
  return s => at(s);
};
export const tail = (k, gap) => strand(Array.from({ length: 6 }, (_, j) => `tail${k}${j}`), gap);
