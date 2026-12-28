import * as T from "three";
import { PI, TAU, abs, chain, clamp, cos, curve, ease, max, min, mix, power, sin, steps } from "./sculpt.js";

// Figures are modelled in the T-pose of their design sheets: metres, ground at y 0, facing +Z, left hand at +X.
// Every surface owns a rectangle of the painted sheet; `charts` holds where the baker put it.
export const CLOTH = 0, SKIN = 1, HAIR = 2, METAL = 3, FACE = 4, SHEER = 5;
const SIZES = { position: 3, normal: 3, uv: 2, kind: 1, skinIndex: 4, skinWeight: 4 };
const _p = new T.Vector3(), _q = new T.Vector3(), _a = new T.Vector3(), _b = new T.Vector3(), _n = new T.Vector3();
export const vec = p => p.isVector3 ? p : new T.Vector3(...p);

export class Form {
  out = Object.fromEntries(Object.keys(SIZES).map(k => [k, []]));
  index = [];
  parts = [];
  constructor(rig, charts) { this.rig = rig; this.bones = rig.index; this.charts = charts; }

  // Parametric surface. `at(u, v, p)` writes a T-pose point. Closed surfaces wrap in u and find their own outside;
  // open sheets and `lining` get a second face `thick` inside the first. `paint` tells the baker how to colour it.
  grid(name, across, along, at, o) {
    const { closed = true, kind = CLOTH, thick = .004, paint = {}, inner = paint } = o, density = o.density ?? (paint.solid === undefined ? 1 : .35);
    const U = steps(across), V = steps(along), nu = U.length - 1, nv = V.length - 1, cols = nu + 1, count = cols * (nv + 1);
    const points = [], normals = Array.from({ length: count }, () => new T.Vector3()), faces = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = new T.Vector3(); at(U[i], V[j], p); points.push(p); }
    let volume = 0;
    const face = (a, b, c) => {
      const p = points[a];
      _n.crossVectors(_a.subVectors(points[b], p), _b.subVectors(points[c], p));
      if (_n.lengthSq() < 1e-18) return;
      faces.push(a, b, c);
      volume += _n.dot(_q.subVectors(p, points[0]));
      normals[a].add(_n); normals[b].add(_n); normals[c].add(_n);
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      if ((i + j) % 2) { face(a, b, d); face(a, d, c); } else { face(a, b, c); face(b, d, c); }
    }
    for (let j = 0; j <= nv; j++) {
      const row = j * cols;
      if (points[row].distanceToSquared(points[row + (nu >> 1)]) < 1e-12) {
        for (let i = 1; i <= nu; i++) normals[row].add(normals[row + i]);
        for (let i = 1; i <= nu; i++) normals[row + i].copy(normals[row]);
      } else if (closed) normals[row + nu].copy(normals[row].add(normals[row + nu]));
    }
    const flip = closed ? (volume < 0) !== !!o.flip : !!o.flip;
    for (const n of normals) { n.normalize(); if (flip) n.negate(); }
    // Texture space follows real length, so no part of a surface is starved of paint.
    const run = (n, m, at) => {
      const s = [0];
      for (let i = 1; i <= n; i++) {
        let d = 0;
        for (let j = 0; j <= m; j++) d += at(i, j).distanceTo(at(i - 1, j)) / (m + 1);
        s.push(s[i - 1] + max(d, 1e-5));
      }
      return s;
    };
    const su = run(nu, nv, (i, j) => points[j * cols + i]), sv = run(nv, nu, (j, i) => points[j * cols + i]);
    for (const side of closed && !o.lining ? [1] : [1, -1]) {
      const id = side > 0 ? name : name + "~", base = this.out.kind.length;
      const [cx, cy, cw, ch] = this.charts?.[id] ?? [0, 0, 1, 1];
      this.parts.push({ name: id, width: su[nu] * (side > 0 ? density : .35), height: sv[nv] * (side > 0 ? density : .35), paint: side > 0 ? paint : inner, first: this.index.length, from: base, cols });
      for (let k = 0; k < count; k++) {
        const i = k % cols, j = (k - i) / cols;
        _p.copy(points[k]);
        _n.copy(normals[k]);
        if (o.soften) o.soften(_n, points[k]);
        if (side < 0) { _p.addScaledVector(normals[k], -(typeof thick === "function" ? thick(U[i], V[j]) : thick)); _n.negate(); }
        this.vertex(_p, _n, cx + cw * su[i] / su[nu], cy + ch * sv[j] / sv[nv], kind.call ? kind(points[k]) : kind, o.skin(points[k], U[i], V[j]));
      }
      const turned = flip !== side < 0;
      for (let f = 0; f < faces.length; f += 3) this.index.push(base + faces[f], base + faces[f + (turned ? 2 : 1)], base + faces[f + (turned ? 1 : 2)]);
      this.parts.at(-1).count = this.index.length - this.parts.at(-1).first;
    }
  }

  vertex(p, n, u, v, kind, list) {
    const o = this.out;
    if (this.place) { p.applyMatrix4(this.place); n.transformDirection(this.place); }
    o.position.push(p.x, p.y, p.z); o.normal.push(n.x, n.y, n.z); o.uv.push(u, v); o.kind.push(kind);
    if (typeof list === "string") list = [list, 1];
    let total = 0;
    for (let k = 1; k < 8 && k < list.length; k += 2) total += list[k];
    for (let k = 0; k < 4; k++) {
      const on = k * 2 < list.length;
      if (on && this.bones[list[k * 2]] === undefined) throw new Error("no bone " + list[k * 2]);
      o.skinIndex.push(on ? this.bones[list[k * 2]] : 0);
      o.skinWeight.push(on ? list[k * 2 + 1] / total : 0);
    }
  }

  // Upright loft. Rows: [y, centre x, half width, front z, back z, squareness, z of the widest point]. The seam runs down the back.
  // `shape(angle, row, p)` may move a point; angle 0 faces forward, PI / 2 toward +X.
  ring(name, rows, o) {
    const at = curve(rows.map(([y, cx, w, f, b, n = 2, m = (f + b) / 2]) => [y, cx, w, f, b, n, m]));
    const y0 = rows[0][0], y1 = rows.at(-1)[0];
    const caps = [o.cap !== false && o.cap !== "top", o.cap !== false && o.cap !== "bottom"];
    const V = steps(o.rings ?? rows.length * 2 - 2), list = [...caps[0] ? [-1] : [], ...V, ...caps[1] ? [2] : []];
    this.grid(name, o.sides ?? 24, list.length - 1, (u, v, p) => {
      const t = list[Math.round(v * (list.length - 1))], y = mix(y0, y1, clamp(t)), [cx, w, f, b, n, m] = at(y), g = (u * 2 - 1) * PI, s = sin(g), c = cos(g);
      if (t < 0 || t > 1) return p.set(cx, y, m);
      const r = p.set(cx + power(s, 2 / n) * w, y, m + power(c, 2 / n) * (c > 0 ? f - m : m - b));
      o.shape?.(g, r, u, t);
      return r;
    }, o);
  }

  // Loft along an arm in the T-pose. Rows: [distance from the middle, top y, bottom y, front z, back z, squareness], side i.
  // Angle 0 is the top, PI / 2 the front; the seam runs underneath.
  limb(name, i, rows, o) {
    const at = curve(rows.map(r => [...r, ...r.length < 6 ? [2] : []]));
    const x0 = rows[0][0], x1 = rows.at(-1)[0], V = steps(o.rings ?? rows.length * 2 - 2), end = o.cap ? [2] : [], list = [...V, ...end];
    this.grid(name, o.sides ?? 20, list.length - 1, (u, v, p) => {
      const t = list[Math.round(v * (list.length - 1))], x = mix(x0, x1, clamp(t)), [top, low, f, b, n] = at(x), g = (u * 2 - 1) * PI;
      const cy = (top + low) / 2, cz = (f + b) / 2;
      if (t > 1) return p.set(i * x, cy, cz);
      p.set(i * x, cy + power(cos(g), 2 / n) * (top - low) / 2, cz + power(sin(g), 2 / n) * (f - b) / 2);
      o.shape?.(g, p, u, t);
      return p;
    }, o);
  }

  // Swept body with an elliptical section [across `up`, across the other way].
  tube(name, points, radius, o) {
    const path = new T.CatmullRomCurve3(points.map(vec), !!o.loop, "centripetal"), sides = o.sides ?? 8, rings = o.rings ?? points.length * 3;
    const frames = [], axis = new T.Vector3(), up = vec(o.up ?? [0, 0, 1]);
    for (let j = 0; j <= rings; j++) {
      const t = j / rings, p = path.getPoint(t);
      path.getTangent(t, axis);
      const ref = frames.length && !o.fixed ? frames[j - 1].n : up, n = ref.clone().addScaledVector(axis, -ref.dot(axis)).normalize();
      const r = typeof radius === "function" ? radius(t) : radius;
      frames.push({ p, n, b: new T.Vector3().crossVectors(axis, n), r: Array.isArray(r) ? r : [r, r] });
    }
    if (o.loop) frames[rings] = frames[0];
    const cap = o.loop || o.open ? 0 : 1, rows = rings + cap * 2;
    this.grid(name, sides, rows, (u, v, p) => {
      const j = Math.round(v * rows) - cap, f = frames[clamp(j, 0, rings)], a = u * TAU - PI;
      p.copy(f.p);
      return j < 0 || j > rings ? p : p.addScaledVector(f.n, cos(a) * f.r[0]).addScaledVector(f.b, sin(a) * f.r[1]);
    }, o);
  }

  // One pointed, cupped lock of hair: `width` across, `thick` through (along `up`).
  lock(name, points, width, thick, o) {
    const root = o.root ?? .5, belly = o.belly ?? .3;
    this.tube(name, points, t => {
      const w = t < belly ? mix(root, 1, ease(t, 0, belly)) : max(.02, 1 - ((t - belly) / (1 - belly)) ** (o.sharp ?? 1.4));
      return [thick * (.25 + .75 * w) * min(1, .08 + w * 3), width * w];
    }, { sides: 7, rings: (points.length - 1) * 3, kind: HAIR, ...o });
  }

  ball(name, [x, y, z], [rx, ry, rz], o) {
    this.grid(name, o.sides ?? 12, o.rows ?? 8, (u, v, p) => {
      const a = u * TAU - PI, b = (v - .5) * PI;
      p.set(x + sin(a) * cos(b) * rx, y + sin(b) * ry, z + cos(a) * cos(b) * rz);
      return o.turn ? p.sub(_q.set(x, y, z)).applyEuler(o.turn).add(_q.set(x, y, z)) : p;
    }, o);
  }

  // Flat strip hanging or standing: rows [y, left x, right x, z] with a rounded edge.
  slab(name, rows, thick, o) {
    this.ring(name, rows.map(([y, l, r, z, zz = z]) => [y, (l + r) / 2, (r - l) / 2, z, zz, o.square ?? 6]), { sides: 16, ...o, shape: (g, p, u, t) => {
      const back = cos(g) < 0 ? -1 : 1;
      p.z += back * thick / 2 * min(1, abs(cos(g)) * 3);
      o.bend?.(p, t);
    } });
  }

  geometry() {
    const g = new T.BufferGeometry(), o = this.out;
    for (const [name, size] of Object.entries(SIZES)) g.setAttribute(name, new T.BufferAttribute(new (name === "skinIndex" ? Uint8Array : Float32Array)(o[name]), size));
    return g.setIndex(new T.BufferAttribute(new (o.kind.length > 65535 ? Uint32Array : Uint16Array)(this.index), 1));
  }
}

// Weights read straight from T-pose positions. Side 0 is the right arm at -X.
export function skins(rig) {
  const a = rig.anatomy, [sx, sy] = a.shoulder;
  const column = chain([["hips", 0], ["spine", a.spine - a.pelvis, .05], ["chest", a.chest - a.pelvis, .055], ["neck", a.neck - a.pelvis, .022], ["head", a.skull - a.pelvis, .02]]);
  const arms = [0, 1].map(k => chain([["clav" + k, -1], ["cap" + k, sx, .035], ["arm" + k, sx + .05 * a.build.arm, .035], ["elbow" + k, sx + a.upper, .045], ["roll" + k, sx + a.upper + a.fore * .56, .06], ["wrist" + k, sx + a.upper + a.fore, .016]]));
  const legs = [0, 1].map(k => chain([["hips", -1], ["leg" + k, 0, .07], ["shin" + k, a.thigh, .05], ["foot" + k, a.thigh + a.shin, .022]]));
  const hip = a.ankle + a.shin + a.thigh;
  const arm = p => arms[p.x > 0 ? 1 : 0](abs(p.x));
  return {
    arm,
    leg: p => legs[p.x > 0 ? 1 : 0](hip - p.y),
    column: p => column(p.y - a.pelvis),
    // The collar bone and the shoulder cap carry the outer chest, so a lowered arm folds instead of collapsing.
    trunk: p => {
      const list = column(p.y - a.pelvis), k = ease(abs(p.x), sx * .35, sx * 1.02) * ease(p.y, sy - .16 * a.build.arm, sy - .03) * ease(a.neck + .03 - p.y, 0, .04);
      if (k < .01) return list;
      const side = p.x > 0 ? 1 : 0, lift = .6 * ease(abs(p.x), sx * .75, sx * 1.15);
      return ["clav" + side, k * (1 - lift), "cap" + side, k * lift, ...list.slice(0, 4).map((w, i) => i % 2 ? w * (1 - k) : w)];
    },
  };
}
export const bone = name => () => name;
export { PI, TAU, abs, chain, clamp, cos, curve, ease, max, min, mix, power, sin, steps };
