// Weapons and scabbard, built apart from the figures and handed to them afterwards.
// Local frame: metres, origin in the middle of the grip, +Z toward the tip, +Y the back of a blade, -X the face on the sheet.
// Rows are read from docs/avatar-design/props-*.png.
import * as T from "three";
import { skeleton } from "../rig.js";
import { Form, HAIR, METAL, PI, TAU, abs, bone, clamp, cos, curve, ease, max, min, mix, power, sin, steps } from "../form.js";

const GOLD = { kind: METAL, paint: { solid: 0xdd9f3c, gilt: 1.06 } };
const SIDES = [-1, 1];

// Loft along the length. Rows: [z, centre y, half height, half thickness, squareness]. Angle 0 is the back, PI / 2 the +X face.
function bar(f, name, rows, o) {
  const at = curve(rows.map(r => [...r, ...r.length < 5 ? [2] : []])), z0 = rows[0][0], z1 = rows.at(-1)[0];
  const list = [-1, ...steps(o.rings ?? rows.length * 2 - 2), 2];
  f.grid(name, o.sides ?? 16, list.length - 1, (u, v, p) => {
    const t = list[Math.round(v * (list.length - 1))], z = mix(z0, z1, clamp(t)), [cy, hy, hx, n] = at(z), g = (u * 2 - 1) * PI;
    if (t < 0 || t > 1) return p.set(0, cy, z);
    p.set(power(sin(g), 2 / n) * hx, cy + power(cos(g), 2 / n) * hy, z);
    o.shape?.(g, p);
    return p;
  }, o);
}

// Single-edged blade. Rows: [z, back y, edge y]; `thick` half thickness of the ridge.
function edge(f, name, rows, thick, o) {
  const at = curve(rows), z0 = rows[0][0], z1 = rows.at(-1)[0];
  const ring = [[0, 0], [.42, .3], [1, .62], [.8, .97], [0, 1], [-.8, .97], [-1, .62], [-.42, .3], [0, 0]];
  f.grid(name, ring.length - 1, o.rings, (u, v, p) => {
    const z = mix(z0, z1, 1 - (1 - v) ** 1.25), [back, cut] = at(z), [x, y] = ring[Math.round(u * 8)];
    p.set(x * thick * min(1, (back - cut) / .02) * (1 - .35 * v), mix(cut, back, y), z);
  }, { kind: METAL, ...o });
}

// Flower plate across the grip: five round petals with a raised rim, painted from the end views.
function petals(f, name, z, r, thick, o) {
  const rows = [[0, -.55], [.55, -.55], [.8, -.6], [.88, -1], [1, -.6], [1, .6], [.88, 1], [.8, .6], [.55, .55], [0, .55]];
  f.grid(name, 50, rows.length - 1, (u, v, p) => {
    const [k, h] = rows[Math.round(v * (rows.length - 1))], a = u * TAU, q = r(a) * k;
    p.set(sin(a) * q, cos(a) * q, z + h * thick);
  }, o);
}
// Outline of five overlapping discs, one of them straight up.
const lobes = (reach, size, notch = 0) => a => {
  const b = (((a + PI / 5) % (TAU / 5)) + TAU / 5) % (TAU / 5) - PI / 5, c = reach * cos(b);
  return c + Math.sqrt(max(0, size * size - (reach * sin(b)) ** 2)) - notch * max(0, 1 - abs(b) * 9);
};

// Flat leaf from root to tip, `wide` across the given direction.
function leaf(f, name, points, wide, across, o) {
  f.tube(name, points, t => [wide * max(.04, sin(PI * min(1, t * .9 + .1)) ** .75), .0022 * (1 - .7 * t)], { up: across, fixed: true, sides: 6, rings: 7, kind: HAIR, ...o });
}

function tachi(f, skin) {
  edge(f, "tachi.blade", [[.128, .0172, -.0232], [.2, .0144, -.0231], [.3, .0108, -.0244], [.4, .0089, -.0244], [.5, .0088, -.0237], [.6, .01, -.0219], [.7, .0137, -.0181], [.8, .0181, -.0119], [.87, .0222, -.007], [.915, .0262, -.001], [.94, .0294, .0081], [.955, .0318, .0205], [.966, .0332, .0322]], .0062, { rings: 26, skin, paint: { top: 1, bottom: .6 }, density: 1.25 });
  bar(f, "tachi.collar", [[.1, -.002, .0205, .0105, 3.4], [.104, -.002, .0225, .0118, 3.4], [.132, -.0025, .022, .0105, 3.4], [.1365, -.0025, .0205, .009, 3.4]], { skin, kind: METAL, sides: 14, rings: 4, paint: {} });
  petals(f, "tachi.guard", .0915, lobes(.0305, .0215), .0062, { skin, kind: METAL, paint: { front: 0, back: 0, top: 0, bottom: 0, ends: 1, fill: 0xdd9f3c }, density: 1.4 });
  bar(f, "tachi.grip", [[-.119, 0, .0198, .0138, 2.4], [-.06, 0, .0198, .0138, 2.4], [.02, 0, .0198, .0138, 2.4], [.058, 0, .02, .0142, 2.4], [.07, -.001, .0226, .0163, 2.4], [.0855, -.001, .0256, .0172, 2.4]], { skin, rings: 16, sides: 20, paint: { top: 1, bottom: 1 }, density: 1.4,
    // The fox mask and blossoms on the wrap stand proud of it.
    shape: (g, p) => { const q = p.z / .019, s = abs(sin(g)) ** 4; p.x += Math.sign(p.x) * s * (.0042 * max(0, 1 - q ** 4) + .002 * max(0, 1 - ((abs(p.z) - .041) / .012) ** 2)); } });
  bar(f, "tachi.pommel", [[-.1495, -.001, .0045, .004], [-.147, -.0005, .0125, .009], [-.14, 0, .0185, .0128, 2.3], [-.128, 0, .0215, .0148, 2.3], [-.1165, 0, .0218, .015, 2.3]], { skin, kind: METAL, rings: 7, sides: 14, paint: { top: .5, bottom: .5 } });
  const red = { skin, paint: { solid: 0xc62f33 } };
  for (const i of SIDES) {
    f.tube("tachi.cord" + i, [[0, .002, -.137], [i * .0035, .001, -.143], [i * .005, -.009, -.1475], [i * .004, -.02, -.148]], .0034, { ...red, sides: 6, rings: 7 });
    f.tube("tachi.tassel" + i, [[i * .003, -.026, -.148], [i * .0052, -.036, -.148 + i * .0035], [i * .006, -.053, -.148 + i * .006]], t => .0036 + .0022 * t, { ...red, sides: 7, rings: 5 });
  }
  f.ball("tachi.knot", [0, -.0255, -.148], [.0085, .005, .0075], { ...red, sides: 8, rows: 5 });
}

function saya(f, skin) {
  const line = [[-.198, 0, .0215, .0132], [-.17, -.001, .0228, .0131], [-.1, -.0062, .0226, .0126], [0, -.0119, .0219, .012], [.1, -.0156, .0219, .0115], [.2, -.0172, .0211, .0111], [.27, -.0172, .0204, .0108], [.4, -.0138, .0194, .0102], [.5, -.0081, .0181, .0099], [.6, -.0003, .0166, .0097], [.638, .0042, .0158, .0096], [.656, .0082, .0137, .0086], [.666, .0112, .0092, .0062], [.67, .0125, .0025, .002]];
  const at = curve(line), band = (name, z, w, up) => bar(f, "saya." + name, [-1, -.8, .8, 1].map(k => { const [cy, hy, hx] = at(z + k * w); return [z + k * w, cy, hy + up * (abs(k) < 1 ? 1 : .2), hx + up * (abs(k) < 1 ? 1 : .2), 2.6]; }), { skin, kind: METAL, rings: 3, sides: 16, paint: { top: 1, bottom: 1 } });
  bar(f, "saya.body", line.map(r => [...r, 2.5]), { skin, rings: 24, sides: 16, paint: { top: 1, bottom: 1, skip: ["red"] }, density: 1.15 });
  band("mouth", -.187, .012, .0032);
  band("ring", .0135, .0125, .0045);
  band("hoop", .2535, .0125, .0034);
  const red = { skin, paint: { solid: 0xcf2027 } }, [cy, hy, hx] = at(.0135);
  for (let k = 0; k < 3; k++) f.tube("saya.cord" + k, Array.from({ length: 10 }, (_, j) => { const a = j / 10 * TAU; return [sin(a) * (hx + .0066), cy + cos(a) * (hy + .0066) - .006, .0135 + (k - 1) * .0066 + .001 * cos(a * 2)]; }), .0036, { ...red, loop: true, sides: 6, rings: 18 });
  for (const i of SIDES) {
    f.tube("saya.end" + i, [[-hx - .007, cy - .008, .0135], [-hx - .0095, cy - .022, .0135 + i * .004], [-hx - .006, cy - .043, .0135 + i * .0085]], .0033, { ...red, sides: 6, rings: 6 });
    f.ball("saya.bead" + i, [-hx - .006, cy - .046, .0135 + i * .009], [.006, .0062, .0066], { ...red, sides: 7, rows: 5 });
  }
}

function kodachi(f, skin) {
  edge(f, "kodachi.blade", [[.128, .0152, -.0185], [.2, .0131, -.0175], [.3, .0113, -.0181], [.4, .0113, -.0169], [.5, .0125, -.0144], [.55, .0138, -.0106], [.58, .0144, -.0069], [.6, .015, -.0031], [.62, .0157, .0025], [.64, .0169, .01], [.655, .0178, .0166]], .0056, { rings: 20, skin, paint: { top: 1, bottom: .6 }, density: 1.25 });
  bar(f, "kodachi.collar", [[.108, 0, .0195, .0122, 2.6], [.112, -.0005, .0205, .0128, 2.6], [.128, -.0012, .0188, .0108, 2.6], [.1335, -.0015, .0178, .0098, 2.6]], { skin, kind: METAL, sides: 14, rings: 5, paint: { top: 1, bottom: 1 } });
  bar(f, "kodachi.guard", [[.0525, 0, .0215, .0155, 2.4], [.055, 0, .0246, .0176, 2.4], [.062, 0, .0246, .0176, 2.4], [.0655, 0, .0212, .0152, 2.4], [.1, 0, .0205, .0145, 2.4], [.109, 0, .0205, .0138, 2.4]], { skin, kind: METAL, sides: 16, rings: 9, paint: { only: ["gold", "brown", "straw"] } });
  bar(f, "kodachi.grip", [[-.122, 0, .0196, .0146, 2.4], [-.05, 0, .0196, .0146, 2.4], [.03, 0, .02, .0146, 2.4], [.0545, 0, .0212, .015, 2.4]], { skin, rings: 10, sides: 18, paint: { top: 1, bottom: 1, skip: ["white"], near: 13 }, density: 1.4 });
  bar(f, "kodachi.pommel", [[-.137, 0, .0075, .0065], [-.1355, 0, .0145, .012], [-.13, 0, .0205, .0165, 2.3], [-.118, 0, .0226, .0182, 2.3], [-.1135, 0, .0224, .018, 2.3]], { skin, kind: METAL, rings: 7, sides: 14, paint: {} });
  // Pommel feather and the two winged halves of the guard.
  const quill = { skin, paint: { seed: [0x263c52, 0x35c3a4], hold: .05, shaft: true } };
  leaf(f, "kodachi.tail0", [[0, .001, -.132], [0, -.002, -.16], [0, -.0125, -.1935]], .0085, [0, 1, 0], quill);
  for (const i of SIDES) leaf(f, "kodachi.tail" + i, [[i * .002, 0, -.133], [i * .006, i * .004, -.15], [i * .009, i * .005 - .004, -.171]], .0058, [0, 1, 0], quill);
  for (const s of SIDES) {
    const w = s > 0 ? "up" : "low";
    [[0, .071, .1135, .0115], [.003, .06, .1135, .009], [-.003, .06, .0975, .009], [.005, .047, .112, .0085], [-.005, .047, .0885, .008], [.006, .034, .108, .0075], [-.006, .034, .083, .007]].forEach(([x, y, z, wide], k) =>
      leaf(f, `kodachi.${w}${k}`, [[x * .5, s * .012, .081], [x * .95, s * mix(.02, y, .5), .082 + (z - .08) * .28], [x * (k ? 1.25 : 1), s * y, z]], wide, [k ? (k % 2 ? -.35 : .35) : 0, 0, 1], quill));
  }
  const white = { skin, paint: { solid: 0xf8f4ee, shade: .5 }, sides: 6 };
  f.tube("kodachi.tie", Array.from({ length: 10 }, (_, j) => { const a = j / 10 * TAU; return [sin(a) * .0172, cos(a) * .0222, -.0925]; }), .0032, { ...white, loop: true, rings: 16 });
  for (const s of SIDES) {
    const m = [[.001, .002, 0], [.003, .0095, -.007], [.0035, .0105, -.018], [.003, .004, -.0215], [.002, .001, -.01]];
    for (const i of SIDES) {
      f.tube(`kodachi.loop${s}${i}`, m.map(([x, y, z]) => [s * (.0172 + x), y + .003, -.0925 - i * z]), .0027, { ...white, rings: 11 });
      f.tube(`kodachi.end${s}${i}`, [[s * .0185, .003, -.0925], [s * .0185, -.009, -.0925 + i * .006], [s * .0135, -.0215, -.0925 + i * .0115]], .0028, { ...white, rings: 5 });
    }
    f.ball("kodachi.knot" + s, [s * .0195, .003, -.0925], [.0036, .0045, .0045], { ...white, rows: 5 });
  }
}

function kanabo(f, skin) {
  const line = [[.257, .056], [.36, .0618], [.5, .0722], [.7, .0852], [.9, .0968], [1.1, .1064], [1.19, .1095], [1.21, .1035]], at = curve(line.map(([z, r]) => [z, r]));
  f.tube("kanabo.ring", Array.from({ length: 12 }, (_, j) => { const a = j / 12 * TAU; return [0, sin(a) * .0368, -.2475 + cos(a) * .0475]; }), .013, { ...GOLD, skin, loop: true, sides: 9, rings: 26, up: [1, 0, 0] });
  bar(f, "kanabo.heel", [[-.206, 0, .02, .02], [-.199, 0, .0335, .0335], [-.188, 0, .0352, .0352], [-.166, 0, .0336, .0336], [-.1585, 0, .031, .031]], { skin, kind: METAL, rings: 7, sides: 18, paint: GOLD.paint });
  bar(f, "kanabo.grip", [[-.161, 0, .0278, .0274], [0, 0, .0278, .0274], [.09, 0, .0278, .0274], [.118, 0, .0298, .029], [.136, 0, .0352, .0348], [.149, 0, .0405, .04]], { skin, rings: 14, sides: 20, paint: { top: 1, bottom: 1 }, density: 1.2 });
  bar(f, "kanabo.neck", [[.142, 0, .038, .038], [.15, 0, .0465, .0465], [.168, 0, .0525, .0525], [.215, 0, .0575, .0575], [.236, 0, .0632, .0632], [.252, 0, .0632, .0632], [.2575, 0, .0575, .0575]], { skin, kind: METAL, rings: 9, sides: 24, paint: GOLD.paint });
  // Eight flat sides with narrow bevels.
  const corner = Array.from({ length: 8 }, (_, k) => [(k - .07) / 8, (k + .07) / 8]).flat().slice(1).concat(1 - .07 / 8, 1);
  f.grid("kanabo.body", [0, ...corner], 14, (u, v, p) => {
    const a = (u * 2 - 1) * PI + PI / 8, z = mix(.257, 1.21, v), b = ((a % (PI / 4)) + PI / 4) % (PI / 4) - PI / 8, r = at(z)[0] * min(1.055, 1 / cos(b)) * .985;
    p.set(sin(a) * r, cos(a) * r, z);
  }, { skin, kind: METAL, paint: { solid: 0x55515b, shade: .8, gloss: .12, strokes: Array.from({ length: 8 }, (_, k) => { const a = (k + .5) * PI / 4 + PI / 8 - PI / 8; return [k < 1 || k > 6 ? 0x8d8a96 : 0x6d6975, [.0022, .0026], line.slice(0, 7).map(([z, q]) => [sin(a) * q * 1.04, cos(a) * q * 1.04, z])]; }) } });
  for (const [k, z] of [.4725, .957].entries()) { const r = at(z)[0]; bar(f, "kanabo.band" + k, [[z - .0285, 0, r + .002], [z - .026, 0, r + .0085], [z - .02, 0, r + .0085], [z - .018, 0, r + .006], [z + .018, 0, r + .007], [z + .02, 0, r + .0095], [z + .026, 0, r + .0095], [z + .0285, 0, r + .003]].map(([a, b, c]) => [a, b, c, c]), { skin, kind: METAL, rings: 10, sides: 28, paint: { top: 1, bottom: 1, skip: ["flesh"], seed: 0xd99a35 } }); }
  bar(f, "kanabo.crown", [[1.203, 0, .1, .1], [1.2095, 0, .1035, .1035], [1.2225, 0, .0975, .0975], [1.241, 0, .0815, .0815], [1.258, 0, .056, .056], [1.268, 0, .031, .031], [1.2725, 0, .01, .01]], { skin, kind: METAL, rings: 12, sides: 28, paint: GOLD.paint });
  // Six rows of rivets: two on each face, one along the back and one along the belly.
  for (const [j, z] of [.3015, .394, .559, .6615, .7715, .875, 1.033, 1.151].entries()) for (const [k, a] of [0, PI, .29, -.29, PI + .29, PI - .29].entries()) {
    const g = k < 2 ? a : a + PI / 2, r = at(z)[0], q = mix(.0162, .0225, j / 7), n = [sin(g), cos(g)];
    f.grid(`kanabo.stud${j}${k}`, 9, 4, (u, v, p) => { const e = v * PI * .56, t = u * TAU, h = cos(e) * q * .92, w = sin(e) * q; p.set(n[0] * (r * .985 + h) - n[1] * cos(t) * w, n[1] * (r * .985 + h) + n[0] * cos(t) * w, z + sin(t) * w); }, { skin, kind: METAL, paint: { solid: 0xc02846, shade: .7, gloss: .6 }, density: .3 });
  }
  // Rope with a knot and two paper streamers on both faces.
  const straw = { skin, paint: { solid: 0xd9c7a0, shade: .6 } };
  const lay = Array.from({ length: 108 }, (_, j) => {
    const a = j / 108 * TAU, r = .066 + .0188 * cos(9 * a);
    return [sin(a) * r, cos(a) * r, .2 + .021 * sin(9 * a)];
  });
  f.tube("kanabo.rope", lay.map((_, j) => [.066 * sin(j / 108 * TAU), .066 * cos(j / 108 * TAU), .2]),
    [.019, .021], { ...straw, loop: true, up: [0, 0, 1], fixed: true, sides: 16, rings: 108 });
  f.tube("kanabo.ropeGroove", lay, .0022, { skin, loop: true, sides: 6, rings: 144, paint: { solid: 0x8e7850 } });
  for (const s of SIDES) {
    for (const i of SIDES) f.tube(`kanabo.knot${s}${i}`, [[s * .066, -.012, .2], [s * .083, .012, .2 + i * .014], [s * .083, .046, .2 + i * .021], [s * .062, .066, .2 + i * .012]], t => .0125 + .0045 * sin(t * PI), { ...straw, sides: 8, rings: 8 });
    f.ball("kanabo.tuck" + s, [s * .083, .004, .2], [.0125, .0165, .0145], { ...straw, sides: 9, rows: 6 });
    // Overlapping rectangular leaves share a short fold, with 2 mm radii at the corners.
    const rows = [0, .00027, .001, .002, .052, .053, .05373, .054];
    for (const n of [0, 1, 2]) f.grid(`kanabo.paper${s}.${n}`, 2, rows, (u, y, p) => {
      const corner = max(0, .002 - min(y, .054 - y));
      const half = .023 + Math.sqrt(max(0, .002 ** 2 - corner ** 2));
      p.set(s * (.091 + .003 * n), -.004 - .053 * n - y, .2 + (n % 2 ? .012 : -.012) + (2 * u - 1) * half);
    }, { closed: false, skin: bone("bladePaper" + s), thick: .003, flip: s < 0, paint: { solid: 0xfdf7ec, shade: .3 } });
  }
}

function shakujo(f, skin) {
  const rod = (name, z0, z1, r, o) => bar(f, "shakujo." + name, [[z0, 0, r * .86, r * .86], [z0 + .003, 0, r, r], [z1 - .003, 0, r, r], [z1, 0, r * .86, r * .86]], { skin, sides: 10, rings: 3, ...o });
  bar(f, "shakujo.shaft", [[-.73, 0, .0116, .0116], [-.26, 0, .0116, .0116], [.232, 0, .0118, .0118], [.735, 0, .0126, .0126]], { skin, sides: 12, rings: 6, paint: { solid: 0xc92f3a, shade: .7, gloss: .3 } });
  bar(f, "shakujo.wrap", [[-.243, 0, .0122, .0122], [-.236, 0, .0138, .0138], [0, 0, .014, .014], [.204, 0, .0138, .0138], [.211, 0, .0122, .0122]], { skin, sides: 12, rings: 8, paint: { top: 1, bottom: 1 }, density: 1.3 });
  rod("heel", -.764, -.7225, .015, GOLD);
  rod("low", -.2605, -.239, .0148, GOLD);
  rod("high", .206, .2275, .0148, GOLD);
  bar(f, "shakujo.ferrule", [[.728, 0, .0135, .0135], [.732, 0, .0212, .0212], [.742, 0, .0232, .0232], [.762, 0, .024, .024], [.769, 0, .0225, .0225], [.79, 0, .012, .012]], { skin, kind: METAL, sides: 14, rings: 9, paint: GOLD.paint });
  bar(f, "shakujo.spine", [[.775, 0, .009, .009], [.8, 0, .0072, .0072], [.94, 0, .0072, .0072], [.97, 0, .012, .012]], { ...GOLD, skin, sides: 8, rings: 5 });
  for (const s of SIDES) f.tube("shakujo.hoop" + s, [[0, s * .005, .768], [0, s * .02, .78], [0, s * .054, .806], [0, s * .08, .842], [0, s * .0905, .885], [0, s * .083, .925], [0, s * .064, .951], [0, s * .04, .9595], [0, s * .02, .954], [0, s * .004, .938]], [.0102, .0128], { ...GOLD, skin, sides: 8, rings: 30, up: [0, 1, 0] });
  for (const s of SIDES) [.857, .8885, .9205].forEach((z, k) => f.tube(`shakujo.ring${s}${k}`, Array.from({ length: 10 }, (_, j) => { const a = j / 10 * TAU; return [sin(a) * .0265, s * .083 + cos(a) * .0265, z]; }), .0046, { ...GOLD, skin, loop: true, sides: 6, rings: 18, up: [0, 0, 1] }));
  bar(f, "shakujo.finial", [[.962, 0, .006, .006], [.966, 0, .0155, .0155], [.975, 0, .0185, .0185], [.985, 0, .0165, .0165], [.9905, 0, .0105, .0105], [.996, 0, .0155, .0155], [1.004, 0, .0182, .0182], [1.014, 0, .0142, .0142], [1.025, 0, .0068, .0068], [1.0345, 0, .001, .001]], { ...GOLD, skin, sides: 12, rings: 20 });
  // Cherry blossom on the spine; the plate stands along the staff so both faces show it.
  const outline = lobes(.0275, .0175, .0035), plate = [[0, 1.25], [.3, 1], [.7, .85], [.95, .55], [1, 0], [.95, -.55], [.7, -.85], [.3, -1], [0, -1.25]];
  f.grid("shakujo.blossom", 50, 8, (u, v, p) => { const [k, h] = plate[Math.round(v * 8)], a = u * TAU, r = outline(a) * k; p.set(h * .0088, cos(a) * r, .8885 + sin(a) * r); }, { skin, paint: { top: 0, bottom: 0, fill: 0xf7b7c6, seed: 0xf7b7c6 }, density: 1.4 });
  f.ball("shakujo.core", [0, 0, .8885], [.0135, .0052, .0052], { ...GOLD, skin, sides: 8, rows: 5 });
  // Bow of red and white ribbon.
  const bow = (name, a, red, line, wide) => {
    const c = cos(a), n = sin(a);
    f.tube("shakujo." + name, line.map(([r, z]) => [n * r, c * r, z]), t => [wide[1] * (.4 + sin(PI * min(1, .12 + t * .82))), wide[0] * mix(.45, 1, ease(t, 0, .6))], { skin, paint: { solid: red ? 0xd9353f : 0xfaf6f9, shade: .5 }, sides: 8, rings: 10, up: [c, -n, 0] });
  };
  [[0, 1], [PI, 0], [PI / 2, 0], [-PI / 2, 1]].forEach(([a, red], k) => bow("loop" + k, a, red, k < 2 ? [[.006, .71], [.028, .716], [.053, .708]] : [[.006, .71], [.024, .712], [.042, .702]], [.0135, .0035]));
  [[2.7, 1, .08, .664], [3.5, 0, .054, .636], [.55, 0, .034, .634], [-.7, 1, .046, .646]].forEach(([a, red, r, z], k) => bow("tail" + k, a, red, [[.007, .708], [r * .55, mix(.708, z, .42)], [r, z]], [.0095, .0011]));
  bar(f, "shakujo.tie", [[.7, 0, .0138, .0138], [.703, 0, .0166, .0166], [.717, 0, .0166, .0166], [.72, 0, .0138, .0138]], { skin, sides: 10, rings: 4, paint: { solid: 0xfaf6f9, shade: .5 } });
}

// Paper charm: +Z is its top, -X the written face.
function ofuda(f, skin) {
  const r = .0085, W = .0577, L = .16, rows = [[0, -1], [.985, -1], [1, -.6], [1, .6], [.985, 1], [0, 1]];
  f.grid("ofuda.sheet", 28, 5, (u, v, p) => {
    const k = Math.round(u * 28) % 28, c = Math.floor(k / 7), a = (c + (k % 7) / 6) * PI / 2, [t, h] = rows[Math.round(v * 5)];
    p.set(h * .0032, ((c === 1 || c === 2 ? r - W : W - r) + cos(a) * r) * t, ((c > 1 ? r - L : L - r) + sin(a) * r) * t);
  }, { skin, paint: {}, density: 1.1 });
}

const move = (x, y, z, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1));
const UPRIGHT = new T.Matrix4().makeBasis(new T.Vector3(0, 0, -1), new T.Vector3(-1, 0, 0), new T.Vector3(0, 1, 0));
// [builder, bone it hangs on, offset from that bone]
export const GEAR = {
  kitsune: [[tachi, "blade0"], [saya, "hips", move(.155, .06, -.05, .42, PI + .1, 0)]],
  oni: [[kanabo, "blade0"]],
  tengu: [[kodachi, "blade0"], [kodachi, "blade1"]],
  miko: [[shakujo, "blade0"], [ofuda, "charm0", UPRIGHT], [ofuda, "charm1", UPRIGHT], [ofuda, "charm2", UPRIGHT]],
};

// `draft` builds every prop once in its own frame, for the design sheets and the baker.
export function gear(heroId, charts, draft) {
  const rig = skeleton(heroId), form = new Form(rig, charts), seen = new Set();
  for (const [build, hold, offset] of GEAR[heroId]) {
    if (draft && seen.has(build)) continue;
    seen.add(build);
    if (!draft) form.place = rig.bind[hold].clone().multiply(offset ?? new T.Matrix4());
    build(form, bone(hold));
  }
  return form;
}
