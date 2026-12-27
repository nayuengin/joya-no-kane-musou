import * as T from "three";
import {
  CLOTH, GOLD, HAIR, SIDES, SILK, SKIN, TAU, PI, abs, bump, cos, crease, curve, dye, ease, max, min, mix, move, power, sin, steps, tint,
} from "../sculpt.js";
import { armTube, ear, face, fist, foot, head, instep, legTube, on, openHand, scalp, sole, strand, thong, trunk, trunkSkin } from "../body.js";
import { bow, collar, longSleeve, ribbon } from "../costume.js";
import { px } from "../atlas.js";
import { blush, eye, fill, line, sakura } from "../facepaint.js";
import { blossom } from "./kitsune.js";

const FLESH = 0xffe0cc, HAIRCOLOR = 0x211d33, SHEEN = 0x3a3458, WHITE = 0xfcf8f4, RED = 0xd4242c, DEEP = 0x9d1226, GOLDEN = 0xecb548, ROBE = 0xfbf3f2, PINK = 0xecabb0;

export const parts = [
  (s, rig) => {
    const a = rig.anatomy, H = a.head, chin = a.stature - H, shape = head(a, { wide: 1.02, nose: .74, lips: .7 });
    face(s, rig, shape, FLESH);
    for (const k of [0, 1]) ear(s, rig, shape, k, FLESH, { size: .82 });
    // Neck.
    const body = trunk(a), skin = trunkSkin(a);
    s.grid(18, 6, (u, v, p) => body(u * TAU, mix(a.neck - .03, a.skull + .012, v), .001, p), { color: (u, v) => tint(FLESH, FLESH, 0, mix(1, .3, ease(v, .4, .9))), trait: SKIN, skin });
    const line = g => mix(.8, .2, ease(abs(g), .75, 2.1));
    scalp(s, rig, shape, line, HAIRCOLOR, { lift: .016, rows: 12 });
    // Straight fringe, cut level with the brow.
    s.grid(40, 9, (u, v, p) => {
      const g = (u * 2 - 1) * 1.02, h = mix(.985, .535 + .022 * abs(sin(u * 40 * .5)) - .03 * abs(u * 2 - 1) ** 3, v);
      shape(g, h, mix(.0155, .022, ease(v, 0, .6)) - .004 * crease(u * 9 * TAU + sin(v * 3)), p);
    }, { closed: false, flip: true, thick: .006, color: (u, v) => tint(HAIRCOLOR, SHEEN, .25 * v, 1 - .85 * crease(u * 9 * TAU + sin(v * 3), 6) * ease(v, .1, .4)), back: 0x100d1c, trait: HAIR, skin: "head" });
    // Hair swept from the temple to the nape closes the space behind each ear.
    for (const i of SIDES) {
      const top = shape(i * 1.62, .72, .012), side = shape(i * 1.95, .4, .016);
      s.tress([[top.x, top.y, top.z], [side.x, side.y, side.z], [i * .074, chin + H * .06, -.062], [i * .062, chin - .06, -.1], [i * .05, chin - .17, -.132]],
        t => curve([[0, .012, .03], [.3, .02, .05], [.6, .024, .05], [1, .02, .034]])(t), 5, { color: HAIRCOLOR, tip: SHEEN, skin: (u, t, p) => { const w = ease(chin + .02 - p.y, 0, .14); return ["head", 1 - w, "hair", w]; }, up: [i, 0, -.45], shade: .9, cut: .12 });
    }
    // Side locks fall in front of the shoulders with a level cut.
    for (const i of SIDES) {
      const root = shape(i * 1.24, .8, .008);
      const drop = (u, t, p) => { const w = ease(chin - .02 - p.y, 0, .13) * .45; return ["head", 1 - w, "chest", w]; };
      s.tress([[root.x, root.y, root.z], [i * .085, chin + H * .56, .026], [i * .088, chin + H * .2, .026], [i * .086, chin - .05, .056], [i * .082, chin - .148, .088]],
        t => [mix(.013, .012, t), mix(.017, .02, t) * (t > .97 ? .8 : 1)], 3, { color: HAIRCOLOR, tip: SHEEN, skin: drop, up: [i, 0, .35], shade: .8 });
      s.tress([[i * .074, chin + H * .74, .008], [i * .09, chin + H * .5, -.008], [i * .092, chin + H * .18, -.008], [i * .092, chin - .035, .018], [i * .09, chin - .1, .044]],
        t => [.013, mix(.02, .018, t)], 3, { color: HAIRCOLOR, tip: SHEEN, skin: drop, up: [i, 0, .2], shade: .7 });
    }
  },
  // Waist-length hair: one combed volume over the back, gathered low by a paper cord.
  (s, rig) => {
    const a = rig.anatomy, chin = a.stature - a.head, top = rig.bind.hair.elements[13];
    const sway = strand(["hair", "hair1", "hair2", "hair3"], .17, .08);
    const skin = (u, t, p) => { const d = top - p.y; if (d > .02) return sway(d); const w = ease(d, -.06, .02); return ["head", 1 - w, "hair", w]; };
    s.tress([[0, chin + a.head * .9, -.02], [0, chin + a.head * .66, -.066], [0, chin + a.head * .2, -.104], [0, a.neck - .06, -.152], [0, 1.1, -.18], [0, 1.0, -.186], [0, .945, -.184]],
      t => curve([[0, .02, .04], [.14, .046, .088], [.34, .046, .108], [.55, .05, .125], [.76, .042, .1], [.92, .03, .048], [1, .02, .026]])(t), 9,
      { color: HAIRCOLOR, tip: SHEEN, skin, up: [0, 0, -1], shade: .9, cut: .13 });
    s.tress([[0, .955, -.184], [0, .9, -.19], [.002, .82, -.192], [.004, .72, -.176]], t => curve([[0, .02, .024], [.3, .03, .042], [.6, .028, .04], [1, .003, .004]])(t), 5,
      { color: HAIRCOLOR, tip: SHEEN, skin, up: [0, 0, -1], shade: .5 });
    s.lathe([[0, .026], [.029, .026], [.031, 0], [.029, -.026], [0, -.026]], { matrix: move(0, .95, -.185), color: (u, v) => tint(WHITE, 0xc9c0d6, v === .5 ? 0 : .3), skin: "hair3", sides: 14 });
    bow(s, { matrix: move(0, .955, -.226, 0, PI), color: WHITE, back: 0xd9cfe0, edge: RED, size: .72, skin: "hair3", tails: .07 });
    bow(s, { matrix: move(0, chin + a.head * .58, -.142, -.12, PI), color: WHITE, back: RED, edge: RED, size: 1.05, skin: "head", tails: 0 });
    for (const k of [0, 1]) ribbon(s, rig, k, { width: t => mix(.012, .021, t), color: WHITE, back: RED, edge: RED, fork: .02, ruffle: .006 });
    // Gilt blossoms above the ears, three fine chains each.
    const shape = head(a);
    for (const i of SIDES) {
      const p = shape(i * 1.3, .66, .034), n = new T.Vector3(i, .12, .42).normalize();
      blossom(s, { p, n }, .032, GOLDEN, "head");
      s.ball(p.x + n.x * .006, p.y, p.z + n.z * .006, .007, .007, .007, { color: 0xfff0b4, trait: GOLD, skin: "head", sides: 6, rows: 4 });
      for (const q of [-1, 0, 1]) {
        s.tube([[p.x + n.x * .004, p.y - .02, p.z + q * .012 + .004], [p.x + i * .008, p.y - .05, p.z + q * .013 + .004], [p.x + i * .008, p.y - .078 + abs(q) * .008, p.z + q * .013 + .004]], t => t > .55 ? .0052 : .0024, { color: GOLDEN, trait: GOLD, skin: "head", sides: 5, rings: 5, ink: .6 });
      }
    }
  },
  // White kosode with a red inner collar.
  (s, rig) => {
    const a = rig.anatomy, body = trunk(a, true), skin = trunkSkin(a), top = 1.316;
    const open = (g, y) => y > 1.222 && abs(g) < curve([[1.222, 0], [1.262, .34], [1.3, .75], [1.33, 1.1]])(y)[0];
    s.grid(48, 16, (u, v, p) => {
      const g = (u - .5) * TAU, y = mix(.96, top, v);
      body(g, y, .01 + .01 * bump(y, 1.05, .03) - .004 * crease(g * 7) * ease(1.12 - y, 0, .06), p);
      if (open(g, y)) p.z *= .9;
    }, { color: (u, v) => { const g = (u - .5) * TAU, y = mix(.96, top, v); return open(g, y) ? tint(FLESH, FLESH, 0, .8) : tint(WHITE, WHITE, 0, 1 - .8 * crease(g * 7) * ease(1.12 - y, 0, .06)); }, skin, trait: (u, v) => open((u - .5) * TAU, mix(.96, top, v)) ? SKIN : CLOTH });
    for (const i of [1, -1]) {
      const out = i < 0 ? .005 : 0;
      const path = [[i * -.04, 1.325, -.078], [0, 1.324, -.084], [i * .05, 1.326, -.06], [i * .078, 1.304, -.004], [i * .07, 1.274, .054], [i * .038, 1.228, .1 + out], [i * -.012, 1.16, .134 + out], [i * -.046, 1.09, .116 + out], [i * -.062, 1.02, .082]];
      collar(s, path, .013, .004, { inset: .016, color: RED, trait: SILK, skin });
      collar(s, path, .0185, .005, { color: WHITE, skin });
    }
  },
  // Pleated scarlet hakama to the ankles.
  (s, rig) => {
    const a = rig.anatomy, hip = a.ankle + a.shin + a.thigh, waist = 1.035, hem = .12, n = 54;
    const tooth = u => (Math.round(u * n) % 3) / 2;
    s.grid(n, steps(16, .915, .935), (u, v, p) => {
      const g = u * TAU, t = v, w = mix(.112, .262, t ** .88), d = mix(.086, .215, t ** .86), r = 1 + .11 * (tooth(u) - .4) * mix(.22, 1, t);
      p.set(power(sin(g), .92) * w * r, mix(waist, hem, v), power(cos(g), .92) * d * r - .008 * t);
    }, { lining: "start", thick: .008, back: DEEP,
      color: (u, v) => v > .915 && v < .935 ? dye(GOLDEN) : tint(RED, 0x7a0d22, tooth(u) === 0 ? .45 : 0, tooth(u) === 0 ? .15 : mix(.7, 1, ease(v, 0, .2))),
      skin: (u, v, p) => {
        // The cloth belongs to the nearer leg; behind it the calf pushes the skirt back so a lifted heel stays inside.
        const d = hip - p.y, top = ease(d, -.05, .2), low = ease(d, a.thigh - .12, a.thigh + .1), side = ease(p.x, mix(-.1, -.2, low), mix(.1, .2, low));
        if (top < 1) return ["hips", 1 - top, "leg1", top * side, "leg0", top * (1 - side)];
        if (low < 1) return ["leg1", (1 - low) * side, "leg0", (1 - low) * (1 - side), "drape1", low * side, "drape0", low * (1 - side)];
        const k = side > .5 ? 1 : 0, own = max(side, 1 - side), calf = .62 * ease(-p.z, -.02, .13);
        return ["drape" + k, own * (1 - calf), "shin" + k, own * calf, "drape" + (1 - k), 1 - own];
      } });
    const body = trunk(a), skin = trunkSkin(a);
    s.grid(36, 8, (u, v, p) => body(u * TAU, .972 + v * .07, (v === 0 || v === 1 ? .004 : .019) + .003 * sin(v * PI * 5), p), { color: (u, v) => tint(RED, DEEP, .5 + .5 * cos(v * TAU * 2.5)), trait: CLOTH, skin });
    bow(s, { matrix: move(0, 1.0, .108, .1), color: RED, back: DEEP, size: 1.25, skin: "hips", tails: .2 });
  },
  // Thin over-robe, open at the front, blushing where the hakama shows through.
  (s, rig) => {
    const a = rig.anatomy, body = trunk(a, true), upper = trunkSkin(a), hip = a.ankle + a.shin + a.thigh, low = a.trunk[1][0];
    const edge = curve([[0, 1.25], [.02, .92], [.05, .66], [.14, .54], [.3, .44], [.5, .5], [1, .78]]);
    const valley = (g, v) => crease(g * 9 + v * 2, 8) * ease(v, .38, .7) + crease((abs(g) - 1.5) * 8 + v * 10, 10) * bump(v, .3, .1);
    s.grid(steps(48, .018, .982), steps(24, .985), (u, v, p) => {
      const e = edge(v)[0], g = mix(e, TAU - e, u), y = mix(1.294, .5, v);
      body(g, max(y, low), mix(.013, .038, ease(v, 0, .16)) + .1 * ease(v, .42, 1) - .008 * valley(g, v), p);
      p.y = y;
      p.x *= 1 + .16 * ease(v, .5, 1);
    }, { closed: false, thick: .005, flip: true, back: 0xcdbfd8, ink: (u, v) => mix(1, ease(v, .04, .22), bump(min(u, 1 - u), 0, .05)),
      color: (u, v) => u < .018 || u > .982 || v > .985 ? dye(0xffffff) : tint(ROBE, PINK, ease(v, .36, .46), 1 - .85 * valley(mix(.5, TAU - .5, u), v)),
      uv: (u, v) => px(516 + u * 492, 8 + v * 492),
      skin: (u, v, p) => {
        const d = hip - p.y;
        if (d < -.12) return upper(u, v, p);
        const w = .75 * ease(d, -.08, .3), side = ease(p.x, -.12, .12);
        return ["hips", 1 - w, "leg1", w * side, "leg0", w * (1 - side)];
      } });
    // Red cord tied across the chest.
    const over = (g, y) => body(g, y, .036);
    for (const i of SIDES) {
      s.strap(t => on(over, i * mix(.58, .05, t), 1.2 - .06 * t - .012 * sin(t * PI), .004), .0042, .004, { rings: 8, color: RED, trait: SILK, skin: "chest" });
      blossom(s, on(over, i * .58, 1.2, .006), .015, RED, "chest", 4);
    }
    bow(s, { matrix: move(0, 1.135, .162, .12), color: RED, back: DEEP, size: .62, skin: "chest", tails: .11, thin: .5 });
  },
  (s, rig) => { for (const k of [0, 1]) longSleeve(s, rig, k, { color: ROBE, back: 0xf6dfe0, cord: RED, tassel: RED, reach: [[-.042, .004, .004], [-.034, .024, .02], [-.012, .046, .037], [.03, .062, .05], [.12, .076, .058], [.195, .1, .058], [.225, .235, .052], [.275, .335, .047], [.47, .39, .042]],
    uv: (q, d) => px(12 + d * 960, 1016 - q * 440) }); },
  (s, rig) => {
    const a = rig.anatomy;
    for (const k of [0, 1]) armTube(s, rig, k, a.upper + a.fore * .45, a.upper + a.fore * .99, v => .003 * (1 - v), { color: FLESH, trait: SKIN, rings: 6, sides: 12 });
    fist(s, rig, 0, { skin: FLESH });
    openHand(s, rig, 1, { skin: FLESH });
    for (const k of [0, 1]) {
      legTube(s, rig, k, a.thigh + a.shin * .5, a.thigh + a.shin * 1.02, v => .004 - .002 * v, { color: 0xf8f4f4, rings: 6, sides: 12 });
      foot(s, rig, k, { color: 0xfaf6f6, lift: .028, bulk: 1.02 });
      sole(s, rig, k, { color: 0x9c6a3c, top: 0xc99a5e, thick: .026, wide: 1.16 });
      const at = instep(rig, k, { lift: .028, bulk: 1.02, r: .001 });
      s.tube([.8, .86, .92, .97].map(q => at(q, -SIDES[k] * .16)), .0016, { matrix: rig.bind["foot" + k], skin: "foot" + k, color: 0x9d90b4, sides: 5, rings: 6, ink: 0 });
      thong(s, rig, k, { lift: .028, bulk: 1.02, r: .0052, color: RED });
    }
  },
  // Shakujo: ringed finial with a blossom, long wooden shaft. Three ofuda float behind her.
  (s, rig) => {
    const m = rig.bind.sword0, skin = "blade0", gold = { matrix: m, skin, color: GOLDEN, trait: GOLD };
    s.tube([[0, 0, -.93], [0, 0, 0], [0, 0, .5]], t => .0125, { matrix: m, skin, color: (u, t) => tint(0x7b4a34, 0x5a3022, .5 + .5 * sin(t * 40)), trait: SILK, sides: 8, rings: 6 });
    const z = at => m.clone().multiply(move(0, 0, at, PI / 2));
    s.lathe([[0, 0], [.016, 0], [.018, .05], [.013, .065], [0, .12]].map(([r, y]) => [r, -y]), { ...gold, matrix: z(-.91), sides: 10 });
    s.lathe([[0, 0], [.02, 0], [.022, .012], [.016, .02], [.016, .075], [.024, .085], [.024, .1], [.014, .112], [0, .118]], { ...gold, matrix: z(.42), sides: 12 });
    const cx = .655, R = .088;
    s.tube(Array.from({ length: 17 }, (_, k) => { const g = k * TAU / 16; return [0, sin(g) * R, cx - cos(g) * R]; }), .0088, { ...gold, sides: 7, rings: 40 });
    s.tube([[0, 0, .53], [0, 0, cx - .03]], .0075, { ...gold, sides: 6, rings: 2 });
    s.tube([[0, 0, cx + .03], [0, 0, cx + R + .02], [0, 0, cx + R + .075]], t => curve([[0, .007], [.45, .009], [.6, .018], [1, .001]])(t)[0], { ...gold, sides: 8, rings: 9 });
    for (const [g, r] of [[.9, .03], [-.9, .03], [2, .026], [-2, .026]]) s.tube([[0, sin(g) * R, cx + cos(g) * R], [0, sin(g) * (R + r), cx + cos(g) * (R + r)]], t => mix(.009, .001, t), { ...gold, sides: 6, rings: 3 });
    for (const e of SIDES) blossom(s, { p: new T.Vector3(e * .004, 0, cx).applyMatrix4(m), n: new T.Vector3(e, 0, 0).transformDirection(m) }, .05, GOLDEN, skin);
    for (const i of SIDES) for (const q of [0, 1, 2]) {
      const c = [i * .006 * (q + 1), i * (.036 + q * .02), .545 + q * .012];
      s.tube(Array.from({ length: 13 }, (_, k) => { const g = k * TAU / 12; return [c[0] + sin(g) * .006, c[1] + sin(g) * .02, c[2] - .028 + cos(g) * .034]; }), .0036, { ...gold, sides: 5, rings: 14, ink: .6 });
    }
    for (let k = 0; k < 3; k++) {
      // Printed on both faces: the battle camera mostly sees the backs.
      for (const i of SIDES) s.grid(3, 6, (u, v, p) => p.set((u - .5) * .1, (.5 - v) * .2, .012 * i * sin(v * 3) + .002), { closed: false, flip: true,
        matrix: rig.bind["charm" + k].clone().multiply(move(0, 0, 0, 0, i > 0 ? 0 : PI)), skin: "charm" + k, thick: .001, color: 0xfff6e2, back: 0xf3dcc0, trait: [0, 0, .22, 0],
        uv: (u, v) => px(518 + u * 100, 518 + v * 200) });
    }
  },
];

export function paint(c) {
  eye(c, { x: 92, y: -262, w: 52, h: 38, tilt: .06, iris: ["#5b1440", "#b53a7c", "#f07fae", "#ffc4d6"], ring: "#3a0f2c", lash: "#1d1526", lashWidth: 12, glow: "#ffd9e688",
    brow: { color: "#2b2236", points: [46, -338, 78, -356, 118, -356, 150, -334, 120, -350, 80, -350, 47, -333, 45, -334, 45, -336, 46, -338] } });
  blush(c, 112, -196, 52, "#ff7f8c");
  c.save(); c.translate(256, 500);
  line(c, "#b8434f", 4.4, [-23, -122, -12, -113, 12, -113, 23, -122]);
  fill(c, "#e8868c88", [-11, -107, -4, -103, 4, -103, 11, -107, 6, -100, -6, -100, -11, -107]);
  line(c, "#d98c80", 3, [3, -190, 6, -186, 5, -184, 0, -183]);
  c.restore();
  // Blossoms scattered over the robe (right half) and the sleeves (lower left).
  const soft = "#f6a9ba", deep = "#ee8aa2";
  for (const [x, y, r, t] of [[600, 120, 24, .2], [880, 90, 26, 1], [760, 70, 18, .5], [690, 200, 20, 1.4], [950, 190, 20, .1], [830, 190, 15, .9], [570, 230, 16, .7],
    [600, 330, 36, .4], [720, 370, 42, 1.2], [850, 330, 34, .2], [950, 390, 38, .9], [660, 440, 30, .1], [790, 450, 36, .6], [905, 465, 26, 1.1], [560, 420, 28, .8]]) sakura(c, x, y, r, t, y > 280 ? "#fff3f3" : soft, y > 280 ? "#ee8aa2" : deep);
  for (const [x, y, r, t] of [[90, 760, 26, .2], [180, 700, 20, .8], [230, 800, 32, 1.3], [330, 740, 24, .4], [380, 850, 34, .9], [290, 900, 24, .1], [420, 960, 28, .5], [160, 860, 18, 1], [350, 980, 22, 1.4], [452, 760, 20, .7]]) sakura(c, x, y, r, t, soft, deep);
  // Ofuda.
  c.save(); c.translate(518, 518);
  c.fillStyle = "#fff6e2"; c.fillRect(0, 0, 100, 200);
  c.strokeStyle = "#c4283a"; c.lineWidth = 5; c.strokeRect(8, 8, 84, 184);
  sakura(c, 50, 40, 21, 0, "#c4283a", "#fff6e2");
  c.fillStyle = "#c4283a"; c.font = "bold 50px 'Yuji Syuku', serif"; c.textAlign = "center"; c.fillText("祓", 50, 116); c.fillText("符", 50, 172);
  c.restore();
}
