// Byakko: fox-masked swordsman. Rows are read from docs/avatar-design/tpose-turnaround-kitsune-v6.png.
import { Vector3 } from "three";
import { CLOTH, HAIR, METAL, PI, SKIN, abs, bone, clamp, cos, curve, ease, max, min, mix, power, sin } from "../form.js";
import { both, calm, hand, hoop, rimmed, visage } from "../parts.js";

const WHITE = 0xf7f2ec, RED = 0xb01c24, LINING = 0x8d141b, SKINTONE = 0xf6c3ad, GOLD = 0xe9b44c, TWIST = n => ({ solid: 0xf7bf48, twist: n });
// The arm lies this far behind the rows below, on the line of the shoulder joint.
const BACK = .011;
const LOCK = { mirror: true, loose: true, inset: .004, sharp: 7, front: 1, side: 3, top: 0, skip: ["skin", "red"], near: 5, soft: 3, melt: .3, strand: [0xa9a5b4, 0xd8d5de, 0xf6f5f9] };

function head(f, w) {
  const skin = bone("head");
  f.ring("neck", [[1.30, 0, .062, .06, -.055], [1.36, 0, .05, .05, -.05], [1.42, 0, .048, .045, -.05], [1.46, 0, .05, .04, -.05]], { cap: false, sides: 14, rings: 4, kind: SKIN, paint: { solid: 0xe9b7a2 }, skin: w.column });
  // Scalp, nape and jaw behind the mask.
  f.ring("skull", [[1.425, 0, .05, .06, -.045], [1.445, 0, .072, .06, -.062], [1.47, 0, .09, .055, -.088], [1.5, 0, .1035, .05, -.112], [1.54, 0, .1105, .05, -.13], [1.58, 0, .111, .042, -.1375], [1.62, 0, .103, .036, -.136],
    [1.65, 0, .084, .036, -.127], [1.672, 0, .06, .036, -.108], [1.684, 0, .04, .035, -.08], [1.691, 0, .016, .01, -.035]], { sides: 36, rings: 26, kind: HAIR, skin, density: 1.3, paint: { mirror: true, top: .25, only: ["silver", "skin"] } });
  // Fox mask: outline from the front, profile from the side; the muzzle is narrower than the brow.
  const outline = curve([[1.399, .004], [1.404, .03], [1.415, .049], [1.43, .066], [1.45, .082], [1.475, .0955], [1.5, .103], [1.55, .1075], [1.59, .1], [1.615, .087], [1.632, .069], [1.644, .046], [1.651, .012]]);
  const brow = curve([[1.399, .092], [1.415, .106], [1.43, .113], [1.45, .119], [1.475, .127], [1.5, .1345], [1.53, .1375], [1.57, .131], [1.6, .119], [1.625, .101], [1.651, .068]]);
  const snout = curve([[1.399, .0], [1.408, .006], [1.42, .016], [1.435, .031], [1.452, .042], [1.463, .0405], [1.474, .029], [1.485, .015], [1.5, .004], [1.52, 0], [1.651, 0]]);
  const rim = curve([[1.399, .078], [1.42, .056], [1.45, .046], [1.5, .04], [1.56, .038], [1.61, .044], [1.651, .058]]);
  // The face is a wedge below the brow and round above it: that is where front and side views agree on the eyes.
  visage(f, "mask", { outline, brow, snout, rim, from: 1.3995, to: 1.6505, wedge: (t, y) => mix(.84, .5, ease(y, 1.53, 1.6)) * t ** .9 },
    { thick: .005, skin, density: 1.7, soften: calm([1.52, .02], .45), paint: { front: 1, side: 0, sharp: 4, mirror: true, top: 0, clear: .003, zone: [[0, 1.437, ["grey"]], [1.6195, 9, ["grey"]]], floor: { side: 1.43 }, strokes: [-1, 1].map(i => [0xf3efeb, [.004, .0125, .014, .014, .017, .013], [1.445, 1.48, 1.52, 1.56, 1.6, 1.625].map(y => [i * outline(y)[0], y, rim(y)[0] + .004])]) }, inner: { solid: 0xe9e2dc } });
  f.ball("nose", [0, 1.4605, .1605], [.0128, .0088, .0085], { sides: 12, rows: 6, kind: METAL, skin, density: 2, paint: { front: 4, mirror: true, only: ["black"], fill: 0x2a2626 } });
  both((i, k) => {
    // Ear: inner and outer rim from the two views, a red hollow between them and a round back.
    const ear = curve([[1.56, .062, .099, .054, .04, .03], [1.6, .033, .1065, .084, .046, .016], [1.65, .0325, .1075, .088, .0515, .024], [1.68, .0295, .1062, .0888, .057, .031], [1.7, .0352, .1042, .0895, .0615, .036], [1.73, .0468, .0998, .092, .071, .053], [1.765, .0645, .0925, .095, .082, .072], [1.785, .0772, .0865, .095, .09, .0855], [1.7955, .0815, .0828, .0937, .0927, .0925]]);
    f.grid("ear" + k, 28, 17, (u, v, p) => {
      const y = mix(1.56, 1.7955, v), g = (u * 2 - 1) * PI, c = cos(g), t = .5 + .5 * power(sin(g), .9), [inner, outer, front, side, back] = ear(y);
      p.set(i * mix(inner, outer, t), y, c > 0 ? mix(front, side, t ** 1.5) - .3 * (front - side + .01) * (4 * t * (1 - t)) ** 2 : mix(front, side, t) + c * (mix(front, side, .6) - back));
    }, { skin, density: 1.3, paint: { mirror: true, front: 9, side: 0, top: 0, sharp: 4, outer: true, seed: WHITE } });
    f.ball("lobe" + k, [i * .1075, 1.503, -.027], [.0115, .036, .019], { sides: 12, rows: 8, kind: SKIN, skin, paint: { mirror: true, side: 2 } });
    // Locks in front of the ear.
    const hair = { kind: HAIR, skin, up: [i, 0, 0], paint: { mirror: true, only: ["ash"] } };
    f.lock("sideA" + k, [[i * .088, 1.65, .008], [i * .1, 1.6, .003], [i * .1085, 1.54, .006], [i * .108, 1.475, .02], [i * .102, 1.43, .045], [i * .086, 1.394, .068]], .021, .009, { ...hair, up: [i * .92, 0, .38], root: .45, belly: .5, paint: LOCK });
    f.lock("sideC" + k, [[i * .1, 1.6, -.003], [i * .1085, 1.53, -.004], [i * .111, 1.47, .001], [i * .1075, 1.418, .008]], .0165, .0085, { ...hair, root: .6, belly: .5, paint: LOCK });
    f.lock("sideD" + k, [[i * .102, 1.57, .01], [i * .1025, 1.5, .012], [i * .0915, 1.445, .018], [i * .0855, 1.4, .032]], .0225, .011, { ...hair, up: [i * .7, 0, .7], root: .7, belly: .6, paint: LOCK });
    f.lock("sideB" + k, [[i * .105, 1.56, .004], [i * .1135, 1.522, .002], [i * .127, 1.4985, .004], [i * .147, 1.484, .008]], .0095, .007, { ...hair, root: .5, paint: LOCK });
    // String of the mask.
    f.tube("string" + k, [[i * .106, 1.5565, -.004], [i * .1115, 1.562, -.035], [i * .1105, 1.571, -.068], [i * .0985, 1.584, -.097], [i * .076, 1.602, -.1235], [i * .048, 1.621, -.134]], .0029, { sides: 6, rings: 20, kind: METAL, skin, paint: TWIST(30) });
  });
  tail(f);
}

// Ponytail: a combed body between the outline of the side view and the width of the back view, plus the flicks that break it.
function tail(f) {
  const swing = p => { const e = ease(1.62 - p.y, 0, .22); return ["hair", 1 - e, "hair1", e + 1e-4]; };
  const o = { kind: HAIR, skin: swing, paint: { front: 0, mirror: true, loose: true, top: .25, floor: { top: 1.6 }, only: ["ash"], skip: ["red", "skin"], near: 5 } };
  f.ring("mane", [[1.272, 0, .002, -.2035, -.2085], [1.293, 0, .0105, -.192, -.224], [1.31, 0, .019, -.185, -.241], [1.35, 0, .031, -.177, -.258], [1.4, 0, .0445, -.171, -.265], [1.46, 0, .0555, -.166, -.27], [1.53, 0, .0585, -.157, -.272], [1.59, 0, .0585, -.146, -.27], [1.63, 0, .054, -.134, -.26],
    [1.66, 0, .046, -.122, -.236], [1.68, 0, .032, -.122, -.212], [1.692, 0, .012, -.135, -.185]], { ...o, sides: 40, rings: 36, shape: (g, p, u) => {
    const comb = .0032 * (cos(g * 9 + p.y * 14) + .6 * cos(g * 15 - p.y * 9)) * ease(p.y, 1.27, 1.36);
    p.x += sin(g) * comb; p.z += cos(g) * comb;
  } });
  [[[[0, 1.655, -.125], [0, 1.686, -.15], [0, 1.692, -.188], [0, 1.684, -.222]], .03, .01],
    [[[0, 1.655, -.15], [0, 1.672, -.19], [0, 1.65, -.236], [0, 1.592, -.299]], .03, .014],
    [[[.012, 1.65, -.2], [.012, 1.59, -.262], [.008, 1.51, -.278], [.004, 1.444, -.304]], .034, .015],
    [[[.018, 1.5, -.235], [.02, 1.42, -.255], [.016, 1.36, -.258], [.012, 1.308, -.252]], .026, .013],
    [[[-.022, 1.48, -.2], [-.026, 1.41, -.2], [-.02, 1.36, -.19], [-.014, 1.32, -.18]], .024, .014]].forEach(([line, wide, thick], n) => f.lock("flick" + n, line, wide, thick, { ...o, up: [0, .4, -1] }));
  both((i, k) => {
    f.lock("edge" + k, [[i * .036, 1.6, -.17], [i * .05, 1.52, -.185], [i * .052, 1.45, -.19], [i * .0555, 1.374, -.194]], .0145, .011, { ...o, up: [i, 0, 0] });
    f.lock("drop" + k, [[i * .03, 1.5, -.23], [i * .035, 1.42, -.232], [i * .033, 1.36, -.225], [i * .0275, 1.306, -.215]], .0135, .011, { ...o, up: [0, 0, -1] });
  });
  // Gold cord: the wrap, two loops and two tassels.
  const cord = { kind: METAL, skin: bone("hair"), paint: TWIST(16) };
  const slant = y => -.1275 - (1.639 - y) * .56;
  [0, 1].forEach(n => hoop(f, "tie" + n, a => [sin(a) * (.039 + .001 * n), 1.638 + n * .0042 + .0255 * cos(a), -.1205 - n * .0075 + cos(a) * .0143], .0042, { ...cord, points: 12, sides: 7, up: [0, 0, 1] }));
  both((i, k) => {
    f.tube("loop" + k, [[.044, 1.638], [.066, 1.646], [.086, 1.622], [.0865, 1.602], [.074, 1.5925], [.06, 1.606], [.045, 1.626]].map(([x, y]) => [i * x, y, slant(y)]), .0041, { ...cord, rings: 24, sides: 7 });
    f.tube("droop" + k, [[i * .046, 1.624, -.137], [i * .063, 1.6, -.149], [i * .068, 1.562, -.16], [i * .069, 1.537, -.154], [i * .068, 1.556, -.145], [i * .062, 1.598, -.141], [i * .046, 1.622, -.136]], .0039, { ...cord, rings: 22, sides: 6 });
    // The two ends hang one behind the other, as the side view shows.
    const z = k ? -.1375 : -.15;
    f.tube("cordend" + k, [[i * .046, 1.624, -.136], [i * .066, 1.575, z], [i * .071, 1.492, z]], .0044, { ...cord, rings: 10, sides: 6 });
    f.ball("tieknot" + k, [i * .046, 1.6235, -.1365], [.0068, .0072, .0072], { ...cord, sides: 10, rows: 7 });
    f.ring("tuft" + k, [[1.4405, .0058, .0056], [1.445, .0078, .0072], [1.47, .0076, .007], [1.483, .0056, .0052], [1.488, .0072, .0066], [1.497, .0056, .005]].map(([y, w, d]) => [y, i * .0722, w, z + d, z - d]), { ...cord, sides: 10, rings: 8, paint: { solid: 0xf6bd48, gloss: .35 } });
  });
}

function robe(f, w) {
  f.ring("coat", [[1.0, 0, .134, .128, -.068], [1.045, 0, .134, .13, -.069], [1.075, -.001, .1355, .137, -.071], [1.1, -.002, .143, .149, -.077], [1.14, -.002, .1455, .142, -.082], [1.18, 0, .149, .1365, -.0855], [1.23, 0, .151, .128, -.088], [1.28, 0, .152, .114, -.0885],
    [1.32, 0, .15, .1, -.086, 2.2], [1.35, 0, .137, .086, -.08, 2.2], [1.372, 0, .108, .072, -.073], [1.39, 0, .075, .06, -.064]], { sides: 44, rings: 26, cap: false, skin: w.trunk, paint: { top: 0, base: [0x37355f, 0xf7f2ec], split: .098 } });
  // Sash and its knot.
  f.ring("sash", [[1.003, 0, .1365, .1315, -.071, 2.2], [1.006, 0, .1395, .1345, -.074, 2.2], [1.04, 0, .1385, .1335, -.0735, 2.2], [1.071, 0, .1385, .1335, -.0735, 2.2], [1.0755, 0, .1345, .13, -.07, 2.2]], { sides: 40, rings: [0, .02, .06, .28, .3, .32, .6, .62, .64, .93, .98, 1], cap: false, skin: bone("hips"), paint: { mirror: true } });
  const gold = { kind: CLOTH, skin: bone("hips"), paint: { mirror: true, only: ["gold"], fill: GOLD } };
  f.ball("knot", [0, 1.03, .1485], [.0195, .0255, .0185], { ...gold, sides: 14 });
  both((i, k) => {
    f.tube("bow" + k, [[i * .008, 1.034, .15], [i * .036, 1.0435, .154], [i * .062, 1.032, .152], [i * .0685, 1.012, .148], [i * .056, .997, .147], [i * .034, 1.004, .15], [i * .008, 1.022, .15]], .0118, { ...gold, rings: 26 });
    f.tube("cord" + k, [[i * .014, 1.018, .1475], [i * .033, .98, .1425], [i * .043, .94, .145]], .0098, { ...gold, rings: 8 });
    f.ring("tassel" + k, [[.826, i * .045, .013, .162, .136], [.8295, i * .045, .0185, .168, .13], [.842, i * .045, .022, .1715, .1265], [.865, i * .0445, .0238, .173, .126], [.89, i * .044, .022, .1705, .128], [.913, i * .043, .0145, .163, .135], [.9225, i * .043, .0165, .165, .133], [.94, i * .043, .0165, .165, .133], [.945, i * .043, .012, .161, .137]], { ...gold, sides: 16, rings: 17 });
  });
  scarf(f, w);
}

function scarf(f, w) {
  const o = { skin: p => { const t = ease(p.y, 1.36, 1.44); return ["chest", 1 - t * .6, "neck", t * .6 + 1e-4]; }, sides: 16, rings: 48, paint: { mirror: true, inset: .006, only: ["red"], base: [0xb9232a, 0xb9232a] }, up: [0, 1, 0], fixed: true };
  hoop(f, "scarfLow", a => { const c = cos(a), d = .5 + .5 * c; return [sin(a) * .1105, 1.383 - .0485 * d ** 1.35 - .03 * (1 - d) ** 1.6, .001 + c * (c > 0 ? .083 : .087)]; }, t => [.0295 + .003 * cos(t * 2 * PI), .0275], { ...o, points: 24 });
  hoop(f, "scarfTop", a => { const c = cos(a), d = .5 + .5 * c; return [sin(a) * .0865, 1.4085 - .033 * d ** 2.4 - .001 * (1 - d), -.004 + c * (c > 0 ? .086 : .08)]; }, t => [.0265, .0255], { ...o, points: 24 });
  const slope = curve([[.84, .24], [1.1, .34], [1.22, .34], [1.35, .24]]);
  both((i, k) => f.slab("scarfEnd" + k, [[.842, i * .098, i * .206, -.1745], [.95, i * .0945, i * .1855, -.154], [1.1, i * .087, i * .162, -.1205], [1.22, i * .078, i * .1395, -.1065], [1.345, i * .066, i * .112, -.1]].map(([y, l, r, z]) => [y, min(l, r), max(l, r), z]), .012,
    { rings: 24, bend: (p, t) => { const m = mix(.152, .09, clamp((p.y - .84) / .5)); p.z -= (abs(p.x) - m) * slope(p.y)[0] - .003 * sin((abs(p.x) - m) * 90) * ease(t, 1, .5); p.y += (abs(p.x) - .15) * .2 * ease(t, .25, 0); },
      skin: p => { const s = clamp((1.34 - p.y) / .084, 0, 5.999), n = Math.floor(s); return n < 5 ? [`tail${k}${n}`, 1 - (s - n), `tail${k}${n + 1}`, s - n + 1e-4] : [`tail${k}5`, 1]; }, paint: { sheet: "back", inset: .013, only: ["red"], base: [RED, RED] } }));
}

function sleeves(f, w) {
  // Right: short and navy.
  f.limb("short", -1, [[.1, 1.375, 1.13, .078, -.07], [.148, 1.373, 1.17, .085, -.074], [.16, 1.372, 1.2, .085, -.0735], [.182, 1.371, 1.2185, .085, -.073], [.21, 1.369, 1.2245, .084, -.072], [.25, 1.365, 1.2235, .08, -.069], [.3, 1.362, 1.2215, .079, -.068], [.31, 1.366, 1.219, .083, -.072], [.322, 1.366, 1.219, .083, -.072]],
    { sides: 28, rings: [0, .1, .2, .27, .34, .42, .56, .7, .82, .9, .94, .97, 1], lining: true, thick: .007, skin: w.arm, paint: { top: 0, only: ["navy", "gold"] }, shape: (g, p, u, t) => { p.x -= .0066 * cos(g) * ease(t, .6, 1); }, inner: { solid: 0x232036 } });
  // Left: long and white, a deep bag under the forearm.
  const top = curve([[.1, 1.375], [.18, 1.37], [.25, 1.3645], [.4, 1.358], [.55, 1.356], [.64, 1.354]]), low = curve([[.1, 1.15], [.14, 1.176], [.155, 1.189], [.17, 1.1975], [.2, 1.203], [.25, 1.195], [.31, 1.178], [.32, 1.165], [.336, 1.122], [.355, 1.06], [.385, .991], [.43, .957], [.5, .921], [.56, .8995], [.62, .8895], [.64, .8895]]);
  const bag = p => {
    const list = w.arm(p), hang = .92 * ease(1.262 - p.y, 0, .13) * ease(p.x, .3, .4);
    return hang < .01 ? list : ["sleeve1", hang, ...list.slice(0, 6).map((q, n) => n % 2 ? q * (1 - hang) : q)];
  };
  // The mouth is open only around the wrist; below it the edge is sewn shut.
  const mouth = (g, x, p, inset = 0) => { const s = sin(g), c = cos(g), d = max(0, -c); return p.set(x, 1.296 + c * (c > 0 ? .0475 - inset : .131 - 1.8 * inset), .001 + s * (.0525 - inset) * (1 - .5 * d ** 1.5)); };
  f.grid("long", 40, 20, (u, v, p) => {
    const n = Math.round(v * 20), g = (u * 2 - 1) * PI;
    if (n > 19) return mouth(g, .6345, p);
    const x = mix(.1, .634, [0, .07, .14, .21, .28, .34, .39, .43, .46, .49, .53, .58, .64, .71, .78, .85, .91, .96, .99, 1][n]), [t] = top(x), [b] = low(x), s = sin(g), c = cos(g), r = mix(.076, .068, ease(x, .15, .5)), mid = t - .064;
    // Upper half: an arch over the arm; lower half: tapering to the seam.
    const flare = .0025 * ease(x, .585, .634), y = (c > 0 ? mid + c * .064 : mid + c * (mid - b)) + c * flare, d = c > 0 ? 0 : -c;
    const half = c > 0 ? r * abs(s) : r * mix(abs(s), min(1, abs(s) * 1.6) * (1 - .55 * d ** 1.5), ease(t - b, .2, .34));
    p.set(x, y, mix(-.0115, .001, ease(x, .3, .6)) + Math.sign(s) * half + s * flare + .0045 * sin(x * 34 + y * 11) * ease(t - y, .12, .25) * ease(x, .3, .4) * ease(.63 - x, 0, .06));
  }, { paint: { side: 0, top: 0, inset: .005, base: [0xfaf4ed, 0xfaf4ed], band: [[.6145, .6338, 0xe6b44f]], hole: { front: [.538, .606, 1.3245, 1.3805], back: [.543, .611, 1.3245, 1.3805] },
    // A blossom and a twig cross the ridge, where neither the front nor the back sheet can see them.
    stamps: { gold: true, from: ["front", .4625, 1.0665, .0405], at: [[.573, 1.3565, 0, 0, 1, 0, .035, .5]] },
    strokes: [[0xcdbfb6, [.001], [[.6345, 1.072, .001], [.6345, .98, .001], [.6345, .889, .001]]], ...[1, -1].map(d => [0xe1b055, [.0021, .0027], [.52, .68, .84, 1, 1.18].map(a => [(d > 0 ? .5705 : .5765) - .021 * (a - .5) ** 1.4, 1.2915 + cos(a) * .0645, .001 + d * sin(a) * .0675])]), [0xe1b055, [.0024, .0021, .0024], [-.72, -.48, -.24, 0, .24, .48, .72].map(a => [.4625 + .0035 * a, 1.2935 + cos(a) * .0645, .002 - sin(a) * .067])]] }, skin: bag });
  f.tube("cuff", Array.from({ length: 36 }, (_, j) => mouth(j / 36 * 2 * PI, .6325, new Vector3(), -.001)), [.0042, .0075], { loop: true, sides: 6, rings: 72, up: [1, 0, 0], kind: METAL, paint: { solid: GOLD, gloss: .4 }, skin: bag });
  // The red edge of the lining stands out at the wrist and narrows down the seam.
  const lip = g => .6345 + mix(.0155, .009, clamp(-cos(g)));
  f.grid("lip", 28, 2, (u, v, p) => { const g = (u * 2 - 1) * PI; mouth(g, mix(.632, lip(g), v), p, .001 + .004 * v); }, { paint: { solid: 0xb5212b }, skin: bag });
  f.grid("longIn", 28, 6, (u, v, p) => { const g = (u * 2 - 1) * PI; mouth(g, mix(lip(g), .592, min(1, v * 1.2)), p, .005 + .009 * v); if (v === 1) p.set(.592, 1.287, .001); }, { flip: true, paint: { sheet: "side", only: ["red"], fill: 0x7d1219 }, skin: bag });
  f.grid("seam", 2, 6, (u, v, p) => p.set(.633 + u * (.001 + mix(.002, .009, v)), mix(.889, 1.169, v), .001), { closed: false, thick: .0014, paint: { solid: 0xc07f2c }, skin: bag });
  both((i, k) => {
    f.limb("arm" + k, i, k ? [[.3, 1.344, 1.281, .056, -.034], [.42, 1.344, 1.28, .055, -.034], [.5, 1.342, 1.28, .053, -.031], [.57, 1.344, 1.265, .057, -.033], [.622, 1.344, 1.2625, .058, -.034], [.6335, 1.341, 1.274, .053, -.028], [.637, 1.34, 1.2835, .047, -.019]]
      : [[.28, 1.35, 1.28, .062, -.038], [.33, 1.35, 1.279, .061, -.037], [.4, 1.351, 1.2805, .061, -.0375], [.42, 1.354, 1.2785, .062, -.039], [.435, 1.3665, 1.2775, .0645, -.044], [.47, 1.3675, 1.2785, .0645, -.044], [.52, 1.364, 1.283, .062, -.036], [.57, 1.357, 1.2905, .056, -.027], [.605, 1.35, 1.296, .05, -.021], [.637, 1.344, 1.2985, .047, -.019]],
    { sides: 20, rings: 22, skin: w.arm, paint: { top: k ? 1.2 : 0, only: k ? ["black"] : ["black", "gold"], hole: k ? {} : { front: [.29, .375, 1.2, 1.44], back: [.29, .375, 1.2, 1.44] }, fill: 0x37322f }, shape: (g, p) => { p.z -= BACK * ease(abs(p.x), .2, .32); } });
    if (!k) {
      [.612, .6245].forEach((x, n) => hoop(f, "wrap" + n, a => [-x, 1.3225 + cos(a) * .026, .0145 - BACK + sin(a) * .0365], .0068, { points: 10, rings: 20, sides: 8, up: [1, 0, 0], skin: w.arm, paint: { solid: 0xc2272d } }));
      [.473, .4835].forEach((x, n) => hoop(f, "strap" + n, a => [-x, 1.3215 + cos(a) * (cos(a) > 0 ? .03 : .0405), .0125 - BACK + sin(a) * (.0505 - .012 * ease(cos(a), 0, .35))], .0058, { points: 14, rings: 28, sides: 6, up: [1, 0, 0], skin: w.arm, paint: { solid: 0xb9232a } }));
    }
    hand(f, w, i, k, { y: 1.3225, z: -BACK, size: 1.12, tall: 1.72, wide: 1.4, spread: 0, relax: k ? .013 : 0, fingers: [[.031, .8], [.0102, .812], [-.0098, .803], [-.0278, .786]], paint: { solid: 0xffd9c6, shade: .35, nail: 0xfbd2c1 }, cover: { top: 1.2, thumb: 0x37322f, edge: .7155, only: ["black"], fill: 0x37322f, hole: { front: [.6, .652, 1.2, 1.44], back: [.6, .652, 1.2, 1.44] } }, root: .7,
      palm: (k ? [[.63, 1.34, 1.283, .0495, -.0215], [.655, 1.34, 1.2825, .05, -.024], [.675, 1.3395, 1.2835, .052, -.0275], [.693, 1.341, 1.288, .0515, -.036], [.706, 1.346, 1.294, .052, -.045, 3], [.717, 1.347, 1.296, .052, -.047, 4.2]]
        : [[.63, 1.348, 1.296, .0495, -.0215], [.655, 1.3425, 1.2985, .05, -.024], [.675, 1.341, 1.298, .052, -.0275], [.693, 1.3395, 1.301, .0515, -.028], [.707, 1.3375, 1.3055, .0505, -.0265], [.715, 1.334, 1.309, .048, -.024]]).map(([x, t, b, front, back, n = 2]) => [x, t, b, front - BACK, back - BACK, n]),
      thumb: [[.655, 1.31, .035], [.675, 1.3015, .051], [.697, 1.2975, .0595], [.716, 1.297, .0625], [.735, 1.298, .0615]].map(([x, y, z]) => [x, y, z - BACK]) });
  });
}

function hakama(f, w) {
  const a = f.rig.anatomy;
  // One outline for both legs; below the fork each leg closes along the slit. The last column squares the section: box-like at the waist, diamond at the hem.
  const side = curve([[.3, .285, .149, .17, 1.86], [.385, .281, .152, .1645, 1.86], [.44, .269, .1495, .156, 1.86], [.52, .251, .1475, .146, 1.86], [.6, .2335, .145, .136, 1.86], [.68, .2155, .1425, .125, 1.87], [.76, .199, .1405, .1145, 1.9], [.84, .183, .137, .104, 1.95], [.92, .163, .133, .0925, 2.1], [.97, .1445, .13, .0845, 2.1], [1.01, .133, .1275, .07, 2.1]]);
  const around = (g, y, p, extra = 0) => {
    const [wide, front, back, n] = side(y), flat = mix(.12, .03, ease(y, .8, .94)), c = cos(g), m = c > 0 ? n : max(n, 1.7) + .8 * ease(y, .82, .92), s = power(sin(g), 2 / m), d = power(c, 2 / m), x = s * (wide + extra);
    // The front panel stays flat to a third of the width before it turns; the back is a plain curve.
    const z = c > 0 ? (front + extra) * mix(d, (1 - (max(0, abs(s) - flat) / (1 - flat)) ** n) ** (1 / n), ease(2.3 - n, 0, .3)) : d * (back + extra);
    return p.set(x, y, z);
  };
  const drape = p => {
    const k = p.x > 0 ? 1 : 0, down = ease(.93 - p.y, 0, .3), low = ease(.62 - p.y, 0, .22), side = ease(abs(p.x), 0, .06) * .5 + .5;
    return ["hips", 1 - down * .94, "leg" + k, down * .94 * (1 - low) * side, "drape" + k, down * .94 * low * side, "leg" + (1 - k), down * .94 * (1 - side) + 1e-5];
  };
  const fork = [[0x211e33, [.0007, .0022, .0026], [[0, .88], [0, .79], [0, .74]]]];
  f.grid("yoke", 48, 8, (u, v, p) => around((u * 2 - 1) * PI, mix(.74, 1.01, v), p), { skin: drape, paint: { mirror: true, even: true, side: 256, sharp: 16, top: 0, skip: ["gold", "red"], near: 13, strokes: fork } });
  // Hem: lowest at the front, sweeping up over the side.
  const line = curve([[0, .317], [.16, .318], [.354, .324], [.467, .331], [.587, .3425], [.79, .3565], [1.11, .3765], [PI / 2, .387], [2.305, .368], [2.47, .36], [2.733, .346], [2.916, .337], [PI, .326]]), hem = g => line(g)[0];
  const ahead = curve([[.3, 1.006], [.35, .978], [.454, .935], [.64, .892], [.885, .855], [1.176, .8215], [PI / 2, .788]]), behind = curve([[PI / 2, .788], [1.98, .822], [2.25, .866], [2.43, .905], [2.56, .945], [2.65, .976], [2.71, 1.006]]), border = g => (g < PI / 2 ? ahead : behind)(g)[0];
  both((i, k) => {
    const wrap = { closed: true, skin: drape, thick: .006, paint: { mirror: true, even: true, side: 256, sharp: 16, top: 0, skip: ["gold", "red"], near: 11, waves: [.147, .5615, .071, 4], strokes: fork }, inner: { solid: LINING, fold: .5 } };
    // Each leg is a shell from the front slit round to the back one; the slit widens toward the hem and shows its red lining.
    const edge = y => { const d = max(0, .757 - y); return .0003 + .0945 * d - .02 * d * d; };
    f.grid("skirt" + k, 27, 16, (u, v, p) => {
      const g = u * PI, y = mix(hem(g), .752, v);
      around(g, y, p);
      // Box pleats beside the slit.
      p.z += Math.sign(p.z) * .006 * (abs(((abs(p.x) / .042) % 1) - .5) - .5) * ease(.98 - y, 0, .3) * ease(.17 - abs(p.x), 0, .02);
      p.x = i * max(edge(y), p.x);
    }, { ...wrap, closed: false, flip: i < 0 });
    f.grid("slit" + k, 8, 8, (u, v, p) => {
      const z = mix(-.17, .149, u), y = mix(.316 + .008 * max(0, (-.07 - z) / .1) ** 1.5, .756, v), gap = .0045 * ease(y, .7, .4), front = around(0, y, p).z - .0045, back = around(PI, y, p).z + .0045;
      p.set(i * mix(gap, edge(y), abs(2 * u - 1) ** 1.6), y, mix(back, front, u));
    }, { closed: false, flip: i < 0, thick: .002, skin: drape, paint: { front: 9, back: 9, side: 0, top: 0, sharp: 1, loose: true, only: ["red"], fill: 0x8d141b } });
    // Red under-layer, a finger longer than the outer hem except at the side point.
    f.grid("under" + k, 36, 8, (u, v, p) => { const g = mix(.1, 3.04, u); around(g, mix(hem(g) + .005 - .019 * ease(sin(g), .42, .6) * ease(abs(cos(g)), 0, .6), .47, v), p, mix(-.007, -.024, v)); p.x *= i; }, { closed: false, flip: i < 0, thick: .003, skin: drape, paint: { solid: 0x94151c } });
    // Gold-edged over-panel: hangs from the sash to a point at the side.
    f.grid("panel" + k, 48, 9, (u, v, p) => {
      const g = mix(.3, 2.71, u);
      around(g, mix(border(g), 1.006, v), p, .0045);
      p.x *= i;
    }, { closed: false, flip: i < 0, thick: .003, skin: drape, paint: { mirror: true, only: ["navy"], base: [0x3a3862, 0x3a3862] }, inner: { solid: 0x2a2744 } });
    f.grid("trim" + k, 56, 6, (u, v, p) => {
      const g = mix(.3, 2.71, u), q = g + (g < PI / 2 ? -.02 : .02), low = border(g);
      const steep = (low - border(q)) / around(g, low, p, .008).distanceTo(around(q, border(q), new Vector3(), .008).setY(p.y));
      around(g, min(1.006, low - .002 + v * .029 * Math.hypot(1, steep)), p, mix(.0035, .0095, ease(v, 0, .35)) + .002 * sin(v * PI));
      p.x *= i;
    }, { closed: false, flip: i < 0, thick: rimmed(.01), kind: METAL, skin: drape, paint: { solid: 0xf3c059, gloss: .3 }, inner: { solid: GOLD } });
  });
}

function legs(f, w) {
  both((i, k) => {
    // Slim where the cloth hides the knee: a deep lunge folds the skirt close over it.
    f.ring("shorts" + k, [[.3165, i * .09, .049, .038, -.084], [.3205, i * .0915, .0565, .047, -.092], [.345, i * .092, .0605, .057, -.096], [.42, i * .092, .058, .036, -.09], [.5, i * .09, .044, .008, -.07], [.6, i * .088, .05, .02, -.07]], { sides: 20, rings: 12, cap: false, skin: w.leg, paint: { solid: 0x2c2829 } });
    f.ring("shin" + k, [[.12, i * .0755, .034, .0215, -.058], [.15, i * .0775, .0335, .0185, -.0545], [.2, i * .0815, .0375, .0205, -.0605], [.25, i * .0835, .0445, .0285, -.067], [.3, i * .0855, .049, .0345, -.0725], [.33, i * .083, .056, .045, -.08], [.4, i * .083, .056, .036, -.08], [.52, i * .083, .036, .004, -.06]], { sides: 18, rings: 18, cap: false, skin: w.leg, paint: { axis: .08 } });
    f.ring("shoe" + k, [[.024, i * .088, .0545, .1475, -.0745, 2.5], [.045, i * .0885, .0535, .1375, -.0735, 2.4], [.056, i * .087, .051, .123, -.0715, 2.3], [.07, i * .0845, .0475, .096, -.069, 2.2], [.085, i * .0805, .0435, .071, -.066, 2.1], [.1, i * .077, .0385, .0485, -.063], [.121, i * .075, .0365, .0265, -.0615], [.1245, i * .075, .0345, .022, -.059]], { sides: 28, rings: 18, skin: w.leg, paint: { axis: .085 } });
    f.ring("sole" + k, [[.001, i * .0885, .0545, .149, -.0755, 2.6], [.004, i * .0885, .0565, .1515, -.0775, 2.6], [.025, i * .0885, .057, .152, -.078, 2.6], [.0275, i * .0885, .055, .15, -.076, 2.6]], { sides: 28, rings: [0, .12, .9, 1], skin: bone("foot" + k), paint: { axis: .0885 } });
  });
}

export const body = [head, robe, sleeves, hakama, legs];
