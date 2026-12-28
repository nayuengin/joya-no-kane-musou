// Karasu-tengu: masked, winged swordsman on geta. Rows are read from docs/avatar-design/tpose-turnaround-tengu-v6.png.
import { Vector3 } from "three";
import { CLOTH, HAIR, METAL, PI, SKIN, TAU, abs, bone, clamp, cos, curve, ease, max, min, mix, power, sin } from "../form.js";
import { both, calm, cling, hand, hoop, loft, visage } from "../parts.js";

const SKINTONE = 0xf6c8ad, NIGHT = 0x2b3750, TEAL = 0x2f8f90, BLACK = 0x333238, WHITE = 0xf1ece8, GOLD = 0xe9b13c, WOOD = 0xe3ae6b;
const GILT = n => ({ solid: 0xfac03a, twist: n });
const SKULL = [[1.708, 0, .003, -.064, -.072], [1.73, 0, .03, -.05, -.086], [1.755, 0, .062, -.04, -.088], [1.785, 0, .09, -.028, -.103], [1.815, 0, .105, -.015, -.118], [1.826, 0, .109, .002, -.126, 2.4], [1.84, 0, .112, .0165, -.134, 2.8], [1.862, 0, .1155, .03, -.142, 3.4], [1.89, 0, .118, .042, -.146, 3.6], [1.915, 0, .1235, .053, -.147, 3.2], [1.945, 0, .1235, .073, -.145, 2.8], [1.975, 0, .1165, .1, -.136, 2.2], [2.0, 0, .105, .105, -.12], [2.025, 0, .087, .085, -.098], [2.047, 0, .06, .05, -.072], [2.06, 0, .034, .03, -.05], [2.067, 0, .006, -.005, -.02]];

function head(f, w) {
  const skin = bone("head");
  f.ring("neck", [[1.56, 0, .05, .09, -.05], [1.6, 0, .055, .085, -.055], [1.65, 0, .057, .062, -.06], [1.685, 0, .0565, .054, -.06], [1.73, 0, .06, .05, -.062], [1.755, 0, .072, .045, -.062], [1.785, 0, .087, .045, -.06], [1.82, 0, .0965, .045, -.06], [1.875, 0, .099, .045, -.06]],
    { cap: false, sides: 28, rings: 16, kind: SKIN, skin: w.column, paint: { solid: 0xefbb9f, shade: .8 } });
  // Face and lacquered mask in one shell; the beak is a piece of its own because its tip hangs below the jaw.
  const bristles = [-1, 1].flatMap(i => [[.02, 1.947, .009, 1.934], [.036, 1.953, .0235, 1.9385], [.062, 1.951, .0465, 1.9405], [.083, 1.9465, .0545, 1.9385, .0062], [.0925, 1.931, .0765, 1.9303, .0066], [.1, 1.904, .092, 1.9095, .0062], [.103, 1.885, .0995, 1.8885]].map(([x, y, tx, ty, root = .0055]) => [0x2b3a58, [root, root * .55, .0004], [[i * x, y], [i * mix(x, tx, .55), mix(y, ty, .4)], [i * tx, ty]]]));
  const outline = curve([[1.7, .008], [1.704, .024], [1.712, .038], [1.725, .054], [1.75, .0705], [1.78, .0855], [1.8, .0935], [1.83, .102], [1.855, .1025], [1.88, .0985], [1.9, .095], [1.92, .0895], [1.94, .082], [1.975, .068]]);
  const brow = curve([[1.7, .108], [1.71, .118], [1.72, .125], [1.74, .137], [1.77, .1425], [1.8, .145], [1.85, .1455], [1.862, .1465], [1.875, .151], [1.89, .1535], [1.91, .151], [1.93, .1455], [1.95, .138], [1.975, .124]]);
  const rim = curve([[1.7, .095], [1.71, .087], [1.722, .066], [1.735, .05], [1.75, .041], [1.77, .034], [1.8, .029], [1.85, .023], [1.88, .026], [1.92, .034], [1.95, .045], [1.975, .055]]);
  visage(f, "face", { outline, brow, snout: () => [0], rim, from: 1.7005, to: 1.974, wedge: (t, y) => mix(mix(.44 * t ** .4, .56 * t ** .58, ease(y, 1.836, 1.846)), .6 * t ** 1.05, ease(y, 1.85, 1.862)) * ease(t, 0, .05) },
    { rows: 44, thick: .006, skin, density: 1.7, soften: calm([1.84, .03], .4), paint: { front: 300, side: 300, ceil: { side: [1.84, .056, 1.885] }, sharp: 6, mirror: true, top: 0, clear: .003, zone: [[1.893, 9, ["skin"]], [0, 1.79, ["grey"]]], skip: ["gold"], skipto: 1.842, strokes: bristles }, inner: { solid: 0x2a2a30 } });
  const top = curve([[0, .122, 1.845], [.18, .152, 1.8345], [.4, .1765, 1.811], [.6, .21, 1.7805], [.78, .2265, 1.75], [.9, .2292, 1.731], [1, .227, 1.7172]]), low = curve([[0, .115, 1.714], [.18, .145, 1.737], [.4, .164, 1.7445], [.6, .184, 1.7405], [.78, .206, 1.732], [.9, .2185, 1.7235], [1, .2262, 1.7166]]), wide = curve([[0, .046], [.18, .041], [.4, .034], [.6, .0255], [.78, .0165], [.9, .009], [1, .0008]]);
  const ridge = (v, k) => { const [z0, y0] = top(v), [z1, y1] = low(v), e = ease(v, 0, .55), c = (2 * k - 1) ** (1 / mix(2.1, 1.15, e)); return [Math.sqrt(1 - c * c) ** mix(1.9, 1.1, e) * wide(v)[0], mix(y1, y0, k), mix(z1, z0, k)]; };
  const nostril = [[.17, .71], [.23, .755], [.3, .78], [.35, .77]].map(([v, k]) => ridge(v, k)), crest = [.12, .3, .5, .7, .9].map(v => ridge(v, 1));
  f.grid("beak", 26, 16, (u, v, p) => {
    const a = u * TAU - PI, [z0, y0] = top(v), [z1, y1] = low(v), c = cos(a), k = .5 + .5 * power(c, c > 0 ? mix(2.1, 1.15, ease(v, 0, .55)) : .8);
    p.set(power(sin(a), c > 0 ? mix(1.9, 1.1, ease(v, 0, .55)) : .7) * wide(v)[0], mix(y1, y0, k), mix(z1, z0, k));
  }, { skin, density: 1.5, soften: calm([1.775, .11], .45), paint: { solid: 0x3a3a3e, gloss: .1, shade: .8, strokes: [[0x55555b, [.001, .006, .0046, .0008], crest], [0x77777d, [.0004, .0026, .002, .0004], crest], ...[-1, 1].map(i => [0x141417, [.0008, .0032, .0028, .0008], nostril.map(([x, y, z]) => [i * x, y, z])])] } });
  both((i, k) => f.ball("ear" + k, [i * .1135, 1.832, -.0185], [.0215, .0408, .025], { sides: 16, rows: 12, kind: SKIN, skin, density: 1.4, paint: { mirror: true, side: 3, skip: ["cool"], inset: .004, fill: SKINTONE } }));
  // Gold inlay of the mask, laid as thin wire so that front and side read the same line.
  const shell = (x, y) => { const t = Math.hypot(x / outline(y)[0], .1) - .1, [z] = rim(y); return z + (brow(y)[0] - z) * (1 - .44 * t ** .4) * Math.sqrt(1 - (x / outline(y)[0]) ** 7); };
  const wire = { kind: METAL, skin, sides: 6, paint: { solid: 0xdaa438, gloss: .3 } };
  const bill = (v, y) => { const [z0, y0] = top(v), [z1, y1] = low(v), k = (y - y1) / (y0 - y1), c = (1 - 2 * k) ** 1.25; return [(1 - c * c) ** .35 * wide(v)[0] + .0004, y, mix(z1, z0, k)]; };
  both((i, k) => {
    f.tube("inlayA" + k, [[1, 1.8215], [1, 1.829], [.9975, 1.8335], [.985, 1.8235], [.97, 1.811], [.955, 1.801], [.91, 1.7935], [.83, 1.7892], [.73, 1.7875], [.58, 1.7895], [.44, 1.7955], [.33, 1.803], [.28, 1.808]].map(([s, y]) => { const x = s * outline(y)[0]; return [i * x, y, shell(x, y) + .0006]; }), t => .0017 * (1 - .4 * t), { ...wire, rings: 30 });
    f.tube("inlayB" + k, [...[[.0655, 1.7665], [.066, 1.7705], [.0635, 1.7722], [.0595, 1.768], [.0555, 1.762], [.05, 1.7597]].map(([x, y]) => [x, y, shell(x, y) + .0006]), bill(.06, 1.7597), bill(.2, 1.7575), bill(.38, 1.7525), bill(.54, 1.7465), bill(.68, 1.7395), bill(.8, 1.7325)].map(([x, y, z]) => [i * x, y, z]), t => .0017 * (1 - .55 * ease(t, .55, 1)), { ...wire, rings: 34 });
  });
  hair(f);
  cap(f, skin);
}

function hair(f) {
  const sway = p => { const e = .7 * ease(1.9 - p.y, 0, .15) * ease(-p.z, .03, .1); return ["head", 1 - e, "hair", e + 1e-4]; };
  const o = { kind: HAIR, skin: sway, paint: { mirror: true, loose: true, inset: .007, top: .4, only: ["cool"], skip: ["pale", "gold"], seed: NIGHT } };
  const hairline = curve([[0, .001], [.35, .011], [.7, .0165], [1.05, .017], [1.25, .008], [1.45, -.012], [1.9, -.03], [PI, -.03]]);
  f.ring("crown", [[1.93, 0, .1, .149, -.1, 2.5], [1.96, 0, .0995, .1495, -.11, 2.5], [1.98, 0, .0945, .1445, -.112, 2.3], [2.0, 0, .083, .131, -.1], [2.02, 0, .066, .106, -.08], [2.04, 0, .042, .07, -.05], [2.051, 0, .008, .015, -.005]], { ...o, sides: 34, rings: 12, cap: "top",
    shape: (g, p) => { p.y += hairline(abs(g))[0] * (1 - ease(p.y, 1.93, 1.99)); } });
  f.ring("mane", SKULL,
    { ...o, paint: { ...o.paint, back: 2, side: 2, top: .01, sharp: 6, inset: .004, skip: ["gold"] }, sides: 44, rings: 34, density: 1.1, shape: (g, p) => { const comb = .0028 * (cos(g * 11 + p.y * 8) + .5 * cos(g * 19 - p.y * 6)) * ease(p.y, 1.72, 1.8); p.x += sin(g) * comb; p.z += cos(g) * comb; } });
  const flick = (name, line, wide, thick, up, paint) => f.lock(name, line, wide, thick, { ...o, soften: calm([1.91, -.04], .65), up, root: .8, belly: .3, sides: 10, rings: 14, paint: { ...o.paint, seed: undefined, geo: 1, sharp: 8, melt: .015, strand: [0x1d2740, 0x2d3b57, 0x4b6083], ...paint } });
  // Sideways flicks, read from the front and back sheets; the two sides are not mirrored there.
  const side = { front: 400, back: 400, side: 4, sharp: 5, top: 0, inset: .0015, melt: .001 };
  flick("r0", [[-.045, 2.022, -.02], [-.088, 2.008, -.03], [-.12, 1.978, -.045], [-.146, 1.938, -.06]], .022, .013, [0, 0, 1], side);
  flick("r1", [[-.07, 1.99, 0], [-.103, 1.953, -.03], [-.138, 1.915, -.055], [-.188, 1.905, -.075]], .03, .013, [0, 0, 1], side);
  flick("r2", [[-.106, 1.898, -.03], [-.116, 1.876, -.045], [-.138, 1.863, -.06], [-.172, 1.851, -.075]], .02, .011, [0, 0, 1], side);
  flick("r3", [[-.108, 1.884, -.04], [-.124, 1.867, -.048], [-.132, 1.849, -.052], [-.135, 1.828, -.054]], .015, .01, [0, 0, 1], side);
  flick("l1", [[.04, 2.034, -.01], [.078, 2.026, -.028], [.104, 2.012, -.042], [.125, 2.007, -.056]], .017, .012, [0, 0, 1], side);
  flick("l2", [[.06, 2.004, 0], [.1, 1.989, -.03], [.135, 1.968, -.05], [.167, 1.969, -.07]], .023, .013, [0, 0, 1], side);
  flick("l3", [[.088, 1.975, -.012], [.119, 1.933, -.04], [.143, 1.901, -.06], [.188, 1.8915, -.08]], .028, .013, [0, 0, 1], side);
  flick("l4", [[.106, 1.898, -.03], [.116, 1.874, -.045], [.136, 1.858, -.06], [.167, 1.843, -.075]], .02, .011, [0, 0, 1], side);
  flick("l5", [[.108, 1.884, -.04], [.125, 1.867, -.048], [.133, 1.849, -.052], [.136, 1.828, -.054]], .015, .01, [0, 0, 1], side);
  flick("t1", [[-.03, 2.02, .03], [-.062, 2.026, .01], [-.083, 2.044, -.005], [-.067, 2.075, -.015]], .017, .012, [0, 0, 1], side);
  // Hair over the temple, down to the strap of the mask in front of the ear.
  both((i, k) => flick("temple" + k, [[i * .099, 1.905, .021], [i * .1015, 1.876, .016], [i * .101, 1.848, .012], [i * .098, 1.815, .008]], .0235, .0085, [1, 0, 0], { side: 400, front: .004, back: .004, sharp: 2, melt: .003 }));
  // Backward flicks, read from the side sheet. The lower ones are dipped in teal.
  const back = { back: 120, front: 120, side: 30, sharp: 3, inset: .0025, melt: .003 }, tuft = { side: 400, back: .004, front: .004, sharp: 2, top: 0, inset: .002, melt: .001 };
  flick("b0", [[.03, 2.03, .03], [.045, 2.052, -.01], [.058, 2.062, -.038], [.074, 2.084, -.067]], .02, .012, [1, 0, 0], side);
  flick("b1", [[.02, 2.02, -.04], [.02, 2.032, -.09], [.02, 2.016, -.135], [.018, 2.028, -.174]], .024, .0035, [1, 0, 0], tuft);
  flick("b2", [[0, 1.985, -.08], [0, 1.965, -.13], [0, 1.943, -.167], [0, 1.932, -.203]], .029, .0035, [1, 0, 0], tuft);
  both((i, k) => {
    flick("b3" + k, [[i * .1, 1.95, -.05], [i * .124, 1.92, -.1], [i * .131, 1.899, -.16], [i * .128, 1.8805, -.212]], .027, .007, [1, 0, 0], { ...back, inset: .0015 });
    flick("b4" + k, [[i * .1, 1.866, -.05], [i * .121, 1.862, -.09], [i * .128, 1.856, -.13], [i * .126, 1.848, -.165]], .018, .009, [1, 0, 0], back);
    flick("b5" + k, [[i * .096, 1.853, -.05], [i * .108, 1.838, -.08], [i * .109, 1.825, -.108], [i * .104, 1.812, -.13]], .015, .008, [1, 0, 0], back);
  });
  // Nape: points hanging behind the ears and over the collar.
  const nape = { strand: [0x137078, 0x1f9797, 0x45c0bb] };
  both((i, k) => {
    flick("n1" + k, [[i * .098, 1.85, -.03], [i * .11, 1.818, -.03], [i * .113, 1.79, -.028], [i * .117, 1.768, -.02]], .017, .009, [i, 0, 0], nape);
    flick("n2" + k, [[i * .088, 1.835, -.048], [i * .098, 1.795, -.052], [i * .098, 1.766, -.05], [i * .1025, 1.744, -.043]], .0185, .010, [i, 0, -.4], nape);
    flick("n3" + k, [[i * .066, 1.815, -.066], [i * .076, 1.775, -.078], [i * .075, 1.747, -.077], [i * .078, 1.725, -.068]], .02, .012, [i * .8, 0, -.6], nape);
    flick("n4" + k, [[i * .035, 1.8, -.085], [i * .036, 1.765, -.087], [i * .034, 1.74, -.079], [i * .031, 1.715, -.07]], .019, .011, [0, 0, -1], nape);
    flick("n5" + k, [[i * .07, 1.83, -.09], [i * .078, 1.8, -.096], [i * .076, 1.775, -.094], [i * .072, 1.753, -.088]], .017, .011, [i * .4, 0, -1], nape);
  });
}

// Small hexagonal cap tilted over the brow, its cord and the bow behind.
function cap(f, skin) {
  const six = ([front, a, b, back]) => [back, b, a, front, a, b, back].map(([x, y, z], n) => [n < 3 ? -x : x, y, z]);
  const rows = [[[0, 1.981, .1495], [.054, 2.0, .098], [.056, 2.01, .05], [0, 2.02, .036]], [[0, 2.021, .157], [.053, 2.043, .104], [.058, 2.052, .05], [0, 2.066, .035]], [[0, 2.081, .105], [0, 2.081, .1], [0, 2.079, .06], [0, 2.078, .055]]].map(six);
  const V = [0, .03, .47, .5, .53, .97, 1], at = [[0, 0], [0, .06], [0, .94], [1, 0], [1, .06], [1, .94], [1, 1]];
  f.grid("cap", [0, .02, .147, .187, .313, .353, .48, .52, .647, .687, .813, .853, .98, 1], V, (u, v, p) => {
    const [r, t] = at[V.indexOf(v)], s = min(u * 6, 5.9999), n = Math.floor(s), a = rows[r], b = rows[min(r + 1, 2)], q = [0, 1, 2].map(c => mix(mix(a[n][c], a[n + 1][c], s - n), mix(b[n][c], b[n + 1][c], s - n), t));
    p.set(...q);
  }, { skin, density: 1.5, paint: { front: 2, back: 1, top: 1, mirror: true, sharp: 6, only: ["grey"], fill: 0x3a393e } });
  const gold = { kind: METAL, skin, paint: GILT(12) }, skull = loft(SKULL);
  both((i, k) => {
    f.tube("browcord" + k, [[.05, 2.012, .076], [.078, 1.992, .06], [.098, 1.962, .038], [.111, 1.925, .016], [.119, 1.897, -.004], [.126, 1.8865, -.03], [.126, 1.884, -.062], [.106, 1.88, -.115], [.082, 1.876, -.14], [.055, 1.873, -.148], [.028, 1.87, -.15], [0, 1.869, -.15]].map(([x, y, z]) => cling(skull, [i * x, y, z], .0075)), t => mix(.0033, .0046, ease(t, .45, .8)), { ...gold, paint: GILT(58), sides: 7, rings: 48 });
    f.tube("cordbow" + k, [[.004, 1.868, -.15], [.018, 1.858, -.15], [.034, 1.838, -.14], [.03, 1.82, -.13], [.017, 1.828, -.135], [.006, 1.862, -.15]].map(([x, y, z]) => cling(skull, [i * x, y, z], .005)), .0043, { ...gold, sides: 6, rings: 22 });
    f.tube("bowend" + k, [[.004, 1.864, -.15], [.013, 1.834, -.137], [.017, 1.803, -.112], [.02, 1.776, -.098]].map(([x, y, z]) => cling(skull, [i * x, y, z], .004)), .0037, { ...gold, sides: 6, rings: 12 });
  });
  f.ball("cordknot", [0, 1.868, -.1535], [.0125, .0125, .0095], { ...gold, sides: 12 });
}

const VEST = [[1.294, 0, .137, .176, -.022], [1.308, 0, .1395, .185, -.029], [1.33, 0, .1415, .192, -.0325], [1.355, 0, .141, .191, -.029], [1.4, 0, .1455, .186, -.04], [1.44, 0, .1535, .178, -.05], [1.5, 0, .1515, .16, -.063], [1.55, 0, .141, .138, -.071], [1.6, 0, .138, .114, -.078, 2.2], [1.635, 0, .135, .092, -.082, 2.2], [1.658, 0, .127, .078, -.0835, 2.2], [1.678, 0, .11, .067, -.0835], [1.697, 0, .083, .058, -.081], [1.718, 0, .069, .052, -.077], [1.728, 0, .066, .046, -.077]];
function vest(f, w) {
  const cloth = loft(VEST), spine = Array.from({ length: 24 }, (_, j) => cloth(mix(1.3, 1.7, j / 23), PI, new Vector3()).toArray());
  const chest = bone("chest");
  f.ring("vest", VEST,
    { sides: 48, rings: 32, cap: false, density: 1.1, skin: w.trunk, paint: { top: 0, only: ["white", "skin"], fill: WHITE, strokes: [[0xd3cac7, [.0011], spine]] },
      // The neckline drops from the nape toward the front, so the under-collar stands clear of it.
      shape: (g, p) => { p.y -= .019 * ease(p.z, -.06, .02) * ease(p.y, 1.655, 1.715); } });
  // Teal under-collar: two bands lying on the breast, the wearer's left one over the right, and a cord of the same cloth round the nape.
  const lie = (x, y, p, lift) => {
    let high = y;
    for (let m = 0; m < 5; m++) {
      let a = 0, b = PI / 2;
      for (let n = 0; n < 14; n++) { const g = (a + b) / 2; cloth(high, g, p); if (p.x < abs(x)) a = g; else b = g; }
      high = y + .019 * ease(p.z, -.06, .02) * ease(high, 1.655, 1.715);
    }
    p.set(x, y, p.z + lift);
  };
  both((i, k) => {
    const inner = i > 0 ? [-.0162, 1.5715] : [0, 1.597], edge = (from, to, v) => [mix(to[0], from[0], v), mix(to[1], from[1], v)];
    f.grid("lapel" + k, 6, 22, (u, v, p) => { const [ax, ay] = edge([i * .0596, 1.702], inner, v), [bx, by] = edge([i * .0757, 1.697], [0, 1.535], v); lie(mix(ax, bx, u), mix(ay, by, u), p, i > 0 ? .0042 : .0026); }, { closed: false, flip: i < 0, thick: .0024, skin: w.trunk, paint: { solid: 0x23898c, shade: .45, strokes: [[0x125a5f, [.0022], [0, .25, .5, .75, 1].map(v => { const p = new Vector3(); lie(...edge([i * .0596, 1.702], inner, v), p, .004); return p.toArray(); })]] } });
    f.tube("collar" + k, [[.0675, 1.697, .024], [.0695, 1.708, -.002], [.056, 1.7205, -.046], [.026, 1.727, -.072], [0, 1.7275, -.079]].map(([x, y, z]) => [i * x, y, z]), [.0034, .0078], { sides: 8, rings: 18, up: [i * .75, .25, .6], fixed: true, skin: w.trunk, paint: { solid: 0x25898b, shade: .5 } });
  });
  // Cord with four pompons and two tassels.
  const gold = { kind: METAL, paint: { only: ["gold"], fill: GOLD, mirror: true } };
  both((i, k) => {
    f.tube("rope" + k, [[0, 1.659, -.0885], [.05, 1.661, -.08], [.085, 1.668, -.055], [.1, 1.673, -.025], [.1, 1.671, .012], [.099, 1.654, .055], [.097, 1.61, .09], [.09, 1.545, .134], [.0815, 1.485, .158], [.066, 1.434, .1775], [.034, 1.417, .1855], [0, 1.412, .187]].map(([x, y, z]) => cling(cloth, [i * x, y, z], .005)), .0066, { ...gold, paint: GILT(76), sides: 8, rings: 72, skin: w.trunk });
    [[.102, 1.5805, .131, .0405], [.0965, 1.4385, .162, .04]].forEach(([x, y, z, r], n) => f.ball(`pompon${n}${k}`, [i * x, y, z], [r, r, r * .95], { sides: 20, rows: 14, skin: chest, paint: { mirror: true, front: 2, only: ["white"], base: [0xf3f1ee, 0xf3f1ee] } }));
    f.ring("tassel" + k, [[1.319, i * .092, .0145, .1785, .1465], [1.325, i * .092, .0158, .18, .145], [1.35, i * .092, .015, .179, .1455], [1.38, i * .0915, .0115, .1745, .15], [1.386, i * .0915, .0095, .1725, .152], [1.394, i * .0915, .0115, .1745, .15], [1.402, i * .0915, .0095, .172, .1525]], { ...gold, sides: 14, rings: 12, skin: chest });
  });
}

function arms(f, w) {
  both((i, k) => {
    f.limb("arm" + k, i, [[.115, 1.642, 1.45, .07, -.055], [.15, 1.644, 1.452, .075, -.058], [.17, 1.642, 1.468, .072, -.058], [.19, 1.638, 1.49, .068, -.058], [.22, 1.634, 1.504, .064, -.057], [.3, 1.628, 1.51, .061, -.055], [.4, 1.624, 1.511, .055, -.05], [.442, 1.6235, 1.5115, .052, -.047], [.446, 1.63, 1.5085, .053, -.05], [.475, 1.6285, 1.5105, .05, -.047], [.483, 1.6215, 1.517, .047, -.044], [.53, 1.6145, 1.5275, .041, -.0385], [.58, 1.607, 1.532, .036, -.033], [.627, 1.6015, 1.5365, .032, -.027], [.631, 1.607, 1.534, .037, -.032], [.653, 1.606, 1.535, .038, -.032], [.657, 1.598, 1.539, .034, -.029], [.672, 1.5965, 1.5405, .036, -.03]],
      { sides: 26, rings: [0, .063, .1, .135, .19, .26, .33, .42, .51, .58, .587, .594, .62, .646, .66, .7, .75, .8, .86, .915, .926, .95, .965, .973, 1], skin: w.arm, paint: { top: 1.2, side: .01, warp: { top: [.452, .48, .984] }, hole: { front: [.06, .175, 1.52, 1.72], top: [.06, .175, 1.52, 1.72] }, base: [BLACK, BLACK] } });
    hoop(f, "cuff" + k, a => [i * (.6395 + .005 * cos(a)), 1.5705 + .0372 * cos(a), .0025 + .035 * sin(a)], [.0085, .0024], { points: 14, rings: 28, up: [1, 0, 0], skin: w.arm, paint: { solid: 0xf3efec, shade: .5 } });
    hoop(f, "cuffline" + k, a => [i * (.6535 + .003 * cos(a)), 1.5705 + .0352 * cos(a), .0025 + .0332 * sin(a)], [.0032, .0024], { points: 14, rings: 28, sides: 6, up: [1, 0, 0], skin: w.arm, paint: { solid: 0x2f7588, shade: .5 } });
    hoop(f, "elbow" + k, a => [i * (.4562 + .028 * clamp(.65 - 1.21 * cos(a)) ** 1.5), 1.572 + .058 * cos(a), .0015 + .0525 * sin(a)], [.0064, .0024], { points: 20, rings: 40, up: [1, 0, 0], skin: w.arm, paint: { solid: 0xf1eeea, shade: .5 } });
    hand(f, w, i, k, { y: 1.5765, z: -.0015, size: 1.3, tall: 1.84, taper: .16, spread: 0, reach: 1.12, root: .738, paint: { solid: 0xffe2cf, shade: .25 }, cover: { solid: 0x37363c, shade: .85, gloss: .1, thumb: 0x37363c, edge: .766, bare: .46 }, girth: .88, fingers: [[.028, .795], [.007, .81], [-.0132, .802], [-.0321, .782]],
      palm: [[.655, 1.598, 1.539, .034, -.029], [.672, 1.597, 1.5395, .037, -.031], [.69, 1.598, 1.538, .044, -.041], [.715, 1.599, 1.5395, .048, -.046], [.738, 1.6, 1.546, .046, -.049], [.752, 1.6, 1.552, .042, -.048]],
      thumb: [[.695, 1.562, .032], [.715, 1.558, .045], [.74, 1.557, .0505], [.765, 1.558, .051], [.787, 1.56, .0495]] });
    ruff(f, w, i, k);
  });
}

// Feather collar round each shoulder: teal quills under a shorter night-blue layer. Angle 0 points up, PI / 2 forward.
function ruff(f, w, i, k) {
  const tips = [[0, .291, 1.6625, -.006], [.62, .343, 1.631, .048], [1.3, .322, 1.576, .076], [1.95, .288, 1.507, .072], [2.5, .226, 1.485, .056], [3.05, .175, 1.502, .02], [-.55, .286, 1.648, -.068], [-1.1, .288, 1.612, -.096], [-1.7, .25, 1.55, -.102], [-2.3, .212, 1.496, -.088], [-2.8, .19, 1.474, -.05]];
  // Night-blue bed, so the coat never shows between the quills.
  f.ball("plumebed" + k, [i * .126, 1.63, -.004], [.024, .036, .058], { kind: HAIR, skin: () => ["clav" + k, .35, "cap" + k, .65], sides: 14, rows: 10, paint: { solid: 0x22344e, shade: .6 } });
  const quill = (name, a, tip, size, lift, back) => {
    const lean = cos(a) > .5 ? (a > .3 ? 1.1 : a > -.4 ? 1.7 : -.5) : 0, n = new Vector3(0, cos(a), sin(a)), face = new Vector3(0, cos(a), sin(a) + lean).normalize(), base = new Vector3(.128, 1.578 + cos(a) * (.05 + lift), .004 + sin(a) * (.06 + lift)), end = new Vector3(...tip), mid = base.clone().lerp(end, .5).addScaledVector(n, .012);
    f.lock(name, [base, mid, end].map(p => [i * p.x, p.y, p.z]), size, .0038, { kind: HAIR, root: .5, belly: .4, sharp: 1.35, sides: 8, rings: 8, up: [0, face.y, face.z], skin: () => ["clav" + k, .35, "cap" + k, .65], paint: { front: 3, top: 1, side: 0, sharp: 6, hold: .04, shaft: true, only: ["cool"], skip: ["white"], seed: back } });
  };
  tips.forEach(([a, x, y, z], n) => quill(`quill${n}${k}`, a, [x, y, z], .0335, 0, [0x24425c, 0x2f9fa3]));
  tips.slice(0, 11).forEach(([a, x, y, z], n) => { const m = a + .3, s = .56; quill(`down${n}${k}`, m, [.128 + (x - .128) * s, 1.578 + cos(m) * .078, .004 + sin(m) * .087], .0275, .006, [0x2a3350, 0x3c5672]); });
}

// Each wing lies on one curved sheet read from the side view. Rows by distance from the spine: [x, depth of the arm,
// height of the arm, height of the feather tips, how far the tips swing forward].
const SHEET = curve([[.03, -.08, 1.58, 1.5, .025], [.09, -.097, 1.655, 1.45, .054], [.13, -.128, 1.665, 1.41, .076], [.165, -.15, 1.693, 1.375, .09], [.2, -.163, 1.74, 1.34, .078], [.24, -.178, 1.8125, 1.297, .057], [.28, -.2, 1.851, 1.25, .05], [.31, -.222, 1.849, 1.215, .05], [.34, -.242, 1.826, 1.175, .05], [.375, -.267, 1.785, 1.115, .06],
  [.41, -.286, 1.73, 1.05, .05], [.455, -.306, 1.651, .975, .058], [.5, -.337, 1.55, .91, .054], [.53, -.358, 1.5, .862, .056], [.57, -.37, 1.45, .97, .03], [.61, -.376, 1.4, 1.07, 0]]);
const depth = (x, y) => { const [z, top, tip, swing] = SHEET(x); return z + swing * clamp((top - y) / (top - tip), 0, 1.1) ** 1.3; };
// Feathers in three overlapping rows. Each entry: tip x, tip y, then [height, inner edge, outer edge] upwards.
const FLIGHT = [
  [.601, 1.083, [1.13, .572, .606], [1.18, .553, .602], [1.28, .522, .582], [1.4, .488, .552], [1.5, .46, .515]],
  [.5285, .862, [.934, .512, .552], [1.0, .5035, .562], [1.09, .49, .5645], [1.18, .476, .558], [1.3, .455, .53], [1.42, .43, .496], [1.52, .405, .465]],
  [.4655, .958, [1.03, .4485, .489], [1.09, .437, .495], [1.2, .422, .4885], [1.32, .402, .474], [1.44, .375, .448], [1.54, .35, .415]],
  [.411, 1.05, [1.094, .3955, .432], [1.15, .385, .437], [1.23, .373, .44], [1.34, .355, .434], [1.45, .335, .41], [1.55, .31, .375]],
  [.357, 1.151, [1.178, .343, .369], [1.215, .331, .3755], [1.28, .318, .3765], [1.38, .302, .372], [1.48, .283, .355], [1.56, .262, .33]],
  [.2985, 1.23, [1.254, .283, .3105], [1.3, .266, .316], [1.37, .253, .3165], [1.46, .24, .309], [1.55, .222, .285]],
  [.2405, 1.297, [1.314, .227, .251], [1.35, .211, .256], [1.41, .197, .258], [1.48, .187, .25], [1.55, .175, .235]],
  [.181, 1.368, [1.39, .165, .194], [1.43, .152, .199], [1.49, .142, .2], [1.55, .13, .19]],
  [.1515, 1.382, [1.41, .132, .1565], [1.45, .119, .158], [1.5, .11, .157], [1.55, .104, .15]],
  [.1175, 1.421, [1.45, .099, .1215], [1.49, .091, .124], [1.55, .085, .122]]];
const COVERT = [
  [.558, 1.38, [1.42, .52, .5455], [1.5, .485, .515], [1.6, .44, .4735], [1.68, .4, .438]],
  [.5245, 1.356, [1.4, .496, .527], [1.45, .474, .522], [1.52, .448, .505], [1.6, .42, .479], [1.69, .385, .44]],
  [.4535, 1.405, [1.44, .425, .4565], [1.5, .404, .453], [1.6, .372, .433], [1.7, .338, .395]],
  [.428, 1.424, [1.45, .405, .431], [1.5, .376, .428], [1.58, .35, .413], [1.7, .318, .375]],
  [.365, 1.464, [1.5, .331, .368], [1.55, .311, .366], [1.62, .294, .352], [1.7, .275, .325]],
  [.31, 1.484, [1.51, .28, .312], [1.56, .256, .309], [1.62, .243, .298], [1.68, .235, .28]],
  [.27, 1.467, [1.5, .239, .2725], [1.55, .219, .27], [1.62, .205, .256]],
  [.233, 1.447, [1.48, .204, .238], [1.53, .18, .234], [1.6, .162, .218]],
  [.198, 1.444, [1.47, .171, .2005], [1.51, .153, .198], [1.6, .132, .177]],
  [.148, 1.455, [1.485, .121, .1505], [1.53, .102, .148], [1.6, .09, .13]],
  [.0885, 1.472, [1.5, .071, .098], [1.54, .062, .102], [1.6, .058, .092]]];
const SCALE = [
  [.4755, 1.622, [1.65, .43, .455], [1.7, .39, .423], [1.76, .35, .39]],
  [.421, 1.637, [1.66, .384, .42], [1.7, .347, .409], [1.76, .31, .378], [1.8, .3, .345]],
  [.3095, 1.643, [1.67, .283, .32], [1.71, .268, .326], [1.77, .262, .318]],
  [.276, 1.601, [1.625, .263, .287], [1.67, .252, .29], [1.72, .245, .284]],
  [.254, 1.575, [1.6, .233, .264], [1.64, .222, .267], [1.7, .215, .255]],
  [.232, 1.563, [1.59, .205, .24], [1.62, .194, .241], [1.68, .19, .235]],
  [.207, 1.551, [1.575, .176, .21], [1.61, .162, .207], [1.66, .155, .195]],
  [.162, 1.543, [1.565, .133, .1675], [1.6, .115, .163], [1.65, .108, .15]],
  [.12, 1.545, [1.567, .093, .1255], [1.6, .083, .122], [1.64, .08, .112]],
  [.085, 1.554, [1.575, .068, .0895], [1.61, .06, .087]],
  [.0675, 1.56, [1.58, .055, .071], [1.61, .05, .068]]];
function wings(f) {
  const roof = curve([[0, .046, 1.585], [.04, .052, 1.622], [.08, .066, 1.643], [.13, .1, 1.655], [.18, .13, 1.665], [.24, .165, 1.693], [.3, .2, 1.74], [.36, .22, 1.7715], [.42, .24, 1.8125], [.47, .26, 1.841], [.52, .28, 1.851], [.57, .305, 1.8495], [.63, .34, 1.826], [.7, .375, 1.785], [.77, .4, 1.745], [.85, .43, 1.69], [.93, .455, 1.651], [1, .472, 1.622]]);
  const floor = curve([[0, .054, 1.575], [.12, .085, 1.58], [.25, .145, 1.582], [.38, .21, 1.6], [.5, .25, 1.63], [.62, .295, 1.678], [.75, .355, 1.695], [.88, .415, 1.67], [1, .474, 1.628]]);
  const paint = { sheet: "back", deep: .08, inset: .0015, loose: true, only: ["cool"], skip: ["pale"], dim: .9 };
  both((i, k) => {
    const joints = p => { const x = abs(p.x), a = ease(x, .12, .25), b = ease(x, .34, .47); return ["wing" + k, 1 - a + 1e-4, "wingFore" + k, a * (1 - b) + 1e-4, "wingTip" + k, a * b + 1e-4]; };
    f.grid("plume" + k, 40, [0, .02, .06, .12, .2, .34, .5, .7, .87, 1], (u, v, p) => {
      // The loop runs over the back face from the inner to the outer edge and returns along the front.
      const back = u < .5, s = back ? u * 2 : 2 - u * 2, [x0, y0] = roof(s), [x1, y1] = floor(s), x = mix(x0, x1, v), y = mix(y0, y1, v);
      const fat = Math.sqrt(max(0, 1 - (1 - min(1, v / .22)) ** 2)) * (1 - .8 * ease(v, .22, 1)) * Math.sqrt(max(0, 1 - (2 * s - 1) ** 6));
      p.set(i * x, y, depth(x, y) + (back ? -.034 : .014) * fat);
    }, { kind: HAIR, skin: joints, density: 1.15, paint });
    [[FLIGHT, "vane", .004], [COVERT, "covert", -.004], [SCALE, "scale", -.011]].forEach(([row, name, out]) => row.forEach(([tx, ty, ...at], n) => {
      const [y1, l, r] = at[0], blunt = [0, .04, .14, .35, .65].map(q => [mix(ty, y1, q), mix(tx, (l + r) / 2, q), (r - l) / 2 * max(.05, q ** .6)]);
      const rows = [...blunt, ...at.map(([y, l, r]) => [y, (l + r) / 2, (r - l) / 2])], skin = joints(new Vector3(rows.at(-1)[1], 0, 0));
      f.ring(name + n + k, rows.map(([y, x, r]) => [y, i * x, r, .0016, -.0016]), { sides: 8, rings: [0, .012, .035, .075, .14, .25, .4, .6, .8, 1], cap: false, kind: HAIR, skin: () => skin, shape: (g, p) => { p.z += depth(abs(p.x), p.y) + out - n * .0008 - .0035 * abs(cos(g)) - .013 * ease(p.y, mix(ty, at.at(-1)[0], .72), at.at(-1)[0]); },
        paint });
    }));
  });
}

const PLEATS = [[.9, 0, .2165, .1915, -.0815, 2, .01], [.95, 0, .2095, .192, -.081, 2, .02], [1.0, 0, .204, .191, -.0805, 1.85, .032], [1.05, 0, .1975, .189, -.077, 1.75, .042], [1.1, 0, .186, .187, -.07, 1.75, .047], [1.15, 0, .17, .184, -.0555, 1.75, .048], [1.2, 0, .151, .18, -.036, 1.8, .048], [1.228, 0, .142, .174, -.028, 1.9, .05]], YOKE = loft(PLEATS);
function sash(f) {
  const hips = bone("hips"), teal = { skin: hips, paint: { mirror: true, only: ["teal"], fill: TEAL } };
  f.ring("obi", [[1.214, 0, .143, .181, -.029, 2.5], [1.2185, 0, .1465, .185, -.0325, 2.5], [1.25, 0, .1465, .185, -.032, 2.5], [1.302, 0, .1415, .183, -.028, 2.5], [1.3085, 0, .138, .179, -.025, 2.5]], { ...teal, sides: 44, rings: [0, .04, .1, .2, .3, .4, .5, .6, .7, .8, .92, 1], cap: false });
  f.ball("knot", [0, 1.2565, .194], [.0245, .0255, .021], { ...teal, sides: 16, paint: { ...teal.paint, front: 3 } });
  const front = (x, y) => { let a = 0, b = PI / 2, p = new Vector3(); for (let n = 0; n < 14; n++) { const g = (a + b) / 2; YOKE(y, g, p); if (p.x < abs(x)) a = g; else b = g; } return p.z; };
  const bow = curve([[0, .012, .015], [.25, .02, .021], [.6, .034, .027], [.88, .038, .024], [1, .033, .004]]);
  both((i, k) => {
    f.tube("loop" + k, [[i * .012, 1.263, .195], [i * .036, 1.232, .2], [i * .06, 1.186, .198], [i * .0835, 1.1425, .189]], t => [bow(t)[1], bow(t)[0]], { ...teal, up: [0, 0, 1], sides: 16, rings: 16, paint: { ...teal.paint, front: 3 } });
    f.slab("sashend" + k, [[.984, .0465, .1115, .2], [1.05, .0415, .0995, .2], [1.13, .034, .086, .2], [1.2, .022, .062, .2], [1.25, .01, .035, .2]].map(([y, l, r, z]) => [y, min(i * l, i * r), max(i * l, i * r), z]), .008, { ...teal, rings: 14, bend: (p, t) => { p.y += (abs(p.x) - .079) * .5 * ease(t, .4, 0); p.z += front(p.x, p.y) + .006 - .2; },
      skin: p => { const s = clamp((1.22 - p.y) / .05, 0, 4.999), n = Math.floor(s); return [`tail${k}${n}`, 1 - (s - n), `tail${k}${n + 1}`, s - n + 1e-4]; }, paint: { ...teal.paint, front: 3 } });
  });
}

function hakama(f, w) {
  const drape = p => { const k = p.x > 0 ? 1 : 0, down = ease(1.13 - p.y, 0, .22), side = ease(abs(p.x), 0, .06) * .5 + .5; return ["hips", 1 - down + 1e-4, "leg" + k, down * side, "leg" + (1 - k), down * (1 - side) + 1e-5]; };
  f.ring("yoke", PLEATS, { sides: 48, rings: 14, cap: false, skin: drape, paint: { mirror: true, sharp: 12, top: 0, clear: .008, hole: { side: [.135, .27, .9, 1.34], front: [.02, .125, .93, 1.27] }, skip: ["white"], fill: 0x31525e }, lining: true, inner: { solid: 0x27444c } });
  // Open side of the trousers: a white panel between two piped edges that meet in a point.
  const slit = curve([[1.003, .0285, .026], [1.03, .0415, .0205], [1.05, .0565, .0155], [1.08, .0755, .0085], [1.1, .0865, .0035], [1.15, .1055, -.003], [1.2, .114, .0025], [1.222, .114, .006]]);
  const lay = (y, z, p, extra) => { let a = 0, b = PI; for (let n = 0; n < 16; n++) { YOKE(y, (a + b) / 2, p, { extra }); if (p.z > z) a = (a + b) / 2; else b = (a + b) / 2; } return p; };
  both((i, k) => {
    f.grid("slit" + k, 8, 12, (u, v, p) => { const y = mix(1.003, 1.22, v), [a, b] = slit(y); lay(y, mix(a, b, u), p, .0016 + .003 * sin(PI * u)); p.x *= i; }, { closed: false, flip: i > 0, thick: .001, skin: drape, paint: { mirror: true, side: 6, front: .6, back: .6, sharp: 3, only: ["white"], clear: .003, base: [0xf1ebe8, 0xf1ebe8], shade: .5, melt: .05, strokes: [[0xcfc4bf, [.0015], Array.from({ length: 16 }, (_, j) => { const y = mix(1.008, 1.22, j / 15), [a, b] = slit(y), p = lay(y, mix(a, b, .46), new Vector3(), .0046); return [i * p.x, p.y, p.z]; })]] } });
    [0, 1].forEach(n => f.tube(`piping${n}${k}`, Array.from({ length: 12 }, (_, j) => { const y = mix(1.0, 1.22, j / 11), p = lay(y, slit(y)[n], new Vector3(), .0012); return [i * p.x, p.y, p.z]; }), .0024, { skin: drape, sides: 6, rings: 16, paint: { solid: 0x26454f } }));
  });
  const thigh = p => { const list = w.leg(p), e = ease(p.y, .56, .7); return e < .01 ? list : ["leg" + (p.x > 0 ? 1 : 0), e, ...list.slice(0, 6).map((q, n) => n % 2 ? q * (1 - e) : q)]; };
  both((i, k) => {
    // Balloon trousers. Toward the fork the inner half squares off, so both legs meet in one flat front.
    const cloth = loft([[.527, .137, .06, .098, -.04, 2], [.538, .1395, .07, .114, -.058, 2], [.55, .1405, .0885, .13, -.079, 2], [.57, .141, .0955, .142, -.0875, 2], [.585, .138, .101, .155, -.092, 2], [.6, .1355, .1135, .166, -.101, 2], [.62, .1355, .1255, .18, -.1135, 1.95], [.65, .13905, .13575, .194, -.129, 1.9], [.672, .14335, .14005, .1975, -.137, 1.85], [.69, .14335, .14005, .1978, -.1345, 1.85], [.715, .1406, .1396, .197, -.129, 1.85], [.75, .1338, .1333, .1965, -.118, 1.9], [.8, .1249, .1246, .196, -.104, 1.9], [.85, .1168, .1166, .194, -.09, 1.95], [.9, .1095, .109, .192, -.0825, 2], [.92, .107, .1055, .189, -.079, 2], [.96, .099, .097, .176, -.066, 2], [1.0, .094, .088, .155, -.045, 2], [1.04, .085, .07, .12, -.01, 2]].map(([y, x, r, a, b, n]) => [y, x, r, a, b, n, .01]));
    const inner = (y, n) => mix(n, 7, ease(y, .72, .9)), V = [...Array(31).keys()].map(n => n / 30);
    f.grid("leg" + k, 36, 31, (u, v, p) => { cloth(mix(.527, 1.04, V[min(30, Math.round(v * 31))]), (u * 2 - 1) * PI, p, { inner }); p.x *= i; }, { skin: thigh, paint: { mirror: true, sharp: 14, clear: .006, skip: ["gold"], hole: { side: [.16, .24, .5, 1.1] } } });
    const hem = curve([[-PI, .664, .709], [-2.4, .665, .7075], [-1.57, .656, .695], [-.8, .645, .681], [0, .641, .678], [.8, .653, .689], [1.57, .677, .7145], [2.4, .673, .712], [PI, .664, .709]]);
    const brim = (g, e) => { const q = cloth(hem(g)[e], g, new Vector3(), { inner, extra: .0018 }); return [i * q.x, q.y, q.z]; };
    f.grid("hem" + k, 36, [0, .1, .5, .9, 1], (u, v, p) => { const g = (u * 2 - 1) * PI, [y0, y1] = hem(g); cloth(mix(y0, y1, clamp((v - .1) / .8)), g, p, { inner, extra: v === 0 || v === 1 ? -.003 : .0018 }); p.x *= i; }, { skin: thigh, paint: { solid: 0xe9b049, shade: .7, gleam: [0xffe58c, 3, .1], strokes: [...[0, 1].map(e => [0xb8812f, [.0014], Array.from({ length: 37 }, (_, j) => brim((j / 18 - 1) * PI, e))]), ...[.02, PI - .02].map(g => [0xc48d38, [.0013], [brim(g, 0), brim(g, 1)]])] } });
    legs(f, w, i, k);
  });
}

function legs(f, w, i, k) {
  const rows = [[.07, .157, .062, .194, -.034], [.078, .157, .068, .2, -.0385], [.09, .1575, .0742, .2035, -.0425], [.105, .157, .0745, .1955, -.044], [.118, .156, .071, .168, -.0435], [.13, .1545, .061, .144, -.042], [.15, .151, .049, .1065, -.0375], [.17, .149, .044, .0835, -.0305], [.186, .148, .041, .0745, -.0255], [.19, .148, .043, .0715, -.028], [.213, .148, .043, .0705, -.028], [.217, .148, .04, .0675, -.026], [.264, .147, .0395, .0655, -.026], [.3, .1465, .0435, .069, -.031], [.345, .146, .049, .0745, -.0385], [.4, .144, .0575, .0835, -.049], [.44, .1425, .0628, .0925, -.0545], [.47, .1405, .0648, .0972, -.053], [.5, .139, .0645, .1005, -.049], [.545, .138, .0635, .101, -.046]];
  const on = loft(rows), spot = new Vector3(), at = (y, g, extra) => { on(y, g, spot, { extra }); return [spot.x * i, spot.y, spot.z]; };
  const piece = part => part.map(([y, x, r, a, b]) => [y, i * x, r, a, b]);
  f.ring("tabi" + k, piece(rows.slice(0, 9)), { sides: 28, rings: 14, cap: "bottom", skin: w.leg, paint: { axis: .156, front: 3, sharp: 8, only: ["ink"], skip: ["white", "silver", "cream"], near: 31, fill: BLACK, strokes: [[0x1b1a1f, [.0016], Array.from({ length: 9 }, (_, j) => at(mix(.076, .112, j / 8), 0, 0))]] } });
  f.ring("shin" + k, piece(rows.slice(8)), { sides: 24, rings: [0, .011, .075, .086, .217, .32, .444, .597, .708, .79, .875, 1], cap: false, skin: w.leg, paint: { solid: 0x353539 } });
  // White wraps are laced for real: two mirrored bands wind down the leg and cross over the shin.
  const white = { skin: w.leg, paint: { solid: 0xf4f1eb, shade: .7 }, sides: 6 }, knots = [.243, .291, .35, .414, .491], edge = [.25, .334, .362, .48];
  // Half turns run knot (middle of the back or front) - edge (side of the leg) - knot.
  const lace = curve([[-3, knots[0]], [-2.5, edge[0]], [-2, knots[1]], [-1.5, edge[1]], [-1, knots[2]], [-.5, edge[2]], [0, knots[3]], [.5, edge[3]], [1, knots[4]]]);
  [-1, 1].forEach((d, n) => f.tube(`lace${n}${k}`, Array.from({ length: 41 }, (_, j) => { const t = mix(-3, 1, j / 40); return at(lace(t)[0], d * t * PI, .001); }), [.0056, .0018], { ...white, up: [0, 1, 0], fixed: true, rings: 72 }));
  [[.2208, .005], [.2332, .005], [.4892, .011], [.5022, .011]].forEach(([y, tilt], n) => hoop(f, `wrap${n}${k}`, a => at(y + tilt * (.5 - .5 * cos(a)), a, .0015), [.0056, .0026], { ...white, points: 16, rings: 28, up: [0, 1, 0], fixed: true }));
  // Thong of the geta.
  const strap = [[.046, .0815], [.06, .0915], [.072, .1], [.085, .1085], [.0975, .116], [.11, .1225]].map(([z, y]) => { let a = 0, b = PI; for (let n = 0; n < 18; n++) { const g = (a + b) / 2; if (at(y, g, 0)[2] > z) a = g; else b = g; } return [y, a]; }).concat([[.1258, .76], [.1225, .44], [.1165, .17]]);
  f.tube("thong" + k, [...strap.map(([y, a]) => at(y, -a, .0004)), at(.1125, 0, .0004), ...strap.reverse().map(([y, a]) => at(y, a, .0004))], [.0076, .0022], { ...white, up: [0, 1, 0], fixed: true, rings: 56 });
  f.tube("toepost" + k, [at(.118, 0, 0), at(.109, 0, .0012), at(.1, 0, .0004)], t => [.0052 * (1 - .6 * t), .002], { ...white, up: [1, 0, 0], fixed: true, rings: 6 });
  const wood = { kind: METAL, skin: bone("foot" + k), paint: { mirror: true, axis: .157, sharp: 8, base: [WOOD, WOOD] } };
  f.ring("board" + k, [[.0475, i * .158, .073, .204, -.0475, 5], [.051, i * .158, .077, .209, -.052, 5], [.074, i * .158, .0785, .2105, -.0535, 5], [.0785, i * .158, .076, .208, -.051, 5]], { ...wood, sides: 32, rings: [0, .1, .87, 1] });
  [[.1295, .025], [.004, .0255]].forEach(([z, d], n) => f.ring(`tooth${n}${k}`, [[.0005, i * .157, .0525, z + d - .001, z - d + .001, 7], [.003, i * .157, .054, z + d, z - d, 7], [.05, i * .157, .054, z + d, z - d, 7]], { ...wood, sides: 24, rings: [0, .05, 1] }));
}

export const body = [head, vest, arms, wings, sash, hakama];
