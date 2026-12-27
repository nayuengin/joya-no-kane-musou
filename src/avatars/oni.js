import * as T from "three";
import {
  CLOTH, GOLD, HAIR, IRON, LACQUER, SIDES, SILK, SKIN, TAU, PI, abs, bump, chain, cos, crease, curve, dye, ease, max, min, mix, move, sin, steps, tint,
} from "../sculpt.js";
import { armTube, band, ear, face, fist, foot, head, legTube, on, instep, openHand, scalp, sole, strand, thong, toes, trunk, trunkSkin } from "../body.js";
import { bloomers, lames, ribbon } from "../costume.js";
import { px } from "../atlas.js";
import { eye, fill, line, mirrored } from "../facepaint.js";

const HIDE = 0xc8432f, DARK = 0x8e2024, MANE = 0x24232c, SHEEN = 0x474654, GOLDEN = 0xd9a23c, STEEL = 0x2c2d36, RED = 0xb01f2c, WINE = 0x7d1f30, ROPE = 0xe2d3b0, STRAW = 0xc9a566, CLAW = 0x3a2320;
const HIDESKIN = [.05, 0, 0, 1], SCALE = [.3, .12, 0, 0];

// Trouser radii by distance below the hip; the knee plate is laid on the same surface.
const FIT = [[-.05, .09, .14, .15], [.06, .112, .148, .16], [.24, .15, .16, .16], [.36, .166, .156, .158], [.45, .148, .138, .14], [.52, .1, .11, .108], [.55, .088, .094, .1]];
const knee = curve([[0, .16], [.18, .6], [.45, 1], [.8, .92], [1, .66]]);

// Muscle map of the bare torso: how far each angle and height is pushed out, and how deep the groove beside it is.
function relief(g, y) {
  const f = abs(g), b = PI - f;
  // Breast muscle: a broad fan from the breastbone to the armpit, fullest low and outside, rolling under without an edge.
  const pec = ease(f, .03, .3) * (1 - ease(f, .72, 1.22)) * ease(y, 1.4 + .04 * ease(f, .3, 1), 1.475 + .03 * ease(f, .3, 1)) * (1 - ease(y, 1.5, 1.625));
  // Belly: three soft pairs that narrow toward the hips and fade out below the navel.
  const half = mix(.3, .46, ease(y, 1.12, 1.38)), belly = (1 - ease(f, half * .62, half * 1.12)) * ease(y, 1.14, 1.24) * (1 - ease(y, 1.385, 1.415));
  const bend = y + .016 * (f / half) ** 2, pad = .5 - .5 * cos((bend - 1.178) / .076 * TAU);
  const gap = (1 - pad) ** 4 * ease(f, .02, .1);
  const under = bump(y, 1.418 + .06 * ease(f, .35, 1.05), .013) * ease(f, .04, .2) * (1 - ease(f, .85, 1.15));
  const mid = bump(f, 0, .03) * ease(y, 1.15, 1.26) * (1 - ease(y, 1.55, 1.61));
  const flank = bump(f, half * 1.12, .045) * ease(y, 1.15, 1.26) * (1 - ease(y, 1.36, 1.41));
  const ribs = crease((f - .5) * 7 + (y - 1.2) * 52, 6) * bump(f, .84, .2) * bump(y, 1.32, .075);
  const spine = bump(b, 0, .05) * ease(y, 1.15, 1.2) * (1 - ease(y, 1.6, 1.68));
  const blade = bump(b, .62 - (y - 1.4) * .9, .05) * ease(y, 1.36, 1.42) * (1 - ease(y, 1.56, 1.62));
  const wing = bump(b, .28 + (y - 1.2) * 1.5, .05) * ease(y, 1.18, 1.24) * (1 - ease(y, 1.4, 1.46));
  const lat = ease(b, .1, .4) * (1 - ease(b, 1.0, 1.5)) * bump(y, 1.42, .14);
  const groove = max(under * .9, mid * .75, flank * .5, belly * gap * .5, ribs * .45, spine, blade * .75, wing * .6);
  return [.03 * pec + .004 * belly * (.35 + .65 * pad) + .014 * lat - .007 * groove, groove];
}

export const parts = [
  // Head: heavy brow and jaw, ringed horns, tusks.
  (s, rig) => {
    const a = rig.anatomy, H = a.head, chin = a.stature - H, shape = head(a, { wide: 1.07, jaw: .075, nose: 2, broad: .22, brow: .06, lips: 1.5 });
    face(s, rig, shape, HIDE, { trait: HIDESKIN });
    for (const i of SIDES) { const p = shape(i * .2, .305, 0); s.ball(p.x, p.y, p.z - .005, .0125, .01, .015, { color: HIDE, trait: HIDESKIN, skin: "head", ink: 0 }); }
    for (const k of [0, 1]) ear(s, rig, shape, k, HIDE, { size: 1.4, point: .046, splay: .8 });
    for (const i of SIDES) {
      const b = shape(i * .52, .845, -.004);
      const horn = [b, [b.x + i * .018, b.y + .052, b.z + .022], [b.x + i * .03, b.y + .115, b.z + .02], [b.x + i * .022, b.y + .175, b.z], [b.x + i * .004, b.y + .222, b.z - .022]];
      s.tube(horn, t => .0205 * (1 - t) ** .72 * (1 + .09 * cos(t * 62)) + .0008, { sides: 10, rings: 22, color: (u, t) => tint(0xb87f28, 0xf6d582, ease(t, 0, .8), mix(.7, 1, .5 + .5 * cos(t * 62))), trait: [.7, .35, 0, 0], skin: "head" });
      s.tube([[b.x * 1.0, b.y - .008, b.z - .004], [b.x + i * .005, b.y + .012, b.z + .006]], .0265, { sides: 10, rings: 2, color: MANE, trait: HAIR, skin: "head" });
      // Brow ridge and tusk.
      const brow = [.08, .24, .42, .62].map((g, n) => shape(i * g, [.545, .575, .625, .655][n], .004));
      s.lock(brow, .013, .0085, { up: [0, .2, 1], color: MANE, skin: "head", root: .8, belly: .3, trait: CLOTH });
      const m = shape(i * .36, .165, .001);
      s.tube([[m.x, m.y - .008, m.z - .004], [m.x + i * .003, m.y + .008, m.z + .006], [m.x + i * .004, m.y + .026, m.z + .007]], t => mix(.0074, .0006, t ** 1.2), { sides: 7, rings: 6, color: 0xfff3d8, trait: [.5, 0, 0, 0], skin: "head" });
    }
    scalp(s, rig, shape, g => mix(.83, .2, ease(abs(g), .75, 1.7)), MANE, { lift: .017 });
    for (const i of SIDES) for (const [g, h, dx, dy, dz, w] of [[.2, .85, .01, .05, -.1, .024], [.5, .82, .03, .034, -.115, .026], [.8, .74, .055, .01, -.12, .027], [1.08, .72, .07, -.01, -.115, .028], [1.9, .56, .066, -.07, -.1, .027], [1.8, .36, .05, -.13, -.075, .025]]) {
      const b = shape(i * g, h, .002);
      s.lock([b, [b.x + i * dx * .45, b.y + dy * .5 + .02, b.z + dz * .28], [b.x + i * dx * .95, b.y + dy * .85 + .01, b.z + dz * .75], [b.x + i * dx * 1.35, b.y + dy * 1.1, b.z + dz * 1.15]],
        w * 1.2, .015, { up: [i * sin(g), .6, cos(g) * .3], color: MANE, tip: SHEEN, skin: "head", shade: .5, root: .7, belly: .32, sharp: 1.1 });
    }
  },
  // Mane down to the shoulder blades.
  (s, rig) => {
    const a = rig.anatomy, H = a.head, chin = a.stature - H, o = new T.Vector3().setFromMatrixPosition(rig.bind.hair);
    const sway = strand(["hair", "hair1"], .16, .1);
    const skin = (u, t, p) => { const d = o.y - p.y; if (d > .03) return sway(d); const w = ease(d, -.1, .03); return ["head", 1 - w, "hair", w]; };
    s.tress([[0, chin + H * .92, -.02], [0, chin + H * .74, -.09], [0, chin + H * .35, -.15], [0, a.neck - .03, -.215], [0, a.neck - .15, -.25], [0, a.neck - .25, -.25]],
      t => curve([[0, .03, .05], [.2, .06, .105], [.5, .07, .15], [.75, .055, .14], [.92, .03, .09], [1, .01, .03]])(t), 9, { color: MANE, tip: SHEEN, skin, up: [0, 0, -1], cut: .2, shade: .9 });
    // Layers of pointed locks from the crown to the tips, each row filling the gaps of the one above.
    const spine = new T.CatmullRomCurve3([[0, .9, -.03], [0, .72, -.09], [0, .35, -.15], [0, -.05, -.21], [0, -.42, -.25], [0, -.68, -.25]].map(([x, y, z]) => new T.Vector3(x, chin + y * H, z)));
    const half = curve([[0, .06, .03], [.2, .115, .05], [.5, .15, .058], [.78, .125, .048], [1, .06, .03]]);
    [[.08, 4], [.2, 5], [.33, 6], [.46, 5], [.59, 6], [.72, 5], [.86, 4], [.97, 3]].forEach(([t, count], r) => {
      const c = spine.getPoint(t), [w, d] = half(t), along = spine.getTangent(t);
      for (let n = 0; n < count; n++) {
        const g = mix(-1.45, 1.45, (n + .5) / count) + .12 * sin(n * 5 + r * 3), out = new T.Vector3(sin(g), .1, -cos(g) * .8).normalize();
        const b = new T.Vector3(c.x + sin(g) * w, c.y, c.z - cos(g) * d), long = .19 + .04 * sin(n * 3.7 + r * 2), flare = mix(.42, .16, t) + .08 * sin(n * 2.9 + r);
        const at = (q, lift) => b.clone().addScaledVector(along, long * q).addScaledVector(out, long * lift).toArray();
        s.lock([at(-.3, -.12), at(.05, .1), at(.55, flare * .62), at(1, flare)], .043, .019, { up: out.toArray(), color: MANE, tip: SHEEN, skin, shade: .35, root: .7, belly: .35, sharp: 1.15 });
      }
    });
  },
  // Bare torso.
  (s, rig) => {
    const a = rig.anatomy, body = trunk(a), skin = trunkSkin(a), y0 = 1.1, y1 = a.skull + .012, at = y => (y - y0) / (y1 - y0);
    // Extra rows sit exactly in the grooves between the muscles.
    const rows = [...steps(34), ...[1.178, 1.254, 1.33, 1.406].flatMap(y => [at(y - .012), at(y), at(y + .012)])].sort((p, q) => p - q);
    s.grid(72, rows, (u, v, p) => {
      const g = (u - .5) * TAU, y = mix(y0, y1, v);
      body(g, y, relief(g, y)[0], p);
      // Trapezius and collar bones.
      p.y += .012 * bump(abs(p.x), .13, .07) * bump(y, 1.66, .04);
    }, { trait: HIDESKIN, skin, color: (u, v) => {
      const g = (u - .5) * TAU, y = mix(y0, y1, v), collar = bump(y, 1.615 + .02 * abs(g), .009) * ease(abs(g), .12, .3) * (1 - ease(abs(g), .9, 1.2));
      return tint(HIDE, DARK, .22 * ease(1.24 - y, 0, .14), 1 - .95 * max(relief(g, y)[1], collar * .7) - .6 * ease(y, a.neck + .03, a.skull));
    } });
    const surface = (g, y) => body(g, y, relief(g, y)[0]);
    for (const i of SIDES) s.ball(...on(surface, i * .56, 1.462, .001).p.toArray(), .009, .009, .005, { color: DARK, trait: SKIN, skin: "chest", sides: 8, rows: 4, ink: .4 });
    // Prayer beads, one gilt.
    const loop = new T.CatmullRomCurve3(Array.from({ length: 24 }, (_, n) => { const g = n * TAU / 24; return on(surface, g, mix(1.732, 1.53, (.5 + .5 * cos(g)) ** 1.2), .03).p; }), true);
    loop.arcLengthDivisions = 400;
    const beads = 23, gap = loop.getLength() / (beads + .5);
    s.tube(Array.from({ length: 25 }, (_, n) => loop.getPointAt(n / 24 % 1)), .006, { color: DARK, trait: SILK, skin: ["chest", .75, "neck", .25], sides: 5, rings: 48, ink: 0 });
    for (let n = 0; n < beads; n++) {
      const p = loop.getPointAt(n ? (n + .25) / (beads + .5) : 0), r = gap * (n ? .5 : .74);
      if (!n) p.addScaledVector(p.clone().setY(0).normalize(), .012);
      s.ball(p.x, p.y, p.z, r, r, r, { color: n ? (n % 2 ? 0x5a2c1c : 0x6d3622) : GOLDEN, trait: n ? [.8, .05, 0, 0] : GOLD, skin: ["chest", .75, "neck", .25], sides: 10, rows: 7 });
    }
    // Braided red cord from tassel to tassel under the beads, crossed on the back.
    const braid = (u, t) => tint(0xc4303a, 0x7c1420, .5 + .5 * sin(t * 90 + u * TAU));
    s.tube(Array.from({ length: 17 }, (_, n) => (n - 8) / 10).map(g => on(surface, g, 1.462 + .086 * (g / .8) ** 2, .009 + .016 * bump(g, 0, .12)).p), .0085, { color: braid, trait: SILK, skin, sides: 6, rings: 40 });
    // Lacquered straps over the shoulders carry the arm plates.
    for (const i of SIDES) {
      const over = curve([[0, .5, 1.545], [.25, .95, 1.607], [.45, 1.4, 1.636], [.62, 1.85, 1.64], [.82, 2.35, 1.607], [1, 2.72, 1.54]]), strap = t => { const [g, y] = over(t); return on(surface, i * g, y, .014); };
      s.strap(strap, .03, .009, { rings: 16, color: STEEL, trait: LACQUER, skin });
      for (const e of SIDES) s.strap(t => { const q = strap(t), d = strap(min(1, t + .03)).p.sub(strap(max(0, t - .03)).p).normalize().cross(q.n).normalize(); return { p: q.p.addScaledVector(d, e * .028).addScaledVector(q.n, .005), n: q.n }; }, .0052, .005, { rings: 16, color: GOLDEN, trait: GOLD, skin, ink: .5 });
    }
    for (const i of SIDES) {
      s.tube([[.8, 1.548], [1.15, 1.56], [1.55, 1.56], [2.05, 1.54], [2.6, 1.48], [3.14, 1.4], [3.75, 1.31], [4.35, 1.2]].map(([g, y]) => on(surface, i * g, y, .01).p), .0085, { color: braid, trait: SILK, skin, sides: 6, rings: 26 });
      const { p } = on(surface, i * .8, 1.548, .018), m = move(p.x, p.y, p.z);
      s.ball(0, 0, 0, .017, .017, .012, { matrix: m, color: 0xc4303a, trait: SILK, skin: "chest" });
      s.lathe([[0, -.01], [.0105, -.014], [.0115, -.026], [.008, -.03], [.0125, -.044], [.0155, -.088], [0, -.088]], { matrix: m, color: (u, v) => tint(RED, 0x7c1420, Math.round(u * 12) % 2 ? .5 : 0), trait: SILK, skin: "chest" });
    }
  },
  // Arms: skin, then laced shoulder plates, bracers and clawed hands.
  (s, rig) => {
    const a = rig.anatomy, L = a.upper;
    for (const k of [0, 1]) {
      const i = SIDES[k], end = L + a.fore;
      const cut = (g, d) => max(bump(d, .15 + .02 * cos(g), .012) * ease(abs(sin(g)), .2, .6), bump(d, L - .015, .012) * bump(cos(g), 1, .5) * .7, bump(sin(g), 0, .14) * bump(d, .235, .06) * .5);
      armTube(s, rig, k, -.04, L + a.fore * .3, (v, g) => {
        const d = mix(-.04, L + a.fore * .3, v);
        return .012 * bump(d, .07, .07) * (i * sin(g) > -.3 ? 1 : 0) + .014 * bump(d, .225, .07) * max(0, cos(g)) + .012 * bump(d, .2, .08) * max(0, -cos(g)) - .007 * cut(g, d);
      }, { cap: true, color: (u, v) => tint(HIDE, HIDE, 0, 1 - .85 * cut(u * TAU, mix(-.04, L + a.fore * .3, v))), trait: HIDESKIN, sides: 20, rings: 20 });
      // Five rows of lamellae ride the outside of the arm; a gilt crown plate caps them.
      const shell = (u, d, lift, p) => {
        const g = i * PI / 2 + (u - .5) * 2.35, r = .112 + lift;
        return p.set(sin(g) * r * 1.02, -d, cos(g) * r * 1.08);
      };
      const rest = { matrix: rig.bind["arm" + k], flip: true, back: 0x4a1620, skin: (u, v, p) => { const w = mix(.45, .95, ease(-p.y, -.06, .1)); return ["clav" + k, 1 - w, "plate" + k, w]; } };
      lames(s, { trait: SCALE, count: 5, from: -.028, height: .043, lift: .012, step: .0075, at: shell, color: STEEL, rim: GOLDEN, uv: (u, v) => px(524 + u * 476, 10 + v * 84), ...rest });
      // The crown plate domes over the shoulder joint and tucks under the strap.
      const dome = (u, q, p) => { const g = i * PI / 2 + (u - .5) * 2.7, r = .126 * cos(q) + .004; return p.set(sin(g) * r, .004 + .066 * sin(q), cos(g) * r * 1.08); };
      s.grid(steps(14, .06, .94), steps(8, .1, .88), (u, v, p) => { dome(u, mix(1.12, -.12, v), p); }, { closed: false, thick: .008, ...rest, trait: GOLD, color: (u, v) => u < .06 || u > .94 || v < .1 || v > .88 ? dye(0xeabf5c) : dye(0xa87428) });
      // Two short cords lace the plate to the shoulder strap.
      const surface = trunk(a);
      for (const [g, u] of [[1.25, .28], [1.95, .72]]) {
        const from = on((q, y) => surface(q, y, .016), i * g, 1.638, .008).p, to = dome(i > 0 ? u : 1 - u, .78, new T.Vector3()).applyMatrix4(rig.bind["arm" + k]);
        const top = from.clone().lerp(to, .5); top.y += .008; to.y += .004;
        s.tube([from, top, to], .008, { color: (u, t) => tint(0xc4303a, 0x7c1420, .5 + .5 * sin(t * 40 + u * TAU)), trait: SILK, sides: 6, rings: 7, skin: (u, t) => ["clav" + k, 1 - .5 * t, "plate" + k, .5 * t] });
        s.ball(to.x, to.y, to.z, .0125, .0105, .0125, { color: 0xc4303a, trait: SILK, skin: ["clav" + k, .5, "plate" + k, .5], sides: 7, rows: 5 });
      }
      // Bracer.
      armTube(s, rig, k, L + .015, L + a.fore * .8, (v, g) => .016 + .012 * (1 - v) ** 3 + .005 * (cos(g * 3) > .2 ? 1 : 0), { color: STEEL, trait: LACQUER, rings: 7, sides: 18, lining: "start", back: 0x4a1620 });
      band(s, rig, k, "arm", L + .018, .028, .014, { color: GOLDEN, sides: 18 });
      band(s, rig, k, "arm", L + a.fore * .79, .017, .013, { color: GOLDEN, sides: 18 });
      for (const d of [.42, .52]) band(s, rig, k, "arm", L + a.fore * d, .021, .009, { color: RED, trait: SILK, sides: 14 });
      band(s, rig, k, "arm", L + a.fore * .9, .006, .03, { color: RED, trait: SILK, thick: .007 });
      (k ? openHand : fist)(s, rig, k, { skin: HIDE, claw: CLAW });
    }
  },
  // Rope girdle with paper streamers, laced skirt plates.
  (s, rig) => {
    const a = rig.anatomy, body = trunk(a), skin = trunkSkin(a);
    s.grid(36, 5, (u, v, p) => { body(u * TAU, mix(1.105, 1.215, v), v === 0 || v === 1 ? .002 : .02, p); }, { color: (u, v) => tint(0x8a6a40, 0x5e4427, .5 + .5 * cos(v * TAU * 2)), skin });
    const strandAt = (g, b) => b * 3 - g * 22;
    s.grid(108, 15, (u, v, p) => {
      const g = u * TAU, b = v * TAU, r = .029 * (1 + .2 * cos(strandAt(g, b))) * (1 + .18 * cos(g)), c = body(g, 1.16, .044, p);
      const n = Math.hypot(c.x, c.z);
      p.set(c.x * (1 + cos(b) * r / n), 1.158 - .012 * cos(g) + sin(b) * r, c.z * (1 + cos(b) * r / n));
    }, { color: (u, v) => tint(ROPE, 0xa98f62, .3 - .3 * cos(strandAt(u * TAU, v * TAU)), .45 + .55 * ease(cos(strandAt(u * TAU, v * TAU)), -.9, -.2)), skin });
    const twist = (u, t) => tint(ROPE, 0xa98f62, .5 + .5 * sin(t * 40 + u * TAU));
    const knot = on((g, y) => body(g, y, .07), 0, 1.15).p;
    s.tube([[-.06, 1.165, knot.z - .012], [-.02, 1.178, knot.z + .018], [.03, 1.155, knot.z + .024], [.034, 1.122, knot.z + .014], [-.004, 1.118, knot.z + .02], [-.036, 1.14, knot.z + .02], [-.01, 1.17, knot.z + .012]], .0235, { color: twist, skin: "hips", sides: 9, rings: 26 });
    for (const i of SIDES) {
      s.tube([[i * .012, 1.13, knot.z + .012], [i * .045, 1.09, knot.z + .02], [i * .062, 1.04, knot.z + .012]], t => .015 * (1 - .2 * t), { color: twist, skin: "hips", sides: 8, rings: 10 });
      // Zigzag paper.
      const x0 = i * .066, z0 = knot.z + .024;
      s.grid(1, 9, (u, v, p) => { const n = Math.round(v * 9), leaf = n >> 1, low = n % 2; const x = i * (low ? .017 : -.013) + (u - .5) * .046; p.set(x0 + x, 1.066 - leaf * .043 - low * .052 - (u - .5) * .016 * i, z0 + .012 + leaf * .005 + low * .007 - x * i * .55); },
        { closed: false, flip: true, thick: .008, color: (u, v) => tint(0xffffff, 0xd9dcea, Math.round(v * 9) % 2 ? 0 : .12), back: 0xeceef6, skin: (u, v) => ["hips", 1 - .3 * v, "leg" + (i > 0 ? 1 : 0), .3 * v] });
    }
    // Skirt plates: centre, front quarters, sides and back, each riding on the thigh exactly as the trousers under it do.
    const hang = (from, to, top, count, height, lift, step) => {
      const c = (from + to) / 2;
      lames(s, { trait: SCALE, count, from: 0, height, lift, step, color: STEEL, rim: GOLDEN, back: 0x4a1620, flip: true, divisions: 8,
        at: (u, d, e, p) => { const y = top - d; body(mix(from, to, u), max(y, a.trunk[1][0]), e + d * .16, p); p.y = y; },
        uv: (u, v) => px(524 + u * 476 * min(1, (to - from) / 1.1), 10 + v * 84),
        skin: (u, v, p) => { const d = top - p.y, w = ease(d, -.01, .19) * (abs(sin(c)) < .1 ? .3 : 1), side = ease(p.x, -.08, .08); return ["hips", 1 - w, "leg1", w * side, "leg0", w * (1 - side)]; } });
    };
    hang(-.36, .36, 1.125, 5, .052, .036, .001);
    for (const i of SIDES) { const [p, q] = [i * .42, i * 1.12]; hang(min(p, q), max(p, q), 1.12, 6, .052, .046, .002); const [r, t] = [i * 1.2, i * 2.0]; hang(min(r, t), max(r, t), 1.12, 6, .054, .046, .002); const [x, y] = [i * 2.08, i * 2.72]; hang(min(x, y), max(x, y), 1.12, 6, .052, .046, .002); }
    hang(PI - .36, PI + .36, 1.125, 6, .052, .036, .001);
    for (const k of [0, 1]) ribbon(s, rig, k, { width: t => mix(.026, .04, t), color: RED, back: 0x6d1420, edge: GOLDEN, fork: .03, ruffle: .01 });
  },
  (s, rig) => bloomers(s, rig, { waist: 1.13, color: WINE, shadow: 0x4b1022, cuff: rig.anatomy.thigh + .075, pad: .02, fit: FIT }),
  // Greaves under a domed knee plate, bare clawed feet on straw sandals.
  (s, rig) => {
    const a = rig.anatomy, fat = curve(FIT);
    for (const k of [0, 1]) {
      const i = SIDES[k];
      const ridge = g => .008 * (1 - ease(min(g, TAU - g) / TAU, .07, .1));
      legTube(s, rig, k, a.thigh + .045, a.thigh + a.shin * .93, (v, g) => .017 + ridge(g) - .004 * v, { rings: 9, sides: steps(20, .07, .1, .9, .93), color: u => { const g = min(u, 1 - u); return g > .07 && g < .1 ? dye(GOLDEN) : tint(STEEL, 0x3f4150, g < .07 ? .7 : 0); }, trait: LACQUER });
      band(s, rig, k, "leg", a.thigh + a.shin * .92, g => .012 + ridge(g), .014, { color: GOLDEN, sides: 28 });
      for (const d of [.27, .78]) band(s, rig, k, "leg", a.thigh + a.shin * d, g => .0135 + ridge(g), .017, { color: RED, trait: SILK, sides: 28 });
      band(s, rig, k, "leg", a.thigh + .068, .028, .026, { color: 0x4b1022, trait: CLOTH, thick: .01, sides: 22 });
      // The plate rides on the cloth and bends with it, so neither can pass through the other.
      const bend = chain([["hips", -1], ["leg" + k, .01, .1], ["shin" + k, a.thigh + .02, .11]]);
      s.grid(steps(12, .09, .91), steps(9, .14, .9), (u, v, p) => {
        const d = a.thigh + mix(-.105, .1, v), g = (u - .5) * 2.1 * knee(v)[0], [w, f] = fat(min(d, .5));
        p.set(sin(g) * (w * .92 + .012), -d, cos(g) ** .92 * (f + .016 + .012 * sin(v * PI)));
      }, { closed: false, thick: .01, matrix: rig.bind["leg" + k], skin: (u, v, p) => bend(-p.y), trait: LACQUER, back: 0x4a1620, flip: true, color: (u, v) => u < .09 || u > .91 || v < .14 || v > .9 ? dye(GOLDEN) : tint(STEEL, 0x4a4d5e, bump(u, .5, .12)) });
      legTube(s, rig, k, a.thigh + a.shin * .88, a.thigh + a.shin * 1.05, 0, { rings: 4, color: HIDE, trait: HIDESKIN });
      foot(s, rig, k, { color: HIDE, trait: HIDESKIN, lift: .022, bulk: 1.12 });
      toes(s, rig, k, { color: HIDE, claw: CLAW, lift: .022, bulk: 1.12 });
      sole(s, rig, k, { color: 0x8f7040, top: STRAW, thick: .022, wide: 1.3 });
      const straw = { matrix: rig.bind["foot" + k], skin: "foot" + k, trait: CLOTH, color: (u, t) => tint(STRAW, 0x7d6034, .5 + .5 * sin(t * 50 + u * TAU)), sides: 6, rings: 12 }, at = instep(rig, k, { lift: .022, bulk: 1.12, r: .0075 });
      thong(s, rig, k, { lift: .022, bulk: 1.12, r: .0075, ...straw });
      band(s, rig, k, "leg", a.thigh + a.shin * 1.0, .004, .014, { color: STRAW, trait: CLOTH, thick: .008, skin: "foot" + k });
      for (const e of SIDES) {
        s.tube([at(.5, e * PI / 2), at(.44, e * 1.0), at(.37, e * .2), at(.31, -e * .5), at(.27, -e * .95)], .0068, straw);
        s.tube([at(.12, e * PI / 2), at(.15, e * 1.25), at(.17, e * .85)], .0068, straw);
      }
    }
  },
  // Iron club: wrapped grip, ring pommel, eight faces studded with gold.
  (s, rig) => {
    const m = rig.bind.sword0, skin = "blade0", oct = a => cos(PI / 8) / cos(((a + PI / 8) % (PI / 4) + PI / 4) % (PI / 4) - PI / 8);
    s.tube([[0, 0, -.27], [0, 0, 0], [0, 0, .33]], t => .0205 + .0022 * sin(t * 150), { matrix: m, skin, color: (u, t) => tint(ROPE, 0x8d7448, .5 + .5 * sin(t * 150)), sides: 10, rings: 48, ink: .7 });
    s.tube([[0, 0, -.3], [0, 0, -.26]], .027, { matrix: m, skin, color: STEEL, trait: IRON, sides: 10, rings: 2 });
    s.tube(Array.from({ length: 13 }, (_, k) => { const g = k * TAU / 12; return [0, sin(g) * .032, -.335 + cos(g) * .032]; }), .0095, { matrix: m, skin, color: STEEL, trait: IRON, sides: 7, rings: 20 });
    const radius = curve([[.31, .034], [.345, .05], [.36, .046], [.7, .06], [1.12, .076], [1.17, .077], [1.2, .062], [1.205, 0]]);
    s.grid(24, [.31, .335, .345, .362, .366, .5, .7, .9, 1.12, 1.165, 1.19, 1.204, 1.205].map(z => (z - .31) / .895), (u, v, p) => {
      const z = .31 + v * .895, g = u * TAU, r = (v === 0 ? 0 : radius(z)[0]) * oct(g);
      p.set(sin(g) * r, cos(g) * r, z);
    }, { matrix: m, skin, trait: IRON, color: (u, v) => v < .06 && v > .02 ? dye(GOLDEN) : tint(0x343640, 0x565a68, Math.round(u * 24) % 3 ? 0 : 1) });
    for (let ring = 0; ring < 6; ring++) for (let q = 0; q < 8; q++) {
      if ((q + ring) % 2) continue;
      const z = .44 + ring * .135, g = q * PI / 4, r = radius(z)[0] - .004, h = .03;
      s.lathe([[.0195, 0], [.0175, .007], [.012, .013], [0, h]], { matrix: m.clone().multiply(move(sin(g) * r, cos(g) * r, z, 0, 0, -g)), color: (u, v) => tint(0xb87f28, 0xf6d582, v), trait: GOLD, skin, sides: 7 });
    }
  },
];

export function paint(c) {
  mirrored(c, () => {
    // Sunken sockets and temper lines.
    fill(c, "#7a1420", [22, -300, 60, -318, 128, -350, 172, -346, 166, -300, 140, -262, 84, -258, 50, -262, 30, -274, 22, -300]);
    line(c, "#8c1a22", 5, [40, -214, 74, -196, 104, -168, 112, -120]);
    line(c, "#8c1a22", 4, [118, -236, 136, -222, 152, -204, 160, -180]);
    line(c, "#8c1a22", 5, [10, -352, 16, -376, 14, -396, 8, -412]);
    line(c, "#a3252a", 4, [40, -392, 70, -410, 108, -412, 132, -402]);
  });
  eye(c, { x: 92, y: -288, w: 48, h: 21, tilt: .2, iris: ["#a35a00", "#ffb400", "#fff07a"], ring: "#3a0d08", lash: "#1a0b10", lashWidth: 12, white: "#fff0b8", sheen: "#e0a040", size: .58, glow: "#ffffffaa", lower: .9 });
  c.save(); c.translate(256, 500);
  line(c, "#5c0d16", 9, [-76, -96, -44, -118, 44, -118, 76, -96]);
  line(c, "#8c1a22", 4, [-34, -84, -12, -78, 12, -78, 34, -84]);
  fill(c, "#6b111a", [-24, -186, -34, -178, -30, -168, -16, -174, -20, -180, -22, -184, -24, -186]);
  fill(c, "#6b111a", [24, -186, 34, -178, 30, -168, 16, -174, 20, -180, 22, -184, 24, -186]);
  c.restore();
  // One row of laced scales.
  c.save(); c.beginPath(); c.rect(520, 6, 484, 92); c.clip();
  for (let x = 524; x < 1000; x += 28) {
    c.fillStyle = "#15161c"; c.fillRect(x, 10, 2.5, 84);
    c.fillStyle = "#c22a35"; c.fillRect(x + 6, 26, 6, 26); c.fillRect(x + 16, 26, 6, 26);
    c.fillStyle = "#e2555c"; c.fillRect(x + 7, 28, 2, 22); c.fillRect(x + 17, 28, 2, 22);
  }
  c.fillStyle = "#565a6a"; c.fillRect(520, 86, 484, 4);
  c.restore();
}
