import * as T from "three";
import { armSkin, trunk, tail } from "./body.js";
import { chain, CLOTH, GOLD, LACQUER, SIDES, SILK, TAU, PI, abs, bump, clamp, cos, crease, curve, dye, ease, max, min, mix, move, power, sin, steps, tint } from "./sculpt.js";

// Wide trouser leg: the thigh lifts it, then the front drapes from the knee while the calf pushes the back.
export const drapeSkin = (a, k) => {
  const hip = a.ankle + a.shin + a.thigh;
  return (u, v, p) => {
    const s = hip - p.y, top = ease(s, -.06, .12), low = ease(s, a.thigh - .11, a.thigh + .08);
    const calf = low * (.22 + .48 * ease(-p.z, -.05, .1));
    return ["hips", 1 - top, "leg" + k, top * (1 - low), "drape" + k, low - calf, "shin" + k, calf];
  };
};

// Half width and depth of the skirt at a height, before pleating.
const spread = ({ waist, hem, top, bottom }) => y => { const t = clamp((waist - y) / (waist - hem)); return [mix(top[0], bottom[0], t ** .82), mix(top[1], bottom[1], t ** .8), t]; };
// Surface just outside the skirt, for whatever hangs over it.
export function overSkirt(cut) {
  const width = spread(cut);
  return (angle, y, extra, p) => { const [w, d] = width(y); return p.set(power(sin(angle), .74) * (w + extra), y, power(cos(angle), .74) * (d + extra) - .008); };
}

// Divided hakama: one pleated yoke around the hips, two legs that separate below it.
export function hakama(s, rig, o) {
  const a = rig.anatomy, { waist, hem, pleats, depth } = o, width = spread(o);
  const split = mix(waist, hem, .36), n = pleats * 6;
  const tooth = (u, count = n) => (Math.round(u * count) % 3) / 2;
  const cloth = (u, open, count) => { const q = tooth(u, count); return tint(o.color, o.shadow ?? 0x11143a, q === 0 ? .5 : 0, open * (q === 0 ? .15 : 1)); };
  // The yoke carries both legs' pleats and its edge dives under them, so no seam crosses the front.
  s.grid(n * 2, 8, (u, v, p) => {
    const g = u * TAU, y = mix(waist, split, v), [w, d, t] = width(y), r = 1 + depth * 5 * (tooth(u, n * 2) - .4) * mix(.25, 1, t * 2), out = mix(.004, -.012, ease(v, .8, 1));
    p.set(power(sin(g), .82) * (w + out) * r, y - .018 * v * cos(g) ** 2, power(cos(g), .82) * (d + out) * r - .008);
  }, { lining: "start", thick: .006, back: o.lining, color: (u, v) => cloth(u, mix(.75, 1, ease(v, 0, .3)), n * 2),
    skin: (u, v, p) => {
      const low = o.yoke * ease(v, .12, 1), side = ease(p.x, -.1, .1);
      return ["hips", 1 - low, "leg1", low * side, "leg0", low * (1 - side)];
    } });
  for (const k of [0, 1]) {
    const i = SIDES[k], skin = drapeSkin(a, k), begin = mix(waist, hem, .13);
    s.grid(n, steps(11, .955), (u, v, p) => {
      const g = u * TAU, y = mix(begin, hem, v), [outer, d, t] = width(y);
      const inner = mix(.004, o.gap ?? .012, ease(t, .3, 1)), half = (outer - inner) / 2;
      const r = 1 + depth * 5 * (tooth(u) - .4) * mix(.3, 1, t), e = mix(.62, .86, ease(t, .2, .8));
      p.set(i * (inner + half) + power(sin(g), e) * half * r, y, power(cos(g), e) * d * r - .008);
    }, { lining: "start", thick: .007, back: o.lining, skin,
      color: (u, v) => v > .955 ? dye(o.trim) : cloth(u, mix(.6, 1, ease(v, .1, .5))),
      uv: o.decal && ((u, v, p) => o.decal((k ? u : 1 - u) * TAU * .9999, p.y)) });
  }
}

// Skirt flap hung from the waist over an angular span, bordered with a crisp trim.
export function panel(s, rig, { from, to, top, left, right, flare, color, back, trim, folds = 2, start = .02, border = .07, over }) {
  const body = over ?? trunk(rig.anatomy);
  s.grid(steps(10, border, 1 - border), steps(6, .93), (u, v, p) => {
    const g = mix(from, to, u), y = mix(top, mix(left, right, u), v);
    body(g, over ? y : max(y, rig.anatomy.trunk[0][0]), mix(start, flare, v ** .85) + .006 * v * sin(u * PI * folds * 2), p);
    p.y = y;
  }, { closed: false, flip: from < to, thick: .006, color: (u, v) => u < border || u > 1 - border || v > .93 ? dye(trim) : tint(color, color, 0, mix(.7, 1, ease(v, 0, .3))), back,
    skin: (u, v, p) => { const w = .55 * v, side = ease(p.x, -.07, .07); return ["hips", 1 - w, "leg1", w * side, "leg0", w * (1 - side)]; } });
}

export function ribbon(s, rig, k, { width, color, back, edge, fork = 0, ruffle = .008, gather = 0, thick = .005, stripe }) {
  const gap = -rig.limbs[k].tails[1].position.z, length = gap * 5.7, at = tail(k, gap);
  // Two long soft pleats run down the cloth, so it never reads as a flat board from the side.
  const pleat = (x, v) => sin(x * 4.4 + v * 3.2 + k * 1.7) * ease(v, .02, .3);
  s.grid(edge || stripe ? steps(10, .1, .9) : 10, 20, (u, v, p) => {
    const x = u * 2 - 1, w = width(v);
    p.set(x * w * (1 - .1 * pleat(x, v)), ruffle * sin(v * 9 + x * 2 + k) * ease(v, .05, .4) + .2 * w * pleat(x, v) + gather * w * (x * x - .4) * (1 - ease(v, 0, .55)), -v * length - fork * (1 - x * SIDES[k]) * .5 * ease(v, .72, 1));
  }, { closed: false, flip: true, matrix: rig.bind[`tail${k}0`], thick, back,
    color: (u, v) => edge && (u < .1 || u > .9) ? dye(edge) : tint(color, back ?? color, .22 * (.5 + .5 * sin(v * 13 + k)), mix(.7, 1, ease(v, 0, .12)) * (1 - .5 * ease(-pleat(u * 2 - 1, v), .3, .95))),
    skin: (u, v, p) => at(-p.z) });
}

export function obiKnot(s, rig, { y, z, color, size = 1, tassel = .16, trait = SILK, skin = "hips", cord = .0065 }) {
  const m = move(0, y, z, 0, 0, 0, size);
  s.ball(0, 0, .012, .02, .019, .016, { matrix: m, color, trait, skin });
  for (const i of SIDES) {
    s.tube([[0, .002, .01], [i * .028, .022, .014], [i * .052, .016, .01], [i * .05, -.012, .006], [i * .024, -.014, .01], [0, -.002, .012]], cord * 1.25, { matrix: m, color, trait, skin, sides: 6, rings: 12 });
    const end = [i * .034, -.052 - tassel * .35, .022];
    s.tube([[i * .006, -.008, .012], [i * .02, -.04, .024], end], cord, { matrix: m, color, trait, skin, sides: 6, rings: 6 });
    s.lathe([[0, 0], [.0125, -.004], [.0135, -.016], [.0095, -.02], [.014, -.036], [.0165, -.036 - tassel * .28], [.0145, -.04 - tassel * .32], [0, -.036 - tassel * .32]].map(([r, h]) => [r, h]), {
      matrix: m.clone().multiply(move(end[0], end[1] + .004, end[2])), color: (u, v) => tint(color, color, 0, v > .4 && Math.round(u * 12) % 2 ? .55 : 1), trait, skin });
  }
}

// Curved single-edged blade on the blade bone, fittings on the sword bone.
export function katana(s, rig, k, o) {
  const { length, width, bend, grip, glow = .3, guard = .036 } = o, z0 = .092;
  const ring = [[0, 0, o.edge], [.0022, .22, o.edge], [.0026, .3, o.body], [.0056, .7, o.body], [.0042, 1, o.spine], [-.0042, 1, o.spine], [-.0056, .7, o.body], [-.0026, .3, o.body], [-.0022, .22, o.edge], [0, 0, o.edge]];
  s.grid(ring.length - 1, [0, .06, .14, .24, .34, .44, .54, .64, .74, .83, .9, .94, .97, .988, 1], (u, v, p) => {
    const [x, y] = ring[Math.round(u * (ring.length - 1))], tip = ease(v, .9, 1) ** 1.6, w = width * (1 - .22 * v);
    p.set(x * (1 - tip * .92), bend * v * v + w * (mix(y, 1, tip) - .5), z0 + v * length - tip * (1 - y) * .004);
  }, { matrix: rig.bind["blade" + k], skin: "blade" + k, trait: [.8, .25, glow, 0],
    color: (u, v) => { const [, , c] = ring[Math.round(u * (ring.length - 1))]; return tint(c, 0xffffff, .28 * (.5 + .5 * sin(v * 19 + u * 6))); }, ink: .7 });
  const at = rig.bind["sword" + k], along = at.clone().multiply(move(0, 0, 0, PI / 2));
  s.lathe([[0, -.004], [guard, -.004], [guard * 1.06, 0], [guard, .004], [0, .004]], { matrix: at.clone().multiply(move(0, 0, .076, PI / 2)), color: o.cord, trait: GOLD, skin: "sword" + k, sides: 18, depth: 1.16,
    section: a => 1 - .06 * cos(a * 4) });
  s.lathe([[0, .078], [.012, .078], [.0125, .1], [.008, .1]], { matrix: along, color: o.cord, trait: GOLD, skin: "sword" + k, depth: 1.5, sides: 8 });
  const tail = .068 - grip;
  s.grid(10, 22, (u, v, p) => {
    const g = u * TAU, end = v === 0 || v === 1 ? 0 : 1, r = 1 + .05 * sin(v * 22 * PI);
    p.set(sin(g) * .0118 * r * end, cos(g) * .0165 * r * end + bend * .25 * (mix(tail, .068, v) / length) ** 2, mix(tail, .068, v));
  }, { matrix: at, skin: "sword" + k, color: (u, v) => (Math.round(u * 10) + Math.round(v * 22)) % 3 === 0 ? dye(o.cord) : dye(o.wrap), trait: SILK });
  s.ball(0, 0, tail - .002, .014, .019, .011, { matrix: at, color: o.cord, trait: GOLD, skin: "sword" + k });
}

// Hanging kimono sleeve. The bag on the elbow side belongs to a joint that swings with gravity.
export function longSleeve(s, rig, k, { color, back, cord, trim, reach, uv, until = .9, folds = 1, tassel }) {
  const a = rig.anatomy, depth = curve(reach), end = a.upper + a.fore * until, base = armSkin(a, k), first = reach[0][0];
  // Folds run along mesh columns, so a coarse sheet still draws unbroken lines.
  const valley = (u, d) => { const q = 1 - abs(u * 2 - 1); return folds * max(bump(q, .33, .045) * ease(d, .1, .2) * (1 - ease(d, .38, .5)), bump(q, .625, .045) * ease(d, .16, .3), bump(q, .46, .04) * ease(d, .3, .42) * .8, bump(q, .8, .04) * ease(d, .24, .4) * .8, bump(q, .125, .03) * ease(d, .02, .08) * (1 - ease(d, .14, .24))); };
  const at = v => mix(first, end, v);
  const rows = trim ? steps(22, .955) : cord ? steps(22, .93, .952) : 22;
  const skin = (u, v, p) => {
    const hang = ease(-p.z, .03, .13) * ease(-p.y, a.upper * .55, a.upper * 1.1);
    const list = base(u, v, p).slice();
    for (let n = 1; n < list.length; n += 2) list[n] *= 1 - .85 * hang;
    if (hang > .01) list.push("sleeve" + k, .85 * hang);
    return list;
  };
  s.grid(48, rows, (u, v, p) => {
    const d = at(v), g = u * TAU, [bag, r] = depth(d), over = .05 * a.build.arm ** .5 * ease(d, first, .03);
    const across = cos(g) > 0 ? over : bag, fold = -.013 * valley(u, d) * mix(.55, 1, ease(d, .1, .3)), square = mix(1, .8, ease(d, .02, .2));
    p.set(power(sin(g), square) * (r + fold), -d - (cos(g) < 0 ? .03 * ease(d, .3, .5) * -cos(g) : 0), power(cos(g), square) * across);
  }, {
    matrix: rig.bind["arm" + k], lining: "start", thick: .006, back,
    color: (u, v) => {
      if (trim && v > .955) return dye(trim);
      if (cord && v > .93 && v < .952 && Math.round(u * 48) % 4 < 2) return dye(cord);
      return tint(color, color, 0, 1 - .9 * valley(u, at(v)));
    },
    skin,
    uv: uv && ((u, v) => uv(1 - abs(u * 2 - 1), at(v))),
  });
  if (tassel) {
    // Cord ends knotted at the lower corner of the cuff, moving exactly as the cloth under the knot does.
    const y = -at(.941) - .03, z = -depth(at(.941))[0], o = { matrix: rig.bind["arm" + k], skin: skin(.5, .941, { x: 0, y, z }), color: tassel, trait: SILK };
    s.ball(0, y, z - .002, .0095, .0095, .0095, { ...o, sides: 7, rows: 5 });
    for (const e of SIDES) {
      s.tube([[0, y, z], [e * .006, y + .018, z - .012], [e * .009, y + .004, z - .026], [e * .002, y - .002, z - .008]], .003, { ...o, sides: 5, rings: 9 });
      s.tube([[0, y, z - .004], [e * .007, y - .012, z - .03], [e * .009, y - .016, z - .072]], t => mix(.0034, .0062, ease(t, .55, .8)), { ...o, sides: 6, rings: 8 });
    }
  }
}

// Flat ribbon bow facing +Z of its matrix.
export function bow(s, { matrix, color, back = color, edge, size = 1, skin, tails = .1, thin = 1 }) {
  const m = matrix.clone().multiply(move(0, 0, 0, 0, 0, 0, size)), trait = CLOTH, border = edge ?? color;
  for (const i of SIDES) {
    // Loop: out along the front, back along a slightly lower return.
    s.grid(steps(4, .14, .86), 14, (u, v, p) => {
      const g = v * PI * 2, x = (1 - cos(g)) / 2, w = (.010 + .02 * sin(x * PI * .56)) * thin, y = u * 2 - 1;
      p.set(i * (.004 + .062 * x), y * w * (1 + .1 * y) + .011 * x - .012 * x * x * abs(y), .006 + .015 * sin(g) * (x > .02 ? 1 : 0) * (1 - .3 * abs(y)));
    }, { closed: false, flip: i > 0, thick: .003, matrix: m, skin, trait, back, color: (u, v) => u < .14 || u > .86 ? dye(border) : tint(color, color, 0, mix(.4, 1, ease(sin(v * PI), .1, .5))) });
    if (tails) s.grid(steps(4, .14, .86), 8, (u, v, p) => {
      const x = u * 2 - 1, w = mix(.008, .021, v) * thin;
      p.set(i * (.006 + .034 * v + .01 * sin(v * 3)) + x * w, -.006 - v * tails / size - .012 * x * i * ease(v, .7, 1), .008 + .007 * sin(v * 5 + i));
    }, { closed: false, flip: true, thick: .003, matrix: m, skin, trait, back, color: (u, v) => u < .14 || u > .86 ? dye(border) : tint(color, back, .15, mix(.5, 1, ease(v, 0, .3))) });
  }
  s.ball(0, 0, .01, .0125 * mix(1, thin, .5), .0135 * mix(1, thin, .5), .009, { matrix: m, color, skin, trait, sides: 8, rows: 5 });
}

// Kimono collar. It stands off the neck on its own curve; `inset` nests a second layer inside the first.
export function collar(s, points, width, thick, { inset = 0, ...o }) {
  const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), false, "centripetal"), axis = new T.Vector3(), up = new T.Vector3();
  s.strap(t => {
    const p = path.getPoint(t), n = new T.Vector3(p.x, .02, p.z).normalize();
    path.getTangent(t, axis);
    up.crossVectors(axis, n).normalize();
    if (up.y < 0) up.negate();
    return { p: p.addScaledVector(up, inset).addScaledVector(n, -abs(inset) * .25), n };
  }, width, thick, { rings: 20, ...o });
}

// Trousers bloused over a tie below the knee. `fit` rows: distance below the hip, side, front and back radius of one leg.
export function bloomers(s, rig, { waist, color, shadow, fit, cuff, trim, trimAt = [.8, .85], pad = .014 }) {
  const a = rig.anatomy, body = trunk(a), base = a.trunk[1][0], hip = a.ankle + a.shin + a.thigh, fat = curve(fit);
  const paint = (open, k = 0) => tint(color, shadow, k, open);
  s.grid(36, 7, (u, v, p) => {
    const g = u * TAU, y = mix(waist, hip - .13, v);
    body(g, max(y, base), pad + .016 * v - .005 * crease(g * 7) * v, p);
    p.y = y - .03 * v * cos(g) ** 2;
  }, { color: (u, v) => paint(1 - .8 * crease(u * TAU * 7) * ease(v, .1, .5)), lining: "start", back: shadow,
    skin: (u, v, p) => { const w = .8 * ease(v, .3, 1), side = ease(p.x, -.09, .09); return ["hips", 1 - w, "leg1", w * side, "leg0", w * (1 - side)]; } });
  for (const k of [0, 1]) {
    const i = SIDES[k], at = chain([["hips", -1], ["leg" + k, .01, .1], ["shin" + k, a.thigh + .02, .11]]);
    const valley = (g, d, v) => max(crease(g * 6, 5) * ease(v, .02, .12) * (1 - ease(v, .3, .62)), crease(g * 6 + PI, 5) * ease(v, .4, .62) * (1 - ease(v, .78, .86)) * .8, crease(g * 12, 3) * ease(v, .84, .92) * (1 - ease(v, .92, .97)));
    s.grid(36, steps(17, ...(trim ? trimAt : [])), (u, v, p) => {
      const d = mix(-.05, cuff, v), g = u * TAU, [w, f, b] = fat(d), n = valley(g, d, v), inner = -i * sin(g) > 0;
      const r = (inner ? min(w, mix(a.hipW - .004, w, ease(d, .1, .3))) : w) - .014 * n;
      p.set(sin(g) * r, -d - .012 * bump(v, .84, .1) * sin(g * 3 + k), power(cos(g), .92) * ((cos(g) > 0 ? f : b) - .014 * n));
    }, { matrix: rig.bind["leg" + k], skin: (u, v, p) => at(-p.y),
      color: (u, v) => trim && v > trimAt[0] && v < trimAt[1] ? dye(trim) : paint(1 - .9 * valley(u * TAU, mix(-.05, cuff, v), v), .4 * ease(v, .9, 1)) });
  }
}

// Straight lamellae hung in overlapping rows, gold on the outer edge. `at(u, d, lift, p)` is the surface they ride on.
export function lames(s, { count, from, height, lift, step, at, color, rim, back, uv, divisions = 10, ...o }) {
  for (let n = 0; n < count; n++) {
    const last = n === count - 1;
    s.grid(steps(divisions, .035, .965), last ? steps(2, .8) : 2, (u, v, p) => at(u, from + (n + v * 1.14) * height, lift + n * step + (v - .3) * .012, p),
      { closed: false, thick: .008, trait: LACQUER, back, ...o,
        color: (u, v) => u < .035 || u > .965 || last && v > .8 ? dye(rim) : tint(color, color, 0, mix(.35, 1, ease(v, 0, .2))), uv: (u, v) => u < .035 || u > .965 || last && v > .8 ? [.998, .002] : uv(u, v) });
  }
}
