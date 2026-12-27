import * as T from "three";

export const { sin, cos, abs, min, max, sqrt, hypot, PI, sign } = Math;
export const TAU = PI * 2;
export const SIDES = [-1, 1];
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, k) => a + (b - a) * k;
export const ease = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
// Narrow valley repeated every 2 PI: cloth creases, hair partings.
export const crease = (x, n = 8) => max(0, cos(x)) ** n;
export const power = (x, n) => sign(x) * abs(x) ** n;

// Surface response: gloss, metal, glow, kind (0 cloth, 1 skin, 2 hair).
export const CLOTH = [0, 0, 0, 0], SILK = [.35, 0, 0, 0], SKIN = [.12, 0, 0, 1], HAIR = [.6, 0, 0, 2], LOCK = [.1, 0, 0, 2];
export const LACQUER = [.9, .12, 0, 0], IRON = [.6, .75, 0, 0], GOLD = [.8, 1, 0, 0], LIGHT = [.5, 0, .75, 0];

const linear = new Map(), _color = new T.Color();
export function dye(hex) {
  let c = linear.get(hex);
  if (!c) {
    _color.setHex(hex);
    linear.set(hex, c = [_color.r, _color.g, _color.b, 1]);
  }
  return c;
}
// Mix two dyes and optionally darken toward a crease (occlusion 0..1).
export function tint(a, b, k, open = 1) {
  const p = Array.isArray(a) ? a : dye(a), q = Array.isArray(b) ? b : dye(b);
  return [mix(p[0], q[0], k), mix(p[1], q[1], k), mix(p[2], q[2], k), open];
}

// Smooth interpolation of rows [x, ...values] with ascending x and no overshoot.
export function curve(rows) {
  const last = rows.length - 1, slope = (i, k) => (rows[i + 1][k] - rows[i][k]) / (rows[i + 1][0] - rows[i][0]);
  const tangent = (i, k) => {
    if (!i || i === last) return slope(i ? last - 1 : 0, k);
    const a = slope(i - 1, k), b = slope(i, k);
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  };
  return x => {
    let i = 0;
    while (i < last - 1 && x > rows[i + 1][0]) i++;
    const h = rows[i + 1][0] - rows[i][0], t = clamp((x - rows[i][0]) / h), out = [];
    for (let k = 1; k < rows[0].length; k++) {
      out.push(rows[i][k] * (1 + 2 * t) * (1 - t) ** 2 + rows[i + 1][k] * t * t * (3 - 2 * t)
        + h * tangent(i, k) * t * (1 - t) ** 2 - h * tangent(i + 1, k) * t * t * (1 - t));
    }
    return out;
  };
}

const _p = new T.Vector3(), _q = new T.Vector3(), _a = new T.Vector3(), _b = new T.Vector3(), _n = new T.Vector3();
const vec = p => p.isVector3 ? p : new T.Vector3(...p);

// Attributes go straight into typed arrays: a whole figure is built while the title screen is already moving.
const SIZES = { position: 3, normal: 3, hull: 4, color: 4, uv: 2, trait: 4, skinIndex: 4, skinWeight: 4 };
const room = (n, old) => Object.fromEntries(Object.entries(SIZES).map(([name, size]) => {
  const list = new (name === "skinIndex" ? Uint16Array : Float32Array)(n * size);
  if (old) list.set(old[name]);
  return [name, list];
}));

export class Sculpt {
  count = 0;
  limit = 36000;
  data = room(this.limit);
  index = [];
  constructor(bones) { this.bones = bones; }

  weights(skin, u, v, p) {
    const list = typeof skin === "function" ? skin(u, v, p) : skin;
    if (typeof list === "string") return [this.bones[list], 1];
    return list;
  }

  vertex(p, n, hull, ink, color, uv, trait, list) {
    if (this.count === this.limit) this.data = room(this.limit *= 2, this.data);
    const d = this.data, i = this.count++, i2 = i * 2, i3 = i * 3, i4 = i * 4;
    d.position[i3] = p.x; d.position[i3 + 1] = p.y; d.position[i3 + 2] = p.z;
    d.normal[i3] = n.x; d.normal[i3 + 1] = n.y; d.normal[i3 + 2] = n.z;
    d.hull[i4] = hull.x; d.hull[i4 + 1] = hull.y; d.hull[i4 + 2] = hull.z; d.hull[i4 + 3] = ink;
    const c = typeof color === "number" ? dye(color) : color;
    d.color[i4] = c[0]; d.color[i4 + 1] = c[1]; d.color[i4 + 2] = c[2]; d.color[i4 + 3] = c[3] ?? 1;
    d.uv[i2] = uv ? uv[0] : .998; d.uv[i2 + 1] = uv ? uv[1] : .002;
    for (let k = 0; k < 4; k++) d.trait[i4 + k] = trait[k];
    let total = 0;
    for (let k = 1; k < list.length; k += 2) total += list[k];
    for (let k = 0; k * 2 < list.length && k < 4; k++) {
      const name = list[k * 2];
      d.skinIndex[i4 + k] = typeof name === "string" ? this.bones[name] : name;
      d.skinWeight[i4 + k] = list[k * 2 + 1] / total;
    }
  }

  // Parametric surface. `at(u, v, p)` writes a point; colour, skin and uv may follow (u, v, p).
  // `across` and `along` are division counts or explicit parameter lists.
  // Closed surfaces find their own outside; an open sheet gets a lining with its own colour.
  grid(across, along, at, o) {
    const { closed = true, matrix, trait = CLOTH, ink = 1, back, thick = .006, soften } = o;
    const U = steps(across), V = steps(along), nu = U.length - 1, nv = V.length - 1;
    const cols = nu + 1, count = cols * (nv + 1);
    const locals = [], normals = Array.from({ length: count }, () => new T.Vector3());
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      at(U[i], V[j], _p);
      locals.push(_p.clone());
    }
    const points = matrix ? locals.map(p => p.clone().applyMatrix4(matrix)) : locals;
    const faces = [];
    let volume = 0;
    const face = (a, b, c) => {
      const p = points[a], q = points[b], r = points[c];
      _a.subVectors(q, p); _b.subVectors(r, p);
      _n.crossVectors(_a, _b);
      if (_n.lengthSq() < 1e-16) return;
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
      } else if (closed) {
        normals[row].add(normals[row + nu]);
        normals[row + nu].copy(normals[row]);
      }
    }
    const flip = closed ? (volume < 0) !== !!o.flip : !!o.flip;
    for (const n of normals) { n.normalize(); if (flip) n.negate(); }
    const layers = closed && !o.lining ? [1] : [1, -1];
    for (const side of layers) {
      const base = this.count;
      for (let k = 0; k < count; k++) {
        const i = k % cols, j = (k - i) / cols, u = U[i], v = V[j];
        const n = normals[k];
        _p.copy(points[k]);
        _n.copy(n);
        if (soften) soften(_n, locals[k], u, v);
        const hull = _q.copy(n);
        // Bend the shell outward along open edges so a flat sheet still draws its outline.
        if (!closed || o.lining) {
          if (!closed && !i) hull.add(_a.subVectors(points[k], points[k + 1]).normalize().multiplyScalar(1.6));
          if (!closed && i === nu) hull.add(_a.subVectors(points[k], points[k - 1]).normalize().multiplyScalar(1.6));
          if (!j && o.lining !== "end") hull.add(_a.subVectors(points[k], points[k + cols]).normalize().multiplyScalar(1.6));
          if (j === nv && o.lining !== "start") hull.add(_a.subVectors(points[k], points[k - cols]).normalize().multiplyScalar(1.6));
        }
        if (side < 0) {
          _p.addScaledVector(n, -(typeof thick === "function" ? thick(u, v) : thick));
          _n.negate();
          hull.addScaledVector(n, -2);
        }
        hull.normalize();
        const c = side < 0 ? back ?? o.color : o.color;
        this.vertex(_p, _n, hull, typeof ink === "function" ? ink(u, v) : ink,
          typeof c === "function" ? c(u, v, locals[k]) : c,
          side > 0 && o.uv ? o.uv(u, v, locals[k]) : null,
          typeof trait === "function" ? trait(u, v, locals[k]) : trait,
          this.weights(o.skin, u, v, locals[k]));
      }
      const turned = flip !== side < 0;
      for (let f = 0; f < faces.length; f += 3) {
        if (turned) this.index.push(base + faces[f], base + faces[f + 2], base + faces[f + 1]);
        else this.index.push(base + faces[f], base + faces[f + 1], base + faces[f + 2]);
      }
    }
  }

  // Swept body with an elliptical section: limbs, locks of hair, rope, horns, fingers.
  tube(points, radius, o) {
    const path = new T.CatmullRomCurve3(points.map(vec), false, "centripetal");
    const sides = o.sides ?? 8, rings = o.rings ?? (points.length - 1) * 3;
    const frames = [], axis = new T.Vector3(), normal = o.up ? vec(o.up).clone() : null;
    for (let j = 0; j <= rings; j++) {
      const t = j / rings, p = path.getPoint(t);
      path.getTangent(t, axis);
      let n = normal;
      if (!n) n = abs(axis.y) < .8 ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1);
      else if (frames.length && !o.fixed) n = frames[j - 1].n;
      n = n.clone().addScaledVector(axis, -n.dot(axis)).normalize();
      if (!normal && frames.length) n = frames[j - 1].n.clone().addScaledVector(axis, -frames[j - 1].n.dot(axis)).normalize();
      const r = typeof radius === "function" ? radius(t) : radius;
      frames.push({ p, n, b: new T.Vector3().crossVectors(axis, n), r: Array.isArray(r) ? r : [r, r] });
    }
    const caps = o.open ? 0 : 1, rows = rings + caps * 2;
    this.grid(sides, rows, (u, v, p) => {
      const j = clamp(Math.round(v * rows) - caps, 0, rings), f = frames[j];
      const cap = caps && (v === 0 || v === 1);
      const a = u * TAU, k = cap ? 0 : o.section ? o.section(a, j / rings) : 1;
      p.copy(f.p).addScaledVector(f.n, cos(a) * f.r[0] * k).addScaledVector(f.b, sin(a) * f.r[1] * k);
    }, {
      ...o, lining: o.open ? o.lining : undefined,
      color: along(o.color, rows, caps, rings), skin: along(o.skin, rows, caps, rings),
      uv: o.uv && along(o.uv, rows, caps, rings), trait: along(o.trait ?? CLOTH, rows, caps, rings),
      ink: along(o.ink ?? 1, rows, caps, rings),
    });
  }

  // Flat braid or band laid on a surface: `line(t)` returns { p, n }.
  strap(line, width, thick, o) {
    const rings = o.rings ?? 12, shape = [[-1, 0], [-.88, 1], [0, 1.15], [.88, 1], [1, 0], [.88, -1], [0, -1], [-.88, -1], [-1, 0]];
    const frames = [];
    for (let j = 0; j <= rings; j++) {
      const t = j / rings, { p, n } = line(t);
      const axis = line(min(1, t + .01)).p.clone().sub(line(max(0, t - .01)).p).normalize();
      frames.push({ p, n, b: new T.Vector3().crossVectors(axis, n).normalize(), w: typeof width === "function" ? width(t) : width });
    }
    this.grid(8, rings + 2, (u, v, p) => {
      const j = clamp(Math.round(v * (rings + 2)) - 1, 0, rings), f = frames[j], s = shape[Math.round(u * 8)];
      const k = v === 0 || v === 1 ? 0 : 1;
      p.copy(f.p).addScaledVector(f.b, s[0] * f.w * k).addScaledVector(f.n, s[1] * thick * k);
    }, { ...o, color: along(o.color, rings + 2, 1, rings), skin: along(o.skin, rings + 2, 1, rings),
      uv: o.uv && along(o.uv, rings + 2, 1, rings) });
  }

  // Solid of revolution around local Y; profile rows are [radius, y].
  lathe(profile, o) {
    const n = profile.length - 1;
    this.grid(o.sides ?? 12, n, (u, v, p) => {
      const [r, y] = profile[Math.round(v * n)], a = u * TAU, k = o.section ? o.section(a, v) : 1;
      p.set(sin(a) * r * k, y, cos(a) * r * k * (o.depth ?? 1));
    }, o);
  }

  ball(x, y, z, rx, ry, rz, o) {
    this.grid(o.sides ?? 8, o.rows ?? 6, (u, v, p) => {
      const a = u * TAU, b = (v - .5) * PI;
      p.set(x + sin(a) * cos(b) * rx, y + sin(b) * ry, z + cos(a) * cos(b) * rz);
    }, o);
  }

  // Bevelled plate or beam with crisp faces and a shared outline normal at every corner.
  box(w, h, d, o) {
    const c = [w / 2, h / 2, d / 2];
    const m = o.matrix ?? new T.Matrix4(), turn = new T.Matrix3().getNormalMatrix(m);
    for (let axis = 0; axis < 3; axis++) for (const s of SIDES) {
      const base = this.count, e = (axis + 1) % 3, f = (axis + 2) % 3;
      const n = new T.Vector3().setComponent(axis, s).applyMatrix3(turn).normalize();
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = new T.Vector3().setComponent(axis, s * c[axis]).setComponent(e, x * c[e]).setComponent(f, y * c[f]);
        const local = p.clone();
        const hull = new T.Vector3().setComponent(axis, s).setComponent(e, x).setComponent(f, y).applyMatrix3(turn).normalize();
        this.vertex(p.applyMatrix4(m), n, hull, o.ink ?? 1, typeof o.color === "function" ? o.color(axis, s, local) : o.color,
          o.uv ? o.uv(axis, s, local) : null, o.trait ?? CLOTH, this.weights(o.skin, 0, 0, local));
      }
      const q = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      for (const i of q) this.index.push(base + i);
    }
  }

  // One pointed, slightly cupped lock: `width` across, `thick` through, curling along the points.
  lock(points, width, thick, o) {
    const root = o.root ?? .5, belly = o.belly ?? .26;
    this.tube(points, t => {
      const w = t < belly ? mix(root, 1, ease(t, 0, belly)) : max(.015, 1 - ((t - belly) / (1 - belly)) ** (o.sharp ?? 1.25));
      return [thick * (.3 + .7 * w) * min(1, .1 + w * 3), width * w];
    }, { sides: 7, rings: (points.length - 1) * 3, trait: LOCK, section: a => 1 - .2 * abs(sin(a)) * max(0, cos(a)), ...o,
      color: (u, t) => tint(o.color, o.tip ?? o.color, ease(t, .2, .9), mix(o.shade ?? 1, 1, ease(t, 0, .45))) });
  }

  // Body of hair combed in one direction: a swept volume with `partings` grooves along its length.
  tress(points, radius, partings, o) {
    const groove = (a, t) => crease(a * partings + 1.3 * sin(t * 3 + a), 6);
    this.tube(points, radius, { sides: partings * 4, rings: (points.length - 1) * 4, trait: HAIR, ...o,
      section: (a, t) => 1 - (o.cut ?? .16) * groove(a, t) + .05 * sin(a * 2 + t * 4),
      color: (u, t) => tint(o.color, o.tip ?? o.color, ease(t, .2, 1), (1 - .8 * groove(u * TAU, t)) * mix(o.shade ?? .6, 1, ease(t, 0, .25))) });
  }

  geometry() {
    const g = new T.BufferGeometry(), d = this.data;
    for (const [name, size] of Object.entries(SIZES)) g.setAttribute(name, new T.BufferAttribute(d[name].slice(0, this.count * size), size));
    g.setIndex(this.count > 65535 ? new T.BufferAttribute(new Uint32Array(this.index), 1) : new T.BufferAttribute(new Uint16Array(this.index), 1));
    return g;
  }
}

// Even divisions, plus doubled rows at `cuts` so a trim colour changes on a crisp line.
export function steps(n, ...cuts) {
  if (Array.isArray(n)) return n;
  const list = Array.from({ length: n + 1 }, (_, i) => i / n);
  for (const c of cuts) list.push(c - 1e-4, c + 1e-4);
  return list.sort((a, b) => a - b);
}

// Let a per-length callback ignore the closing rings of a capped tube.
function along(value, rows, caps, rings) {
  if (typeof value !== "function") return value;
  return (u, v, p) => value(u, clamp((v * rows - caps) / rings), p);
}

// Blend weights down a limb: joints are [bone, distance from the first joint].
export function chain(joints, soft) {
  return s => {
    for (let k = joints.length - 1; k > 0; k--) {
      const w = joints[k][2] ?? soft;
      const e = ease(s, joints[k][1] - w, joints[k][1] + w);
      if (e >= 1) return [joints[k][0], 1];
      if (e > 0) return [joints[k][0], e, joints[k - 1][0], 1 - e];
    }
    return [joints[0][0], 1];
  };
}

export const move = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new T.Matrix4().compose(
  new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(s, s, s));
