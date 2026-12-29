// Kongo: red ogre guardian. Rows are read from docs/avatar-design/tpose-turnaround-oni-v6.png.
import { Vector3 } from "three";
import { CLOTH, HAIR, METAL, PI, SKIN, abs, bone, clamp, cos, curve, ease, max, min, mix, power, sin } from "../form.js";
import { both, calm, hand, hoop, loft, rimmed, visage } from "../parts.js";

const RED = 0xdb5b4d, DARK = 0x46454d, GOLD = 0xe9b44c, CORD = 0xa3233a, CLOTHRED = 0xb03442, ROPE = 0xf0dcc2, INK = 0x2b2a2f;
const skinned = { fill: RED }, GILT = { solid: GOLD, gilt: 1 }, LOCK = { mirror: true, loose: true, inset: .009, sharp: 9, only: ["dark"], skip: ["pale", "flesh", "red", "cord"], melt: .015, strand: [0x26262d, 0x35353f, 0x474854] }, HIDE = { only: ["dark", "black"], fill: DARK }, TWIST = n => ({ solid: 0xb32c3e, twist: n }), BRAID = { solid: 0xa42a38, shade: 1, gloss: .15 }, PLAIT = n => ({ solid: 0xae2036, braid: n, shade: .7 });

function head(f, w) {
  const skin = bone("head");
  // Shell of the face from chin to hairline, front and side read separately.
  const outline = curve([[1.883, .012], [1.888, .032], [1.9, .046], [1.92, .061], [1.94, .076], [1.96, .0855], [2.0, .0925], [2.05, .0945], [2.1, .095], [2.15, .092]]);
  const brow = curve([[1.883, .194], [1.89, .201], [1.905, .204], [1.92, .202], [1.93, .205], [1.94, .207], [1.948, .203], [1.956, .208], [1.965, .21], [1.985, .209], [2.01, .206], [2.024, .206], [2.038, .217], [2.05, .217], [2.08, .211], [2.1, .206], [2.15, .188]]);
  const snout = curve([[1.883, 0], [1.93, .001], [1.955, .003], [1.966, .013], [1.974, .0225], [1.984, .022], [2.0, .015], [2.018, .008], [2.035, .004], [2.055, 0], [2.15, 0]]);
  const rim = curve([[1.883, .15], [1.9, .125], [1.92, .1], [1.94, .076], [1.97, .068], [2.04, .062], [2.07, .035], [2.1, .04], [2.15, .08]]);
  visage(f, "face", { outline, brow, snout, rim, from: 1.8835, to: 2.149, nose: .0165, wedge: (t, y) => mix(.38, .58, ease(y, 1.92, 1.97)) * (1 - .35 * ease(y, 2.06, 2.12)) * t ** .95 },
    { rows: 46, thick: .006, skin, density: 1.7, soften: calm([2.0, .06], .4), paint: { front: 60, sharp: 14, mirror: true, top: 0, floor: { side: 1.9 }, hole: { front: [.035, .135, 2.088, 2.25], side: [.108, .2, 2.088, 2.25] } }, inner: { solid: 0xb8493f } });
  // Jaw and neck.
  f.ring("neck", [[1.83, 0, .14, .13, -.09], [1.87, 0, .106, .139, -.07], [1.9, 0, .09, .135, -.055], [1.93, 0, .083, .15, -.045], [1.96, 0, .083, .15, -.03], [2.0, 0, .08, .12, .0], [2.07, 0, .075, .1, .02]], { cap: false, sides: 24, rings: 10, kind: SKIN, skin: w.column, paint: { ...skinned, mirror: true, only: ["flesh"] } });
  both((i, k) => {
    f.lock("ear" + k, [[i * .088, 2.003, .0705], [i * .104, 2.0244, .0495], [i * .1195, 2.0425, .036], [i * .142, 2.0665, .0085]], .032, .0105, { root: .95, belly: .12, sharp: 1.5, sides: 10, up: [i * .75, -.15, .6], kind: SKIN, skin, density: 1.4, paint: { mirror: true, front: 2, only: ["flesh"], skip: ["dark", "black"], near: 5, base: [0xd4554a, 0xd4554a], shade: .5, melt: .04 } });
    f.tube("tusk" + k, [[i * .0485, 1.936, .167], [i * .051, 1.95, .1695], [i * .05, 1.9725, .172]], t => .0108 * (1 - t) ** .85 + .0006, { sides: 8, rings: 6, kind: SKIN, skin, paint: { solid: 0xf6efdc } });
    // Horns.
    const width = curve([[0, .028], [.16, .0315], [.24, .03], [.45, .0235], [.65, .0175], [.85, .0085], [1, .001]]);
    f.tube("horn" + k, [[i * .067, 2.1, .142], [i * .088, 2.137, .154], [i * .108, 2.18, .174], [i * .1195, 2.225, .183], [i * .1175, 2.265, .178], [i * .109, 2.3, .166], [i * .097, 2.328, .151]], t => width(t)[0], { sides: 14, rings: 20, kind: METAL, skin, density: 1.2, paint: { mirror: true, front: 2, skip: ["slate", "dim"], near: 2, base: [0xb9782b, 0xb9782b] } });
  });
  hair(f);
}

function hair(f) {
  const swing = p => { const e = ease(1.98 - p.y, 0, .22); return ["head", ease(p.y, 1.94, 2.06) + 1e-4, "hair", (1 - ease(p.y, 1.94, 2.06)) * (1 - e) + 1e-4, "hair1", e + 1e-4]; };
  const o = { kind: HAIR, skin: swing, paint: { mirror: true, loose: true, inset: .009, top: .3, only: ["dark"], skip: ["pale", "flesh"], seed: 0x35343c } };
  // Combed-back cap above the hairline.
  f.ring("cap", [[2.1, 0, .098, .2, -.11], [2.115, 0, .102, .2, -.11], [2.14, 0, .1055, .1895, -.1], [2.17, 0, .098, .162, -.082], [2.195, 0, .078, .122, -.07], [2.21, 0, .05, .08, -.05], [2.217, 0, .012, .03, -.02]], { ...o, sides: 34, rings: 14, skin: bone("head"), paint: { ...o.paint, skip: ["pale", "flesh", "brown", "gold"] },
    shape: (g, p) => { const widow = ease(cos(g), .3, .95) * ease(2.15 - p.y, 0, .05); p.y += .03 * widow * ease(abs(p.x), 0, .05); } });
  const corner = curve([[1.69, .004, -.21, -.19], [1.725, .07, -.268, -.15], [1.755, .13, -.28, -.13], [1.8, .18, -.27, -.12], [1.85, .197, -.254, -.12], [1.89, .204, -.231, -.12], [1.94, .201, -.214, -.09], [1.98, .19, -.2, -.08], [2.03, .18, -.18, -.06], [2.07, .175, -.16, -.04], [2.11, .154, -.134, -.02], [2.15, .114, -.102, 0], [2.18, .086, -.072, 0]]);
  f.ring("mane", [[1.69, 0, .004, -.178, -.21, 2, -.19], [1.705, 0, .035, -.16, -.245, 2, -.18], [1.725, 0, .07, -.125, -.268, 2, -.15], [1.755, 0, .13, -.1, -.28, 2, -.13], [1.8, 0, .18, -.07, -.27, 2.8, -.12], [1.85, 0, .197, -.065, -.254, 3.6, -.12], [1.89, 0, .204, -.052, -.231, 4, -.12], [1.94, 0, .201, .026, -.214, 4, -.09],
    [1.98, 0, .19, .05, -.2, 4, -.08], [2.03, 0, .18, .068, -.18, 4, -.06], [2.07, 0, .175, .085, -.16, 4, -.04], [2.11, 0, .154, .1, -.134, 3.4, -.02], [2.15, 0, .114, .115, -.102, 2.7, 0], [2.18, 0, .086, .11, -.072, 2.7, 0]], { ...o, sides: 56, rings: 34, soften: calm([1.95, -.08], .8), paint: { ...o.paint, geo: 1, front: 6, back: 6, side: 9, top: .01, sharp: 8, inset: .004 }, shape: (g, p) => {
    // A square corner behind keeps the profile and the back each on its own face; the light stays round.
    if (cos(g) < 0) { const [w, z, m] = corner(p.y), t = max(abs(p.x) / w, (m - p.z) / (m - z), .5), k = mix(1, 1 / t, .94 * ease(p.y, 1.76, 1.84) * (1 - ease(p.y, 2.1, 2.16))); p.x *= k; p.z = m + (p.z - m) * k; const a = p.x / w, b = (m - p.z) / (m - z); p.z += .02 * a * a * b * b; p.x *= 1 - .07 * b * b; }
    const comb = .0012 * (cos(g * 11 + p.y * 8) + .5 * cos(g * 19 - p.y * 6)) * ease(p.y, 1.57, 1.68); p.x += sin(g) * comb; p.z += cos(g) * comb;
    // Combed back behind the ears, so their tips stand clear.
    const k = ease(p.z, -.045, -.012) * ease(p.y, 1.925, 1.965) * (1 - ease(p.y, 2.09, 2.13)), side = max(.05, .122 - (p.z - .01) * .9);
    p.x = Math.sign(p.x) * mix(abs(p.x), min(abs(p.x), side), k);
  } });
  // Tufts carry their own painted strands, so they read as the same lock from every side.
  const DIM = [0x25252d, 0x2d2d37, 0x363641];
  const INKY = { near: 5, inset: .006, strand: DIM }, SWEPT = { ...INKY, side: 60, sharp: 8, top: 0, inset: .0055, melt: .001 };
  const flick = (name, line, wide, thick, up, paint, sharp = 1.35) => f.lock(name, line, wide, thick, { ...o, soften: calm([1.95, -.08], .65), up, root: .85, belly: .2, sharp, sides: 10, rings: 16, paint: { ...LOCK, geo: 1, ...paint } });
  flick("top", [[.004, 2.165, .15], [.008, 2.192, .11], [.016, 2.211, .066], [.028, 2.223, .034], [.034, 2.238, .012]], .03, .018, [0, 1, .3]);
  flick("top2", [[-.02, 2.165, .15], [-.026, 2.196, .1], [-.03, 2.213, .062], [-.034, 2.219, .036], [-.03, 2.228, .02]], .018, .014, [0, 1, .3]);
  both((i, k) => {
    // Tufts broad from the front leave the outline at the sides; tufts broad from the side leave it at the back. Every tip turns up.
    flick("s1" + k, [[i * .05, 2.165, -.0], [i * .092, 2.146, -.02], [i * .13, 2.116, -.045], [i * .162, 2.1, -.068], [i * .198, 2.109, -.095]], .031, .016, [0, 0, 1], SWEPT);
    flick("s2" + k, [[i * .07, 2.09, -.04], [i * .115, 2.056, -.06], [i * .155, 2.02, -.084], [i * .19, 1.998, -.105], [i * .23, 2.007, -.135]], .037, .018, [0, 0, 1], SWEPT);
    flick("s3" + k, [[i * .08, 2.02, -.08], [i * .13, 1.978, -.1], [i * .175, 1.935, -.122], [i * .213, 1.913, -.145], [i * .256, 1.924, -.172]], .041, .019, [0, 0, 1], SWEPT);
    flick("s4" + k, [[i * .09, 1.95, -.1], [i * .158, 1.87, -.12], [i * .19, 1.81, -.145], [i * .17, 1.742, -.165]], .046, .024, [i * .5, .2, -1]);
  });
  // [centre line from the crown to the tip, half width] down the back of the head.
  [[[.0, 2.186, -.02], [.0, 2.182, -.065], [.0, 2.183, -.105], [.0, 2.204, -.14], .024], [[.0, 2.13, -.07], [.0, 2.096, -.135], [.0, 2.069, -.185], [.0, 2.065, -.213], [.0, 2.089, -.237], .036], [[.0, 2.04, -.11], [.0, 2.0, -.18], [.0, 1.973, -.225], [.0, 1.964, -.258], [.0, 1.984, -.289], .038], [[.0, 1.945, -.14], [.0, 1.9, -.205], [.0, 1.872, -.252], [.0, 1.853, -.29], [.0, 1.868, -.326], .039]]
    .forEach((q, n) => flick("b" + n, q.slice(0, -1), q.at(-1), n ? .0008 : .0016, [1, 0, 0], { ...INKY, side: 400, back: n ? 60 : 4e4, front: .004, sharp: 2, top: 0, inset: .005, melt: .001 }));
  // Lower edge of the mane: one long tail between two shorter ones.
  flick("tail", [[.0, 1.9, -.19], [.0, 1.81, -.23], [.0, 1.72, -.238], [.0, 1.64, -.216], [-.003, 1.561, -.18]], .104, .036, [0, 0, -1], { back: 400, only: ["dark", "ink", "slate"] }, 1.7);
  both((i, k) => {
    flick("d2" + k, [[i * .08, 1.86, -.165], [i * .112, 1.785, -.2], [i * .105, 1.72, -.212], [i * .077, 1.65, -.205]], .058, .026, [i * .2, 0, -1], { back: 400, side: 120, only: ["dark", "ink", "slate"] });
  });
  // Inner lock along the spine, then the swept tips that show in profile below the shoulder.
  flick("c0", [[0, 1.8, -.18], [0, 1.73, -.188], [0, 1.66, -.187], [0, 1.588, -.176]], .04, .05, [1, 0, 0], { back: 400, strand: DIM });
  flick("c1", [[0, 1.83, -.2], [0, 1.77, -.254], [0, 1.715, -.272], [0, 1.662, -.281]], .03, .03, [1, 0, 0], { back: 400, strand: DIM });
  flick("c2", [[0, 1.74, -.21], [0, 1.67, -.226], [0, 1.62, -.231], [0, 1.576, -.25]], .028, .02, [1, 0, 0], { back: 400, strand: DIM });
}

const TRUNK = [[1.3, 0, .197, .262, -.065, 2.2], [1.36, 0, .1945, .271, -.052, 2.2], [1.42, 0, .1965, .275, -.057, 2.2], [1.46, 0, .2115, .279, -.075, 2.2], [1.5, 0, .237, .28, -.1, 2.2], [1.54, 0, .257, .2825, -.122, 2.2], [1.575, 0, .272, .277, -.137, 2.2], [1.6, 0, .28, .2885, -.142, 2.3], [1.64, 0, .286, .29, -.148, 2.3],
    [1.68, 0, .282, .278, -.15, 2.3], [1.72, 0, .27, .254, -.148, 2.2], [1.76, 0, .25, .21, -.142], [1.8, 0, .218, .165, -.13], [1.835, 0, .172, .145, -.112], [1.865, 0, .124, .138, -.09], [1.885, 0, .1, .134, -.07]];

// Lines of the cords on the skin: crossing behind, and hanging over the chest.
const RIBS = loft(TRUNK), CHEST = [[-.17, 1.713, .194], [-.12, 1.695, .245], [-.06, 1.681, .275], [0, 1.6765, .279], [.06, 1.681, .275], [.12, 1.695, .245], [.17, 1.713, .194]];
const CROSS = i => [[.172, 1.726], [.1, 1.678], [.01, 1.622], [-.08, 1.574], [-.17, 1.537], [-.225, 1.522]].map(([a, y]) => {
  const x = i * a, p = RIBS(y, PI / 2, new Vector3());
  RIBS(y, PI - Math.asin(clamp(abs(x) / p.x, 0, 1) ** 1.12), p, { extra: .004 });
  return [x, y, p.z + .008 * Math.exp(-((x / .03) ** 2))];
});

function torso(f, w) {
  f.ring("trunk", TRUNK, { sides: 56, rings: 34, cap: false, kind: SKIN, skin: w.trunk, density: 1.1,
    shape: (g, p) => {
      // Chest and belly are cut by the middle line and the lower edge of the pectorals.
      const c = max(0, cos(g)), mid = Math.exp(-((p.x / .02) ** 2)), pec = ease(p.y, 1.56, 1.6) * (1 - ease(p.y, 1.68, 1.74));
      p.z -= c * mid * (.008 * (1 - pec) + .02 * pec) * ease(p.y, 1.34, 1.4) + c * .008 * Math.exp(-(((p.y - 1.563 + .25 * abs(p.x) ** 2) / .012) ** 2));
      p.z -= .027 * c * ease(abs(p.x), .1, .175) * ease(p.y, 1.55, 1.61) * (1 - ease(p.y, 1.72, 1.79));
      // Shoulder blades and spine.
      const b = max(0, -cos(g)); p.z += b * .014 * Math.exp(-((p.x / .03) ** 2)) * ease(p.y, 1.36, 1.5);
    }, paint: { top: .1, mirror: true, hole: { side: [[-.13, .125, 1.53, 1.95], [.18, .285, 1.615, 1.79]], back: [[.14, .26, 1.68, 1.77], [-.19, .19, 1.62, 1.92]], front: [[-.09, .09, 1.652, 1.7], [.03, .17, 1.66, 1.72], [.135, .215, 1.6, 1.755], [.12, .23, 1.75, 1.87]] }, only: ["flesh"], skip: { front: ["cord"], back: ["cord"], side: ["cord"], top: ["cord", "brown", "black"] }, near: 9, fill: RED, strokes: [CROSS(-1), CROSS(1), CHEST].map(line => [0xbd463b, [.0125], line]) } });
  // The cords behind hug the ribs and vanish into the armpits.
  both((i, k) => f.tube("sling" + k, [...CROSS(i), [i * -.242, 1.529, .012], [i * -.252, 1.552, .032], [i * -.236, 1.6, .045]], [.0108, .009], { sides: 10, rings: 44, up: [0, 1, 0], skin: w.trunk, density: 1.7, paint: PLAIT(36) }));
  both((i, k) => {
    f.limb("arm" + k, i, [[.15, 1.8, 1.54, .16, -.128], [.2, 1.806, 1.55, .15, -.13], [.25, 1.804, 1.578, .135, -.126], [.3, 1.8, 1.594, .124, -.12], [.35, 1.794, 1.581, .116, -.114], [.4, 1.785, 1.5755, .112, -.108], [.45, 1.772, 1.583, .108, -.1], [.5, 1.758, 1.6005, .105, -.094], [.54, 1.75, 1.603, .104, -.09], [.58, 1.742, 1.6, .094, -.076], [.6, 1.73, 1.61, .082, -.064], [.62, 1.72, 1.62, .07, -.05]],
      { sides: 28, rings: 20, kind: SKIN, skin: w.arm, paint: { top: .5, hole: { back: [.15, .26, 1.685, 1.765], front: [.12, .23, 1.75, 1.87] }, only: ["flesh"], skip: ["cord", "dark", "black"], near: 9, fill: RED } });
    gauntlet(f, w, i, k);
    pauldron(f, i, k);
  });
  // Rosary.
  const chest = bone("chest");
  [[.068, 1.7625, .209, .0322], [.1135, 1.786, .195, .0325], [.144, 1.82, .161, .0322], [.1565, 1.8575, .11, .0312], [.151, 1.8885, .053, .0295], [.147, 1.9, .002, .0285], [.138, 1.9, -.043, .0275]].forEach(([x, y, z, r], n) => both((i, k) => f.ball(`bead${n}${k}`, [i * x, y, z], [r, r, r], { sides: 14, rows: 9, kind: METAL, skin: chest, density: .7, paint: { solid: 0x744c36, bead: .7 } })));
  f.ball("goldbead", [0, 1.7525, .243], [.0395, .0395, .0385], { sides: 18, rows: 12, kind: METAL, skin: chest, paint: { solid: GOLD, gilt: 1 } });
  // Braided cord across the chest with its two tassels.
f.tube("cord", CHEST, [.0112, .0095], { sides: 10, rings: 36, up: [0, 1, 0], kind: CLOTH, skin: w.trunk, density: 1.7, paint: PLAIT(26) });
  const tie = { kind: CLOTH, skin: chest, paint: { front: 3, side: 0, only: ["red"], base: [CORD, CORD] } };
  both((i, k) => {
    // Rosette knot of the braid with a bound tassel under it.
    f.ball("tie" + k, [i * .1775, 1.7135, .207], [.0185, .0215, .027], { ...tie, paint: { ...tie.paint, side: 1 }, sides: 16, rows: 12 });
    hoop(f, "rosette" + k, a => [i * (.1775 + sin(a) * .0182), 1.7135 + cos(a) * .0182, .2165], .0068, { points: 12, rings: 32, sides: 8, up: [0, 0, 1], skin: chest, paint: { solid: 0xae2036, twist: 9 } });
    hoop(f, "clasp" + k, a => [i * (.186 + sin(a) * .0135), 1.737 + cos(a) * .0125, .174 - .012 * cos(a)], [.0058, .0072], { points: 12, rings: 24, sides: 7, kind: METAL, skin: chest, up: [0, 0, 1], paint: { solid: 0xdca23f, gilt: .95 } });
    f.ring("tassel" + k, [[1.62, i * .1795, .0255, .253, .208], [1.629, i * .1795, .0275, .256, .208], [1.655, i * .179, .0245, .254, .206], [1.677, i * .1785, .018, .247, .204], [1.689, i * .178, .0125, .24, .206], [1.696, i * .1775, .0125, .236, .206]], { ...tie, sides: 26, rings: 10, density: 1.8, paint: { solid: 0xb82a40, pleat: 13, shade: .7 }, shape: (g, p) => { p.y += .0045 * cos(g * 11) * ease(1.641 - p.y, 0, .02); } });
    hoop(f, "bind" + k, a => [i * .178 + sin(a) * .0125, 1.69, .222 + cos(a) * .0165], .0046, { points: 10, rings: 16, sides: 6, up: [0, 1, 0], skin: chest, paint: TWIST(9) });
  });
}

function gauntlet(f, w, i, k) {
  const rows = [[.594, 1.75, 1.589, .1, -.079], [.6, 1.76, 1.586, .104, -.082], [.625, 1.766, 1.583, .105, -.082], [.65, 1.7635, 1.585, .104, -.08], [.7, 1.7525, 1.602, .094, -.073], [.75, 1.7345, 1.6175, .078, -.061], [.79, 1.7235, 1.6265, .066, -.05], [.81, 1.7205, 1.6295, .062, -.044]];
  const dark = { ...HIDE, front: 1, back: 1, side: .1 };
  // Sleeve of the bracer; the cords lie on it and pass under the upper plate.
  f.limb("bracer" + k, i, rows.map(([x, top, low, a, b]) => [x, top - .011, low, a - .006, b + .006]), { sides: 28, rings: 18, lining: true, thick: .008, skin: w.arm, paint: dark, inner: { solid: INK } });
  [.6325, .65].forEach((x, n) => hoop(f, `wrap${k}${n}`, a => [i * x, 1.6685 + cos(a) * .0855, .0115 + sin(a) * .086], .0078, { points: 14, rings: 28, sides: 7, up: [1, 0, 0], skin: w.arm, paint: BRAID }));
  const at = curve(rows), low = curve([[.58, .8], [.6, 1.13], [.62, 1.2], [.7, 1.24], [.76, 1.36], [.8, 1.45]]);
  const over = (x, g, p, extra = 0) => { const [top, bottom, a, b] = at(max(x, .594)), cy = (top + bottom) / 2; return p.set(i * x, cy + cos(g) * ((top - bottom) / 2 + extra), (a + b) / 2 + sin(g) * ((a - b) / 2 + extra)); };
  f.grid("bracket" + k, 22, 12, (u, v, p) => { const x = mix(.582, .802, v); return over(x, (u * 2 - 1) * low(x)[0], p, .002); }, { closed: false, flip: i < 0, thick: .008, kind: METAL, skin: w.arm, paint: { solid: 0x4a4a52, gloss: .05, shade: .6 }, inner: { solid: INK } });
  const gold = { kind: METAL, skin: w.arm, paint: GILT }, spot = (x, g, e) => over(x, g, new Vector3(), e).toArray(), reach = [.8, .76, .7, .64, .605, .588].map(x => [x, low(x)[0]]);
  f.tube("bracketrim" + k, [...reach.map(([x, g]) => spot(x, g, .004)), ...[.55, 0, -.55].map(g => spot(.582, g, .004)), ...reach.map(([x, g]) => spot(x, -g, .004)).reverse(), ...[-1, -.5, 0, .5, 1].map(g => spot(.802, g, .004))], t => { const e = 1 - ease(abs(t - .5), .12, .44); return [mix(.005, .0078, e), mix(.0066, .0112, e)]; }, { ...gold, up: [0, .3, 1], loop: true, rings: 80, sides: 8 });
  hoop(f, "band" + k, a => [i * (.806 + .006 * cos(a)), 1.676 + cos(a) * .0495, .009 + sin(a) * .0575], [.0112, .0062], { ...gold, up: [1, 0, 0], points: 14, rings: 28, sides: 8 });
  // Plate over the back of the hand, tapering to a rounded end.
  const gaps = { crease: [0x6c1c20, .895, .0026, .05, .0155, -.0195, -.0575], shade: 1, gloss: .1, even: 1 };
  const back = (t, s, p, e = 0) => { const half = .046 * Math.sqrt(max(.0004, 1 - max(0, (t - .855) / .0472) ** 2)); return p.set(i * t, mix(1.7225, 1.7135, (t - .805) / .097) - .011 * s * s * (half / .046) + e, .006 + s * half); };
  f.grid("guard" + k, 12, 8, (u, v, p) => back(mix(.805, .902, v), u * 2 - 1, p), { closed: false, flip: i < 0, thick: .007, kind: METAL, skin: bone("wrist" + k), paint: { solid: 0x4a4a52, gloss: .12 }, inner: { solid: INK } });
  const lip = [.806, .812, .835, .858, .876, .89, .899], point = (t, s) => back(t, s, new Vector3(), -.001).toArray();
  f.tube("guardrim" + k, [...lip.map(t => point(t, 1)), point(.902, 0), ...lip.map(t => point(t, -1)).reverse(), point(.805, -.5), point(.805, 0), point(.805, .5)], [.0052, .0066], { ...gold, skin: bone("wrist" + k), up: [0, 1, 0], fixed: true, loop: true, rings: 52, sides: 7 });
  f.limb("cuff" + k, i, [[.792, 1.715, 1.622, .061, -.052], [.814, 1.719, 1.618, .069, -.052], [.827, 1.719, 1.619, .069, -.048]], { sides: 24, rings: 5, lining: true, thick: .005, skin: bone("wrist" + k), paint: { solid: 0x40343d, shade: .8 }, inner: { solid: INK } });
  hand(f, w, i, k, { y: 1.683, z: .006, size: 1.8, tall: 1.42, taper: .36, spread: .12, paint: { solid: 0xe2624f, nail: 0x3d3b46, nailfrom: .93, ...gaps }, skin: RED, root: .875, reach: 1.07,
    fingers: [[.0166, .797], [-.0055, .8085], [-.0289, .8], [-.0517, .784, .87]], cover: { solid: 0xe2624f, ...gaps },
    palm: [[.818, 1.7, 1.644, .044, -.03], [.834, 1.708, 1.632, .053, -.046], [.86, 1.711, 1.63, .062, -.059], [.883, 1.71, 1.636, .061, -.073], [.899, 1.706, 1.647, .055, -.074], [.911, 1.699, 1.659, .043, -.063]],
    girth: 1.12, thumbnail: { nailto: [0, .5, .866] },
    thumb: [[.841, 1.669, .016], [.863, 1.662, .047], [.893, 1.657, .0665], [.924, 1.659, .0695], [.96, 1.663, .068]] });
}

// Lamellar shoulder guard: an arch along the arm whose ends hang lower in front and behind.
function pauldron(f, i, k) {
  const skin = bone("plate" + k), top = curve([[0, 1.8605], [.1, 1.8545], [.35, 1.852], [.6, 1.839], [.85, 1.8155], [1, 1.796]]), deep = curve([[-.06, .15], [.05, .152], [.11, .164], [.5, .166], [1, .161]]);
  const at = (v, g, p, extra = 0) => {
    const [y] = top(max(v, 0)), [r] = deep(v), c = cos(g), drop = mix(.146, .14, v);
    return p.set(i * (mix(.196, .505, v) + mix(.05, .04, v) * c), y - drop + (drop + extra) * c, .001 + (r + extra) * sin(g));
  };
  const bend = 1.5;
  const seat = (v, g) => { const tier = [.262, .502, .742].reduce((n, q) => n + (v > q ? 1 : 0), 0), t = clamp((v - [0, .262, .502, .742][tier]) / .24); return at(v, g, new Vector3(), .004 + .006 * (1 - t)).toArray(); };
  const seams = [.262, .502, .742].map(v => [0x202128, [.0028, .0028], Array.from({ length: 13 }, (_, n) => at(v, mix(-1.42, 1.42, n / 12), new Vector3(), .007).toArray())]);
  // Stitches: a dot after each seam and a long one before the next.
  const stitch = [-1.2, -.8, -.38, 0, .38, .8, 1.2].flatMap(g => [0, .262, .502, .742].flatMap(v => abs(g) < .3 ? [[v + .022, v + .036, .0074], [v + .066, v + .222, .0062]] : abs(g) < .5 ? [[v + .03, v + .058, .0068], [v + .1, v + .216, .0062]] : [...(v ? [[v + .038, v + .05, .0078]] : []), [v + .125, v + (v > .7 ? .185 : .208), .0062]]).map(([a, b, wide]) => [wide, [0, .25, .5, .75, 1].map(t => seat(mix(a, b, t), g))]));
  // Lower ends of the plates: a gilt line on the first, dark iron on the next two.
  const foot = [-1, 1].flatMap(q => [[0x2f2e35, [.0085], [-.05, .1, .3, .5, .7]], [0xc08a3e, [.0032], [.0, .1, .2, .25]]].map(([hue, wide, line], n) => [hue, wide, line.map(v => at(v, q * (n ? 1.385 : 1.44), new Vector3(), .008).toArray())]));
  const laces = [...stitch.map(([wide, line]) => [0x4d1015, [wide], line]), ...stitch.map(([wide, line]) => [0xbc2829, [wide - .0016], line])];
  f.grid("plate" + k, 26, [-.055, 0, .05, .08, .11, .18, .26, .265, .3, .5, .505, .54, .74, .745, .78, .94, 1], (u, v, p) => {
    const tier = [.262, .502, .742].reduce((n, q) => n + (v > q ? 1 : 0), 0), start = [0, .262, .502, .742][tier], t = clamp((v - start) / .24);
    at(v, (u * 2 - 1) * (bend - .045 - .03 * ease(v, .35, .75)), p, .004 + .006 * (1 - t));
  }, { closed: false, flip: i < 0, thick: (u, v) => rimmed(.012)(u, (v + .055) / 1.055), kind: METAL, skin, density: 1.15, paint: { side: 0, sharp: 5, mirror: true, near: 17, skip: { front: ["red"], back: ["red"] }, strokes: [...foot, ...seams, ...laces] }, inner: { solid: INK } });
  // Red cords along the seams, seen end-on from the side.
  [.502, .742].forEach((v, n) => f.tube(`cord${n}${k}`, Array.from({ length: 13 }, (_, j) => at(v + .012, mix(-.62, .62, j / 12), new Vector3(), .0095).toArray()), .0013, { kind: CLOTH, skin, up: [1, 0, 0], rings: 24, sides: 5, paint: { solid: 0x86202a, shade: .5 } }));
  const gold = { kind: METAL, skin, up: [1, 0, 0], paint: GILT };
  [[.0, "in", [.0188, .0155]], [1, "out", [.0178, .0142]]].forEach(([v, n, r]) => f.tube(`edge${n}${k}`, Array.from({ length: 15 }, (_, j) => { const g = mix(-bend - .015, bend + .015, j / 14), [x, y, z] = at(v, g, new Vector3(), v ? .001 : .005).toArray(); return [v ? x : x - i * (.004 + .013 * (1 - cos(g))), y, z]; }), t => r.map(q => q * Math.sqrt(clamp(min(t, 1 - t) / .012 + .3))), { ...gold, rings: 28, sides: 8 }));
  f.ball("rivet" + k, at(.058, 1.166, new Vector3(), .009).toArray(), [.0078, .0078, .0072], { ...gold, sides: 12, rows: 8 });
  hoop(f, "buckle" + k, a => [i * (.189 + sin(a) * .0265), 1.735 + cos(a) * .0155, -.156 + .004 * sin(a)], [.0105, .0125], { points: 12, rings: 24, sides: 7, kind: METAL, skin, up: [0, 0, 1], paint: { solid: 0xdca23f, gilt: .95 } });
}

function waist(f, w) {
  const hips = bone("hips"), wide = w.column;
  // Belt whose upper rim opens like a collar and laps over itself behind, rope over it.
  const rim = s => .032 * ease(s, .12, .75) - .008 - .016 * Math.exp(-(((s - .11) / .05) ** 2)) - .012 * Math.exp(-(((2 - s) / .03) ** 2));
  f.ring("belt", [[1.238, 0, .2265, .2745, -.088, 2.2], [1.246, 0, .2295, .279, -.09, 2.2], [1.262, 0, .2265, .275, -.088, 2.2], [1.29, 0, .212, .27, -.075, 2.2], [1.325, 0, .2085, .277, -.071, 2.2], [1.334, 0, .2075, .28, -.072, 2.2], [1.338, 0, .205, .277, -.07, 2.2]], { density: 1, sides: 44, rings: 12, cap: false, lining: true, thick: .008, kind: METAL, skin: wide,
    shape: (g, p, u, t) => { const s = 1 - cos(g); p.y += t > .5 ? rim(s) : .021 * ease(s, .1, 1.6); }, paint: { solid: 0x99652f, gloss: .12, shade: 1 }, inner: { solid: 0x7d5326 } });
  hoop(f, "beltrim", a => { const s = 1 - cos(a); return [power(sin(a), 2 / 2.2) * .2065, 1.336 + rim(s), .1045 + power(cos(a), 2 / 2.2) * .1755]; }, [.0038, .0036], { kind: METAL, skin: wide, up: [0, 1, 0], points: 40, rings: 80, sides: 7, paint: { solid: GOLD, gilt: .84 } });
  hoop(f, "beltfoot", a => [power(sin(a), 2 / 2.2) * .229, 1.244 + .021 * ease(1 - cos(a), .1, 1.6), .0945 + power(cos(a), 2 / 2.2) * .184], .0052, { kind: METAL, skin: wide, up: [0, 1, 0], points: 28, rings: 56, sides: 7, paint: { solid: GOLD, gilt: .78 } });
  // Sacred rope: three strands laid round a dark core.
  const course = (t, out, y) => { const a = t * 2 * PI, h = 1 - cos(a); return [sin(a) * (.2045 + out), 1.281 + .0175 * min(h, 1) + .001 * max(0, h - 1) + y, .0925 + cos(a) * (.1785 + out)]; }, laid = { loop: true, fixed: true, skin: hips };
  f.tube("core", Array.from({ length: 24 }, (_, j) => course(j / 24, 0, 0)), .027, { ...laid, up: [0, 1, 0], rings: 40, sides: 6, paint: { solid: 0x8f6a48 } });
  [0, 1, 2].forEach(n => f.tube("rope" + n, Array.from({ length: 72 }, (_, j) => { const t = j / 72, a = (n / 3 + 6 * t) * 2 * PI, k = 1 - .06 * ease(1 - cos(t * 2 * PI), .6, 1.8); return course(t, sin(a) * .0145 * k, cos(a) * .0175 * k); }), t => .0232 * (1 - .06 * ease(1 - cos(t * 2 * PI), .6, 1.8)), { ...laid, up: [0, 1, 0], rings: 112, sides: 11, paint: { solid: 0xf6e4cc, shade: 1, fibre: 8, groove: [n / 3, -6] } }));
  const rope = { skin: hips, paint: { mirror: true, front: 2, inset: .001, skip: ["brass"], near: 3 } };
  both((i, k) => {
    f.tube("end" + k, k ? [[.04, 1.268, .285], [.064, 1.252, .281], [.0735, 1.23, .262], [.068, 1.205, .254]] : [[-.04, 1.268, .288], [-.064, 1.252, .3], [-.077, 1.23, .303], [-.0745, 1.204, .299]], t => .0195 - .003 * t, { ...rope, rings: 10, sides: 10 });
    // Folded paper streamer: three leaves standing between front and side, joined behind by the folds.
    const leaves = k ? [[[.087, 1.2215, .2667], [.1225, 1.183, .2392], [.0787, 1.136, .2867], [.0527, 1.169, .3027]], [[.1061, 1.141, .2647], [.1391, 1.1055, .2437], [.0956, 1.037, .2947], [.0683, 1.0675, .3117]], [[.1191, 1.0645, .2747], [.1529, 1.029, .2467], [.11, .961, .2967], [.073, .996, .3247]]]
      : [[[-.0467, 1.1766, .3420], [-.072, 1.2175, .3140], [-.1196, 1.1746, .3020], [-.1001, 1.1335, .3280]], [[-.0558, 1.1015, .3580], [-.0793, 1.1395, .3280], [-.1313, 1.0745, .3140], [-.1118, 1.0425, .3440]], [[-.0584, 1.0282, .3690], [-.085, 1.0645, .3390], [-.1444, 1.0034, .3210], [-.1079, .9605, .3520]]];
    const folds = k ? [[[.1125, 1.1735, .2475], [.1061, 1.139, .2597], [.0813, 1.0907, .2917], [.0636, 1.1102, .2987]], [[.121, 1.085, .2537], [.1191, 1.0645, .2697], [.0956, 1.02, .2877], [.0745, 1.0365, .3057]]]
      : [[[-.085, 1.146, .3160], [-.0793, 1.137, .3200], [-.105, 1.09, .3080], [-.107, 1.118, .3080]], [[-.09, 1.074, .3260], [-.085, 1.062, .3300], [-.118, 1.022, .3200], [-.121, 1.045, .3160]]];
    [...leaves, ...folds].forEach((q, n) => {
      const c = q.map(a => new Vector3(...a)), back = n > 2;
      f.grid(`paper${k}${n}`, 1, 1, (u, v, p) => p.copy(c[0]).lerp(c[1], u).lerp(new Vector3().copy(c[3]).lerp(c[2], u), v), { closed: false, flip: !k === false, thick: back ? .002 : .004, density: .9,
        skin: p => { const s = clamp((1.215 - p.y) / .042, 0, 4.999), m = Math.floor(s); return [`tail${k}${m}`, 1 - (s - m), `tail${k}${m + 1}`, s - m + 1e-4]; }, paint: back ? { solid: 0xefe6de, shade: .2, hem: [0xa08f86, .07, .07] } : { front: 1, side: 0, shade: 0, inset: .003, only: ["pale", "silver"], base: [0xfdf8f2, 0xfdf8f2], hem: [0xa08f86, .055, .055] } });
    });
  });
  f.ball("knot", [0, 1.279, .288], [.0545, .0525, .037], { ...rope, sides: 24, rows: 14 });
  skirt(f, w);
}

function skirt(f, w) {
  const drape = p => { const k = p.x > 0 ? 1 : 0, down = .62 * ease(1.12 - p.y, 0, .3), side = ease(abs(p.x), .0, .1) * .5 + .5; return ["hips", 1 - down, "leg" + k, down * side + 1e-5, "leg" + (1 - k), down * (1 - side) + 1e-5]; };
  f.ring("kilt", [[1.02, 0, .16, .236, -.09, 2], [1.1, 0, .17, .24, -.09, 2], [1.16, 0, .18, .243, -.09, 2], [1.2, 0, .2, .25, -.088, 2], [1.24, 0, .216, .256, -.078, 2.2], [1.285, 0, .21, .262, -.075, 2.2]], { sides: 40, rings: 6, cap: false, skin: drape, density: 1.6, paint: { solid: 0xbd2f43, pleat: 84 } });
  // Outer line of the side guards. g runs from the front edge over the side to the back edge.
  const line = curve([[.74, .2085, .362, .219, -.15], [.78, .2025, .368, .218, -.148], [.8, .1995, .3805, .218, -.146], [.95, .169, .344, .212, -.123], [1.05, .146, .303, .21, -.105], [1.1, .1335, .281, .211, -.097], [1.15, .1225, .2595, .218, -.088], [1.2, .113, .2425, .228, -.076], [1.25, .103, .222, .234, -.062]]);
  const side = (y, g, p, extra) => {
    const [x0, x1, z0, z1] = line(y), s = power(sin(g), 1.4), c = power(cos(g), 1.4);
    return p.set(x0 + (x1 - x0) * s + extra * s, y, (z0 + z1) / 2 + ((z0 - z1) / 2 + extra * .5) * c);
  };
  // Four tiers, each one lapping over the foot of the tier above. The ledges sit on the painted silver edges.
  const ledge = [0, .321, .548, .773, 1], steps = [0, .01, .16, ...ledge.slice(1, 4).flatMap(e => [e - .02, e, e + .012, e + .11]), .985, 1];
  const lift = v => { const n = ledge.findLastIndex((e, j) => j < 4 && v > e + 1e-4 || !j), t = (v - ledge[n]) / (ledge[n + 1] - ledge[n]); return .003 + .0095 * t; };
  both((i, k) => {
    const flip = i < 0, metal = { closed: false, flip, thick: rimmed(.011), kind: METAL, skin: drape, inner: { solid: INK } };
    const low = g => mix(.732, .733, (1 - cos(g)) / 2) + .047 * sin(g), high = 1.264, ends = [0, .006, .015, .03, .05], rows = [...ends, ...Array.from({ length: 19 }, (_, j) => mix(.09, .91, j / 18)), ...ends.map(e => 1 - e).reverse()];
    const corner = u => { const d = max(0, 1 - min(u, 1 - u) / .05); return .008 * (1 - Math.sqrt(1 - d * d)); };
    f.grid("guardside" + k, rows, 10, (u, v, p) => { const g = u * PI; side(mix(low(g) + corner(u), high, v), g, p, .002); p.x *= i; p.z -= .017 * max(0, cos(g)) * (1 - ease(p.y, 1.12, 1.2)); }, { ...metal, paint: { tiles: [.055, .05, .027, 1.2, .05] } });
    // Gilt frame: along the lower edge from the back, round the corner and up the front edge.
    f.tube("guardpost" + k, [...[3, 2.6, 2.1, 1.6, 1.1, .7, .4, .15].map(g => { const p = side(low(g) + .0095, g, new Vector3(), .004); return [i * p.x, p.y, p.z - .017 * max(0, cos(g)) + .006 * cos(g)]; }), ...[.76, .8, .9, 1, 1.1, 1.18, 1.25].map(y => { const [x, , z] = line(min(y, 1.25)); return [i * (x + .001), y, z - .009 + .016 * ease(y, 1.1, 1.24)]; })], [.0098, .0098], { rings: 56, sides: 8, up: [0, 0, 1], kind: METAL, skin: drape, paint: GILT });
    // Four-tier tasset.
    const lowT = g => mix(.881, .885, (1 - cos(g)) / 2) + .058 * sin(g), highT = g => mix(1.18, 1.206, (1 - cos(g)) / 2) + .019 * sin(g), span = (u, v) => mix(mix(.25, .36, v), mix(2.74, 2.61, v), u);
    f.grid("tasset" + k, 20, steps, (u, v, p) => { const g = span(u, v); side(mix(lowT(g) - .006, highT(g), v), g, p, (.016 + lift(v)) * (1 - .8 * ease(v, .86, 1))); p.x *= i; }, { ...metal, density: 1.15, paint: { copy: { of: "tassetback", cells: [0, 1, 2, 3, 4] } } });
  });
  // Red cloth behind the front tasset, folded back at both edges.
  f.grid("lap", 10, 6, (u, v, p) => { const s = u * 2 - 1, y = mix(.868, 1.16, v), e = abs(s); return p.set(s * .124, y, mix(.317, .276, v) - .07 * s * s - .055 * ease(e, .8, 1)); }, { closed: false, thick: .004, skin: p => { const down = .5 * ease(1.1 - p.y, 0, .25), k = ease(p.x, -.1, .1); return ["hips", 1 - down, "leg1", down * k + 1e-5, "leg0", down * (1 - k) + 1e-5]; }, paint: { solid: 0x842234, shade: .8 } });
  // Front and back tassets.
  [[1, "front", curve([[.85, .1415, .333], [.95, .1355, .322], [1.05, .1255, .31], [1.17, .1145, .296]]), .859, 1.17], [-1, "back", curve([[.86, .1515, .192], [.95, .1465, .173], [1.05, .1385, .144], [1.19, .124, .105]]), .868, 1.187]].forEach(([d, name, shape, y0, y1]) => {
    const plate = (y, u, p, extra) => { const [x, z] = shape(y), s = u * 2 - 1; return p.set(s * x, y, d * (z - (d > 0 ? .084 : .056) * s * s + extra)); };
    const skin = p => { const down = .5 * ease(1.1 - p.y, 0, .25), k = ease(p.x, -.1, .1); return ["hips", 1 - down, "leg1", down * k + 1e-5, "leg0", down * (1 - k) + 1e-5]; };
    f.grid("tasset" + name, 16, steps, (u, v, p) => plate(mix(y0 - .004 + .008 * abs(u * 2 - 1) ** 3, y1, v), u, p, lift(v)), { closed: false, flip: d < 0, thick: rimmed(.012), kind: METAL, skin, density: 1.1, paint: d < 0 ? { front: 0, side: 0, base: [DARK, DARK] } : { copy: { of: "tassetback", cells: [0, 1, 2, 3, 4] } }, inner: { solid: INK } });
  });
}

// Straw cords over the instep, round the heel and from between the first toes: [height, angle in degrees] on the foot.
const arch = line => [...line, ...line.slice(0, -1).reverse().map(([y, g]) => [y, 2 * line.at(-1)[1] - g])];
const STRAW = {
  instep: arch([[.036, 104], [.075, 96], [.107, 82], [.135, 62], [.152, 38], [.158, 0]]), heel: arch([[.036, 118], [.07, 125], [.094, 132.5], [.118, 143.5], [.135, 161], [.1425, 180]]),
  cross: [[.155, 42], [.142, 66], [.128, 87], [.113, 105], [.101, 133]],
  // The thong dips between the first two toes, so it is given as points of the left foot.
  thong: [[.1135, .037, .1], [.114, .06, .135], [.1235, .086, .182], [.151, .1015, .199], [.178, .0935, .24], [.1945, .0755, .2705], [.211, .0925, .245], [.2477, .1, .197], [.274, .0885, .163], [.3, .0665, .108], [.305, .037, .078]], ankle: arch([[.156, 91], [.156, 112], [.157, 145], [.158, 180]]),
};

function legs(f, w) {
  both((i, k) => {
    f.ring("trouser" + k, [[.538, i * .183, .1, .068, -.05], [.552, i * .176, .123, .07, -.07], [.575, i * .174, .1445, .08, -.102], [.605, i * .1782, .1655, .104, -.128], [.625, i * .183, .173, .148, -.143], [.638, i * .1862, .1745, .196, -.147], [.65, i * .188, .175, .222, -.149], [.665, i * .188, .1735, .231, -.149], [.685, i * .1858, .1698, .234, -.146], [.72, i * .178, .166, .234, -.137], [.75, i * .171, .167, .2375, -.13], [.8, i * .168, .168, .243, -.118], [.86, i * .16, .16, .247, -.1], [.95, i * .14, .135, .234, -.09], [1.1, i * .11, .11, .205, -.08]],
      { sides: 40, rings: 34, cap: false, skin: w.leg, shape: (g, p) => { const d = .004 * cos(g * 9 + p.y * 24) * ease(.76 - p.y, 0, .1) * ease(p.y, .55, .6); p.x += sin(g) * d; p.z += cos(g) * d + (abs(p.x) < .15 ? .14 : 1.05 * ease(p.y, .74, .8)) * (.15 - abs(p.x)) * max(0, cos(g)) * ease(p.y, .64, .75) - (.044 * ease(abs(p.x), .135, .19) * ease(p.y, .78, .86) + .034 * ease(abs(p.x), .17, .205) * ease(p.y, .705, .74) * (1 - ease(p.y, .78, .86))) * max(0, cos(g)); }, paint: { mirror: true, axis: .18, sharp: 8, only: ["red"], fill: CLOTHRED } });
    f.ring("shin" + k, [[.165, i * .1915, .064, .13, -.052, 1.8, .004], [.175, i * .192, .066, .127, -.0525, 1.8, .004], [.196, i * .191, .0675, .118, -.046, 1.8, .004], [.21, i * .191, .063, .106, -.038, 1.8, .015], [.253, i * .191, .063, .101, -.036, 1.85, .012], [.266, i * .191, .069, .108, -.042, 1.85, .012], [.3, i * .1885, .0712, .1125, -.047, 1.85, .01], [.355, i * .187, .0833, .121, -.0595, 1.8, .004], [.4, i * .185, .0968, .1305, -.0745, 1.75, 0], [.446, i * .184, .1078, .1365, -.0815, 1.7, 0], [.49, i * .183, .1053, .138, -.077, 1.7, 0], [.508, i * .185, .099, .132, -.067, 1.7, 0], [.56, i * .185, .095, .13, -.064, 1.7, 0]],
      { sides: 28, rings: 24, cap: "bottom", kind: METAL, skin: w.leg, paint: { axis: .19, sharp: 10, front: 30, back: 6, ...HIDE, near: 4 } });
    f.ring("knee" + k, [[.5245, i * .1925, .03, .146, .03], [.532, i * .1925, .054, .158, .01], [.548, i * .1925, .073, .1755, 0], [.57, i * .1925, .0835, .19, 0], [.588, i * .1925, .0775, .194, 0], [.603, i * .1925, .066, .194, 0], [.616, i * .1925, .049, .191, 0], [.626, i * .1925, .03, .187, .02], [.632, i * .1925, .01, .18, .05]], { sides: 30, rings: 18, kind: METAL, skin: bone("shin" + k), paint: { ...HIDE, axis: .1925, front: 4, side: 1, hole: { side: [.07, .12, .54, .59], front: [[.122, .155, .54, .582], [.242, .276, .54, .582]] } } });
    const gold = { kind: METAL, sides: 8, paint: GILT };
    f.tube("kneerim" + k, [[-.0765, .53, .06], [-.0848, .555, .068], [-.0805, .586, .086], [-.067, .6065, .12], [-.047, .6205, .159], [-.024, .629, .184], [0, .632, .191], [.024, .629, .184], [.047, .6205, .159], [.067, .6065, .12], [.0805, .586, .086], [.0848, .555, .068], [.0765, .53, .06]].map(([x, y, z]) => [i * .1925 + x, y, z]), [.0102, .0126], { ...gold, up: [0, 0, 1], rings: 48, sides: 10, skin: bone("shin" + k) });
    both((j, m) => f.ball(`stud${m}${k}`, [i * .1925 + j * .0685, .5605, .141], [.0058, .0058, .0052], { ...gold, rows: 6, skin: bone("shin" + k) }));
    const bow = y => .1 * ease(y, .25, .4) - .16 * ease(y, .43, .51), heart = curve([[.17, .1915], [.253, .191], [.3, .1885], [.355, .187], [.4, .185], [.446, .184], [.49, .183], [.512, .185]]);
    // Gilt edge of the greave: down both sides and round over the instep.
    const calf = curve([[.17, .074, .134, -.052], [.2, .0705, .118, -.046], [.25, .069, .1085, -.0435], [.3, .0745, .1125, -.047], [.355, .087, .121, -.0595], [.4, .1005, .1305, -.0745], [.446, .1115, .1365, -.0815], [.49, .1095, .138, -.077], [.512, .104, .133, -.067]]), edge = (y, g) => { const [r, a, b] = calf(y), m = .031, out = i * g > 1.2; return [i * (out ? heart(y)[0] : .1905) + power(sin(g), 1.1) * (r - (out ? .0085 - .0045 * ease(y, .24, .32) : y > .2 && y < .27 ? .0055 : .003)), y, m + (cos(g) > 0 ? a - m : m - b) * power(cos(g), 1.1) + .001]; };
    f.tube("greave" + k, [...[.512, .48, .44, .38, .32, .26, .215, .19].map(y => edge(y, i > 0 ? -1.0 : -1.42 - bow(y))), edge(.168, -.98), edge(.1745, -.5), edge(.181, 0), edge(.1745, .5), edge(.168, .98), ...[.19, .215, .26, .32, .38, .44, .48, .512].map(y => edge(y, i > 0 ? 1.42 + bow(y) : 1.0))], t => [mix(.005, .0068, ease(i > 0 ? t : 1 - t, .55, .68)), mix(.0108, .0076, ease(.17 - abs(t - .5), 0, .06))], { ...gold, sides: 8, rings: 64, up: [-.9, 0, .5], skin: w.leg, paint: { solid: GOLD, gilt: .88 } });
    const cord = { skin: w.leg, up: [0, 1, 0], sides: 8, rings: 26, points: 14, paint: BRAID };
    [[.5095, .1045, .1092, .0395], [.529, .1045, .1092, .0395]].forEach(([y, rx, rz, cz], n) => hoop(f, `kneecord${k}${n}`, a => [i * .1845 + sin(a) * rx * 1.02, y - .012 * cos(a), cz + cos(a) * rz], [.0091, .0074], cord));
    [[.2225, .0662, .0762, .0385], [.241, .0662, .0762, .0385]].forEach(([y, rx, rz, cz], n) => hoop(f, `anklecord${k}${n}`, a => [i * .1915 + sin(a) * rx, y, cz + cos(a) * rz], [.0091, .0074], cord));
    // Bare foot with five toes on a straw sandal.
    const on = loft([[.034, .21, .094, .312, -.059, 2.3], [.045, .21, .0965, .32, -.062, 2.3], [.06, .21, .0955, .308, -.064, 2.2], [.075, .206, .0895, .28, -.0645, 2.1], [.09, .201, .0795, .247, -.0635], [.11, .1955, .0715, .204, -.059], [.13, .1935, .0675, .169, -.054], [.15, .193, .065, .147, -.048], [.163, .1925, .063, .128, -.045], [.175, .192, .06, .112, -.041]]);
    const lie = (q, extra = 0) => { if (q.length > 2) return [q[0] * i, q[1], q[2]]; const p = on(q[0], q[1] / 180 * PI, new Vector3(), { extra }); return [p.x * i, p.y, p.z]; };
    f.ring("foot" + k, [[.034, i * .21, .094, .262, -.059, 2.3], [.045, i * .21, .0965, .268, -.062, 2.3], [.06, i * .21, .0955, .27, -.064, 2.2], [.075, i * .206, .0895, .264, -.0645, 2.1], [.09, i * .201, .0795, .245, -.0635], [.11, i * .1955, .0715, .204, -.059], [.13, i * .1935, .0675, .169, -.054], [.15, i * .193, .065, .147, -.048], [.163, i * .1925, .063, .128, -.045], [.175, i * .192, .06, .112, -.041]],
      { sides: 40, rings: 20, cap: false, kind: SKIN, skin: w.leg, paint: { axis: .2, side: .15, back: 1, sharp: 6, only: ["flesh", "red"], skip: ["gold", "straw"], near: 9, floor: { front: .066, side: .088, back: .042 }, base: [0xde5b49, 0xde5b49], shade: 1, strokes: Object.entries(STRAW).filter(([name]) => name !== "ankle").map(([, line]) => [0x7f2a24, [.0114], line.map(q => lie(q))]).concat([[.1945, .267], [.2272, .268], [.2545, .255], [.279, .24]].map(([x, z]) => [0x5a1a18, [.0065, .0065, .003], [[i * x, .036, z], [i * x, .058, z], [i * x, .076, z - .004]]])) } });
    // [centre, half width, half height, tip] of the toes, big toe first.
    [[.161, .0345, .0275, .3215], [.212, .0172, .0225, .3185], [.2405, .0152, .0212, .307], [.267, .0142, .02, .286], [.2925, .0162, .0185, .259]].forEach(([x, wide, tall, tip], n) => f.tube(`toe${n}${k}`, [[mix(x, .2, .12), .052, tip - .12], [x, .0575, tip - .065], [x, .052, tip - .03], [x, .0475, tip]].map(([a, y, z]) => [i * a, y, z]), t => { const q = t > .72 ? Math.sqrt(max(.02, 1 - ((t - .72) / .285) ** 2)) : 1; return [tall * q * (1 - .42 * ease(t, .45, .85)), wide * (.3 + .7 * q)]; },
      { sides: 14, rings: 14, up: [0, 1, 0], fixed: true, kind: SKIN, skin: w.leg, density: 1.3, paint: { front: 4, side: n === 4 ? 1 : .02, axis: .21, sharp: 3, skip: ["gold", "straw"], near: 5, inset: .001, ceil: { front: .096 }, base: [0xde5b49, 0xde5b49], shade: 1, touch: [[n - 1, n + 1].map(m => `toe${m}${k}`), .0034, 0x7a2520] } }));
    const straw = (name, line) => f.tube(name + k, line.map(q => lie(q, name === "ankle" ? -.004 : -.001)), name === "ankle" ? [.0098, .0076] : .0076, { rings: 30, sides: 8, up: [0, 1, 0], skin: w.leg, paint: { solid: 0xdabb80, shade: 1, gloss: .12 } });
    for (const [name, line] of Object.entries(STRAW)) straw(name, line);
    const sole = [[.001, i * .21, .098, .321, -.062, 2.4], [.0065, i * .21, .1045, .3315, -.0725, 2.4], [.018, i * .21, .1075, .3365, -.0775, 2.4], [.0305, i * .21, .1045, .3315, -.0725, 2.4], [.037, i * .21, .098, .322, -.063, 2.4]], rim = loft(sole), broad = p => { p.x -= Math.sign(p.x) * .17 * max(0, .21 - abs(p.x)) * ease(p.z, .18, .28); return p; };
    f.ring("sandal" + k, sole, { sides: 36, rings: 8, skin: bone("foot" + k), shape: (g, p) => broad(p), paint: { mirror: true, axis: .21, skip: ["flesh", "red"], near: 5, base: [0xe2b87c, 0xe2b87c], strokes: [.0355, .0025].map(y => [0x7d5128, [.0034], Array.from({ length: 49 }, (_, n) => broad(rim(y, n / 24 * PI, new Vector3())).toArray())]) } });
  });
}

export const body = [head, torso, waist, legs];
