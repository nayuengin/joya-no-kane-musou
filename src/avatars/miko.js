// Ouka: shrine maiden in a sheer coat over red hakama. Rows are read from docs/avatar-design/tpose-turnaround-miko-v6.png.
import { Vector3 } from "three";
import { HAIR, METAL, PI, SHEER, SKIN, abs, bone, chain, clamp, cos, curve, ease, max, min, mix, sin } from "../form.js";
import { both, calm, hand, hoop, loft, visage } from "../parts.js";

const SKINTONE = 0xfbdcc6, BLACK = 0x35343d, RED = 0xc9242c, WHITE = 0xf6f1f3, PINK = 0xefb9bf, GOLD = 0xf0bd55, STRAW = 0xc9a26a;
const red = { solid: 0xcf2831, gloss: .25 }, gold = { solid: GOLD, gloss: .5 };

function head(f, w) {
  const skin = bone("head");
  f.ring("neck", [[1.23, 0, .03, .075, -.03], [1.28, 0, .035, .056, -.04], [1.32, 0, .0355, .044, -.043], [1.36, 0, .037, .042, -.045], [1.41, 0, .06, .042, -.05], [1.47, 0, .086, .04, -.05]], { cap: false, sides: 20, rings: 10, kind: SKIN, skin: w.column, paint: { mirror: true, only: ["skin"], fill: 0xf3c6ae } });
  const outline = curve([[1.3475, .006], [1.351, .0145], [1.357, .0265], [1.365, .0395], [1.375, .0522], [1.39, .0662], [1.41, .0775], [1.43, .0855], [1.45, .0905], [1.48, .0945], [1.5, .088], [1.52, .078], [1.55, .072]]);
  const brow = curve([[1.3475, .114], [1.351, .1235], [1.357, .131], [1.366, .1355], [1.375, .1395], [1.384, .1425], [1.4, .1445], [1.43, .144], [1.45, .144], [1.47, .147], [1.5, .15], [1.55, .147]]);
  const snout = curve([[1.3475, 0], [1.392, 0], [1.402, .005], [1.41, .015], [1.4165, .0228], [1.423, .017], [1.435, .008], [1.448, .002], [1.46, 0], [1.55, 0]]);
  const rim = curve([[1.3475, .112], [1.351, .093], [1.357, .076], [1.37, .061], [1.39, .051], [1.42, .045], [1.55, .04]]);
  visage(f, "face", { outline, brow, snout, rim, from: 1.348, to: 1.549, nose: .0105, wedge: (t, y) => mix(.36, .29, ease(y, 1.37, 1.43)) * mix(ease(t, .02, .52), (ease(t, -.1, .54) - .066) / .934, ease(y, 1.385, 1.41) * (1 - ease(y, 1.5, 1.53))) },
    { rows: 44, thick: .006, skin, density: 1.8, soften: calm([1.45, .03], .5), paint: { front: 60, sharp: 14, mirror: true, top: 0, clear: .002, near: 7, inset: .009, floor: { side: 1.388 }, skip: ["slate"], spare: [.014, .0975, 1.432, 1.497], strokes: [[0xdc8573, [.0003, .0007, .0007, .0003], [[-.0185, 1.3885], [-.012, 1.3846], [-.004, 1.3823], [.004, 1.3823], [.012, 1.3846], [.0185, 1.3885]]], ...[-1, 1].map(i => [0x4b4048, [.0005, .0014, .0016, .0008], [[i * .08, 1.4915], [i * .064, 1.4958], [i * .05, 1.4962], [i * .032, 1.492]]]), ...[-1, 1].flatMap(i => [[0x5a1722, [.0004, .0034, .0024, .0005], [[i * .0872, 1.4606], [i * .083, 1.4607], [i * .0802, 1.4565], [i * .077, 1.4455]]], [0x2c1a22, [.0014, .0034, .0008], [[i * .0745, 1.4722], [i * .081, 1.4675], [i * .0876, 1.4608]]]])] }, inner: { solid: 0xe5b9a2 } });
  both((i, k) => {
    f.ball("ear" + k, [i * .0985, 1.448, .008], [.0135, .0285, .0125], { sides: 14, rows: 10, kind: SKIN, skin, paint: { mirror: true, side: 3, only: ["skin", "flesh"], fill: SKINTONE } });
    ornament(f, skin, i, k);
  });
  hair(f);
  ribbon(f);
}

const bloom = i => [i * .1138, 1.549, .0423];
// Gilt cherry blossom above the ear, turned half forward, with four rods hanging from it.
function ornament(f, skin, i, k) {
  const c = new Vector3(...bloom(i)), out = new Vector3(i * .775, .05, .63).normalize(), side = new Vector3(0, 1, 0).cross(out).normalize(), up = new Vector3().crossVectors(out, side), o = { kind: METAL, skin, density: 2 };
  const at = (a, r, h, q = 0) => { const axis = up.clone().multiplyScalar(cos(a) * .93).addScaledVector(side, sin(a) * 1.16); return c.clone().addScaledVector(axis, r).addScaledVector(axis.normalize().cross(out), q).addScaledVector(out, h).toArray(); };
  const wide = t => Math.sqrt(max(.02, sin(PI * min(1, .12 + t * .8)))), R = t => mix(.004, .0405, t), H = t => .002 + .0065 * sin(PI * min(1, t * .75 + .08));
  for (let n = 0; n < 5; n++) {
    const a = n * PI * .4, T = [0, .15, .3, .45, .6, .75, .9, 1];
    f.tube(`petal${n}${k}`, [0, .33, .7, 1].map(t => at(a, R(t), H(t))), t => [.0045 * wide(t), .0172 * wide(t)], { ...o, sides: 12, rings: 10, up: out, paint: { base: [0xfccb62, 0xfccb62], shade: .4, front: 0, side: 0, back: 0, stamps: { gold: 2, wide: 1.25, from: ["side", .047, 1.5522, .0415], at: [[...c.toArray(), ...out.toArray(), .0425, 0]] }, strokes: [[0xe0a03a, [.0075, .0065, .004, .0006], [0, .2, .4, .62].map(t => at(a, R(t), H(t) - .0046 * wide(t)))], [0xffe29a, [.0006, .0042, .0046, .001], T.map(t => at(a, R(t), H(t) - .0046 * wide(t))).slice(1, 7)], [0xc98c33, [.0012, .0014, .0014], T.map(t => at(a, R(t), H(t) - .0015, .0165 * wide(t)))], [0xc98c33, [.0012, .0014, .0014], T.map(t => at(a, R(t), H(t) - .0015, -.0165 * wide(t)))]] } });
  }
  f.ball("pistil" + k, at(0, 0, .008), [.004, .004, .004], { ...o, sides: 8, rows: 6, paint: { solid: 0xffe39a, shade: .3 } });
  [[.108, .066, -.0045, .0015], [.119, .0525, -.002, 0], [.1285, .039, 0, -.0022], [.1372, .0265, .0045, -.0045]].forEach(([x, z, dx, dz], n) => {
    const shine = (d, y0, y1) => [i * (x + .001) + i * d * .72, 0, z + d * .69].map((v, j) => j === 1 ? [y0, y1] : v);
    f.tube(`rodlink${n}${k}`, [[i * (x - .0025), 1.5185, mix(z, .0423, .16)], [i * (x - .001), 1.512, mix(z, .0423, .06)], [i * x, 1.506, z]], .0018, { ...o, sides: 6, rings: 3, paint: { solid: GOLD, gilt: .9 } });
    f.ball(`rodbead${n}${k}`, [i * x, 1.505, z], [.0056, .0056, .0056], { ...o, sides: 8, rows: 6, paint: { solid: GOLD, gilt: 1.05 } });
    const [X, , Z] = shine(.004, 0, 0);
    f.tube(`rod${n}${k}`, [[i * x, 1.5025, z], [i * (x + dx / 2), 1.468, z + dz / 2], [i * (x + dx), 1.4325, z + dz]], t => mix(.0029, .005, t), { ...o, sides: 8, rings: 4, paint: { solid: GOLD, gilt: .95, strokes: [[0xffedb0, [.0008, .0013, .0015], [[X, 1.499, Z], [X + i * dx * .95, 1.437, Z + dz * .95]]], [0xb87826, [.0012, .0012], [[i * (x + dx) - .007, 1.4335, z + dz], [i * (x + dx) + .007, 1.4335, z + dz]]]] } });
  });
}

const strand = chain([["head", -1], ["hair", 0, .05], ["hair1", .2, .06], ["hair2", .4, .06], ["hair3", .6, .05]]);
function hair(f) {
  const o = { kind: HAIR, skin: p => strand(1.49 - p.y), paint: { mirror: true, loose: true, top: .12, only: ["dark"], skip: ["skin", "flesh", "pale", "warm"], shine: -9, strand: [0x25242c, 0x3b3b47, 0x8f93ad] } }, slim = { ...o.paint, inset: .006 }, top = { ...o, skin: bone("head") };
  // Crown and straight fringe. Slits open the fringe over the brows: [angle, half width, height].
  const LOCKW = .1, locks = 10.5, slits = [[.388, .05, .05], [.2065, .019, .034], [.604, .024, .027]], slit = g => max(...slits.map(([c, w, h]) => h * max(0, 1 - abs(abs(g) - c) / w))), notch = g => { const q = g / LOCKW, n = Math.round(q); return abs(n) > locks ? 0 : (.0065 + .0035 * sin(n * 2.4)) * max(0, 1 - abs(q - n) / .17) + .0016 * sin(n * 5 + (q > n ? 3 : 0)); };
  const at = g => .5 + g / PI / 2, U = [...new Set([...[...Array(65).keys()].map(n => n / 64).filter(u => abs(u - .5) > at(locks * LOCKW) - .5), ...[...Array(21).keys()].flatMap(n => [-.17, 0, .17].map(q => at((n - 10 + q) * LOCKW))), ...slits.flatMap(([c, w]) => [c - w, c, c + w]).flatMap(g => [at(g), at(-g)])])].sort((a, b) => a - b);
  f.ring("crown", [[1.481, 0, .125, .171, -.103], [1.5, 0, .1268, .1808, -.106], [1.53, 0, .1268, .1845, -.1115], [1.56, 0, .1255, .179, -.1055], [1.58, 0, .1215, .1715, -.0985], [1.6, 0, .111, .16, -.088], [1.62, 0, .099, .142, -.074], [1.64, 0, .0785, .113, -.051], [1.65, 0, .0625, .092, -.033], [1.656, 0, .049, .075, -.018], [1.66, 0, .0365, .06, -.005], [1.6628, 0, .021, .043, .008], [1.664, 0, .002, .026, .02]],
    { ...top, sides: U, rings: Array.from({ length: 31 }, (_, n) => 1 - (1 - n / 30) ** 2.2), cap: "top", lining: true, thick: .008, density: 1.1, paint: { ...o.paint, soft: .8, near: 3, skip: { front: ["skin"], side: o.paint.skip, back: o.paint.skip }, top: 0, strand: undefined, fill: 0x33333d, radial: [.023, .72, .93, 0x3f404f, 0x515268] }, inner: { solid: 0x29282f }, shape: (g, p) => {
      const tuck = ease(abs(g), 1.75, 2.15) * ease(1.499 - p.y, 0, .024); p.y += slit(g) * clamp((1.55 - p.y) / .075) + notch(g) * clamp((1.512 - p.y) / .033) ** 2; p.x *= 1 - .1 * tuck - .075 * ease(p.z, .068, .098) * (1 - ease(p.z, .135, .165)) * ease(p.y, 1.492, 1.52) * (1 - ease(p.y, 1.565, 1.605)); p.z += .013 * tuck;
      // The hair gives way under the blossom.
      both(i => { const [x, y, z] = bloom(i), a = p.x - x, b = p.y - y, c = p.z - z, over = a * i * .72 + c * .69 + .0065, away = Math.hypot(a * i * -.69 + c * .72, max(b, -b - .06, 0)); if (over > 0) { const e = over * ease(.074 - away, 0, .022); p.x -= i * .72 * e; p.z -= .69 * e; } });
    } });
  const body = curve([[.952, .018, -.105, -.14], [.973, .06, -.085, -.157], [1.0, .088, -.068, -.172], [1.04, .115, -.058, -.183], [1.09, .127, -.055, -.183], [1.15, .13, -.053, -.166], [1.22, .1275, -.05, -.143], [1.3, .1215, -.02, -.126], [1.35, .121, .0, -.117], [1.42, .125, .014, -.1085], [1.465, .1245, .018, -.106], [1.488, .121, .018, -.1015], [1.515, .102, .01, -.086]]);
  f.ring("mane", Array.from({ length: 24 }, (_, n) => { const y = mix(.952, 1.515, n / 23), [r, a, b] = body(y); return [y, 0, r, a, b, 2.15, mix(a, b, .34)]; }), { ...o, sides: 44, rings: 34, paint: { ...o.paint, back: 2, top: 0 }, shape: (g, p) => { const comb = .0022 * (cos(g * 13) + .5 * cos(g * 23)) * ease(p.y, .97, 1.03); p.x += sin(g) * comb; p.z += cos(g) * comb - .045 * ease(p.y, .97, 1.1) * ease(1.43 - p.y, 0, .15); } });
  f.ring("tailend", [[.686, -.003, .004, -.145, -.157], [.695, -.003, .0125, -.139, -.163], [.708, -.002, .0195, -.134, -.172], [.72, 0, .0255, -.129, -.182], [.744, 0, .0375, -.1235, -.191], [.765, 0, .0445, -.119, -.1945], [.787, 0, .0485, -.1135, -.194], [.8, 0, .0535, -.111, -.1925], [.84, 0, .0525, -.1045, -.186], [.875, 0, .038, -.1, -.17], [.9, 0, .022, -.1, -.1475], [.92, 0, .018, -.103, -.14]], { ...o, sides: 26, rings: 18, paint: { ...o.paint, inset: .006 } });
  const tip = (name, line, wide) => f.lock(name, line, wide, .009, { ...o, root: .7, belly: .3, sharp: 1.3, sides: 10, rings: 18, up: [0, 0, 1], paint: { ...slim, only: { side: ["dark"] } } });
  tip("tip1", [[.011, .76, -.157], [.0125, .718, -.162], [.0105, .697, -.16], [.0175, .6755, -.156]], .0105);
  tip("tip2", [[-.002, .76, -.157], [-.003, .722, -.163], [-.008, .697, -.161], [-.018, .673, -.156]], .0135);
  tip("tip3", [[-.019, .76, -.157], [-.0215, .722, -.162], [-.0205, .7, -.159], [-.0265, .6755, -.155]], .0085);
  both((i, k) => tip("tipside" + k, [[i * .02, .872, -.13], [i * .0495, .822, -.143], [i * .0537, .788, -.15], [i * .0498, .754, -.151], [i * .036, .7255, -.149]], .0125));
  // White wrap and bow that gather the ends.
  const line = (...l) => l.map(q => [0xcfc3dc, [.0008, .0015, .0008], q]), cloth = { skin: o.skin, paint: { solid: 0xf8f4f8, shade: .45, strokes: line([[-.03, .941], [0, .9385], [.03, .941]], [[-.03, .921], [0, .9185], [.03, .921]]) } };
  f.ring("wrap", [[.9005, 0, .022, -.098, -.1435], [.904, 0, .0245, -.097, -.1455], [.925, 0, .0245, -.1, -.1455], [.952, 0, .0255, -.0995, -.1465], [.957, 0, .0225, -.098, -.144]], { ...cloth, sides: 18, rings: 14, cap: false });
  f.ball("whiteknot", [0, .944, -.1535], [.0165, .0215, .0135], { ...cloth, sides: 16, paint: { solid: 0xf8f4f8, shade: .45, strokes: [...line([[-.006, .963], [-.004, .945], [-.007, .93]], [[.006, .963], [.007, .945], [.004, .93]]), [0xc92a33, [.0028, .0028], [[-.02, .924], [.02, .924]]]] } });
  const white = { skin: o.skin, sides: 12, up: [0, 0, 1], density: 2.2 }, leaf = curve([[0, .009, .008], [.3, .015, .012], [.75, .0225, .013], [1, .019, .003]]);
  both((i, k) => {
    f.tube("whiteloop" + k, [[i * .008, .946, -.155], [i * .032, .9445, -.167], [i * .055, .9345, -.1785], [i * .0735, .9225, -.183]], t => [leaf(t)[1] * 1.2, leaf(t)[0] * 1.2], { ...white, sides: 14, rings: 14, paint: { solid: 0xfaf6fa, shade: .3, strokes: [[0xd2323c, [.0014, .0046, .007, .0084, .007, .0014], [[i * .014, .9355, -.171], [i * .025, .931, -.176], [i * .037, .9235, -.184], [i * .049, .915, -.19], [i * .058, .909, -.193], [i * .065, .9045, -.19]]], [0xd6cbe0, [.0003, .0012, .0003], [[i * .016, .948], [i * .032, .9475], [i * .048, .9415]]]] } });
    f.tube("whiteend" + k, [[i * .008, .94, -.1475], [i * .032, .908, -.1615], [i * .053, .879, -.18], [i * .066, .86, -.1895]], t => [.0022, mix(.0135, .0185, t)], { ...white, up: [i * -.5, 0, -.86], rings: 10, paint: { solid: 0xfaf6fa, shade: .3, strokes: [[0xd2414c, [.0032, .0046], [[i * .012, .924], [i * .034, .892], [i * .058, .855]]]] } });
    // Slim strands that swing outside the main fall and meet it at the wrap.
    f.tube("stray" + k, [[i * .104, 1.49, -.045], [i * .1065, 1.4, -.066], [i * .111, 1.3, -.088], [i * .106, 1.2, -.117], [i * .0995, 1.11, -.132], [i * .095, 1.04, -.139], [i * .1025, .993, -.143], [i * .056, .969, -.145], [i * .018, .956, -.13]], t => [.0125 * (1 - .3 * ease(t, .7, 1)), mix(.0125, .0088, ease(t, .28, .55)) + .0015 * Math.exp(-(((t - .69) / .13) ** 2))], { ...o, sides: 10, rings: 34, up: [0, 0, 1], paint: { ...slim, only: { front: ["dark"], back: ["dark"], side: ["ink"] }, skip: [...slim.skip, "pink", "white"], melt: .02, strand: [0x25242c, 0x2f2f39, 0x3c3c49] } });
    // The fall that rests on the shoulder; it sinks into the coat there.
    f.tube("veil" + k, [[i * .106, 1.5, -.03], [i * .1165, 1.42, -.03], [i * .1265, 1.36, -.034], [i * .1345, 1.318, -.034], [i * .1335, 1.2975, -.028]], t => [.0135 * (1 - .3 * ease(t, .8, 1)), .0118 * (1 - .12 * ease(t, .7, 1))], { ...o, sides: 10, rings: 18, up: [0, 0, 1], paint: slim });
    // Fringe side pieces that end at the cheek, then the long locks in front of the shoulder.
    f.lock("cheek" + k, [[i * .0905, 1.54, .073], [i * .092, 1.5, .0725], [i * .0945, 1.465, .0715], [i * .0885, 1.43, .073], [i * .0705, 1.399, .081]], .02, .0115, { ...top, root: .9, belly: .4, sharp: 1.6, sides: 10, up: [i, 0, .5], paint: { ...slim, strand: [0x2a2933, 0x41414f, 0x74768e] } });
    f.ring("forelock" + k, [[1.222, i * .0875, .006, .1135, .1075], [1.233, i * .0895, .0112, .1135, .101], [1.245, i * .0898, .014, .1135, .098], [1.27, i * .0892, .0162, .1105, .085], [1.3, i * .0892, .0172, .105, .066], [1.325, i * .09, .0172, .0995, .055], [1.342, i * .0915, .0172, .093, .0475], [1.356, i * .0925, .0172, .08, .0415], [1.4, i * .099, .015, .0725, .026], [1.45, i * .1055, .0145, .0735, .021], [1.5, i * .108, .015, .081, .02]], { ...top, sides: 18, rings: 22, paint: { ...slim, side: .4, melt: .03, strand: [0x25242c, 0x30303a, 0x4a4b5a] }, shape: (g, p) => { const over = p.x * i * .72 + p.z * .69 - .108; if (over > 0) { const e = over * ease(p.y, 1.405, 1.43); p.x -= i * .72 * e; p.z -= .69 * e; } }, skin: p => { const e = .75 * ease(1.36 - p.y, 0, .1); return ["head", 1 - e, "chest", e + 1e-4]; } });
  });
}

// Red-edged ribbon on the half-up tie.
function ribbon(f) {
  const skin = bone("head"), o = { skin, up: [0, 0, 1], sides: 12, rings: 14 }, leaf = curve([[0, .011, .008], [.3, .0165, .014], [.7, .0215, .0155], [.92, .0225, .011], [1, .02, .003]]);
  const crease = (hex, ...lines) => lines.map(l => [hex, [.0006, .0017, .0003], l]);
  f.ball("ribbonknot", [0, 1.4875, -.1185], [.0155, .0178, .0145], { skin, sides: 16, paint: { solid: 0xe5343d, shade: .35, strokes: crease(0xa81a24, [[-.006, 1.504], [-.004, 1.489], [-.007, 1.474]], [[.005, 1.503], [.006, 1.489], [.004, 1.475]]) } });
  // White silk over a red lining that shows along the upper edge of the loops and the inner edge of the ends.
  const hang = k => p => { const s = clamp((1.482 - p.y) / .028, 0, 4.999), n = Math.floor(s); return [`tail${k}${n}`, 1 - (s - n), `tail${k}${n + 1}`, s - n + 1e-4]; };
  both((i, k) => {
    [["", -.0062, 0, .9, 1, 0xfdf9fb], ["lining", -.0052, .0025, 1.17, .5, 0xe5343d]].forEach(([name, y, z, s, flat, solid]) => f.tube(`ribbonloop${name}${k}`, [[i * .006, 1.489 + y, -.113 + z], [i * .032, 1.483 + y, -.125 + z], [i * .056, 1.4675 + y, -.1355 + z], [i * .0725, 1.4515 + y, -.1415 + z]], t => [leaf(t)[1] * s * flat, leaf(t)[0] * s],
      { ...o, paint: { solid, shade: .2, strokes: name ? [] : crease(0xc9bcd8, [[i * .013, 1.482], [i * .032, 1.475], [i * .05, 1.464]], [[i * .013, 1.477], [i * .029, 1.465], [i * .042, 1.45]]) } }));
    f.tube("ribbonend" + k, [[i * .013, 1.48, -.1125], [i * .028, 1.44, -.1185], [i * .043, 1.4, -.1235], [i * .0545, 1.363, -.1295]], t => [.0024, mix(.0075, .0145, t)], { ...o, up: [i * .62, 0, -.78], skin: hang(k), paint: { solid: 0xfdf9fb, shade: .2, strokes: crease(0xd6cbe0, [[i * .017, 1.474], [i * .035, 1.425], [i * .048, 1.385]]) } });
    f.tube("ribbonred" + k, [[i * .009, 1.48, -.1105], [i * .02, 1.435, -.1145], [i * .033, 1.39, -.1185], [i * .0465, 1.3425, -.1245]], t => [.0024, mix(.0075, .0155, t)], { ...o, up: [i * .5, 0, -.86], skin: hang(k), paint: { solid: 0xe5343d, shade: .2 } });
  });
}

function robe(f, w) {
  const chest = bone("chest");
  f.ring("robe", [[1.044, 0, .1305, .1565, -.05], [1.07, 0, .133, .163, -.053], [1.1, 0, .138, .161, -.057], [1.14, 0, .142, .152, -.06], [1.18, 0, .143, .139, -.062], [1.22, 0, .142, .12, -.062], [1.26, 0, .135, .093, -.06], [1.285, 0, .12, .084, -.057], [1.305, 0, .09, .072, -.053], [1.325, 0, .0575, .058, -.048], [1.342, 0, .0435, .044, -.0455]],
    { sides: 48, rings: 30, cap: false, density: 1.1, skin: w.trunk, paint: { mirror: true, top: 0, side: 3, skip: ["dim", "red"], near: 17, soft: 3, fill: WHITE, strokes: [-1, 1].flatMap(i => [[.0785, 1.236], [.1062, 1.222]].map(([x, y]) => [0xe0d7e7, [.0011], [[i * x, y], [i * x, 1.15]]])) }, shape: (g, p) => { p.y -= .023 * ease(p.z, -.035, .036) * ease(p.y, 1.27, 1.335); } });
  both((i, k) => f.tube("collar" + k, [k ? [-.0005, 1.246, .0985] : [.003, 1.2535, .0925], [.0075, 1.2665, .0905 + k * .003], [.0165, 1.284, .083 + k * .003], [.0275, 1.3065, .067], [.037, 1.321, .047], [.0425, 1.3315, .016], [.037, 1.3405, -.018], [.0205, 1.3465, -.038], [0, 1.348, -.0435]].map(([x, y, z]) => [i * x, y, z]), t => [.0032, mix(.0104, .0092, ease(t, .1, .3)) * ease(t, -.07, .04)], { sides: 8, rings: 30, up: [i * .75, .25, .6], fixed: true, skin: w.trunk, paint: { solid: 0xd62f39, shade: .5, strokes: k ? [[0x86151f, [.0008, .0011, .0004], [[-.0082, 1.2505, .102], [-.0012, 1.2708, .0975], [.003, 1.279, .095]]]] : [] } }));
  // Red breast cord: two trefoil knots, the tie, its bow and ends.
  const cord = { kind: METAL, skin: chest, sides: 7, paint: red }, line = (name, list, r, rings) => both((i, k) => f.tube(name + k, list.map(([x, y, z]) => [i * x, y, z]), r, { ...cord, rings }));
  line("cord", [[.0865, 1.219, .1275], [.0795, 1.2105, .1305], [.062, 1.199, .1395], [.034, 1.182, .1535], [0, 1.1735, .1625]], .0046, 14);
  line("clover", [[.0885, 1.2195, .1310], [.0925, 1.2165, .1300], [.0985, 1.2125, .1280], [.1065, 1.2145, .1250], [.1085, 1.2215, .1230], [.1045, 1.2285, .1245], [.0975, 1.2285, .1265], [.0915, 1.2225, .1290], [.0855, 1.218, .1320], [.0795, 1.216, .1310], [.0715, 1.2185, .1290], [.0695, 1.2255, .1300], [.0735, 1.2315, .1280], [.0805, 1.23, .1290], [.0865, 1.224, .1305]], .0039, 60);
  both((i, k) => f.ball("cloverdrop" + k, [i * .0885, 1.2085, .1305], [.0052, .0058, .0045], { ...cord, sides: 8, rows: 6 }));
  line("cordloop", [[.004, 1.172, .161], [.026, 1.164, .165], [.046, 1.148, .1685], [.05, 1.132, .171], [.041, 1.1225, .1715], [.027, 1.128, .1705], [.013, 1.152, .1655], [.003, 1.17, .161]], .005, 30);
  line("cordend", [[.004, 1.17, .161], [.014, 1.14, .1655], [.0215, 1.095, .169], [.025, 1.044, .1695]], .0054, 16);
  f.ball("cordknot", [0, 1.172, .1655], [.011, .0115, .009], { ...cord, sides: 12 });
}

function sleeves(f, w) {
  const palm = { solid: 0xffe5d2, shade: .7, even: 1, tint: [.74, .84, .98] };
  const roof = curve([[.1, 1.297], [.14, 1.2965], [.2, 1.2875], [.25, 1.28], [.35, 1.2745], [.45, 1.2705], [.56, 1.266]]), floor = curve([[.1, 1.125], [.14, 1.134], [.2, 1.117], [.24, 1.1], [.2545, 1.06], [.2615, .95], [.268, .86], [.283, .82], [.31, .799], [.38, .782], [.47, .7675], [.56, .758]]);
  const X = [.1, .13, .16, .19, .215, .235, .247, .2545, .26, .2665, .274, .286, .305, .335, .37, .41, .45, .49, .515, .528, .539, .548, .554, .558, .5595];
  both((i, k) => {
    const bag = p => { const list = w.arm(p), hang = ease(1.19 - p.y, 0, .12) * ease(abs(p.x), .2, .28); return hang < .01 ? list : ["sleeve" + k, hang, ...list.slice(0, 6).map((q, n) => n % 2 ? q * (1 - hang) : q)]; };
    // The mouth is open round the wrist and sewn shut below.
    const lean = y => .012 * ease(1.24 - y, 0, .45), mouth = (g, x, p, wide = .0465) => { const s = sin(g), c = cos(g), d = max(0, -c); return p.set(i * x, 1.216 + (c > 0 ? c * wide * .78 : c * .054), s * wide * (1 - .4 * d ** 1.3)); };
    const bagged = (g, x, p) => {
      const [t] = roof(x), [bottom] = floor(x);
      const corner = max(0, x - .515);
      const b = bottom + .0445 - Math.sqrt(max(0, .0445 ** 2 - corner ** 2)), s = sin(g), c = cos(g), r = mix(.06, .0525, ease(x, .12, .3)), mid = t - .054, y = c > 0 ? mid + c * .054 : mid + c * (mid - b);
      // Roll the hem around the depth of the bag as well as across its front.
      const arc = Math.sqrt(max(0, .042 ** 2 - max(0, .042 - (y - b)) ** 2));
      const half = c > 0 ? r * abs(s) : mix(r * abs(s), arc + (r - .042) * ease(y - b, .042, .25), ease(t - b, .2, .34));
      return p.set(i * (x - lean(y) * ease(x, .4, .56)), y, Math.sign(s) * half + .003 * sin(x * 34 + y * 11) * ease(t - y, .12, .25) * ease(x, .3, .4) * ease(.55 - x, 0, .06));
    };
    const angles = [0, .025, .034, .036, ...Array.from({ length: 37 }, (_, n) => (n + 2) / 40), .964, .966, .975, 1];
    const trim = p => {
      const x = abs(p.x) + lean(p.y) * ease(abs(p.x), .4, .548);
      const bottom = floor(x)[0];
      const inset = .0445 - Math.hypot(max(0, x - .515), max(0, bottom + .0445 - p.y));
      return x > .28 && inset < .012 ? -1 : 0;
    };
    f.grid("long" + k, angles, X.length - 1, (u, v, p) => bagged((u * 2 - 1) * PI, X[Math.round(v * (X.length - 1))], p),
      { skin: bag, kind: trim, density: 1.05, paint: { top: 1, floor: { top: 1.225 }, side: .6, sharp: 6, near: 15, skip: { top: ["red", "pink"], side: ["red", "flesh", "skin", "dark"] }, only: ["pink", "white", "red"], base: [0xf7e6eb, 0xf7e6eb] } });
    // Its outer end: sewn shut below the wrist, with a narrow lip round the mouth.
    f.grid("cuff" + k, angles, 14, (u, v, p) => {
      const g = (u * 2 - 1) * PI, row = Math.round(v * 14);
      // Fold the white facing behind the red lining and close it against the forearm.
      if (row === 14) return p.set(i * .535, 1.231 + .013 * cos(g), .018 * sin(g));
      const rim = row === 13 ? mouth(g, .539, p, .043)
        : row === 12 ? mouth(g, .5565, p, .0415) : mouth(g, .56, new Vector3());
      rim.x -= i * lean(rim.y);
      return row >= 11 ? p.copy(rim) : bagged(g, X.at(-1), p).lerp(rim, row / 11);
    }, { flip: true, skin: bag, kind: -1, density: 1.3, paint: { mirror: true, front: 0, back: 0, side: 1, inset: .001, near: 5, hole: { side: [-.057, .057, 1.195, 1.27] }, skip: ["red", "flesh"], fill: 0xf3e6ec } });
    // Continue the white facing beneath the wrist. Only the upper fold exposes red lining.
    f.grid("longin" + k, angles, 6, (u, v, p) => {
      mouth((u * 2 - 1) * PI, mix(.5565, .5405, v), p, .0415);
      p.x -= i * lean(p.y);
    }, { flip: true, skin: bag, kind: p => -ease(1.248 - p.y, 0, .012),
      paint: { sheet: "side", only: ["red"], near: 3, inset: .003, hole: { side: [-.047, .047, 1.2, 1.262] }, zone: [[1.19, 1.4, ["red", "white", "pink", "dark"]]], fill: 0x981320 } });
    // Tassel at the lowest corner.
    const X0 = .507, cords = [`droploop0${k}`, `droploop1${k}`, `dropend0${k}`, `dropend1${k}`], o = { kind: METAL, skin: bone("sleeve" + k), paint: { solid: 0xcc3038, even: 1 } }, tied = name => ({ ...o, up: [0, 0, 1], paint: { ...o.paint, touch: [cords.filter(n => n !== name), .0036, 0x7d0f18] } });
    f.ball("drop" + k, [i * X0, .7555, 0], [.0068, .0125, .0078], { ...o, sides: 12 });
    both((j, m) => {
      f.tube(`droploop${m}${k}`, [[i * X0, .751, 0], [i * X0 + j * .0125, .7415, .005 * j], [i * X0 + j * .0245, .722, .0085 * j], [i * X0 + j * .028, .7035, .0095 * j], [i * X0 + j * .0205, .6905, .009 * j], [i * X0 + j * .0095, .7015, .007 * j], [i * X0, .744, 0]], [.0066, .0044], { ...tied(`droploop${m}${k}`), sides: 8, rings: 20 });
      f.tube(`dropend${m}${k}`, [[i * X0, .747, 0], [i * X0 + j * .006, .713, .006 * j], [i * X0 + j * .0105, .678, .0072 * j], [i * X0 + j * .0125, .6205, .0078 * j]], t => [.0068, .0078].map(q => mix(.0032, q * (.84 + .16 * t), ease(t, .3, .62)) * (1 - .16 * ease(t, .95, 1))), { ...tied(`dropend${m}${k}`), sides: 10, rings: 14 });
    });
    f.limb("arm" + k, i, [[.4, 1.253, 1.2125, .032, -.03], [.52, 1.2515, 1.2125, .031, -.029], [.6, 1.25, 1.2125, .034, -.031]], { sides: 16, rings: 6, kind: SKIN, skin: w.arm, paint: { ...palm } });
    hand(f, w, i, k, { y: 1.2308, size: 1.02, tall: 1.28, touch: [.0045, 0xe8a282], taper: .36, wide: 1.15, spread: 0, gap: 0xe59c82, girth: .84, root: .635, reach: 1.07, cover: palm, paint: { ...palm, nail: true, between: .45 }, fingers: [[.0234, .8], [.0014, .812], [-.0198, .803], [-.0437, .784]],
      palm: [[.575, 1.2515, 1.2125, .032, -.03], [.6, 1.2525, 1.2155, .036, -.033], [.62, 1.252, 1.2185, .0375, -.042], [.638, 1.2495, 1.2205, .036, -.047], [.652, 1.2465, 1.222, .0335, -.047], [.668, 1.243, 1.2245, .031, -.047]], thumb: [[.592, 1.2245, .024], [.61, 1.2215, .036], [.63, 1.219, .0425], [.65, 1.2185, .0445], [.667, 1.2195, .0435]] });
  });
}

// Cherry blossoms strewn on the coat: [angle in degrees, height, radius, turn]; both sides, then the back only.
const petals = shell => {
  const at = ([deg, y, r, turn = 0]) => { const g = deg * PI / 180, p = new Vector3(), a = new Vector3(), b = new Vector3(); shell(y, g, p); shell(y, g + .02, a).sub(p); shell(y + .01, g, b).sub(p); const n = a.cross(b).normalize(); if (n.x * sin(g) + n.z * cos(g) < 0) n.negate(); return [...p.toArray(), ...n.toArray(), r, turn].map(v => +v.toFixed(5)); };
  const pair = [[48, .803, .027, .1], [51.5, .667, .047, .15], [40, .734, .0135, .3], [72, .844, .031, .3], [78.5, .717, .0475, 0], [84, .627, .0145, .2], [41, .609, .0135, .6], [118, .679, .046, .2], [86, .956, .028, .2]];
  return [...pair, ...pair.filter(([, y]) => y !== .734).map(([g, y, r, t]) => [-g, y, r, -t]), [154, .658, .049, .1], [151, .813, .027, .3], [133, .897, .013, 0], [127, .784, .033, .1], [-111, .817, .029, .2], [-143, .747, .0445, 0], [-142, .633, .02, .4], [-167, .612, .016, .2], [-155, .815, .012, .6], [-129, .89, .029, .1]].map(at);
};
function hakama(f, w) {
  const drape = p => { const k = p.x > 0 ? 1 : 0, down = ease(.88 - p.y, 0, .3), low = ease(.55 - p.y, 0, .22), side = ease(abs(p.x), 0, .09) * .5 + .5; return ["hips", 1 - down * .94, "leg" + k, down * .94 * (1 - low) * side, "drape" + k, down * .94 * low * side, "leg" + (1 - k), down * .94 * (1 - side) + 1e-5]; };
  const cloth = loft([[.18, 0, .259, .243, -.147], [.22, 0, .2585, .2425, -.1475], [.3, 0, .246, .235, -.137], [.4, 0, .2305, .226, -.125], [.5, 0, .2155, .2175, -.114], [.6, 0, .2005, .209, -.1045], [.7, 0, .18, .2, -.093], [.8, 0, .158, .19, -.08], [.9, 0, .136, .178, -.0655], [.97, 0, .1235, .1695, -.0535], [1.0, 0, .1225, .166, -.0505], [1.055, 0, .1265, .1635, -.047]]);
  const HEM = .2005, pleat = (g, y) => .0035 * cos(g * 16) * ease(.95 - y, 0, .4);
  f.grid("hakama", 64, 20, (u, v, p) => { const g = (u * 2 - 1) * PI, y = mix(HEM + .0011 * cos(g * 16) + .006 * Math.exp(-((g / .07) ** 2)), 1.055, v); cloth(y, g, p, { extra: pleat(g, y) }); }, { skin: drape, lining: true, thick: .005, density: 1.05, paint: { mirror: true, front: 1.5, sharp: 12, skip: ["pink", "white"], near: 5, fill: RED }, inner: { solid: 0x8f1a22, fold: .5 } });
  // Sheer coat skirt, open in front.
  const shell = loft([[.54, 0, .2585, .214, -.149], [.6, 0, .255, .2105, -.14], [.7, 0, .2365, .2015, -.117], [.8, 0, .2085, .1895, -.097], [.9, 0, .1795, .1765, -.0795], [1.0, 0, .1445, .1655, -.0605], [1.03, 0, .1345, .165, -.0555], [1.062, 0, .131, .164, -.053]]);
  const opening = curve([[.54, .114, .2585], [.6, .1065, .255], [.7, .095, .2365], [.8, .087, .2085], [.9, .0815, .1795], [1.0, .078, .1445], [1.062, .074, .131]]);
  const hems = [-1, 1].map(i => [0xfdf3f6, [.005, .005], Array.from({ length: 12 }, (_, n) => { const y = mix(.56, 1.06, n / 11), [x, r] = opening(y); return shell(y, i * Math.asin(x / r), new Vector3()).toArray(); })]);
  f.grid("coat", 56, 18, (u, v, p) => {
    const a = u * 2 - 1, turn = abs(a), low = mix(.566, .573, ease(turn, .6, 1)), y = mix(low, 1.062, v), [x, r] = opening(y), g0 = Math.asin(x / r);
    shell(y, Math.sign(a || 1) * mix(PI, g0, turn), p, { extra: .004 + .003 * sin(a * 21) * ease(.95 - y, 0, .3) + .0085 * max(0, -cos(mix(PI, g0, turn))) ** 1.5 * ease(y, .6, .72) * ease(.93 - y, 0, .1) });
  }, { closed: false, flip: true, thick: .003, kind: p => SHEER - .42 * ease(p.z, .08, .15) - .08 * ease(-p.z, .06, .13), density: 1.1, skin: drape, paint: { mirror: true, sharp: 8, inset: .02, clear: .006, near: 17, hole: { back: [-.115, .115, .6, 1.04], side: [[-.3, -.085, .58, 1.06], [-.08, .08, .72, 1.12]] }, skip: ["red", "white"], only: ["pink"], fill: PINK, silk: [5, 42], hem: [0xfffafc, .008, .024], strokes: [...hems, ...[-1, 1].map(i => [0xd48490, [.0013, .0012, .0006], [.57, .64, .72, .8, .87].map(y => shell(y, i * Math.acos(.139 / shell(y, 0, new Vector3()).z), new Vector3()).toArray())]), [0xd58c97, [.0011, .0011], [[-.2, .982], [.2, .982]]], ...[-1, 1].flatMap(i => [[.095, .107], [.118, .143], [.135, .185]].map(([a, b]) => [0xe2a0aa, [.0009, .0011, .0006], [[i * a, .98], [i * mix(a, b, .5), .79], [i * b, .6]]]))], stamps: { from: ["side", .079, .717, .0485], at: petals(shell) } }, inner: { solid: 0xe7a9b0 } });
  const front = (x, y) => { let a = 0, b = PI / 2, p = new Vector3(); for (let n = 0; n < 14; n++) { const g = (a + b) / 2; cloth(y, g, p); if (p.x < abs(x)) a = g; else b = g; } return p.z; };
  // Front bow.
  const bow = { skin: bone("hips"), paint: { front: 3, only: ["red"], fill: RED } }, leaf = curve([[0, .013, .01], [.3, .02, .018], [.7, .029, .022], [.92, .0295, .018], [1, .026, .004]]);
  f.ball("bowknot", [0, 1.0035, .1815], [.0185, .021, .012], { ...bow, sides: 16 });
  both((i, k) => {
    f.tube("bowloop" + k, [[i * .01, 1.004, .18], [i * .038, .996, .183], [i * .067, .982, .178], [i * .0895, .9695, .1665]], t => [leaf(t)[1], leaf(t)[0] * 1.08], { ...bow, up: [0, 0, 1], sides: 14, rings: 14 });
    f.slab("bowend" + k, [[.82, .037, .0885, .19], [.88, .0285, .0735, .19], [.94, .015, .046, .19], [.985, .004, .022, .19]].map(([y, l, r, z]) => [y, min(i * l, i * r), max(i * l, i * r), z]), .01, { ...bow, rings: 12, skin: drape, bend: (p, t) => { p.y -= (abs(p.x) - .062) * -.42 * ease(t, .4, 0); p.z += front(p.x, p.y) + .0135 - .19; } });
  });
}

function legs(f, w) {
  const rows = [[.028, .073, .041, .191, -.018, 2.4], [.04, .073, .0425, .195, -.022, 2.4], [.053, .073, .042, .176, -.0225, 2.35], [.065, .0725, .0395, .149, -.0205, 2.2], [.08, .0722, .0362, .117, -.0175], [.095, .072, .0338, .09, -.0145], [.11, .0716, .0322, .0735, -.0122], [.15, .071, .0308, .0635, -.0122], [.19, .0705, .034, .064, -.0125], [.3, .07, .036, .07, -.03]];
  const on = loft(rows), spot = new Vector3();
  // Thong: from the split between the toes over the instep to both edges of the sole. [height, reach] on top, then [height, depth] down the sides.
  const over = [[.0585, .0085], [.0605, .018], [.0635, .028], [.0645, .037]], strap = [[.0555, .088], [.0445, .068], [.031, .047]];
  const span = (y, x, d) => { let a = 0, b = PI / 2; for (let n = 0; n < 18; n++) { on(y, d * (a + b) / 2, spot, { extra: .0024 }); if (abs(spot.x - .0622) < x) a = (a + b) / 2; else b = (a + b) / 2; } return spot; };
  const lay = (y, z, d) => { let a = 0, b = PI; for (let n = 0; n < 18; n++) { on(y, d * (a + b) / 2, spot, { extra: -.0022 }); if (spot.z > z) a = (a + b) / 2; else b = (a + b) / 2; } return spot; };
  const rest = p => { p.y -= .0055 * clamp((p.z + .03) / .23) * ease(.11 - p.y, 0, .06); return p; };
  const tilt = (g, p) => { const toe = clamp((p.z + .03) / .23); p.y = p.y * (1.17 - .47 * toe) + .003 * ease(p.z, .13, .2); const c = Math.sign(p.x) * .0725; p.x = c + (p.x - c) * (1 - .16 * ease(.075 - p.z, 0, .1)); };
  both((i, k) => {
    f.ring("tabi" + k, rows.map(([y, x, ...q]) => [y, i * x, ...q]), { sides: 40, rings: 22, cap: "bottom", skin: w.leg, paint: { axis: .072, sharp: 8, only: ["white"], skip: ["red", "pink", "flesh"], near: 21, fill: 0xf3eef4, strokes: [[0xbdaec4, [.0024, .0022, .0006], [[i * .0622, .025, .176], [i * .0622, .04, .168], [i * .0622, .053, .15]]], [0xc6b9cc, [.0016, .0016, .0005], [[i * .0592, .024, .187], [i * .0592, .041, .1865], [i * .059, .055, .17]]]] }, shape: (g, p) => { p.z -= (.02 * Math.exp(-(((abs(p.x) - .0622) / .0045) ** 2)) + .0115 * ease(abs(p.x), .0615, .067)) * ease(p.z, .125, .175) * ease(.075 - p.y, 0, .02); p.z += .012 * ease(.0615 - abs(p.x), 0, .006) * ease(p.z, .12, .165) * ease(.075 - p.y, 0, .02); rest(p); } });
    const red = { skin: w.leg, sides: 8, up: [0, 1, 0], fixed: true, paint: { solid: 0xcf2831, gloss: .15 } }, fork = [i * .0622, .0495, .171];
    [-1, 1].forEach((d, n) => f.tube(`thong${n}${k}`, [fork, ...[...over.map(([y, x]) => span(y - (d < 0 ? 0 : .0015), d < 0 ? x * .74 : x, d).clone()), ...strap.map(([y, z]) => lay(y, z, d).clone())].map(p => [p.x * i, rest(p).y, p.z])], t => [mix(.0078, .0066, t), mix(.0034, .0031, t)], { ...red, rings: 24 }));
    f.tube("toepost" + k, [fork, [i * .0622, .035, .1745], [i * .0622, .025, .1745]], .0046, { ...red, up: [0, 0, 1], rings: 6 });
    const sole = [[.0008, i * .0725, .0375, .188, -.02, 2.6], [.0032, i * .0725, .0428, .195, -.0255, 2.6], [.0088, i * .0725, .0462, .2, -.029, 2.5], [.0245, i * .0725, .0468, .2015, -.0295, 2.5], [.0275, i * .0725, .045, .1995, -.028, 2.8]], rim = loft(sole), edge = (y, hex, r) => [hex, [r], Array.from({ length: 49 }, (_, n) => { const g = n / 24 * PI, p = rim(y, g, new Vector3()); tilt(g, p); return p.toArray(); })];
    f.ring("zori" + k, sole, { sides: 32, rings: [0, .08, .26, .88, 1], skin: bone("foot" + k), shape: tilt, paint: { solid: 0xd9a873, shade: .2, strokes: [edge(.0035, 0x8a5b2c, .0034), edge(.0262, 0xa06e38, .0014)] } });
    f.ring("zorimat" + k, [[.0262, i * .0725, .0445, .199, -.0275, 2.5], [.0284, i * .0725, .0445, .199, -.0275, 2.5], [.0294, i * .0725, .042, .1965, -.025, 2.8]], { sides: 32, rings: 3, skin: bone("foot" + k), shape: tilt, paint: { solid: 0xe6c48f, shade: .4 } });
  });
}

export const body = [head, robe, sleeves, hakama, legs];
