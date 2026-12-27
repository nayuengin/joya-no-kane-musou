import * as T from "three";
import {
  CLOTH, GOLD, LACQUER, SIDES, SILK, TAU, PI, abs, bump, clamp, cos, crease, curve, dye, ease, max, min, mix, sin, steps, tint,
} from "../sculpt.js";
import {
  armTube, band, face, faceUV, fist, foot, head, legTube, on, openHand, scalp, sole, strand, trunk, trunkSkin,
} from "../body.js";
import { hakama, katana, longSleeve, obiKnot, overSkirt, panel, ribbon } from "../costume.js";
import { px } from "../atlas.js";

const NAVY = 0x2e3469, INK = 0x14152b, GOLDEN = 0xe9ac3d, RED = 0xd2202e, LINING = 0xa8172a, SNOW = 0xfbf6ea, WHITE = 0xf3f2f7;
const SKIRT = { waist: 1.055, hem: .325, top: [.136, .088], bottom: [.3, .165] };
const BONE = 0xf4ede1, FLESH = 0xf7cfb3;

export const parts = [
  // Head: porcelain fox mask over the face, loose white hair, high ponytail.
  (s, rig) => {
    const a = rig.anatomy, H = a.head, chin = a.stature - H, shape = head(a);
    face(s, rig, shape, FLESH, { coarse: true, uv: null });
    const muzzle = curve([[-.06, .02], [.04, .075], [.13, .185], [.2, .215], [.29, .15], [.42, .075], [.56, .03], [.75, .012], [.9, 0]]);
    const reach = curve([[-.06, .5], [.05, .86], [.2, 1.2], [.4, 1.42], [.7, 1.4], [.86, 1.05], [.93, .7]]);
    s.grid(26, 20, (u, v, p) => {
      const h = mix(-.055, .925, v), g = (u * 2 - 1) * reach(h)[0];
      shape(g * 1.02, clamp(h, .02, 1), .017, p);
      p.y = chin + h * H;
      p.z += H * muzzle(h)[0] * bump(g, 0, mix(.34, .6, ease(h, .2, .7)));
      p.z += H * .02 * bump(abs(g), .75, .3) * bump(h, .3, .12) - H * .018 * bump(abs(g), .47, .2) * bump(h, .47, .07);
      p.x *= 1 - .22 * bump(h, 0, .1);
    }, { closed: false, thick: .012, color: (u, v) => tint(BONE, 0xffffff, v, mix(.8, 1, ease(v, 0, .16))), back: INK, trait: CLOTH, skin: "head", uv: faceUV(a) });
    for (const i of SIDES) {
      const base = shape(i * .5, .86, .012), tip = [i * .098, chin + H * 1.42, -.012];
      const ear = [[base.x * .98, base.y - .02, .046], [i * .073, chin + H * 1.06, .036], [i * .089, chin + H * 1.25, .012], tip];
      s.tube(ear, t => [mix(.017, .002, t), .041 * (1 - t ** 2.1) + .001], { sides: 10, rings: 9, up: [0, .3, 1], color: (u, t) => tint(BONE, 0xffffff, t), trait: [.4, 0, 0, 0], skin: "head" });
      s.tube(ear.map(([x, y, z], n) => [x, y + (n ? .004 : .026), z + mix(.016, .001, n / 3)]), t => [mix(.004, .001, t), .026 * (1 - t ** 1.7) + .0006], {
        sides: 8, rings: 8, up: [0, .3, 1], color: (u, t) => tint(0x8d1022, 0xe0323b, t), skin: "head", ink: .2 });
      // Red cords tie the mask behind the ears.
      s.strap(t => on((g, y) => shape(g, (y - chin) / H), i * mix(1.25, 3, t), chin + H * mix(.56, .62, t), .02), .006, .0035, { color: RED, skin: "head", rings: 8, ink: .6 });
    }
    scalp(s, rig, shape, g => mix(.86, .2, ease(abs(g), .9, 1.75)), WHITE);
    // Broad side locks escape around the mask and point back into the wind.
    for (const i of SIDES) for (const [g, h, len, out, drop, w, th] of [[.86, .9, .1, .03, -.02, .021, .009], [1.06, .8, .135, .058, .012, .027, .012], [1.2, .69, .15, .07, .06, .03, .014],
      [1.34, .57, .14, .056, .11, .03, .014], [1.5, .48, .115, .042, .07, .027, .012], [1.72, .42, .1, .034, .03, .024, .011]]) {
      const b = shape(i * g, h, -.004), dx = i * out, dz = -len * .6;
      s.lock([b, [b.x + dx * .62, b.y - drop * .1 + .004, b.z + dz * .22], [b.x + dx * 1.0, b.y - drop * .5, b.z + dz * .62], [b.x + dx * 1.2, b.y - drop + .012, b.z + dz * 1.05]],
        w, th, { up: [i, .25, .25], color: 0xe3e5f2, tip: 0xffffff, skin: "head", shade: .4, root: .8, belly: .3, sharp: 1.15 });
    }
    const tie = new T.Vector3().setFromMatrixPosition(rig.bind.hair);
    for (const i of SIDES) for (const [g, h] of [[2.0, .3], [2.35, .24], [2.7, .21], [3.02, .2]]) {
      const b = shape(i * g, h, .002), m = shape(i * mix(g, 3.0, .45), mix(h, .62, .55), .017);
      s.lock([b, m, [tie.x + i * .012, tie.y - .012, tie.z + .006]], .021, .009, { up: [i * sin(g), .1, cos(g)], color: 0xf6f6fb, tip: 0xffffff, skin: "head", shade: .5, sharp: 2.4, root: .35 });
    }
    // Tufts rise behind the mask between the ears and sweep back.
    for (const [x, h, dx, dy, dz, w] of [[-.05, .93, -.022, .03, -.075, .019], [-.02, .975, -.014, .042, -.085, .021], [.014, .975, .006, .034, -.09, .021], [.046, .935, .022, .036, -.075, .019]]) {
      const y = chin + H * h;
      s.lock([[x, y, .045], [x + dx * .3, y + dy * .75, .024], [x + dx * .7, y + dy * 1.1, dz * .4], [x + dx, y + dy * .8, dz]], w, .01,
        { up: [0, 1, .4], color: 0xeceef7, tip: 0xffffff, skin: "head", shade: .5, root: .7, sharp: 1.2 });
    }
  },
  (s, rig) => {
    // Ponytail: rooted at the tie, two joints of follow-through.
    const o = new T.Vector3().setFromMatrixPosition(rig.bind.hair);
    const sway = strand(["hair", "hair1"], .13, .07);
    const skin = (u, t, p) => sway(o.z - p.z);
    s.tress([[o.x, o.y - .004, o.z + .016], [o.x, o.y + .036, o.z - .04], [o.x + .004, o.y + .046, o.z - .11], [o.x + .008, o.y - .004, o.z - .185], [o.x + .01, o.y - .085, o.z - .225], [o.x + .006, o.y - .15, o.z - .232]],
      t => { const q = curve([[0, .02, .022], [.22, .037, .05], [.5, .046, .068], [.78, .034, .052], [1, .004, .008]])(t); return q; }, 7,
      { color: 0xe6e8f4, tip: 0xffffff, skin, up: [0, 1, 0] });
    // Pointed ends break the outline of the main volume.
    for (const [x, y, z, dx, dy, dz, w] of [[-.03, .06, -.07, -.03, .035, -.13, .024], [.03, .058, -.07, .036, .03, -.125, .024], [0, .07, -.1, .002, .02, -.15, .026], [-.05, .035, -.1, -.055, -.01, -.12, .026], [.055, .03, -.1, .06, -.015, -.115, .026],
      [-.05, 0, -.14, -.05, -.07, -.09, .026], [.056, -.004, -.14, .055, -.075, -.085, .026], [-.018, .02, -.17, -.014, -.05, -.115, .029], [.026, .016, -.17, .026, -.06, -.11, .029],
      [-.04, -.05, -.19, -.032, -.1, -.05, .025], [.046, -.055, -.19, .034, -.105, -.045, .025], [.004, -.08, -.21, .004, -.11, -.04, .028]]) {
      const b = [o.x + x, o.y + y, o.z + z];
      s.lock([[b[0] - dx * .35, b[1] - dy * .2 - .004, b[2] + .045], b, [b[0] + dx * .55, b[1] + dy * .42 + .008, b[2] + dz * .5], [b[0] + dx, b[1] + dy, b[2] + dz]],
        w, .014, { root: .5, belly: .36, sharp: 1.15, color: 0xe6e8f4, tip: 0xffffff, skin, up: [x * 12, .8, .3], shade: .75 });
    }
    s.ball(o.x, o.y, o.z - .002, .03, .024, .026, { color: GOLDEN, trait: GOLD, skin: "hair" });
    for (const i of SIDES) s.tube([[0, o.y - .008, o.z - .012], [i * .022, o.y - .05, o.z - .035], [i * .026, o.y - .105, o.z - .034], [i * .034, o.y - .155, o.z - .024]],
      t => [.004, mix(.006, .011, t)], { sides: 6, rings: 8, color: GOLDEN, trait: SILK, skin: (u, t, p) => sway(o.y - p.y), up: [0, 0, 1] });
  },
  // Scarf: two wound layers with folds, then two forked ends on their own joints.
  (s, rig) => {
    const a = rig.anatomy, y0 = a.neck;
    for (const [y, r, h, w, lean, turn] of [[y0 + .006, .092, .044, .034, .016, 0], [y0 + .05, .079, .038, .03, .034, 1.4]]) {
      s.grid(36, 14, (u, v, p) => {
        const g = u * TAU, b = v * TAU, fold = 1 + .13 * cos(b * 3 + sin(g * 2 + turn) * 1.1) * ease(sin(b + 1), -.3, .5);
        const R = r + .008 * sin(g * 3 + turn);
        const side = cos(b) * w * fold, up = sin(b) * h * fold;
        p.set(sin(g) * (R * 1.16 + side), y + up - lean * cos(g) + .006 * sin(g * 2 + turn), cos(g) * (R + side) + .004);
      }, { color: (u, v) => tint(0xe22a35, 0xa3142a, .5 - .5 * cos((v * 3 + .1) * TAU + sin(u * 2 * TAU + turn) * 1.1), mix(.72, 1, .5 + .5 * sin(v * TAU))), trait: CLOTH,
        skin: ["chest", .45, "neck", .55] });
    }
    for (const k of [0, 1]) ribbon(s, rig, k, {
      width: t => mix(.036, .056, ease(t, 0, .55)) * (1 - .35 * ease(t, .78, 1)), color: RED, back: LINING, fork: .05, ruffle: .016, gather: .45,
    });
  },
  // Jacket: overlapped collar, short right sleeve, long hem flaps under a gold sash.
  (s, rig) => {
    const a = rig.anatomy, body = trunk(a, true), skin = trunkSkin(a), top = 1.402;
    // Folded cloth fills the hollow under the ribs, so the front falls straight to the sash.
    const fill = (g, y) => mix(.012, .024, max(0, cos(g))) * bump(y, 1.15, .06), over = (g, y) => body(g, y, .013 + fill(g, y));
    // Cloth is gathered by the sash and pulled toward the armpits.
    const valley = (g, y) => max(crease(g * 8 + sin(y * 30) * .5) * ease(1.21 - y, 0, .1), crease((abs(g) - 1.15) * 7 + (y - 1.2) * 26, 10) * bump(abs(g), 1.25, .42) * bump(y, 1.235, .05));
    s.grid(64, 22, (u, v, p) => {
      const g = (u - .5) * TAU, y = mix(1.0, top, v);
      body(g, y, .012 - .007 * valley(g, y) + fill(g, y) - .01 * ease(1.1 - y, 0, .04), p);
      if (inside(g, y)) p.multiply(_shrink);
    }, { color: (u, v) => { const g = (u - .5) * TAU, y = mix(1.0, top, v); return inside(g, y) ? tint(INK, INK, 0, .7) : white(g, y) ? tint(SNOW, SNOW, 0, 1 - .8 * valley(g, y)) : tint(NAVY, NAVY, 0, 1 - .95 * valley(g, y)); }, skin,
      uv: (u, v, p) => p.z < -.02 ? px(768 - p.x * 1360, 256 - (p.y - 1.235) * 1360) : [.998, .002] });
    const left = curve([[0, 3.05, 1.402], [.2, 1.9, 1.404], [.33, 1.15, 1.391], [.45, .72, 1.348], [.62, .3, 1.27], [.82, -.2, 1.162], [1, -.5, 1.06]]);
    const right = curve([[0, -3.05, 1.402], [.26, -1.9, 1.404], [.44, -1.15, 1.391], [.6, -.72, 1.348], [.82, -.3, 1.27], [1, .02, 1.205]]);
    for (const [line, lift] of [[right, .004], [left, .009]]) {
      const at = t => { const [g, y] = line(t); return on(over, g, y, lift); };
      s.strap(at, .0215, .005, { rings: 22, color: NAVY, skin });
      for (const e of [-1, 1]) s.strap(t => { const q = at(t), d = at(min(1, t + .02)).p.sub(at(max(0, t - .02)).p).normalize().cross(q.n).normalize(); return { p: q.p.addScaledVector(d, e * .0195).addScaledVector(q.n, .003), n: q.n }; }, .0042, .004, { rings: 22, color: GOLDEN, trait: GOLD, skin, ink: .5 });
    }
    // Plum crest on the right breast.
    blossom(s, on(over, -.62, 1.262, .004), .03, GOLDEN, skin);
    // Short sleeve on the sword arm.
    armTube(s, rig, 0, -.03, .172, (v, g) => mix(.006, .032, v) - .006 * crease(g * 4 + v * 5) * v, { rings: steps(10, .9), sides: 28, cap: true, lining: "start", thick: .007,
      color: (u, v) => v > .9 ? dye(GOLDEN) : tint(NAVY, NAVY, 0, 1 - .9 * crease(u * TAU * 4 + v * 5) * ease(v, .1, .5)), back: INK });
    for (const [g0, g1, y0, y1] of [[.16, 1.45, .845, .795], [-1.45, -.16, .795, .845], [1.6, 3.04, .8, .85], [-3.04, -1.6, .85, .8]])
      panel(s, rig, { from: g0, to: g1, top: 1.03, left: y0, right: y1, over: overSkirt(SKIRT), start: .01, flare: .034, color: NAVY, back: LINING, trim: GOLDEN, folds: 3 });
    // Sash.
    s.grid(40, 10, (u, v, p) => {
      const g = u * TAU, y = 1.028 + v * .082 + .006 * cos(g);
      body(g, y, (v === 0 || v === 1 ? .006 : .02 + .008 * sin(v * PI)) + .0035 * sin(v * PI * 4) + (1 - v) * mix(.006, .02, max(0, -cos(g))), p);
    }, { color: (u, v) => tint(GOLDEN, 0xa9701d, .5 + .5 * cos(v * TAU * 1.5), v === 0 || v === 1 ? .6 : 1), trait: SILK, skin });
    obiKnot(s, rig, { y: 1.068, z: .114, color: GOLDEN, size: 1, tassel: .19 });
  },
  // Left sleeve: a long white kimono sleeve with the gilt plum branch.
  (s, rig) => {
    const a = rig.anatomy;
    longSleeve(s, rig, 1, { color: SNOW, back: 0xb71c2f, trim: GOLDEN, uv: (q, d) => px(1012 - clamp((d - .1) / .42) * 480, 612 + q * 400),
      reach: [[-.04, .004, .004], [-.015, .05, .042], [.03, .078, .06], [.14, .092, .066], [.205, .108, .064], [.235, .19, .058], [.28, .26, .055], [.51, .29, .05]] });
    armTube(s, rig, 1, a.upper + a.fore * .5, a.upper + a.fore * .97, .006, { color: INK, rings: 5, sides: 12 });
    openHand(s, rig, 1, { skin: FLESH });
  },
  // Sword arm: black undersleeve, lacquered bracer, fingerless glove.
  (s, rig) => {
    const a = rig.anatomy, L = a.upper;
    armTube(s, rig, 0, .05, L + a.fore * .98, (v, g) => .007 + .0022 * sin(v * 60 + g), { color: INK, rings: 18 });
    armTube(s, rig, 0, L + .03, L + a.fore * .86, (v, g) => .016 + .006 * (cos(g - .6) > 0 ? 1 : 0) + .004 * bump(v, 0, .12), { color: 0x23233a, trait: LACQUER, rings: 7, sides: 16 });
    for (const [d, h] of [[L + .032, .012], [L + a.fore * .84, .012]]) band(s, rig, 0, "arm", d, .022, h, { color: GOLDEN });
    for (const d of [L + .09, L + .14]) band(s, rig, 0, "arm", d, .02, .007, { color: GOLDEN, ink: .5 });
    band(s, rig, 0, "arm", L + a.fore * .925, .012, .02, { color: RED, trait: SILK, thick: .009 });
    fist(s, rig, 0, { skin: FLESH, palm: INK, finger: FLESH });
  },
  // Pleated hakama with waves at the hem.
  (s, rig) => hakama(s, rig, {
    ...SKIRT, color: NAVY, lining: LINING, trim: GOLDEN, pleats: 7, depth: .018,
    decal: (g, y) => px(((g / TAU + 1) % 1) * 500 + 4, 520 + clamp((.6 - y) / .28) * 170), yoke: .85,
  }),
  // Bandaged calves and split-toe boots.
  (s, rig) => {
    const a = rig.anatomy;
    for (const k of [0, 1]) {
      legTube(s, rig, k, a.thigh * .3, a.thigh + .13, .004, { rings: 8, sides: 12, color: INK });
      legTube(s, rig, k, a.thigh + .1, a.thigh + a.shin * .97, v => .009 - .002 * v, { rings: 8, sides: 16, color: 0xfaf6ee, uv: (u, v) => px(4 + (k ? u : 1 - u) * 500, 704 + v * 300) });
      band(s, rig, k, "leg", a.thigh + .1, .009, .022, { color: INK, trait: CLOTH });
      foot(s, rig, k, { color: INK, bulk: 1.06 });
      legTube(s, rig, k, a.thigh + a.shin * .91, a.thigh + a.shin * 1.03, v => .011 + .004 * (1 - v), { rings: 3, color: INK });
      sole(s, rig, k, { color: GOLDEN, thick: .016 });
      const i = SIDES[k];
      s.tube([[i * -.012, -a.ankle + .052, .108], [i * -.013, -a.ankle + .046, .148], [i * -.013, -a.ankle + .022, .182]], .0022, { matrix: rig.bind["foot" + k], skin: "foot" + k, color: 0x050510, sides: 5, rings: 5, ink: 0 });
    }
  },
  // Scabbard through the sash, then the sword.
  (s, rig) => {
    const path = [[.142, 1.1, .1], [.168, 1.035, .01], [.212, .885, -.16], [.25, .71, -.325], [.268, .59, -.43]];
    s.tube(path, t => [.0155, .024], { color: 0x191a2c, trait: LACQUER, rings: 16, sides: 10, up: [0, 1, 0], skin: "hips" });
    const curveAt = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p)), false, "centripetal");
    for (const [t0, t1, r, c, trait] of [[0, .035, 1.18, GOLDEN, GOLD], [.945, 1, 1.18, GOLDEN, GOLD], [.13, .155, 1.25, RED, SILK], [.17, .195, 1.25, RED, SILK], [.21, .235, 1.25, RED, SILK]])
      s.tube([curveAt.getPoint(t0), curveAt.getPoint((t0 + t1) / 2), curveAt.getPoint(t1)], [.0155 * r, .024 * r], { color: c, trait, rings: 2, sides: 10, up: [0, 1, 0], skin: "hips" });
    s.tube([[.185, 1.0, -.03], [.225, .93, -.02], [.24, .85, -.05], [.225, .8, -.09]], .006, { color: RED, trait: SILK, rings: 8, sides: 6, skin: "hips" });
    katana(s, rig, 0, { length: .84, width: .032, bend: .075, grip: .25, edge: 0xf4feff, body: 0x9ae9ff, spine: 0x1c62b8, wrap: 0x1d2140, cord: GOLDEN, glow: .55 });
  },
];

// Half the jacket is white: from the left lapel round to the back seam of the long sleeve.
const lapel = curve([[1.06, -.5], [1.162, -.2], [1.27, .3], [1.348, .72], [1.391, 1.15], [1.41, 1.9]]);
const white = (g, y) => g > lapel(y)[0] && g < mix(1.75, 2.05, ease(y, 1.15, 1.35));
const _shrink = new T.Vector3(.93, 1, .9);
function inside(g, y) {
  if (y < 1.2 || abs(g) > .9) return false;
  const edge = curve([[1.2, 0, 0], [1.27, .24, .24], [1.362, .72, .72], [1.42, 1, 1]])(y);
  return g < edge[0] && g > -edge[1];
}

export function blossom(s, { p, n }, r, color, skin, petals = 5) {
  const x = new T.Vector3(0, 1, 0).cross(n).normalize(), y = n.clone().cross(x);
  s.grid(petals * 6, 3, (u, v, q) => {
    const g = u * TAU, w = v * r * (.62 + .38 * abs(sin(g * petals / 2)) ** .6);
    q.copy(p).addScaledVector(x, sin(g) * w).addScaledVector(y, cos(g) * w).addScaledVector(n, .004 * (1 - v));
  }, { closed: false, thick: .003, color: (u, v) => tint(color, 0xffffff, .25 * (1 - v)), trait: GOLD, skin, ink: .5 });
}

export function paint(c) {
  const ink = "#17142c", red = "#cf1a2c";
  // Fox mask, 620 px per head height, nose line at x = 256, chin at y = 500.
  const both = draw => { for (const i of [-1, 1]) { c.save(); c.translate(256, 500); c.scale(i, 1); draw(); c.restore(); } };
  const shape = (color, points) => { c.fillStyle = color; c.beginPath(); c.moveTo(points[0], points[1]); for (let k = 2; k < points.length; k += 6) c.bezierCurveTo(...points.slice(k, k + 6)); c.fill(); };
  both(() => {
    shape(ink, [34, -248, 62, -298, 118, -330, 172, -332, 158, -292, 116, -240, 66, -232, 52, -232, 42, -238, 34, -248]);
    shape("#ffd23f", [62, -262, 84, -296, 118, -306, 140, -304, 126, -276, 100, -254, 78, -252, 70, -254, 66, -258, 62, -262]);
    shape("#ff8a1f", [66, -258, 86, -262, 112, -270, 130, -288, 118, -266, 98, -254, 78, -252, 72, -253, 68, -256, 66, -258]);
    shape(ink, [98, -303, 108, -290, 107, -268, 98, -255, 90, -266, 89, -290, 98, -303]);
    shape("#ffffff", [80, -284, 88, -292, 92, -288, 90, -280, 88, -276, 82, -276, 80, -284]);
    // Red strokes: brow, cheek and forehead flames.
    shape(red, [30, -300, 52, -352, 116, -384, 186, -372, 140, -372, 86, -348, 58, -306, 48, -296, 36, -294, 30, -300]);
    shape(red, [74, -214, 104, -212, 150, -226, 184, -266, 166, -218, 126, -184, 88, -186, 76, -192, 72, -204, 74, -214]);
    shape(red, [52, -178, 86, -170, 128, -178, 158, -204, 136, -164, 98, -142, 62, -152, 52, -160, 50, -170, 52, -178]);
    shape(red, [40, -398, 48, -432, 74, -452, 92, -480, 88, -448, 72, -420, 56, -388, 50, -380, 42, -386, 40, -398]);
  });
  c.save(); c.translate(256, 500);
  shape(red, [0, -330, 13, -360, 12, -400, 0, -440, -12, -400, -13, -360, 0, -330]);
  shape(ink, [-26, -146, -14, -160, 14, -160, 26, -146, 18, -126, 6, -118, 0, -118, -6, -118, -18, -126, -26, -146]);
  c.strokeStyle = ink; c.lineWidth = 5; c.lineCap = "round"; c.beginPath(); c.moveTo(0, -118); c.lineTo(0, -98); c.moveTo(-46, -92); c.quadraticCurveTo(-18, -82, 0, -98); c.quadraticCurveTo(18, -82, 46, -92); c.stroke();
  c.restore();
  // Brushed ring on the back of the jacket.
  c.save(); c.translate(768, 256); c.lineCap = "round";
  for (let k = 0; k < 46; k++) { c.strokeStyle = k % 5 ? "#e8b04a" : "#f6cf7a"; c.lineWidth = 3.4; c.beginPath(); c.arc(0, 0, 106 + k * .72, -1.9 + k * .009, 3.55 + sin(k * 7) * .2 + k * .012); c.stroke(); }
  c.restore();
  // Seigaiha hem, drawn once around each leg.
  c.save(); c.beginPath(); c.rect(0, 516, 510, 178); c.clip();
  c.strokeStyle = "#e6ad45"; c.lineWidth = 4.6;
  for (let row = 5; row >= 0; row--) for (let x = -1; x < 11; x++) {
    const cx = x * 56 + (row % 2) * 28, cy = 716 - row * 27, high = 3.4 + 1.9 * cos(cx / 510 * TAU * 2);
    if (row > high) continue;
    c.fillStyle = "#23285c"; c.beginPath(); c.arc(cx, cy, 30, PI, TAU); c.fill();
    for (const r of [28, 19, 10]) { c.beginPath(); c.arc(cx, cy, r, PI, TAU); c.stroke(); }
  }
  c.restore();
  // Overlapping bandage turns.
  c.save(); c.beginPath(); c.rect(0, 706, 510, 300); c.clip();
  for (let k = -2; k < 9; k++) {
    c.fillStyle = "#b9b0cc"; c.beginPath(); c.moveTo(2, 712 + k * 42); c.lineTo(506, 754 + k * 42); c.lineTo(506, 763 + k * 42); c.lineTo(2, 716 + k * 42); c.fill();
    c.strokeStyle = "#5d5676"; c.lineWidth = 2.4; c.beginPath(); c.moveTo(2, 712 + k * 42); c.lineTo(506, 754 + k * 42); c.stroke();
  }
  c.restore();
  // Plum branch on the sleeve.
  c.save(); c.translate(512, 600);
  c.strokeStyle = "#c98e2c"; c.lineCap = c.lineJoin = "round";
  const branch = (w, ...q) => { c.lineWidth = w; c.beginPath(); c.moveTo(q[0], q[1]); c.bezierCurveTo(...q.slice(2)); c.stroke(); };
  branch(15, 40, 402, 90, 330, 130, 300, 190, 286); branch(12, 190, 286, 250, 270, 270, 210, 330, 196); branch(8, 190, 286, 240, 310, 290, 300, 340, 322); branch(7, 270, 232, 270, 180, 250, 160, 262, 118); branch(6, 118, 318, 110, 270, 130, 240, 120, 206);
  const bloom = (x, y, r, t) => {
    c.save(); c.translate(x, y); c.rotate(t);
    for (let k = 0; k < 5; k++) { c.rotate(TAU / 5); c.fillStyle = "#e3a93a"; c.beginPath(); c.arc(0, -r * .62, r * .5, 0, TAU); c.fill(); c.strokeStyle = "#b67a1f"; c.lineWidth = 3; c.stroke(); }
    c.fillStyle = "#fff0b8"; c.beginPath(); c.arc(0, 0, r * .24, 0, TAU); c.fill();
    c.restore();
  };
  bloom(334, 190, 46, .2); bloom(204, 282, 54, .9); bloom(262, 116, 38, .5); bloom(346, 326, 40, 1.4); bloom(120, 204, 32, 0); bloom(70, 352, 26, .7);
  c.restore();
}
