import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const ink = 0x161937, snow = 0xfff8e5, gold = 0xffbb43, red = 0xf33126;
const bronze = 0x286863, dark = 0x142736, amber = 0xff9024, stone = 0x586388;

const painted = new T.MeshPhongMaterial({ vertexColors: true, shininess: 26, specular: 0x353444 });
painted.customProgramCacheKey = () => "painted-toon";
painted.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
    float key=dot(normal,normalize(vec3(-.53,.79,.32)));
    float bands=.62+.26*step(-.15,key)+.23*step(.45,key);
    float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    vec3 dye = diffuseColor.rgb;
    float brass = step(.86,dye.r)*step(.28,dye.g)*(1.-step(.2,dye.b));
    float silk = step(.65,dye.g)*step(.54,dye.b)*(1.-step(.3,dye.r));
    float glint = smoothstep(.83,.92,1.-abs(key-.39));
    outgoingLight=outgoingLight*bands+edge*vec3(.09,.16,.25)
      +brass*glint*vec3(.74,.49,.16)+silk*dye*.7;
    #include <opaque_fragment>`);
};

const outline = new T.MeshBasicMaterial({ color: 0x100e28, side: T.BackSide });
outline.customProgramCacheKey = () => "ink-outline";
outline.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>",
    "vec3 transformed=position+normal*.006;");
};

// Shared transparent veil materials so circle/line/donut bells reuse one shader program.
export const bellVeilMaterial = painted.clone();
bellVeilMaterial.customProgramCacheKey = () => "painted-toon";
bellVeilMaterial.onBeforeCompile = painted.onBeforeCompile;
bellVeilMaterial.transparent = true;
bellVeilMaterial.depthWrite = false;
bellVeilMaterial.opacity = .16;

const fanMaterial = painted.clone();
fanMaterial.customProgramCacheKey = () => "painted-fan";
fanMaterial.onBeforeCompile = shader => {
  painted.onBeforeCompile(shader);
  shader.vertexShader = "attribute float opening;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
    vec3 transformed=position;
    transformed.y+=opening*smoothstep(.52,.72,position.y)*.28;
    transformed.z+=opening*.12*step(.5,position.z)*step(position.y,.54);`);
};

export const fanVeilMaterial = fanMaterial.clone();
fanVeilMaterial.customProgramCacheKey = () => "painted-fan";
fanVeilMaterial.onBeforeCompile = fanMaterial.onBeforeCompile;
fanVeilMaterial.transparent = true;
fanVeilMaterial.depthWrite = false;
fanVeilMaterial.opacity = .16;

export const outlineMaterial = outline;
export const paintedMaterial = painted;

export function inkOutline(mesh) {
  const shell = new T.Mesh(mesh.geometry, outline);
  mesh.add(shell);
}

function group(parent, x = 0, y = 0, z = 0) {
  const node = new T.Group();
  node.position.set(x, y, z);
  parent?.add(node);
  return node;
}

const _color = new T.Color();
const _v = new T.Vector3();

// Bake a single indexed vertex-coloured BufferGeometry per rigid part.
export function buildGeometry(draw) {
  const parts = [];
  function add(shape, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    if (!shape.index) {
      const count = shape.attributes.position.count;
      const idx = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
      for (let i = 0; i < count; i++) idx[i] = i;
      shape.setIndex(new T.BufferAttribute(idx, 1));
    }
    shape.deleteAttribute("uv");
    if (color !== undefined) {
      const count = shape.attributes.position.count;
      const colors = new Float32Array(count * 3);
      _color.set(color);
      const r = _color.r, g = _color.g, b = _color.b;
      for (let i = 0; i < colors.length; i += 3) {
        colors[i] = r; colors[i + 1] = g; colors[i + 2] = b;
      }
      shape.setAttribute("color", new T.BufferAttribute(colors, 3));
    }
    if (rx) shape.rotateX(rx);
    if (ry) shape.rotateY(ry);
    if (rz) shape.rotateZ(rz);
    if (x || y || z) shape.translate(x, y, z);
    parts.push(shape);
  }
  draw({
    add,
    ell: (c, x, y, z, a, b, d, rz = 0, n = 10) =>
      add(new T.SphereGeometry(1, n, Math.max(3, Math.floor(n / 2))).scale(a, b, d), c, x, y, z, 0, 0, rz),
    box: (c, x, y, z, w, h, d, rz = 0, ry = 0, rx = 0) =>
      add(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz),
    cone: (c, x, y, z, top, bottom, h, rz = 0, n = 12, depth = 1, rx = 0) =>
      add(new T.CylinderGeometry(top, bottom, h, n).scale(1, 1, depth), c, x, y, z, rx, 0, rz),
    ring: (c, x, y, z, r, t, rx = 0, arc = Math.PI * 2, rz = 0, radial = 5, tubular = 18) =>
      add(new T.TorusGeometry(r, t, radial, tubular, arc), c, x, y, z, rx, 0, rz),
    sweep: (c, points, n = 6) => {
      const curve = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z)));
      const g = new T.TubeGeometry(curve, points.length - 1, 1, n);
      const a = g.attributes.position;
      for (let k = 0; k < points.length; k++) {
        const center = curve.getPointAt(k / (points.length - 1));
        const rad = points[k][3];
        for (let j = 0; j <= n; j++) {
          const index = k * (n + 1) + j;
          _v.fromBufferAttribute(a, index).sub(center).multiplyScalar(rad).add(center);
          a.setXYZ(index, _v.x, _v.y, _v.z);
        }
      }
      g.computeVertexNormals();
      add(g, c, 0, 0, 0);
    },
    lathe: (c, points, n = 18, gap = 0) =>
      add(new T.LatheGeometry(points.map(p => new T.Vector2(...p)), n, gap, Math.PI * 2 - 2 * gap), c, 0, 0, 0),
  });
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged;
}

const sides = [-1, 1];

export const bellMetal = kind => kind === "fan" ? 0xba5232 : bronze;

const bellGeoCache = new Map();
let commonBellBronzeGeo = null;
let commonBellCopperGeo = null;
let commonEnemyBodyGeo = null;

function ensureCommonBellBase(copper) {
  if (copper && commonBellCopperGeo) return commonBellCopperGeo;
  if (!copper && commonBellBronzeGeo) return commonBellBronzeGeo;
  const metal = copper ? 0xba5232 : bronze;
  const g = buildGeometry(({ lathe, ell, cone, ring, sweep }) => {
    lathe(metal, [[.56, .31], [.63, .32], [.598, .54], [.51, .72], [.76, .765], [.687, .923],
      [.592, 1.3], [.526, 1.74], [.497, 1.88], [.419, 2], [.282, 2.064], [0, 2.088]], 18);
    for (const [y, r, h] of [[.322, .643, .06], [.764, .776, .109], [.911, .712, .035], [1.71, .55, .048], [2.016, .393, .025]]) {
      lathe(gold, [[r - .055, y - .009], [r, y], [r - h * .4, y + h], [r - .06, y + h]], 16);
    }
    ring(bronze, 0, 2.169, 0, .153, .058, 0, Math.PI * 2, 0, 5, 16);
    for (const [y, r, num] of [[1.835, .511, 12], [1.947, .457, 10]]) {
      for (let j = 0; j < num; j++) ell(gold, r * Math.sin(j * 6.283 / num), y, r * Math.cos(j * 6.283 / num), .048, .048, .048, 0, 6);
    }
    ell(dark, 0, 1.504, .514, .353, .191, .084, 0, 8);
    ell(amber, 0, 1.495, .577, .257, .131, .056, 0, 8);
    ell(0xffed73, 0, 1.479, .603, .219, .104, .043, 0, 8);
    ell(ink, 0, 1.52, .65, .028, .123, .018, 0, 6);
    ell(dark, 0, 1.09, .635, .225, .158, .044, 0, 8);
    for (let k = -2; k <= 2; k++) ell(gold, .081 * k, 1.141 - k * k * .022, .683 - .016 * Math.abs(k), .051, .119, .02, -k * .61, 6);
    ell(0xab4b21, 0, 1.083, .7, .041, .037, .018, 0, 6);
    for (const i of sides) {
      sweep(gold, [[0, 1.546, .649, .036], [i * .19, 1.596, .608, .045], [i * .35, 1.73, .44, .012]], 5);
      sweep(gold, [[i * .286, .955, .646, .025], [i * .433, 1.01, .537, .022], [i * .492, 1.124, .431, .023], [i * .574, 1.06, .357, .02]], 5);
    }
    for (let i = 0; i < 12; i++) cone(gold, .697 * Math.sin(i * .524), .753, .697 * Math.cos(i * .524), .09, 0, .116, 0, 4);
  });
  if (copper) commonBellCopperGeo = g;
  else commonBellBronzeGeo = g;
  return g;
}

function ensureCommonEnemyBody() {
  if (commonEnemyBodyGeo) return commonEnemyBodyGeo;
  commonEnemyBodyGeo = buildGeometry(({ ell, cone }) => {
    ell(0x5c1324, 0, .627, .27, .562, .196, .412, 0, 8);
    ell(red, 0, .577, .371, .504, .125, .309, 0, 8);
    for (const i of sides) {
      ell(ink, i * .73, .55, 0, .107, .293, .11, i * .48, 6);
      ell(dark, i * .823, .348, 0, .136, .156, .152, 0, 6);
      cone(gold, i * .789, .471, 0, .14, .135, .072, i * .41, 6);
      ell(ink, i * .323, .24, 0, .131, .245, .16, 0, 6);
      ell(ink, i * .338, .117, .07, .184, .118, .241, 0, 6);
      cone(snow, i * .357, .664, .607, .081, .004, .244, i * .12, 6);
      cone(snow, i * .164, .445, .649, .003, .053, .147, i * .14, 6);
    }
  });
  return commonEnemyBodyGeo;
}

export function bellGeometry(kind) {
  if (bellGeoCache.has(kind)) return bellGeoCache.get(kind);
  const metal = bellMetal(kind);
  const suspended = kind === "shrine";
  const base = ensureCommonBellBase(kind === "fan");
  const extra = buildGeometry(({ lathe, ell, cone, ring, sweep }) => {
    if (kind === "donut") {
      ring(gold, 0, 1.01, 0, 1.1, .094, Math.PI / 2, Math.PI * 2, 0, 5, 20);
      ring(amber, 0, 1.03, 0, 1.24, .032, Math.PI / 2, Math.PI * 2, 0, 5, 20);
      for (const i of sides) cone(gold, i * .85, 1.02, 0, .065, .065, .59, Math.PI / 2, 6);
    }
    if (kind === "fan") {
      lathe(metal, [[.65, .65], [1.09, .22], [1.19, .25], [1.18, .32], [.67, .76]], 18, .82);
      lathe(metal, [[1.09, .22], [1.2, .25], [1.19, .34], [1.05, .45], [.94, .43], [1.09, .22]], 18);
      ring(gold, 0, .28, 0, 1.16, .055, Math.PI / 2, Math.PI * 2, 0, 5, 20);
    }
    if (suspended) {
      lathe(metal, [[.62, .28], [.82, .29], [.81, .4], [.68, .55], [.68, .76]], 20);
      lathe(gold, [[.82, .3], [.84, .32], [.84, .36], [.8, .38]], 20);
      for (let j = 0; j < 16; j++) {
        const a = j * Math.PI / 8;
        ell(gold, .688 * Math.sin(a), .58, .688 * Math.cos(a), .037, .099, .037, 0, 6);
      }
    }
    for (const i of sides) {
      if (kind === "line") sweep(gold, [[i * .35, 1.94, 0, .14], [i * .49, 2.15, .21, .13], [i * .53, 2.41, .52, .089], [i * .46, 2.64, 1.04, .006]], 5);
      else sweep(gold, [[i * .373, 1.934, 0, .114], [i * .529, 1.99, 0, .137], [i * .599, 2.122, 0, .091],
        [i * .567, 2.229, 0, .054], [i * .47, 2.33, 0, .004]], 5);
    }
  });
  const list = suspended ? [base, extra] : [base, ensureCommonEnemyBody(), extra];
  const merged = mergeGeometries(list, false);
  extra.dispose();
  if (kind === "circle") merged.scale(1.14, .81, 1.14);
  if (kind === "line") merged.scale(.76, 1.18, .88);
  bellGeoCache.set(kind, merged);
  return merged;
}

const bellOutlineCache = new Map();
let commonOutlineShell = null;

function ensureCommonOutlineShell() {
  if (commonOutlineShell) return commonOutlineShell;
  commonOutlineShell = buildGeometry(({ lathe, ell, cone, ring }) => {
    lathe(ink, [[.56, .31], [.63, .32], [.598, .54], [.51, .72], [.76, .765], [.687, .923],
      [.592, 1.3], [.526, 1.74], [.497, 1.88], [.419, 2], [.282, 2.064], [0, 2.088]], 16);
    ring(ink, 0, 2.169, 0, .153, .058, 0, Math.PI * 2, 0, 4, 12);
    for (const i of sides) {
      ell(ink, i * .73, .55, 0, .107, .293, .11, i * .48, 6);
      ell(ink, i * .823, .348, 0, .136, .156, .152, 0, 6);
      ell(ink, i * .323, .24, 0, .131, .245, .16, 0, 6);
      ell(ink, i * .338, .117, .07, .184, .118, .241, 0, 6);
    }
  });
  return commonOutlineShell;
}

export function bellOutlineGeometry(kind) {
  if (bellOutlineCache.has(kind)) return bellOutlineCache.get(kind);
  const base = ensureCommonOutlineShell();
  const extra = buildGeometry(({ lathe, cone, ring, sweep }) => {
    if (kind === "donut") {
      ring(ink, 0, 1.01, 0, 1.1, .094, Math.PI / 2, Math.PI * 2, 0, 4, 16);
      for (const i of sides) cone(ink, i * .85, 1.02, 0, .065, .065, .59, Math.PI / 2, 5);
    }
    if (kind === "fan") {
      lathe(ink, [[.65, .65], [1.09, .22], [1.19, .25], [1.18, .32], [.67, .76]], 16, .82);
      lathe(ink, [[1.09, .22], [1.2, .25], [1.19, .34], [1.05, .45], [.94, .43], [1.09, .22]], 16);
    }
    for (const i of sides) {
      if (kind === "line") sweep(ink, [[i * .35, 1.94, 0, .14], [i * .49, 2.15, .21, .13], [i * .53, 2.41, .52, .089], [i * .46, 2.64, 1.04, .006]], 5);
      else sweep(ink, [[i * .373, 1.934, 0, .114], [i * .529, 1.99, 0, .137], [i * .599, 2.122, 0, .091],
        [i * .567, 2.229, 0, .054], [i * .47, 2.33, 0, .004]], 5);
    }
  });
  const merged = mergeGeometries([base, extra], false);
  extra.dispose();
  if (kind === "circle") merged.scale(1.14, .81, 1.14);
  if (kind === "line") merged.scale(.76, 1.18, .88);
  bellOutlineCache.set(kind, merged);
  return merged;
}

export function bell(kind) {
  const root = group();
  const geo = bellGeometry(kind);
  const mesh = new T.Mesh(geo, kind === "fan" ? fanMaterial : painted);
  root.add(mesh);
  return root;
}

let cachedLanternGeo = null;

export function installModels(models) {
  cachedLanternGeo = models.lantern;
  for (const kind of ["circle", "line", "fan", "donut", "shrine"]) {
    bellGeoCache.set(kind, models[kind]);
    if (kind !== "shrine") bellOutlineCache.set(kind, models[kind + "Outline"]);
  }
}

export function lanternGeometry() {
  if (cachedLanternGeo) return cachedLanternGeo;
  cachedLanternGeo = buildGeometry(({ box, cone, ell }) => {
    box(stone, 0, .09, 0, 1, .18, 1);
    box(stone, 0, .274, 0, .79, .19, .79);
    box(snow, 0, .372, 0, .79, .038, .79);
    for (const i of sides) for (const j of sides) box(gold, i * .455, .146, j * .455, .103, .083, .103);
    cone(stone, 0, .65, 0, .249, .443, .59, 0, 4);
    box(stone, 0, 1, 0, .66, .13, .66);
    box(0xffc35c, 0, 1.275, 0, .426, .46, .426);
    for (const i of sides) {
      box(stone, i * .214, 1.265, 0, .082, .436, .512);
      ell(amber, i * .257, 1.265, 0, .007, .123, .114, 0, 8);
      ell(stone, i * .265, 1.272, -.039, .008, .114, .092, 0, 8);
      box(dark, 0, 1.231, i * .221, .373, .017, .025);
      for (const j of sides) box(dark, j * .033, 1.267, i * .221, .016, .443, .025);
    }
    box(ink, 0, 1.497, 0, .766, .101, .766);
    box(stone, 0, 1.547, 0, 1.1, .099, 1.1);
    for (const i of sides) for (const j of sides) box(gold, i * .529, 1.59, j * .529, .127, .108, .127, .25 * i);
    box(snow, 0, 1.613, 0, 1.117, .065, 1.117);
    box(snow, 0, 1.693, 0, .768, .129, .768);
    cone(snow, 0, 1.767, 0, .119, .475, .174, 0, 4);
    ell(gold, 0, 1.852, 0, .184, .07, .184, 0, 8);
    for (let k = 0; k < 7; k++) ell(stone, .111 * Math.cos(k * .898), 1.896, .111 * Math.sin(k * .898), .069, .088, .073, 0, 6);
    ell(snow, 0, 1.967, 0, .129, .128, .129, 0, 8);
  });
  return cachedLanternGeo;
}

export function lantern() {
  const root = group();
  root.add(new T.Mesh(lanternGeometry(), painted));
  return root;
}

export function bellPose(e, time) {
  const cast = e.cast, age = e.impact?.age;
  const kind = cast?.kind ?? e.impact?.kind ?? e.kind;
  const clock = cast ? 1 - cast.remaining / cast.delay : 0;
  const power = e.heavy ? T.MathUtils.smoothstep(clock, 0, .74) : clock;
  const release = age === undefined ? 0 : 1 - T.MathUtils.smoothstep(age, 0, .35);
  const bounce = Math.sin(time * 7 + e.id);
  const launchArc = e.launched && e.stun ? Math.sin(Math.PI * Math.min(1, e.stun / .42)) * 1.45 : 0;
  let x = e.x, z = e.z, y = .05 + Math.abs(bounce) * .16 + e.stun + launchArc;
  let pitch = -e.stun * (e.launched ? 1.5 : .8), yaw = e.angle, roll = bounce * .09, stretch = 1;
  if (e.drop) y = 6 * (1 - (1 - e.drop / .4) ** 2);
  if (cast || e.impact) {
    y = .05;
    roll = 0;
    if (kind === "line") {
      const back = cast ? .5 * power * power : 0;
      x -= Math.sin(yaw) * back;
      z -= Math.cos(yaw) * back;
      pitch = power ** 3 * .68 + release * .92;
      stretch = 1 - .25 * power;
    } else if (kind === "circle") {
      if (cast) {
        const left = cast.remaining;
        y += 1.64 * T.MathUtils.smoothstep(power, 0, .84) * Math.min(1, left * 30);
      }
      stretch = 1 - .3 * release + .08 * Math.sin((age || 0) * 32) * release;
    } else if (kind === "fan") {
      yaw += power * 1.28 + release * (1.28 - 2.77 * T.MathUtils.smoothstep(age || 0, 0, .095));
      pitch = -.48 * power ** 2 + release * .42;
      roll = -power * .61 + release * .48;
    } else {
      y += .41 * (1 - power) + .21 * Math.sin(time * 54) ** 2 * (power + release);
      stretch += .14 * Math.sin(time * 54) * power - .42 * power + .19 * release;
    }
  }
  if (e.heavy) {
    const hold = T.MathUtils.smoothstep(clock, .66, .95);
    stretch *= 1 - .13 * power + .1 * release;
    roll += hold * .036 * Math.sin(time * 41);
    pitch += .2 * release - .13 * power;
    y += Math.min(1, Math.hypot(pitch, roll)) * .94;
    if (e.exposed && !e.impact) pitch += .21 * Math.min(1, e.wait * 5);
  }
  return { x, y, z, pitch, yaw, roll, stretch, glow: Math.max(power, release, e.stun / .27) };
}
