import * as T from "three";
import {
  CLOTH, LACQUER, SIDES, SILK, SKIN, TAU, PI, abs, bump, clamp, cos, crease, curve, dye, ease, max, mix, move, sin, tint,
} from "../sculpt.js";
import { armTube, band, ear, face, faceUV, fist, foot, head, legTube, on, scalp, thong, trunk, trunkSkin } from "../body.js";
import { bloomers, collar, katana, ribbon } from "../costume.js";
import { px } from "../atlas.js";
import { eye, line, mirrored } from "../facepaint.js";

const FLESH = 0xf8d3b8, NIGHT = 0x1d2b52, TEAL = 0x1c8f8c, DEEP = 0x17545c, WHITE = 0xf4f4f2, INK = 0x1b1d2a, GOLDEN = 0xdcab4e, CORD = 0xc49a55, PLUME = 0x222838, GLINT = 0x25b0a8;

// Flat lens-shaped feather: four sides, pointed at the end, darker toward the quill.
const VANE = curve([[0, .4], [.2, .9], [.68, 1], [.9, .72], [1, .04]]), COVERT = curve([[0, .5], [.25, 1], [.55, .92], [.8, .5], [1, .03]]);
function plume(s, points, up, width, { color = PLUME, tip = GLINT, from = .45, skin, thick = .006, shape = VANE }) {
  s.tube(points, t => [thick * (1 - .5 * t), width * shape(t)[0]],
    { sides: 4, rings: 6, up, trait: [.15, 0, 0, 0], skin, ink: .8, color: (u, t) => tint(color, tip, ease(t, from, 1), mix(.35, 1, ease(t, 0, .4))) });
}
function feather(s, base, dir, face, length, width, { bend = .06, ...o }) {
  const b = new T.Vector3(...base), d = new T.Vector3(...dir).normalize(), n = new T.Vector3(...face).normalize();
  plume(s, [0, .33, .66, 1].map(t => b.clone().addScaledVector(d, length * t).addScaledVector(n, -bend * length * t * t)), face, width, o);
}

export const parts = [
  // Head: keen bare eyes over a lacquered crow beak.
  (s, rig) => {
    const a = rig.anatomy, H = a.head, chin = a.stature - H, shape = head(a, { nose: .9, jaw: .012, brow: .012 });
    face(s, rig, shape, FLESH, { uv: (u, v, p) => p.y > chin + H * .4 ? faceUV(a)(u, v, p) : [.998, .002] });
    for (const k of [0, 1]) ear(s, rig, shape, k, FLESH);
    const body = trunk(a), skin = trunkSkin(a);
    s.grid(18, 6, (u, v, p) => body(u * TAU, mix(a.neck - .05, a.skull + .012, v), .001, p), { color: (u, v) => tint(FLESH, FLESH, 0, mix(1, .25, ease(v, .35, .9))), trait: SKIN, skin });
    const reach = curve([[-.05, .3], [.03, .95], [.12, 1.32], [.27, 1.42], [.33, 1.1], [.37, .66], [.425, .18]]), push = curve([[-.05, .03], [.06, .1], [.16, .26], [.26, .43], [.34, .34], [.4, .17], [.44, .09]]);
    s.grid(28, 18, (u, v, p) => {
      const h = mix(-.045, .425, v), g = (u * 2 - 1) * reach(h)[0], ridge = bump(g, 0, .3) * .55 + bump(g, 0, .12) * .45, z = H * push(h)[0] * ridge;
      shape(g, clamp(h, .02, 1), .009, p);
      p.y = chin + h * H - .34 * z * ease(z, .02, .1);
      p.z += z;
    }, { closed: false, flip: false, thick: .008, color: (u, v) => tint(INK, 0x30364c, bump(u, .5, .06)), back: 0x0d0e16, trait: LACQUER, skin: "head", uv: faceUV(a) });
    scalp(s, rig, shape, g => mix(.82, .2, ease(abs(g), .75, 1.75)), NIGHT, { lift: .016 });
    // Swept hair, night blue at the root and teal at the ends.
    const lock = (g, h, dx, dy, dz, w, out = .03) => {
      const b = shape(g, h, .001), k = Math.sign(g) || 1;
      s.lock([b, [b.x + dx * .5 + k * out * .25, b.y + dy * .5 + out * .5, b.z + dz * .5], [b.x + dx * 1.1, b.y + dy * 1.1 + out * .3, b.z + dz * 1.2], [b.x + dx * 1.75, b.y + dy * 1.75, b.z + dz * 1.8]],
        w * 1.4, .013, { up: [sin(g), .7, cos(g)], color: NIGHT, tip: h < .5 ? GLINT : 0x2f5f94, skin: "head", shade: .45, root: .6, belly: .3, sharp: 1 });
    };
    for (const i of SIDES) {
      for (const [g, h, dx, dy, dz, w] of [[.12, .84, .012, .045, -.05, .021], [.4, .83, .035, .03, -.05, .023], [.7, .77, .05, .0, -.055, .024], [.95, .69, .052, -.035, -.045, .023], [1.18, .6, .04, -.07, -.03, .021], [1.35, .5, .02, -.085, -.01, .017],
        [.35, .94, .03, .035, -.08, .024], [.95, .87, .055, .012, -.075, .025], [1.5, .76, .055, -.02, -.07, .026], [1.75, .6, .05, -.055, -.055, .026], [2.0, .45, .038, -.085, -.04, .026],
        [2.3, .32, .026, -.1, -.03, .025], [2.75, .28, .012, -.11, -.028, .026], [2.2, .72, .035, -.03, -.07, .027], [2.75, .6, .016, -.05, -.07, .028], [2.7, .85, .016, .0, -.08, .027]]) lock(i * g, h, i * dx, dy, dz, w);
    }
    // Loose fringe over the brow.
    for (const [g, h, dx, dy, dz, w] of [[-.5, .86, -.012, -.05, .012, .015], [-.22, .88, -.012, -.056, .02, .016], [.1, .88, .014, -.05, .021, .016], [.34, .87, .02, -.06, .014, .016], [.62, .84, .018, -.055, .004, .015]]) lock(g, h, dx, dy, dz, w, .012);
    lock(PI, .45, 0, -.09, -.05, .028); lock(PI, .74, 0, -.03, -.08, .028); lock(.02, .92, .02, .055, -.03, .02, .05);
    // Small black cap tied with a gold cord.
    const top = shape(0, .93, .012), m = move(0, top.y + .012, top.z + .004, .5);
    s.lathe([[0, -.012], [.034, -.012], [.034, -.0119], [.04, .016], [.04, .0161], [.014, .038], [.014, .0381], [0, .038]], { matrix: m, sides: 6, color: (u, v) => tint(0x20222e, 0x4b5064, v), trait: SILK, skin: "head" });
    for (const i of SIDES) {
      s.strap(t => on((g, y) => shape(g, (y - chin) / H), i * mix(.2, 3.05, t), chin + H * (mix(.9, .5, ease(t, 0, 1))), .026), .0052, .0042, { color: CORD, trait: SILK, skin: "head", rings: 14, ink: .7 });
      const q = shape(PI, .5, .03);
      s.tube([[0, q.y, q.z], [i * .02, q.y + .014, q.z - .012], [i * .034, q.y + .002, q.z - .012], [i * .018, q.y - .008, q.z - .01], [0, q.y, q.z]], .0036, { color: CORD, trait: SILK, skin: "head", sides: 5, rings: 10 });
      s.tube([[0, q.y, q.z - .004], [i * .012, q.y - .03, q.z - .014], [i * .016, q.y - .066, q.z - .01]], .0036, { color: CORD, trait: SILK, skin: "head", sides: 5, rings: 6 });
    }
  },
  // Sleeveless white robe, teal under-collar, sash with a hanging front.
  (s, rig) => {
    const a = rig.anatomy, body = trunk(a, true), skin = trunkSkin(a), top = 1.534;
    const open = (g, y) => y > 1.4 && abs(g) < curve([[1.4, 0], [1.45, .26], [1.5, .46], [1.545, .7]])(y)[0];
    const valley = (g, y) => max(crease(g * 7 + sin(y * 24) * .6) * ease(1.3 - y, 0, .08), crease((abs(g) - 1.05) * 6 + (y - 1.33) * 24, 10) * bump(abs(g), 1.15, .45) * bump(y, 1.36, .055));
    s.grid(52, 22, (u, v, p) => {
      const g = (u - .5) * TAU, y = mix(1.115, top, v);
      body(g, y, .013 + .016 * bump(y, 1.235, .04) - .006 * valley(g, y), p);
      if (open(g, y)) p.z *= .9;
    }, { color: (u, v) => { const g = (u - .5) * TAU, y = mix(1.115, top, v); return open(g, y) ? tint(FLESH, FLESH, 0, .8) : tint(WHITE, WHITE, 0, 1 - .9 * valley(g, y)); }, skin, trait: (u, v) => open((u - .5) * TAU, mix(1.115, top, v)) ? SKIN : CLOTH });
    for (const i of [-1, 1]) {
      const out = i > 0 ? .006 : 0;
      const path = [[i * -.045, 1.547, -.083], [0, 1.546, -.09], [i * .058, 1.548, -.066], [i * .088, 1.524, -.004], [i * .08, 1.49, .058], [i * .046, 1.432, .11 + out], [i * -.006, 1.345, .13 + out], [i * -.062, 1.245, .112 + out], [i * -.085, 1.17, .08]];
      collar(s, path, .014, .004, { inset: .018, color: TEAL, trait: SILK, skin });
      collar(s, path, .0205, .0055, { color: WHITE, skin });
    }
    s.grid(44, 12, (u, v, p) => {
      const g = u * TAU, y = 1.098 + v * .1;
      body(g, y, (v === 0 || v === 1 ? .006 : .024) + .0035 * sin(v * PI * 5 + g), p);
    }, { color: (u, v) => tint(TEAL, DEEP, .5 + .5 * cos(v * TAU * 2.5 + u * TAU)), skin });
    // Knot and two short falls in front.
    const z = body(0, 1.14, .03).z;
    s.ball(0, 1.148, z + .008, .03, .026, .018, { color: TEAL, skin: "hips", sides: 10, rows: 6 });
    for (const i of SIDES) {
      s.grid(6, 12, (u, v, p) => { const g = v * TAU, x = (1 - cos(g)) / 2, y = u * 2 - 1; p.set(i * (.012 + .07 * x), 1.148 + y * mix(.012, .024, x) + .008 * x - .016 * x * x, z + .014 + .013 * sin(g)); }, { closed: false, flip: i > 0, thick: .004, color: (u, v) => tint(TEAL, DEEP, .4, mix(.5, 1, ease(sin(v * PI), .1, .6))), back: DEEP, skin: "hips" });
      s.grid(6, 9, (u, v, p) => { const y = 1.14 - v * mix(.2, .25, i * .5 + .5); p.set(i * (.02 + .022 * v) + (u - .5) * mix(.036, .062, v), y - .016 * (u - .5) * i * ease(v, .7, 1) * 2, z + .014 + .03 * v + .006 * sin(u * 8 + v * 4)); }, { closed: false, flip: true, thick: .004, color: (u, v) => tint(TEAL, DEEP, .3 * crease(u * 12), mix(.5, 1, ease(v, 0, .25))), back: DEEP, skin: (u, v) => ["hips", 1 - .35 * v, "leg" + (i > 0 ? 1 : 0), .35 * v] });
    }
    for (const k of [0, 1]) ribbon(s, rig, k, { width: t => mix(.016, .04, ease(t, 0, .5)), color: TEAL, back: DEEP, edge: GOLDEN, fork: .045, ruffle: .013, gather: .5 });
    // Cord harness with four white pompoms and tassels.
    const over = (g, y) => body(g, y, .024), cordColor = (u, t) => tint(CORD, 0x80602c, .5 + .5 * sin(t * 80 + u * TAU));
    s.tube([-.44, -.3, -.15, 0, .15, .3, .44].map(g => on(over, g, 1.262 - .03 * cos(g * 3.5), .014).p), .0062, { color: cordColor, trait: SILK, skin, sides: 6, rings: 14 });
    // Both sides meet in a knot between the wings.
    s.ball(...on(over, PI, 1.402, .008).p.toArray(), .017, .017, .013, { color: CORD, trait: SILK, skin, sides: 8, rows: 6 });
    for (const i of SIDES) {
      s.tube([[PI, 1.405], [2.75, 1.47], [2.1, 1.515], [1.2, 1.505], [.66, 1.44], [.52, 1.36], [.44, 1.262]].map(([g, y]) => on(over, i * g, y, .006).p), .0055, { color: cordColor, trait: SILK, skin, sides: 6, rings: 22 });
      for (const [g, y] of [[.6, 1.42], [.46, 1.272]]) {
        const { p, n } = on(over, i * g, y, .02);
        s.grid(16, 11, (u, v, q) => { const f = u * TAU, h = (v - .5) * PI, r = .031 * (1 + .09 * sin(f * 5 + v * 9) * cos(h) + .06 * sin(v * 22 + f * 3)); q.set(p.x + sin(f) * cos(h) * r, p.y + sin(h) * r, p.z + cos(f) * cos(h) * r); },
          { color: (u, v) => tint(0xffffff, 0xe6e2da, .4, .72 + .28 * sin(u * TAU * 5 + v * 9)), skin });
      }
      const { p } = on(over, i * .46, 1.225, .016), m = move(p.x, p.y, p.z);
      s.lathe([[0, .02], [.008, .016], [.0095, .004], [.0065, 0], [.0115, -.012], [.0145, -.05], [0, -.05]], { matrix: m, color: (u, v) => tint(GOLDEN, 0x9a7230, Math.round(u * 12) % 2 ? .5 : 0), trait: SILK, skin });
    }
  },
  // Black sleeves, teal-edged bracers, fingerless gloves on both sword hands.
  (s, rig) => {
    const a = rig.anatomy, L = a.upper;
    for (const k of [0, 1]) {
      const i = SIDES[k];
      armTube(s, rig, k, -.032, L + a.fore * .95, (v, g) => .009 + .006 * bump(v, .45, .12) - .003 * crease(v * 40 + g) , { cap: true, color: (u, v) => tint(INK, 0x2b2f42, .3, 1 - .7 * crease(v * 40 + u * TAU)), rings: 22, sides: 14 });
      // The padded cuff fills the mouth of the bracer.
      band(s, rig, k, "arm", L + .026, .018, .044, { color: WHITE, trait: CLOTH, thick: .008, sides: 18 });
      armTube(s, rig, k, L + .034, L + a.fore * .88, (v, g) => .016 + .006 * (cos(g - i * .8) > .1 ? 1 : 0) + .012 * (1 - v) ** 4, { color: 0x23283a, trait: LACQUER, rings: 7, sides: 18, lining: "start", back: INK });
      band(s, rig, k, "arm", L + .036, .027, .009, { color: 0x39b3c6, trait: LACQUER, sides: 18 });
      band(s, rig, k, "arm", L + a.fore * .87, .019, .009, { color: 0x39b3c6, trait: LACQUER, sides: 18 });
      for (const d of [.42, .6]) band(s, rig, k, "arm", L + a.fore * d, g => .015 + .006 * (cos(g - i * .8) > .1 ? 1 : 0), .007, { color: 0x39b3c6, trait: LACQUER, sides: 18, ink: .5 });
      fist(s, rig, k, { skin: FLESH, palm: INK, finger: FLESH });
      katana(s, rig, k, { length: .6, width: .03, bend: .045, grip: .19, edge: 0xf2fffb, body: 0x8ce6d4, spine: 0x1f7f88, wrap: 0x20242f, cord: 0xc08a3e, glow: .5, guard: .03 });
      // Layered shoulder feathers.
      const m = rig.bind["arm" + k];
      for (const [row, count, d0, len, w] of [[0, 7, .06, .15, .023], [1, 7, .02, .145, .024], [2, 6, -.02, .13, .024]]) for (let n = 0; n < count; n++) {
        const t = (n + .5 * (row % 2) + .25) / count, g = i * PI / 2 + (t - .5) * 3.1, r = .056 + .004 * row;
        const p = new T.Vector3(sin(g) * r, -d0, cos(g) * r).applyMatrix4(m), dir = new T.Vector3(sin(g) * .62, -1, cos(g) * .5).transformDirection(m), up = new T.Vector3(sin(g), .5, cos(g)).transformDirection(m);
        feather(s, p.toArray(), dir.toArray(), up.toArray(), len * (.88 + .16 * sin(n * 2.3 + row)), w, { skin: ["clav" + k, .35, "arm" + k, .65], from: .15, thick: .009, bend: .12, tip: row ? 0x1f9a97 : GLINT });
      }
      s.ball(0, .004, 0, .064, .05, .07, { matrix: m, color: PLUME, skin: ["clav" + k, .4, "arm" + k, .6], sides: 12, rows: 7 });
    }
  },
  // Wings: one curved surface per wing. Every feather lies in it like a shingle, so no angle turns the rows into slats.
  ...[0, 1].map(k => (s, rig) => {
    const i = SIDES[k], [root, fore, tip] = ["wing", "wingFore", "wingTip"].map(n => new T.Vector3().setFromMatrixPosition(rig.bind[n + k]));
    const end = tip.clone().add(new T.Vector3(i * .13, -.05, -.01)), path = new T.CatmullRomCurve3([root, root.clone().lerp(fore, .5).add(new T.Vector3(0, .015, 0)), fore, tip, end], false, "centripetal");
    const names = ["wing" + k, "wingFore" + k, "wingTip" + k];
    const skin = t => { const x = t * 4 - 2, q = ease(x, -.25, .25), r = ease(x, .75, 1.25); return r > 0 ? [names[1], 1 - r, names[2], r] : [names[0], 1 - q, names[1], q]; };
    const lead = q => mix(.05, 1, q), span = curve([[0, .34], [.35, .46], [.7, .62], [.9, .65], [1, .56]]);
    // Point `r` metres down the feather that grows at `q` along the arm. The back of the wing is convex.
    const sheet = (q, r, p = new T.Vector3()) => {
      const ang = mix(.02, .95, q ** 2.1), z = mix(-.42, .06, q), x = clamp(r / span(q)[0]);
      return p.set(i * sin(ang), -cos(ang), z).normalize().multiplyScalar(r).add(path.getPoint(lead(q))).setZ(p.z - .15 * x * (1 - x) * mix(1, .75, q));
    };
    const front = (q, r) => { const e = .01, o = sheet(clamp(q - e), r), n = sheet(clamp(q + e), r).sub(o).cross(sheet(q, r + e).sub(sheet(q, r - e))).normalize(); return n.z < 0 ? n.negate() : n; };
    s.tube([0, .25, .5, .75, 1].map(t => path.getPoint(t)), t => [mix(.034, .013, t), mix(.03, .014, t)], { color: (u, t) => tint(PLUME, 0x35506a, .5 * bump(t, .5, .3)), trait: [.15, 0, 0, 0], sides: 10, rings: 16, up: [0, 0, 1], skin: (u, t) => skin(t) });
    // Small scales wrap the leading edge, so the arm of the wing never shows as a bare rod.
    for (let n = 0; n < 22; n++) {
      const t = mix(.06, .94, n / 21), c = path.getPoint(t), along = path.getTangent(t), g = [-.9, 0, .9][n % 3], out = new T.Vector3(-along.y * cos(g), along.x * cos(g), sin(g)).multiplyScalar(i).setZ(sin(g)).normalize();
      const r = mix(.03, .013, t), at = (d, h) => c.clone().addScaledVector(along, d).addScaledVector(out, r + h);
      plume(s, [at(-.012, -.012), at(.02, .006), at(.05, .006), at(.08, -.001)], out, .03, { skin: skin(t), from: .3, tip: 0x3d5c78, shape: COVERT });
    }
    // The membrane closes the wing down to where the long feathers part.
    s.grid(12, 14, (u, v, p) => {
      const g = u * TAU, r = span(v)[0] * .66 * (1 - cos(g)) / 2;
      sheet(v, r, p).addScaledVector(front(v, max(r, .01)), .01 * sin(g) * (v === 0 || v === 1 ? .2 : 1));
    }, { color: (u, v) => tint(PLUME, 0x10202b, .5), trait: [.1, 0, 0, 0], ink: 0, skin: (u, v) => skin(lead(v)) });
    // `side` 1 lies on the front, -1 on the back; the quill starts inside the arm.
    const row = (count, side, lift, length, width, from, o = {}) => { for (let n = 0; n < count; n++) {
      const q = (n + (o.shift ?? 0)) / (count - 1 + (o.shift ?? 0) * 2), up = front(q, .12).multiplyScalar(side || 1), long = length(q);
      plume(s, [0, .33, .66, 1].map(t => sheet(q, long * t).addScaledVector(up, lift * ease(t, 0, .3) + .004 * sin(n * 2.4))), up, width, { skin: skin(lead(q)), from, ...o });
    } };
    row(14, 0, 0, q => span(q)[0], .058, .62);
    for (const side of SIDES) {
      row(12, side, .013, q => mix(.25, .37, ease(q, 0, .8)), .05, .72, { shift: .3 });
      row(14, side, .021, q => mix(.17, .23, q), .037, .3, { tip: 0x35506a, shape: COVERT });
      row(15, side, .028, q => mix(.1, .14, q), .031, .3, { tip: 0x3d5c78, shape: COVERT, shift: .3 });
    }
  }),
  (s, rig) => bloomers(s, rig, { waist: 1.115, color: DEEP, shadow: 0x0f3440, cuff: rig.anatomy.thigh + .07, trim: GOLDEN, trimAt: [.78, .815], pad: .012,
    fit: [[-.05, .066, .092, .108], [.06, .088, .106, .12], [.24, .124, .13, .13], [.36, .142, .138, .134], [.44, .126, .126, .122], [.49, .074, .08, .08], [.51, .06, .064, .068]] }),
  // Wrapped shins, split-toe socks and one-tooth geta.
  (s, rig) => {
    const a = rig.anatomy;
    for (const k of [0, 1]) {
      const i = SIDES[k], m = rig.bind["foot" + k], skin = "foot" + k, y = -a.ankle;
      legTube(s, rig, k, a.thigh + .03, a.thigh + a.shin * 1.03, v => .007 - .002 * v, { rings: 9, sides: 16, color: 0x262a38, uv: (u, v) => px(4 + u * 500, 704 + v * 300) });
      for (const d of [.2, .88]) band(s, rig, k, "leg", a.thigh + a.shin * d, .008, .024, { color: WHITE, trait: CLOTH, sides: 16 });
      foot(s, rig, k, { color: 0x262a38, lift: .092, bulk: 1.04 });
      s.tube([[i * -.012, y + .128, .1], [i * -.013, y + .122, .142], [i * -.013, y + .1, .176]], .0022, { matrix: m, skin, color: 0x07080c, sides: 5, rings: 5, ink: 0 });
      s.box(.094, .02, .272, { matrix: m.clone().multiply(move(i * -.004, y + .082, .06)), skin, color: (axis, side) => dye(axis === 1 && side > 0 ? 0xc99a62 : 0x9a6d3c) });
      s.box(.082, .074, .034, { matrix: m.clone().multiply(move(i * -.004, y + .037, .062)), skin, color: 0x7d5630 });
      thong(s, rig, k, { lift: .092, bulk: 1.04, r: .0058, color: WHITE });
    }
  },
];

export function paint(c) {
  eye(c, { x: 92, y: -278, w: 47, h: 25, tilt: .13, iris: ["#0b4a5c", "#1fa9b5", "#7ff0ea", "#d8fffb"], ring: "#0c2536", lash: "#141826", lashWidth: 13, size: .8, glow: "#e8fffd99",
    brow: { color: "#18213c", points: [34, -312, 70, -338, 118, -368, 172, -366, 130, -350, 80, -318, 42, -298, 36, -300, 33, -306, 34, -312] } });
  line(c, "#d98c80", 3, [-4, 0, -4, 0, -4, 0, -4, 0]);
  // Gilt lines on the beak mask.
  mirrored(c, () => {
    line(c, "#d9a544", 6, [22, -216, 60, -222, 84, -196, 150, -214]);
    line(c, "#d9a544", 5, [26, -96, 56, -132, 96, -96, 132, -134]);
    line(c, "#d9a544", 4, [150, -214, 164, -196, 158, -164, 132, -134]);
  });
  // Crossed ties on the shins.
  c.save(); c.beginPath(); c.rect(2, 706, 504, 296); c.clip();
  for (const front of [0, 1]) for (let n = 0; n < 4; n++) for (const e of [-1, 1]) {
    const x = front ? 254 : e < 0 ? 4 : 504, y = 748 + n * 64;
    c.strokeStyle = "#8e93a8"; c.lineWidth = 15; c.beginPath(); c.moveTo(x - 126 * e, y - 30); c.lineTo(x + 126 * e, y + 38); c.stroke();
    c.strokeStyle = "#f2f2f4"; c.lineWidth = 10; c.stroke();
  }
  c.restore();
}
