import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { DEFAULT_HERO } from "./rules.js";

const ink = 0x161937, navy = 0x313566, snow = 0xfff8e5, gold = 0xffbb43, red = 0xf33126;
const bronze = 0x286863, dark = 0x142736, amber = 0xff9024, stone = 0x586388;
const iron = 0x252633, crimson = 0xc81e2b, vermilion = 0xe83b28, teal = 0x155d63, cyan = 0x56f5d2, sakura = 0xff9ac9, skin = 0xffe9dc, jet = 0x151522;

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
function buildGeometry(draw) {
  const parts = [];
  function add(shape, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    if (!shape.index) {
      const count = shape.attributes.position.count;
      const idx = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
      for (let i = 0; i < count; i++) idx[i] = i;
      shape.setIndex(new T.BufferAttribute(idx, 1));
    }
    shape.deleteAttribute("uv");
    const count = shape.attributes.position.count;
    const colors = new Float32Array(count * 3);
    _color.set(color);
    const r = _color.r, g = _color.g, b = _color.b;
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = r; colors[i + 1] = g; colors[i + 2] = b;
    }
    shape.setAttribute("color", new T.BufferAttribute(colors, 3));
    if (rx) shape.rotateX(rx);
    if (ry) shape.rotateY(ry);
    if (rz) shape.rotateZ(rz);
    if (x || y || z) shape.translate(x, y, z);
    parts.push(shape);
  }
  draw({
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
    // Alternating folds share the same hem profile, including the lining and braid.
    pleat: (c, profile, depth) => {
      const g = new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), 24);
      const a = g.attributes.position;
      for (let k = 0; k < a.count; k++) {
        const fold = Math.floor(k / profile.length) % 2 ? .86 : 1;
        a.setXYZ(k, a.getX(k) * fold, a.getY(k), a.getZ(k) * fold * depth);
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
const katanaMaterial = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });

function makeBladeGeometry(length = .76, baseWidth = .064, curve = .055, tintA = 0xc1d9e8, tintB = 0x4284b2, warmHex = 0xffbc75) {
  const points = [], colors = [], indices = [];
  const rows = 32;
  const warm = new T.Color(warmHex);
  for (const side of sides) {
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, z = .14 + length * t;
      const tip = Math.max(0, (t - .875) * 8);
      const width = baseWidth * (1 - .25 * t) * (1 - tip);
      const back = .032 + curve * t * t - .023 * tip;
      const hamon = .29 + .055 * Math.sin(6 * Math.PI * t);
      const gleam = Math.exp(-((t - .68) ** 2) / .022);
      const bands = [[0, 0, 0xffffff], [.09, .004, 0xfbffff], [hamon - .038, .007, tintA],
        [hamon, .008, 0xffffff], [hamon + .038, .009, 0xe6f3fa], [.74, .014, 0x9aaec4],
        [.79, .014, 0xfafaff], [.89, .011, 0xdde4ea], [.91, .01, tintB], [1, 0, 0x253c63]];
      const first = points.length / 3;
      for (const [i, [height, x, tint]] of bands.entries()) {
        points.push(side * x * (1 - tip), back - width * (1 - height), z);
        _color.set(tint);
        if (height > .3 && height < .9) _color.lerp(warm, gleam * (height - .22));
        colors.push(_color.r, _color.g, _color.b);
        if (!j || !i) continue;
        const a = first + i - bands.length - 1, b = first + i - 1;
        indices.push(a, a + 1, b);
        if (j < rows) indices.push(b, a + 1, b + 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(points), 3));
  geometry.setAttribute("color", new T.BufferAttribute(new Float32Array(colors), 3));
  geometry.setIndex(indices);
  return geometry;
}

// Per-hero lazy geometry caches so unselected heroes never add load/start cost.
const heroCaches = new Map();

function buildKitsunePart1(cache) {
  cache.chest = buildGeometry(({ cone, ell, ring, sweep }) => {
    cone(ink, 0, .19, 0, .223, .15, .42, 0, 14, .74);
    cone(navy, 0, -.038, 0, .168, .227, .213, 0, 14, .78);
    cone(0x9e192c, 0, 0, 0, .187, .21, .127, 0, 14, .92);
    for (const i of sides) {
      sweep(i < 0 ? navy : snow, [[i * .124, .39, .074, .06], [i * .068, .256, .121, .055], [-i * .024, .145, .131, .042], [-i * .104, .047, .094, .027]]);
      cone(gold, 0, i * .05, 0, .207 - i * .011, .208 - i * .011, .014, 0, 14, .92);
      ell(gold, i * .033, 0, .181, .045, .033, .025, 0, 8);
      sweep(gold, [[i * .04, 0, .18, .012], [i * .07, -.09, .192, .008], [i * .084, -.17, .19, .018]]);
    }
    // The scabbard is lashed under the sash, with a capped tip behind the left hip.
    sweep(ink, [[.195, .07, .052, .032], [.19, .012, -.05, .037], [.232, -.176, -.362, .032], [.284, -.309, -.577, .028]]);
    for (const [x, y, z] of [[.195, .07, .052], [.19, .012, -.05], [.284, -.309, -.577]]) ell(gold, x, y, z, .041, .043, .027, 0, 8);
    ring(gold, 0, .232, -.144, .107, .014, 0, 5.85, -1.43, 5, 18);
    ell(snow, 0, .23, -.15, .035, .066, .014, -.47, 8);
    ell(red, 0, .427, 0, .201, .096, .181, 0, 10);
    ell(0xad102a, 0, .4, .017, .19, .054, .176, .14, 10);
  });
  cache.head = buildGeometry(({ ell, cone, sweep }) => {
    ell(0xc8cdec, 0, .097, -.031, .148, .158, .15, 0, 10);
    ell(snow, 0, .077, .066, .138, .173, .141, 0, 12);
    ell(snow, 0, -.012, .127, .074, .076, .094, 0, 10);
    for (const i of sides) {
      cone(snow, i * .101, .229, .068, .006, .073, .248, -i * .13, 8, .68);
      cone(red, i * .102, .226, .094, .003, .044, .17, -i * .13, 8, .6);
      ell(red, i * .067, .081, .192, .071, .035, .01, i * .53, 8);
      ell(red, i * .048, .162, .182, .013, .047, .013, -i * .42, 6);
      ell(red, i * .072, .025, .177, .041, .01, .013, i * .55, 6);
      ell(ink, i * .064, .087, .198, .057, .021, .013, i * .45, 8);
      sweep(snow, [[i * .06, .16, -.09, .07], [i * .124, .115, -.101, .048], [i * .19, .076, -.13, .001]], 6);
      sweep(0xb8c2dc, [[i * .067, .123, -.11, .057], [i * .112, .08, -.105, .042], [i * .167, .024, -.14, .001]], 6);
      ell(0x5ef5ff, i * .061, .087, .213, .026, .009, .008, i * .45, 8);
      sweep(snow, [[i * .088, .069, .066, .067], [i * .154, .033, .025, .041], [i * .203, .008, -.011, .002]]);
      sweep(red, [[i * .078, .015, .146, .012], [i * .13, .029, .083, .012], [i * .166, .038, .049, .001]]);
      ell(gold, i * .115, .142, .117, .021, .021, .021, 0, 6);
    }
    ell(ink, 0, -.009, .22, .016, .011, .008, 0, 6);
  });
  cache.hair = buildGeometry(({ ell, sweep }) => {
    ell(gold, 0, .017, -.023, .069, .061, .057, 0, 8);
    for (const [x, y, z, r] of [[-.21, .03, -.34, .053], [-.14, -.12, -.41, .07], [.01, -.18, -.47, .078],
      [.22, -.06, -.39, .058], [.14, .04, -.48, .071], [-.05, .12, -.4, .056]]) {
      sweep(y < 0 ? 0xd8dff7 : snow, [[0, .04, -.04, .042], [x * .3, .105 + y * .22, -.15, r],
        [x * .68, .11 + y * .44, z * .63, r * .88], [x * .95, .06 + y * .8, z * .86, r * .46], [x, y, z, .001]], 6);
    }
    for (const i of sides) sweep(gold, [[0, .05, 0, .009], [i * .08, -.06, -.12, .009], [i * .095, -.21, -.16, .005]], 5);
  });
  cache.tail = buildGeometry(({ box }) => {
    box(red, 0, 0, -.07, .103, .014, .155);
    box(gold, .044, 0, -.07, .007, .016, .154);
  });
}

function buildKitsunePart2(cache) {
  cache.limbs = sides.map(i => ({
    arm: buildGeometry(({ cone, ell }) => {
      ell(i > 0 ? snow : ink, 0, 0, 0, .089, .095, .094, 0, 10);
      cone(i > 0 ? snow : ink, 0, -.15, 0, .085, i > 0 ? .14 : .073, .32, 0, 12);
    }),
    hand: buildGeometry(({ cone, ell, sweep, lathe }) => {
      if (i > 0) {
        lathe(snow, [[.202, -.224], [.187, -.17], [.151, -.082], [.136, .012], [.108, .044]], 16);
        lathe(crimson, [[.111, .02], [.122, -.064], [.164, -.171], [.19, -.245]], 16);
        lathe(gold, [[.19, -.226], [.19, -.246], [.21, -.246], [.203, -.218], [.188, -.218]], 16);
        cone(ink, 0, -.137, 0, .057, .046, .24, 0, 10);
        sweep(ink, [[.012, -.221, .2, .01], [.004, -.165, .18, .008], [.032, -.108, .154, .007], [.031, -.05, .14, .003]]);
        for (const [x, y, z] of [[.031, -.107, .16], [-.007, -.166, .184], [.056, -.177, .177]]) {
          for (let k = 0; k < 5; k++) ell(red, x + .02 * Math.sin(k * 1.257), y + .02 * Math.cos(k * 1.257), z, .013, .014, .011, 0, 6);
          ell(gold, x, y, z + .008, .012, .012, .01, 0, 6);
        }
      } else {
        cone(dark, 0, -.117, 0, .063, .05, .264, 0, 10);
        for (const y of [-.02, -.2]) cone(gold, 0, y, 0, .068, .069, .018, 0, 12);
      }
      ell(ink, 0, i > 0 ? -.232 : -.265, 0, .054, .075, .067, 0, 8);
    }),
    leg: buildGeometry(({ pleat }) => {
      pleat(navy, [[.178, -.431], [.164, -.34], [.139, -.15], [.12, .06], [0, .06]], 1.19);
      pleat(crimson, [[.1, .025], [.126, -.215], [.155, -.433]], 1.19);
      pleat(gold, [[.155, -.427], [.155, -.441], [.18, -.441], [.18, -.416]], 1.19);
      pleat(ink, [[.175, -.385], [.17, -.361]], 1.19);
    }),
    shin: buildGeometry(({ cone, ell }) => {
      cone(snow, 0, -.194, 0, .075, .047, .36, 0, 12);
      for (let j = 0; j < 4; j++) cone(0x978da0, 0, -.088 - j * .067, 0, .072 - j * .005, .072 - j * .005, .009, .13 * i, 10);
      ell(ink, 0, -.375, .04, .072, .069, .139, 0, 10);
      ell(gold, 0, -.433, .046, .071, .013, .126, 0, 10);
    }),
  }));
  cache.sword = buildGeometry(({ box, ell }) => {
    box(ink, 0, 0, 0, .036, .036, .33);
    ell(gold, 0, 0, .14, .094, .076, .018, 0, 10);
    for (let i = 0; i < 6; i++) box(gold, 0, 0, -.13 + i * .045, .04, .04, .012, .36);
  });
  cache.blade = makeBladeGeometry(.85, .082, .09, 0x81ebff, 0x0055aa, 0x33cbff);
}

// === ONI (金剛): Broad iron armor, twin crimson/gold horns, thick shimenawa back rope, spiked iron kanabo ===
function buildOniPart1(cache) {
  cache.chest = buildGeometry(({ cone, ell, box, ring, sweep }) => {
    cone(crimson, 0, .143, 0, .277, .218, .52, 0, 12, .78);
    // Overlapping lamellar cuirass with riveted edges.
    for (let k = 0; k < 4; k++) {
      const y = .117 + .088 * k, r = .264 + k * .021;
      cone(k % 2 ? iron : 0x393955, 0, y, 0, r - .01, r, .112, 0, 12, .77);
      cone(k === 3 ? gold : jet, 0, y - .041, 0, r + .003, r + .003, .021, 0, 12, .77);
      for (const i of sides) ell(gold, i * r * .52, y, r * .636, .019, .019, .022, 0, 6);
    }
    cone(jet, 0, .008, 0, .255, .268, .132, 0, 12, .84);
    for (const i of sides) {
      cone(gold, 0, .011 + .048 * i, 0, .263 - i * .006, .267 - i * .006, .024, 0, 12, .85);
      sweep(crimson, [[i * .13, .38, .2, .032], [i * .076, .329, .223, .028], [0, .296, .228, .024]]);
    }
    box(gold, 0, 0, .226, .104, .104, .04, Math.PI / 4);
    box(crimson, 0, 0, .249, .061, .061, .018, Math.PI / 4);
    // Sacred thick shimenawa braided rope arched behind shoulders.
    for (const i of sides) {
      const braid = Array.from({ length: 23 }, (_, k) => {
        const a = (k / 22 - .5) * 3.2;
        return [.327 * Math.sin(a), .272 + .284 * Math.cos(a)+i * .028 * Math.cos(18 * a), -.18 + i * .028 * Math.sin(18 * a), .047];
      });
      sweep(i > 0 ? snow : 0xd09044, braid);
      for (let k = 0; k < 3; k++) box(snow, i * (.281 + .027 * (k % 2)), .253 - .068 * k, -.203, .078, .097, .022, i * .15);
    }
    ell(crimson, 0, .45, 0, .23, .09, .19, 0, 10);
  });
  cache.head = buildGeometry(({ ell, cone, sweep }) => {
    ell(jet, 0, .11, -.02, .165, .17, .165, 0, 10);
    // Fierce vermilion Oni mask with gold brow and white fangs.
    ell(vermilion, 0, .085, .07, .155, .175, .145, 0, 12);
    ell(iron, 0, .002, .159, .117, .075, .074, 0, 10);
    ell(crimson, 0, .065, .201, .049, .036, .039, 0, 8);
    for (const i of sides) {
      // Sweeping twin Oni horns rising high.
      sweep(gold, [[i * .09, .21, .07, .042], [i * .16, .34, .09, .032], [i * .19, .48, .12, .014], [i * .17, .55, .14, .003]], 6);
      cone(crimson, i * .095, .23, .07, .038, .046, .08, -i * .3, 8);
      // Glowing gold eyes & dark brows.
      ell(jet, i * .065, .11, .195, .06, .028, .016, -i * -.55, 8);
      ell(amber, i * .062, .102, .211, .036, .015, .01, i * .55, 6);
      // White tusks jutting up from jaw.
      sweep(snow, [[i * .065, -.024, .194, .03], [i * .081, .03, .231, .022], [i * .096, .085, .233, .002]]);
      sweep(crimson, [[i * .027, .116, .197, .02], [i * .096, .159, .178, .033], [i * .173, .194, .128, .005]]);
      sweep(vermilion, [[i * .068, .048, .15, .046], [i * .133, .061, .129, .037], [i * .19, .082, .073, .006]]);
    }
  });
  cache.hair = buildGeometry(({ sweep, ell }) => {
    ell(gold, 0, .04, -.02, .075, .065, .06, 0, 8);
    ell(jet, 0, .032, -.067, .14, .126, .115, 0, 10);
    // Wild spiky black mane.
    for (const [x, y, z, r] of [[-.26, .16, -.22, .068], [-.15, .24, -.28, .072], [0, .28, -.31, .078],
      [.15, .24, -.28, .072], [.26, .16, -.22, .068], [-.18, -.06, -.32, .064], [.18, -.06, -.32, .064]]) {
      sweep(jet, [[0, .03, -.03, .05], [x * .5, y * .55, z * .55, r], [x, y, z, .005]], 5);
    }
  });
  cache.tail = buildGeometry(({ box }) => {
    // Shide zig-zag paper talismans & gold cords fluttering from the back shimenawa.
    box(snow, 0, 0, -.07, .09, .014, .14);
    box(vermilion, 0, 0, -.07, .022, .018, .14);
  });
}

function buildOniPart2(cache) {
  cache.limbs = sides.map(i => ({
    arm: buildGeometry(({ cone, ell, box }) => {
      ell(iron, 0, 0, 0, .115, .115, .11, 0, 10);
      cone(crimson, 0, -.15, 0, .10, .095, .32, 0, 10);
      for (let k = 0; k < 3; k++) {
        box(k === 0 ? crimson : iron, i * (.041 + .018 * k), .046 - k * .078, 0, .245, .09, .312, -i * .21);
        box(gold, i * (.053 + .018 * k), .016 - k * .078, 0, .25, .019, .317, -i * .21);
        ell(gold, i * (.112 + .018 * k), .039 - k * .078, .155, .018, .018, .015, 0, 6);
      }
    }),
    hand: buildGeometry(({ cone, ell }) => {
      cone(iron, 0, -.12, 0, .085, .072, .27, 0, 10);
      for (const y of [-.02, -.2]) cone(gold, 0, y, 0, .092, .092, .024, 0, 10);
      ell(vermilion, 0, -.265, 0, .072, .08, .078, 0, 8);
    }),
    leg: buildGeometry(({ cone, box }) => {
      cone(crimson, 0, -.165, 0, .14, .148, .427, 0, 12, 1.18);
      for (let k = 0; k < 4; k++) {
        const r = .164 + .014 * k, y = -.093 - k * .092;
        cone(iron, 0, y, 0, r - .017, r, .128, 0, 12, 1.11);
        cone(k === 3 ? gold : 0x595274, 0, y - .052, 0, r, r + .003, .021, 0, 12, 1.11);
        box(crimson, 0, y, r * 1.076, .044, .059, .024);
      }
    }),
    shin: buildGeometry(({ cone, ell }) => {
      cone(iron, 0, -.19, 0, .095, .068, .36, 0, 10);
      for (let j = 0; j < 3; j++) cone(gold, 0, -.09 - j * .09, 0, .094 - j * .008, .094 - j * .008, .018, 0, 10);
      ell(jet, 0, -.375, .04, .088, .07, .15, 0, 10);
      ell(gold, 0, -.433, .046, .085, .015, .135, 0, 10);
    }),
  }));
  // Kanabo handle + pommel ring.
  cache.sword = buildGeometry(({ cone, ring, ell }) => {
    cone(crimson, 0, 0, 0, .034, .036, .38, 0, 8, 1, Math.PI / 2);
    ring(gold, 0, 0, -.19, .055, .013, Math.PI / 2, Math.PI * 2, 0, 5, 12);
    ell(gold, 0, 0, .17, .072, .072, .032, 0, 10);
  });
  // Huge spiked iron Kanabo head (extends along +Z to match blade contact reach).
  cache.blade = buildGeometry(({ cone, ell }) => {
    cone(iron, 0, 0, .63, .132, .064, .94, 0, 8, 1, Math.PI / 2);
    ell(iron, 0, 0, 1.098, .129, .129, .072, 0, 8);
    // Gold reinforcement bands.
    for (const [z, r] of [[.26, .084], [.575, .108], [1.04, .139]]) {
      cone(gold, 0, 0, z, r, r, .042, 0, 8, 1, Math.PI / 2);
    }
    // Iron/gold spikes jutting radially along the club.
    for (let row = 0; row < 4; row++) {
      const z = .36 + row * .18;
      const baseR = .075 + row * .013;
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + (row % 2) * (Math.PI / 4);
        cone(gold, Math.cos(a) * (baseR + .027), Math.sin(a) * (baseR + .027), z, .009, .042, .093, a - Math.PI / 2, 6);
      }
    }
  });
}

// === TENGU (疾風): Sleek yamabushi gear, beaked Tengu mask, flapping twin black-cyan wings, dual short blades ===
function buildTenguPart1(cache) {
  cache.chest = buildGeometry(({ cone, ell, sweep }) => {
    cone(snow, 0, .19, 0, .20, .14, .41, 0, 12, .68);
    cone(teal, 0, -.04, 0, .155, .21, .23, 0, 12, .74);
    cone(ink, 0, 0, 0, .17, .19, .09, 0, 12, .88);
    // Mountain ascetic's braided harness and feather mantle.
    for (const i of sides) {
      sweep(gold, [[i * .116, .4, .063, .023], [i * .098, .33, .122, .029], [i * .052, .193, .129, .026], [-i * .067, .048, .124, .02]]);
      for (let k = 0;k<3; k++) {
        ell(snow, i * (.105 - k * .027), .327 - k * .105, .14, .037, .039, .027, 0, 8);
        sweep(k === 1?teal : jet, [[i * .078, .405, .023, .061], [i * (.168 + k * .012), .334, .083 - k * .074, .059], [i * (.264 + k * .03), .337 - k * .04, .04 - k * .096, .002]]);
      }
    }
    ell(teal, 0, .42, 0, .18, .08, .16, 0, 10);
  });
  cache.head = buildGeometry(({ ell, cone, sweep }) => {
    ell(jet, 0, .10, -.02, .142, .152, .145, 0, 10);
    // Crimson Karasu-Tengu mask with sharp projecting beak & black-gold tokin cap.
    ell(crimson, 0, .08, .065, .135, .16, .135, 0, 10);
    // Prominent sharp bird beak along +Z.
    sweep(jet, [[0, .081, .151, .047], [0, .066, .239, .047], [0, .032, .301, .023], [0, -.012, .321, .001]], 6);
    sweep(gold, [[0, .102, .176, .01], [0, .105, .236, .01], [0, .066, .293, .002]], 4);
    cone(gold, 0, .06, .165, .044, .054, .04, 0, 6, .75, Math.PI / 2);
    // Yamabushi tokin pillbox cap on forehead.
    cone(jet, 0, .245, .095, .055, .062, .095, 0, 8, 1, .32);
    cone(gold, 0, .22, .095, .066, .066, .016, 0, 8, 1, .32);
    for (const i of sides) {
      ell(jet, i * .06, .105, .188, .055, .022, .014, i * .42, 6);
      ell(cyan, i * .058, .105, .203, .032, .012, .008, i * .42, 8);
      sweep(jet, [[i * .021, .119, .187, .014], [i * .089, .153, .146, .027], [i * .167, .201, .077, .002]]);
      sweep(teal, [[i * .072, .062, .157, .021], [i * .132, .075, .097, .029], [i * .167, .113, .018, .003]]);
    }
  });
  cache.hair = buildGeometry(({ sweep }) => {
    for (const [x, y, z, r] of [[-.19, .08, -.28, .042], [0, .14, -.36, .052], [.19, .08, -.28, .042],
      [-.11, -.04, -.34, .048], [.11, -.04, -.34, .048]]) {
      sweep(jet, [[0, .04, -.022, .043], [x * .34, .089 + y * .25, z * .32, r],
        [x * .72, .061 + y * .64, z * .68, r * .69], [x, y + .025, z, .001]], 7);
    }
  });
  cache.wings = sides.map(i => buildGeometry(({ sweep }) => {
    // Feathers grow from the spar. Both rows share their roots as the wing folds.
    const knots = Array.from({length: 9}, (_, k) => [
      i * k * .092, .069 * k - .0037 * k * k, -.038 * k, .071 - .003 * k,
    ]);
    sweep(jet, knots);
    for (let k = 1; k < knots.length; k++) {
      const [x, y, z] = knots[k];
      const dx = i * (.046 + .042 * k), dy = .56 - .0056 * k * k;
      sweep(k % 2 ? ink : jet, [[x, y, z, .046], [x+dx * .25, y-dy * .32, z - .04, .091],
        [x+dx * .64, y-dy * .72, z - .094, .061], [x+dx, y-dy, z - .143, .004]], 5);
      sweep(cyan, [[x+dx * .56, y-dy * .64, z - .083, .036],
        [x+dx * .82, y-dy * .88, z - .121, .046], [x+dx * 1.12, y-dy * 1.06, z - .151, .001]], 5);
      sweep(k % 2 ? teal : 0x223554, [[x, y, z, .058], [x+dx * .244, y-dy * .21, z + .014, .078],
        [x+dx * .68, y-dy * .48, z - .015, .002]], 5);
    }
  }));
  cache.tail = buildGeometry(({ box }) => {
    box(teal, 0, 0, -.07, .078, .012, .15);
    box(cyan, .03, 0, -.07, .012, .015, .15);
  });
}

function buildTenguPart2(cache) {
  cache.limbs = sides.map(i => ({
    arm: buildGeometry(({ cone, ell }) => {
      ell(teal, 0, 0, 0, .082, .086, .084, 0, 8);
      cone(snow, 0, -.15, 0, .078, .07, .31, 0, 10);
    }),
    hand: buildGeometry(({ cone, ell }) => {
      cone(jet, 0, -.12, 0, .058, .048, .26, 0, 8);
      for (const y of [-.03, -.19]) cone(cyan, 0, y, 0, .064, .064, .016, 0, 10);
      ell(jet, 0, -.265, 0, .052, .072, .062, 0, 8);
    }),
    leg: buildGeometry(({ cone }) => {
      cone(ink, 0, -.2, 0, .124, .078, .48, 0, 10, 1.12);
      cone(teal, 0, -.08, 0, .119, .138, .21, 0, 10, 1.12);
      cone(gold, 0, -.184, 0, .138, .14, .015, 0, 10, 1.12);
      for (let k = 0;k<3; k++) cone(snow, 0, -.29 - k * .036, 0, .106 - k * .004, .103 - k * .004, .015, i * .16, 10, 1.12);
    }),
    shin: buildGeometry(({ cone, ell }) => {
      cone(jet, 0, -.194, 0, .07, .045, .36, 0, 10);
      for (let j = 0; j < 3; j++) cone(snow, 0, -.09 - j * .08, 0, .072 - j * .006, .072 - j * .006, .014, .14 * i, 8);
      ell(jet, 0, -.375, .04, .068, .066, .135, 0, 8);
      ell(cyan, 0, -.433, .046, .066, .013, .122, 0, 8);
    }),
  }));
  cache.sword = buildGeometry(({ box, ell }) => {
    box(jet, 0, 0, 0, .032, .032, .26);
    for (const i of sides) {
      ell(gold, i * .044, 0, .12, .057, .027, .022, i * .52, 8);
      box(cyan, 0, 0, -.093 + i * .023, .041, .041, .021, .65);
    }
  });
  cache.blade = makeBladeGeometry(.59, .09, .125, 0x7efce0, 0x199e8a, 0x90ffff);
}

// === MIKO (桜花): White haori, flowing crimson hakama, big red-white camellia ribbon, floating charms, golden shakujo ===
function buildMikoPart1(cache) {
  cache.chest = buildGeometry(({ cone, ell, sweep }) => {
    // Crisp white kosode bodice + red collar trim.
    cone(snow, 0, .20, 0, .195, .145, .41, 0, 14, .72);
    for (const i of sides) {
      sweep(crimson, [[i * .108, .39, .088, .023], [i * .054, .232, .129, .022], [0, .105, .133, .019]]);
      sweep(sakura, [[0, .397, -.118, .046], [i * .137, .408, -.066, .06], [i * .184, .371, .043, .057], [i * .121, .306, .122, .038], [0, .245, .144, .022]]);
      sweep(crimson, [[i * .137, .399, -.053, .018], [i * .196, .385, .063, .018], [i * .132, .32, .154, .009]]);
    }
    ell(gold, 0, .24, .155, .046, .044, .027, 0, 8);
    ell(crimson, 0, .24, .181, .022, .023, .014, 0, 8);
    cone(crimson, 0, -.025, 0, .17, .248, .21, 0, 16, .89);
    cone(gold, 0, .04, 0, .178, .213, .085, 0, 16, .92);
    cone(0x861336, 0, .042, 0, .203, .211, .032, 0, 16, .92);
    // Big ornamental bow on back of obi.
    for (const i of sides) {
      ell(snow, i * .11, .04, -.19, .095, .055, .042, i * .25, 8);
      ell(gold, i * .11, .04, -.21, .042, .028, .024, i * .25, 6);
    }
    ell(crimson, 0, .04, -.20, .045, .042, .045, 0, 8);
    ell(snow, 0, .41, 0, .17, .07, .155, 0, 10);
  });
  cache.head = buildGeometry(({ ell, sweep, ring }) => {
    ell(jet, 0, .099, -.028, .18, .184, .175, 0, 16);
    ell(skin, 0, .072, .056, .151, .155, .146, 0, 18);
    ell(0xffdece, 0, .043, .197, .009, .011, .008, 0, 8);
    ell(jet, 0, .201, .058, .163, .077, .13, 0, 14);
    for (let k = -2; k <= 2; k++) {
      const x=k * .048;
      sweep(k % 2 ? jet : 0x30213d, [[x * .68, .239, .105, .043], [x, .192, .151 - .23 * Math.abs(x), .043],
        [x - .023, .126 - .012 * Math.cos(k * 3), .192 - .38 * Math.abs(x), .002]], 7);
    }
    // Big camellia red-white ribbon + golden bells atop head!
    for (const i of sides) {
      ell(crimson, i * .135, .265, .02, .105, .062, .042, i * .35, 8);
      ell(snow, i * .115, .275, .045, .068, .036, .03, i * .35, 6);
      ell(gold, i * .07, .225, .075, .028, .028, .028, 0, 6);
      sweep(jet, [[i * .124, .188, .036, .049], [i * .147, .08, .076, .037], [i * .153, -.026, .119, .025], [i * .14, -.147, .136, .002]]);
      ell(gold, i * .15, .028, .085, .033, .022, .035, 0, 8);
      ring(gold, i * .172, .078, .13, .036, .009, 0, Math.PI*2, 0, 4, 12);
      for (let k = 0;k<5; k++) ell(sakura, i * (.155 + .025 * Math.sin(k * 1.257)), .128 + .025 * Math.cos(k * 1.257), .097, .019, .021, .015, 0, 7);
      ell(gold, i * .155, .127, .117, .019, .019, .02, 0, 8);
      ell(jet, i * .056, .071, .19, .025, .035, .011, 0, 10);
      ell(0x902456, i * .056, .066, .199, .018, .026, .006, 0, 10);
      ell(0xfff3ff, i * .052, .081, .207, .008, .009, .004, 0, 8);
      sweep(jet, [[i * .03, .089, .199, .004], [i * .058, .099, .193, .009], [i * .099, .103, .166, .001]], 5);
      ell(0xffafa6, i * .088, .036, .168, .021, .008, .008, i * .18, 8);
    }
    ell(gold, 0, .259, .065, .042, .042, .042, 0, 8);
    sweep(0xb33856, [[-.019, .011, .189, .002], [0, .006, .19, .004], [.019, .011, .189, .002]], 5);
  });
  cache.hair = buildGeometry(({ ell, sweep }) => {
    ell(crimson, 0, .02, -.02, .068, .058, .052, 0, 8);
    // Long flowing black shrine hair.
    for (const [x, y, z, r] of [[-.15, -.36, -.16, .062], [-.06, -.44, -.20, .07], [.06, -.44, -.20, .07],
      [.15, -.36, -.16, .062], [0, -.48, -.22, .072]]) {
      sweep(jet, [[x * .25, .04, -.04, .045], [x * .65, -.16, -.13, r], [x, y, z, .012]], 6);
    }
  });
  // 3 floating glowing talisman charms orbiting behind Miko.
  cache.charm = buildGeometry(({ box }) => {
    box(snow, 0, 0, 0, .14, .28, .016);
    box(crimson, 0, 0, .01, .10, .22, .008);
    box(gold, 0, 0, -.01, .10, .22, .008);
    for (const i of sides) {
      box(snow, 0, .041, i * .017, .053, .053, .008, Math.PI / 4);
      box(crimson, 0, .041, i * .022, .027, .027, .007, Math.PI / 4);
      for(let k = 0;k<3; k++) box(snow, .026 * (k - 1), -.046, i * .017, .011, .068 - .017 * (k % 2), .008);
    }
  });
  cache.tail = buildGeometry(({ box }) => {
    box(snow, 0, 0, -.07, .085, .013, .15);
    box(sakura, 0, 0, -.07, .032, .016, .15);
  });
}

function buildMikoPart2(cache) {
  cache.limbs = sides.map(i => ({
    arm: buildGeometry(({ cone, ell }) => {
      ell(snow, 0, 0, 0, .086, .09, .09, 0, 10);
      cone(snow, 0, -.15, 0, .084, .135, .31, 0, 12);
    }),
    hand: buildGeometry(({ lathe, cone, ell, sweep }) => {
      lathe(snow, [[.181, -.192], [.158, -.13], [.145, -.08], [.135, .025], [.106, .048]], 16);
      lathe(crimson, [[.114, 0], [.121, -.093], [.165, -.229], [.2, -.229], [.18, -.183]], 16);
      lathe(gold, [[.192, -.201], [.186, -.19]], 16);
      sweep(snow, [[0, -.015, -.064, .087], [0, -.138, -.124, .124], [0, -.29, -.17, .096], [0, -.362, -.204, .041]]);
      for(const j of sides) {
        for(let k = 0;k<5; k++) ell(sakura, j*.105, -.148 + .032 * Math.sin(k * 1.257), -.168 + .032 * Math.cos(k * 1.257), .017, .021, .024, 0, 6);
        ell(gold, j*.119, -.148, -.168, .014, .015, .015, 0, 6);
      }
      cone(skin, 0, -.16, 0, .048, .04, .27, 0, 8);
      ell(skin, 0, -.284, 0, .05, .076, .055, 0, 10);
      for (let k = -1; k <= 1; k++) ell(0xffd6bd, -i * .023, -.327, k * .026, .026, .04, .02, 0, 8);
      ell(skin, -i * .044, -.298, .016, .022, .039, .023, -i * .52, 8);
    }),
    leg: buildGeometry(({ pleat }) => {
      pleat(crimson, [[.224, -.546], [.204, -.408], [.162, -.143], [.124, .076], [0, .076]], 1.14);
      pleat(0x731834, [[.12, .022], [.133, -.16], [.174, -.406], [.2, -.546]], 1.14);
      pleat(gold, [[.2, -.532], [.2, -.554], [.226, -.554], [.225, -.533]], 1.14);
      pleat(sakura, [[.22, -.495], [.219, -.482]], 1.14);
    }),
    shin: buildGeometry(({ cone, ell }) => {
      // White tabi socks + crimson zori sandals.
      cone(snow, 0, -.175, 0, .072, .049, .325, 0, 10);
      for (const [y, color] of [[-.278, crimson], [-.303, gold]]) cone(color, 0, y, 0, .061, .062, .021, 0, 10);
      ell(snow, 0, -.334, 0, .057, .065, .064, 0, 8);
      ell(snow, 0, -.375, .04, .068, .066, .135, 0, 10);
      ell(crimson, 0, -.433, .046, .07, .014, .126, 0, 10);
    }),
  }));
  // Shakujo staff shaft.
  cache.sword = buildGeometry(({ cone, ell }) => {
    cone(jet, 0, 0, -.12, .022, .022, .72, 0, 8, 1, Math.PI / 2);
    ell(gold, 0, 0, -.48, .034, .034, .034, 0, 8);
    cone(gold, 0, 0, .22, .034, .026, .08, 0, 8, 1, Math.PI / 2);
  });
  // Ornate golden Shakujo finial ring + 6 jingling gold rings + crimson tassel along +Z.
  cache.blade = buildGeometry(({ cone, ring, ell }) => {
    cone(gold, 0, 0, .42, .024, .028, .44, 0, 8, 1, Math.PI / 2);
    ring(gold, 0, 0, .82, .165, .022, Math.PI / 2, Math.PI * 2, 0, 6, 18);
    // Central sacred lotus core inside the ring.
    cone(gold, 0, 0, .82, .009, .009, .33, 0, 6, 1, Math.PI / 2);
    ell(sakura, 0, 0, .82, .056, .044, .085, 0, 10);
    for (const side of sides) ell(crimson, side*.05, 0, .79, .024, .028, .062, 0, 8);
    ell(gold, 0, 0, .99, .038, .038, .058, 0, 8);
    // 6 small golden chime rings threaded around the finial.
    for (const side of sides) {
      for (let k = 0; k < 3; k++) {
        const a = (.45 + k * .58) * side;
        ring(0xffe788, Math.sin(a) * .17, 0, .82 + Math.cos(a) * .15, .044, .011, 0, Math.PI * 2, 0, 5, 10);
      }
    }
    // Red silk tassel below the finial.
    cone(crimson, 0, -.07, .58, .024, .045, .18, 0, 8);
  });
}

function getHeroCache(heroId = DEFAULT_HERO) {
  let c = heroCaches.get(heroId);
  if (!c) { c = {}; heroCaches.set(heroId, c); }
  return c;
}

function ensureHeroPart1(heroId = DEFAULT_HERO) {
  const cache = getHeroCache(heroId);
  if (cache.part1) return;
  if (heroId === "oni") buildOniPart1(cache);
  else if (heroId === "tengu") buildTenguPart1(cache);
  else if (heroId === "miko") buildMikoPart1(cache);
  else buildKitsunePart1(cache);
  cache.part1 = true;
}

function ensureHeroPart2(heroId = DEFAULT_HERO) {
  const cache = getHeroCache(heroId);
  if (cache.part2) return;
  if (heroId === "oni") buildOniPart2(cache);
  else if (heroId === "tengu") buildTenguPart2(cache);
  else if (heroId === "miko") buildMikoPart2(cache);
  else buildKitsunePart2(cache);
  cache.part2 = true;
}

function ensureHeroGeometries(heroId = DEFAULT_HERO) {
  ensureHeroPart1(heroId);
  ensureHeroPart2(heroId);
  return getHeroCache(heroId);
}

export function warmHeroGeometryPart1(heroId = DEFAULT_HERO) { ensureHeroPart1(heroId); }
export function warmHeroGeometryPart2(heroId = DEFAULT_HERO) { ensureHeroPart2(heroId); }
export function warmHeroGeometry(heroId = DEFAULT_HERO) { ensureHeroGeometries(heroId); }

const _tailWhite = new T.Color(0xffffff);
const _tailMat = new T.Matrix4();
const _tailAcc = new T.Matrix4();

function updateTailBatch(rig) {
  const { hips, chest, limbs, tailBatch } = rig;
  if (!tailBatch) return;
  hips.updateMatrix();
  chest.updateMatrix();
  _tailAcc.multiplyMatrices(hips.matrix, chest.matrix);
  let idx = 0;
  for (let s = 0; s < limbs.length; s++) {
    const tails = limbs[s].tails;
    _tailMat.copy(_tailAcc);
    for (let k = 0; k < tails.length; k++) {
      tails[k].updateMatrix();
      _tailMat.multiply(tails[k].matrix);
      tailBatch.setMatrixAt(idx++, _tailMat);
    }
  }
  tailBatch.instanceMatrix.needsUpdate = true;
}

function buildHeroRig(heroId, material, withOutline) {
  const g = ensureHeroGeometries(heroId);
  const root = group(), hips = group(root, 0, .85), chest = group(hips, 0, .13);
  const head = group(chest, 0, .48), hair = group(head, 0, .15, -.115);
  const attach = (parent, geo, mat = material, out = withOutline) => {
    const m = new T.Mesh(geo, mat);
    parent.add(m);
    if (out) inkOutline(m);
    return m;
  };
  if (heroId === "oni") root.scale.set(1.12, 1.05, 1.08);
  if (heroId === "tengu") root.scale.set(.95, .96, .95);
  if (heroId === "miko") root.scale.setScalar(.97);
  attach(chest, g.chest);
  attach(head, g.head);
  attach(hair, g.hair);

  const armX = heroId === "oni" ? .29 : heroId === "miko" ? .169 : .178;
  const legX = heroId === "oni" ? .128 : .105;

  const limbs = sides.map((i, idx) => {
    const arm = group(chest, i * armX, .35), hand = group(arm, 0, -.284);
    const leg = group(hips, i * legX, 0), shin = group(leg, 0, -.398);
    const ribbon = group(chest, i * (heroId === "oni" ? .16 : .073), heroId === "miko" ? .06 : .404, heroId === "oni" ? -.20 : -.143);
    attach(arm, g.limbs[idx].arm);
    attach(hand, g.limbs[idx].hand);
    attach(leg, g.limbs[idx].leg);
    attach(shin, g.limbs[idx].shin);
    const tails = [];
    for (let k = 0; k < 6; k++) {
      const joint = k ? group(tails[k - 1], 0, 0, -.14) : ribbon;
      joint.rotation.z = i * .94;
      joint.rotation.x = k ? 0 : -.35;
      tails.push(joint);
    }
    arm.rotation.z = .27 * i;
    leg.rotation.z = .09 * i;
    ribbon.rotation.y = -.38 * i;
    return { i, arm, hand, leg, shin, tails };
  });

  // Hero-specific articulated back features: Tengu flapping wings, Miko orbiting charms.
  let wings = null;
  if (g.wings) {
    wings = sides.map((i, idx) => {
      const wing = group(chest, i * .10, .33, -.14);
      attach(wing, g.wings[idx]);
      return wing;
    });
  }
  let charms = null;
  if (g.charm) {
    charms = group(chest, 0, .28, -.41);
    for (let k = 0; k < 3; k++) {
      const a = k * (Math.PI * 2 / 3);
      const cNode = group(charms, Math.sin(a) * .36, Math.cos(a) * .24, -.08);
      attach(cNode, g.charm, withOutline ? katanaMaterial : material, false);
    }
  }

  const tailBatch = new T.InstancedMesh(g.tail, material, 12);
  tailBatch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  tailBatch.frustumCulled = false;
  if (withOutline) {
    for (let i = 0; i < 12; i++) tailBatch.setColorAt(i, _tailWhite);
  }
  root.add(tailBatch);

  const sword = group(limbs[0].hand, 0, heroId === "miko" ? -.329 : -.268, 0);
  attach(sword, g.sword, material, false);
  const useBasicBlade = (heroId === "kitsune" || heroId === "tengu") && withOutline;
  const blade = new T.Mesh(g.blade, useBasicBlade ? katanaMaterial : material);
  if (withOutline && !useBasicBlade) inkOutline(blade);
  sword.add(blade);
  sword.rotation.x = 1.15;

  // Dual-wield second short blade in left hand for Tengu!
  let sword2 = null, blade2 = null;
  if (heroId === "tengu") {
    sword2 = group(limbs[1].hand, 0, -.268, 0);
    attach(sword2, g.sword, material, false);
    blade2 = new T.Mesh(g.blade, useBasicBlade ? katanaMaterial : material);
    sword2.add(blade2);
    sword2.rotation.x = 1.15;
  }

  const rig = { heroId, root, hips, chest, head, hair, limbs, sword, blade, sword2, blade2, tailBatch, wings, charms };
  if (withOutline) {
    const chain = [hips, chest, head, sword, ...limbs.flatMap(l => [l.arm, l.hand, l.leg, l.shin])];
    if (sword2) chain.push(sword2);
    rig.transition = chain.map(node => ({ node, start: new T.Quaternion() }));
  }
  updateTailBatch(rig);
  return rig;
}

export function heroRig(heroId = DEFAULT_HERO) {
  return buildHeroRig(heroId, painted, true);
}

export function heroGhost(heroId = DEFAULT_HERO, material) {
  return buildHeroRig(heroId, material, false);
}

export function swordsman() { return heroRig("kitsune"); }
export function swordsmanGhost(material) { return heroGhost("kitsune", material); }

export function copyHeroPose(src, dst) {
  dst.root.position.copy(src.root.position);
  dst.root.quaternion.copy(src.root.quaternion);
  dst.hips.position.copy(src.hips.position);
  dst.hips.quaternion.copy(src.hips.quaternion);
  dst.chest.quaternion.copy(src.chest.quaternion);
  dst.head.quaternion.copy(src.head.quaternion);
  dst.hair.quaternion.copy(src.hair.quaternion);
  for (let idx = 0; idx < src.limbs.length; idx++) {
    const a = src.limbs[idx], b = dst.limbs[idx];
    b.arm.quaternion.copy(a.arm.quaternion);
    b.hand.quaternion.copy(a.hand.quaternion);
    b.leg.quaternion.copy(a.leg.quaternion);
    b.shin.quaternion.copy(a.shin.quaternion);
    for (let k = 0; k < a.tails.length; k++) b.tails[k].quaternion.copy(a.tails[k].quaternion);
  }
  dst.sword.quaternion.copy(src.sword.quaternion);
  dst.blade.position.copy(src.blade.position);
  dst.blade.quaternion.copy(src.blade.quaternion);
  dst.blade.scale.copy(src.blade.scale);
  if (src.sword2 && dst.sword2) {
    dst.sword2.quaternion.copy(src.sword2.quaternion);
    dst.blade2.position.copy(src.blade2.position);
    dst.blade2.quaternion.copy(src.blade2.quaternion);
    dst.blade2.scale.copy(src.blade2.scale);
  }
  if (src.wings && dst.wings) {
    for (let i = 0; i < src.wings.length; i++) dst.wings[i].quaternion.copy(src.wings[i].quaternion);
  }
  if (src.charms && dst.charms) {
    dst.charms.quaternion.copy(src.charms.quaternion);
    dst.charms.scale.copy(src.charms.scale);
  }
  updateTailBatch(dst);
}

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

const _p1 = new T.Vector3();
const _p2 = new T.Vector3();
const _zAxis = new T.Vector3(0, 0, 1);
const _one = new T.Vector3(1, 1, 1);
const _q1 = new T.Quaternion();

export function pose(model, b, dt, finale = 0) {
  const { heroId, root, hips, chest, head, hair, sword, blade, sword2, blade2, limbs, wings, charms } = model;
  const { sin, cos } = Math;
  const motion = b.move, t = b.elapsed, air = Math.min(1, b.y * 4);
  const tuck = air * T.MathUtils.smoothstep(b.vy, -6, 5);
  const brace = sin(Math.PI * b.brace / .14);
  const smooth = T.MathUtils.smoothstep;
  // Blend interrupted poses for at most 50 ms. Contact always owns its frame.
  if (model.lastMove && model.lastMove !== motion && !finale) {
    model.blendStart = t;
    for (const link of model.transition) link.start.copy(link.node.quaternion);
  }
  model.lastMove = motion;
  const p = motion ? Math.min(1, motion.age / motion.duration) : 0;
  const offset = motion ? motion.age - motion.windup : 0;
  const windup = motion?.windup || .1;
  const weight = heroId === "oni" ? 1.25 : heroId === "tengu" ? .76 : 1;
  // Fast tell, planted hold, accelerating arc through contact, then a slower return.
  const arcTime = Math.min(.094 * weight, windup * .62);
  const drive = motion ? smooth(offset, -arcTime, arcTime) : 0;
  const strike = motion ? smooth(offset, -arcTime * .77, arcTime * .77) : 0;
  const amount = motion ? smooth(motion.age, 0, Math.min(.074, windup * .5)) * (1 - smooth(p, .61, 1)) : 0;
  const load = amount * (1 - smooth(offset, -arcTime, .018));
  const follow = amount * smooth(offset, .012, .125 * weight);
  const blow = motion?.hitInterval ? Math.sin(Math.PI * Math.max(0, offset) / motion.hitInterval) * amount : 0;
  const vfx = motion?.vfx || "";
  const side = (vfx === "slash2" || motion?.name === "l2" || motion?.name === "hl") ? -1 : 1;
  const thrust = vfx === "shot" || vfx === "beam" || vfx === "thrust" || vfx === "barrage";
  const raise = vfx === "heal" || vfx === "ult" || vfx === "ward" || vfx === "pillar";
  const overhead = vfx === "slash3" || vfx === "cleave" || vfx === "slam" || vfx === "quake";
  const spinMove = vfx === "moon" || vfx === "whirl" || vfx === "nova" || vfx === "flurry";
  const finisher = motion?.name === "lllh";
  const prayer = vfx === "heal";
  const charge = motion?.cost ? Math.sin(Math.PI * Math.min(1, motion.age / motion.windup)) : 0;
  const sink = (overhead || spinMove ? .83 * weight : .31) * load + .72 * charge;
  const cut = vfx === "slash1" || vfx === "slash2" || vfx === "rise";
  const sweep = amount * (thrust ? .34 - strike * .64 : raise ? .2 + .38 * charge : side * (strike * 2 - 1) * (overhead ? .24 : 1));
  const spin = spinMove ? (finisher ? -1 : 1) * Math.PI * 2 * smooth(offset, -windup * .84, .018) +
    (vfx === "flurry" ? Math.PI * 2 * smooth(offset, .025, .22) : 0) : 0;
  const hurt = b.recoil ? Math.sin(Math.PI * (b.recoil / .25) ** 3) : 0;
  const kneel = b.kneel ? hurt * .7 : 0;
  const away = (b.away ?? 0) - root.rotation.y;
  const dashWaitMax = b.hero?.dashWait ?? .78;
  const sinceDash = dashWaitMax - b.dashWait;
  const dash = smooth(sinceDash, 0, .038) * (1 - smooth(sinceDash, .146, .296));
  const brake = smooth(sinceDash, .14, .2) * (1 - smooth(sinceDash, .2, .36));
  const plant = motion?.step ? T.MathUtils.smoothstep(Math.abs(offset), 0, .1) : 1;
  const running = b.running * (1 - dash) * plant * (1 - air) * (1 - .78 * brace);

  // Per-hero posture personality: Oni stands broader/lower, Tengu leans eagerly forward, Miko stays upright and poised.
  const idleLean = heroId === "tengu" ? .18 : heroId === "oni" ? .12 : heroId === "miko" ? .03 : .085;
  const hipBase = heroId === "oni" ? .83 : .85;
  const rest = Math.max(0, 1 - running - amount - air - dash - hurt);
  const breath = sin(t * 3 / weight) * rest;
  const stance = (heroId === "miko" ? .08 : heroId === "oni" ? .17 : .27) * rest;
  const transfer = amount * (drive * 2 - 1);
  const shift = (transfer * .076 + .023 * running * sin(b.stride)) * (1 - Math.min(1, finale * 3));

  root.position.set(b.x, b.y, b.z);
  const turn = b.facing - root.rotation.y;
  root.rotation.y += Math.atan2(sin(turn), cos(turn)) * (motion?.contact ? 1 : 1 - Math.exp(-dt * (motion ? 48 : 19)));
  hips.position.x = shift;
  hips.position.z = (.12 * transfer - .084 * brake) * (1 - Math.min(1, finale * 3));
  hips.position.y = hipBase + .014 * breath + running * (.055 * cos(b.stride) ** 2 - .068)
    - dash * .16 - amount * .055 - sink * .15 - hurt * (b.kneel ? .34 : .15) - .09 * brace;
  hips.rotation.y = -.09 * sin(b.stride) * running + spin + stance
    + side * (.27 * transfer + .14 * follow) - .17 * dash;
  hips.rotation.z = .08 * sin(b.stride) * running - .085 * transfer + .08 * brake;
  chest.rotation.set(idleLean + running * (heroId === "tengu" ? .36 : .25) + dash * .68 + amount * (raise ? -.18 : .13),
    sweep * 1.03 + .17 * sin(b.stride) * running, -.12 * sweep - .23 * dash);
  chest.rotation.x += .33 * sink + .99 * (hurt - kneel) * cos(away) + .82 * kneel + .36 * brace + .31 * tuck - .12 * air;
  chest.rotation.x += (overhead ? .47 * transfer : .1 * transfer) + .04 * breath - .34 * brake;
  chest.rotation.y += stance * .64 - .22 * load + .31 * side * follow + blow * .32;
  chest.rotation.z -= .99 * hurt * sin(away) + dash * (heroId === "tengu" ? .54 : .19) + .14 * side * load;
  if (cut) chest.rotation.y -= side * .48 * amount;
  head.rotation.set(-chest.rotation.x * .59, -chest.rotation.y * .63 - stance * .79, .039 * sin(t * 1.9) + .12 * follow);
  hair.rotation.set(.09 * sin(t * 5) + .23 * running + .52 * dash - .21 * brake,
    -.12 * sin(4 * t) - .46 * sweep + .27 * follow, .12 * cos(t * 4) + .25 * hurt);

  for (const { i, arm, hand, leg, shin, tails } of limbs) {
    const gait = sin(b.stride) * i * running;
    leg.rotation.x = -gait * (.52 + .18 * gait ** 4) - .18 * running - dash * i * .91 - i * .34 * amount;
    leg.rotation.x -= (tuck * .84 + i * air * .48) * (1 - dash) + brace * (.5 + .2 * i);
    leg.rotation.x -= .19 * rest + i * stance * .61 + brake * (.36 + i * .31) + amount * .08 + i * transfer * .14;
    leg.rotation.z = i * (.13 + .13 * amount + (heroId === "oni" ? .126 : .01) * rest);
    leg.rotation.y = i * (.19 * rest + .22 * follow);
    shin.rotation.x = running * (.19 + Math.max(0, cos(b.stride) * i) * 1.07) + (air * .23 + tuck * 1.06) * (1 - dash)
      + dash * (i > 0 ? .95 : .06) + amount * .29 + brace * .98 + .36 * rest + .71 * brake;
    leg.rotation.x -= sink * .63 + .23 * hurt + kneel * (i === 1 ? 1.26 : -.43);
    shin.rotation.x += sink * 1.14 + hurt * .46 + kneel * (i === 1 ? 1.04 : 1.25);

    // Hero-specific arm stances (Oni shoulders kanabo, Tengu slashes with both hands, Miko plants shakujo).
    const dualActive = heroId === "tengu" && i > 0;
    const guard = i < 0 ? (heroId === "oni" ? -.53 : heroId === "miko" ? -.32 : -.19) : .16;
    const mikoStaffPlant = heroId === "miko" && (vfx === "ward" || vfx === "nova") && i < 0 ? amount * (strike * 1.8 - .6) : 0;
    arm.rotation.x = gait * (heroId === "miko" ? .38 : .66) - .11 + guard * rest + .032 * breath - (i < 0 || dualActive ? (raise ? 2.32 : 1.35) : .48) * amount
      + dash * (i < 0 ? .88 : -1.45) + mikoStaffPlant;
    arm.rotation.y = i < 0 ? sweep * 1.31 : dualActive ? -sweep * 1.25 : -.26 * sweep;
    arm.rotation.z = i * (.245 + .12 * running + .06 * sin(t * 3) + .43 * air + .54 * amount);
    arm.rotation.z += i * 1.04 * (hurt - kneel);
    arm.rotation.x -= hurt * .86 - kneel * (i === 1 ? 1.4 : .3) + i * (tuck - .38 * air) + brace * .34;
    if (i < 0) arm.rotation.x += raise ? charge * .9 : overhead ? amount * (strike * 2.1 - 1.2) : cut ? .44 * side * amount : 0;
    arm.rotation.x += i * (.53 * blow + .22 * follow) + .17 * brake;
    arm.rotation.z += i * ((heroId === "miko" ? .32 : heroId === "oni" ? .24 : .135) * rest + .26 * load);
    if (finisher) arm.rotation.x -= .62 * load;
    if (prayer) arm.rotation.x -= (i > 0 ? 1.37 : -1) * amount;
    if (vfx === "beam") arm.rotation.z += i * .42 * charge;
    if (i > 0 && !dualActive) arm.rotation.y -= .48 * follow;
    if (dualActive) arm.rotation.x -= .44 * side * amount;
    hand.rotation.x = -.12 - running * .32 - amount * .29 - rest * (i < 0 ? .25 : .39) - load * .38 + follow * .29;
    for (let k = 0; k < tails.length; k++) {
      const joint = tails[k];
      joint.rotation.x = (k === 0 ? -.65 + running * .42 + dash * .26 : .048) + .12 * sin(t * 5.2 - k * .77 + i) + (k === 0 ? amount * .25 : 0);
      joint.rotation.y = k === 0 ? -.47 * i - .14 * sweep : .084 * sin(4 * t - k * .8) + .11 * follow - .1 * brake;
      joint.rotation.z = k === 0 ? i * .83 : .09 * cos(t * 4 - k * .79);
    }
  }

  // Tengu wings flap dynamically with running, jumping, dashing and attacks.
  if (wings) {
    const flap = sin(t * 5.1) * .17 + sin(t * 17) * air * .39 + .37 * load - .35 * follow + dash * .77;
    for (let idx = 0; idx < 2; idx++) {
      const i = sides[idx];
      wings[idx].rotation.set(.12 + running * .25 + dash * .4, i * (.38 + flap * .55), i * (-.12 + flap * .35));
    }
  }
  // Miko orbiting talismans float and expand when casting arts or wards.
  if (charms) {
    charms.rotation.z = t * 1.5 + Math.PI * 2 * smooth(p, 0, 1);
    const sc = 1 + amount * .45 + (b.boost ? .25 : 0);
    charms.scale.setScalar(sc);
  }

  const oniShoulder = heroId === "oni" ? -.75 * (1 - amount) : 0;
  sword.rotation.set(.68 + oniShoulder - amount * .5 + running * .92 + dash * 1.52 + (thrust ? amount * 1.55 : 0),
    -.62 + 1.76 * sweep, -.68 + amount * .8);
  blade.scale.set(1, 1, 1);
  blade.rotation.z = 0;
  blade.position.z = 0;
  if (sword2 && blade2) {
    sword2.rotation.set(.85 - amount * .55 + running * .7 + dash * 1.4, .55 - 1.55 * sweep, .62 - amount * .7);
    blade2.scale.set(1, 1, 1);
    blade2.position.z = 0;
  }

  if (rest) {
    if (heroId === "miko") _p1.set(-.91, 2.04, .99);
    else if (heroId === "oni") _p1.set(-1.03, 1.87, -.12);
    else _p1.set(-.84, .21 + .038 * breath, .86);
    root.localToWorld(_p1);
    sword.parent.worldToLocal(_p1).sub(sword.position);
    sword.quaternion.slerp(_q1.setFromUnitVectors(_zAxis, _p1.normalize()), rest);
  }
  if (thrust || raise) {
    if (thrust) _p1.set(-.56 * load, 1.14 + .46 * load, 2.8);
    else _p1.set(-.71, prayer ? 1.72 : 2.96 - 1.7 * drive, .38 + drive * 1.16);
    root.localToWorld(_p1);
    sword.parent.worldToLocal(_p1).sub(sword.position);
    sword.quaternion.slerp(_q1.setFromUnitVectors(_zAxis, _p1.normalize()), amount);
  } else if (motion) {
    const aimWeight = cut ? amount : 1 - smooth(Math.abs(offset), .009, overhead ? .075 : .094);
    const reach = motion.contact ?? (motion.step > 0 ? 1.72 : Math.min(3, motion.reach));
    const arc = cut ? side * ((strike - .5) * 2.8 + .36 * follow) : .27 * blow;
    _p1.set(sin(arc) * reach, cut ? 1.02 - .27 * side - .5 * transfer : 1.02 - .39 * follow, cos(arc) * reach);
    if (overhead && offset < 0) {
      _p2.set(0, 3.4, .6);
      root.localToWorld(_p2);
      sword.parent.worldToLocal(_p2).sub(sword.position);
      sword.quaternion.slerp(_q1.setFromUnitVectors(_zAxis, _p2.normalize()), amount);
    }
    root.localToWorld(_p1);
    sword.parent.worldToLocal(_p1).sub(sword.position);
    const length = _p1.length();
    sword.quaternion.slerp(_q1.setFromUnitVectors(_zAxis, _p1.normalize()), aimWeight);
    blade.scale.z += aimWeight * T.MathUtils.clamp((length - .9) / .76, 0, .5);
    blade.scale.x = blade.scale.y = 1 + (heroId === "oni" ? .28 : .45) * aimWeight;
    blade.position.z = .14 * (1 - blade.scale.z);
  }

  if (model.blendStart !== undefined && !finale) {
    const mix = 1 - smooth(t - model.blendStart, -.008, .05);
    if (mix && !motion?.contact) {
      for (const { node, start } of model.transition) node.quaternion.slerp(start, mix);
    } else model.blendStart = undefined;
  }
  if (finale > 0) {
    const k = smooth(finale, 0, .4);
    const salute = smooth(finale, .32, .82) - smooth(finale, .87, 1.36);
    const settle = (node, x, y, z) => node.rotation.set(
      node.rotation.x * (1 - k) + x * k, node.rotation.y * (1 - k) + y * k, node.rotation.z * (1 - k) + z * k);
    root.position.y *= 1 - k;
    root.rotation.y += Math.atan2(sin(b.facing - root.rotation.y), cos(b.facing - root.rotation.y)) * k;
    hips.position.y = hips.position.y * (1 - k) + .79 * k;
    settle(hips, 0, 0, 0);
    settle(chest, .08 + .027 * sin(finale * 4) - .16 * salute, -.23 + .36 * salute, -.05);
    settle(head, -.12, .33 + .035 * cos(finale * 3), .045);
    settle(hair, .26 + .19 * sin(finale * 6), -.53 + .22 * cos(finale * 4), .15 * sin(finale * 5));
    for (const { i, arm, hand, leg, shin, tails } of limbs) {
      settle(leg, -.22 + i * .18, 0, i * .26);
      settle(shin, .44, 0, 0);
      const armX = heroId === "oni" && i < 0 ? -1.45 : heroId === "miko" && i < 0 ? -.45 : (i < 0 ? -.78 : .51);
      settle(arm, armX, 0, i * (i < 0 ? .76 : .48));
      settle(hand, i < 0 ? -.38 : -.28, 0, 0);
      tails.forEach((joint, j) => {
        const wind = finale * 5 - j * .88 + i * .58;
        settle(joint, (j ? .03 : .22) + .18 * sin(wind), j ? .11 * cos(wind) : -.96 - i * .29,
          j ? .12 * sin(wind) : i * .87);
      });
    }
    if (wings) {
      for (let idx = 0; idx < 2; idx++) {
        const i = sides[idx];
        settle(wings[idx], .15, i * .12, i * (.28 + .08 * sin(finale * 4)));
      }
    }
    if (sword2) settle(sword2, -.56, .82, .8);
    const targetTip = heroId === "oni" ? [-.75, 1.55 + salute, -.25] : heroId === "miko"
      ? [-.82, 1.48 + salute, .55] : [-1.32 + .58 * salute, .42 + 1.68 * salute, .68];
    _p1.set(targetTip[0], targetTip[1], targetTip[2]);
    root.localToWorld(_p1);
    sword.parent.worldToLocal(_p1).sub(sword.position);
    sword.quaternion.slerp(_q1.setFromUnitVectors(_zAxis, _p1.normalize()), k);
    blade.scale.lerp(_one, k);
    blade.rotation.z = 1.1 * k;
    blade.position.z *= 1 - k;
  }
  // Plant the supporting sandal without lifting the airborne leg or altering stride timing.
  if (!b.y && running < 1 && !finale) {
    let floor = Infinity;
    for (const { leg, shin } of limbs) {
      _p1.set(0, -.446, .04).applyQuaternion(shin.quaternion).add(shin.position)
        .applyQuaternion(leg.quaternion).add(leg.position).applyQuaternion(hips.quaternion);
      floor = Math.min(floor, _p1.y + hips.position.y);
    }
    hips.position.y -= floor * (1 - running);
  }
  updateTailBatch(model);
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
