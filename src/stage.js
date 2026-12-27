import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { lanternGeometry, paintedMaterial } from "./models.js";

const tau = Math.PI * 2;
const COURTYARD_SIZE = 1024;
const MIST_SIZE = 1024;

function texture(size, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d"), size);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function courtyard(c, s) {
  const scale = s / 2048;
  c.save();
  c.scale(scale, scale);
  const full = 2048, r = full / 2;
  c.translate(r, r);
  const gradient = c.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [t, color] of [[0, "#57759f"], [.58, "#394f79"], [.9, "#2c4268"], [1, "#aecfed"]]) gradient.addColorStop(t, color);
  c.fillStyle = gradient;
  c.fillRect(-r, -r, full, full);
  for (let i = -12; i < 12; i++) for (let j = -12; j < 12; j++) {
    const x = i * 126 + (j % 2) * 63, y = j * 92;
    c.fillStyle = Math.random() > .55 ? "#c0e9ff0e" : "#132b5012";
    c.fillRect(x, y, 125, 91);
    c.strokeStyle = "#2d487c65";
    c.strokeRect(x, y, 126, 92);
    c.strokeStyle = "#f6ffff40";
    c.strokeRect(x + 1.5, y + 1.5, 123, 89);
  }
  // Tiled stone grain pattern replaces 62,000 individual fillRect calls with one fill.
  const grain = document.createElement("canvas");
  grain.width = grain.height = 256;
  const gc = grain.getContext("2d");
  gc.fillStyle = "#e7fbff26";
  for (let i = 0; i < 650; i++) gc.fillRect(Math.random() * 256, Math.random() * 256, Math.random() * 5, Math.random() * 2);
  gc.fillStyle = "#24376e24";
  for (let i = 0; i < 650; i++) gc.fillRect(Math.random() * 256, Math.random() * 256, Math.random() * 5, Math.random() * 2);
  const pattern = c.createPattern(grain, "repeat");
  if (pattern) {
    c.fillStyle = pattern;
    c.fillRect(-r, -r, full, full);
  }

  function mark(width) {
    c.lineWidth = width + 3;
    c.strokeStyle = "#14284b52";
    c.stroke();
    c.lineWidth = width;
    c.strokeStyle = "#ffdc8b32";
    c.stroke();
  }
  for (const radius of [205, 219, 474, 478, 801, 809, 849, 952]) {
    c.beginPath(); c.arc(0, 0, radius, 0, tau);
    mark(radius === 801 ? 5 : 2);
  }
  function flower(x, y, size) {
    c.save(); c.translate(x, y);
    for (let i = 0; i < 5; i++) {
      c.rotate(tau / 5);
      c.beginPath(); c.moveTo(0, 0);
      c.bezierCurveTo(-size, size * .47, -size * .28, size * 1.28, 0, size * .95);
      c.bezierCurveTo(size * .28, size * 1.28, size, size * .47, 0, 0);
      mark(3);
    }
    c.restore();
  }
  flower(0, 0, 161);
  for (let k = 0; k < 108; k++) {
    c.rotate(tau / 108);
    c.beginPath(); c.arc(825, 0, k % 9 === 0 ? 11 : 5, 0, tau); mark(2);
    if (k % 27 === 0) {
      c.beginPath(); c.moveTo(211, 0); c.lineTo(565, 14); c.lineTo(799, 0); c.lineTo(565, -14); c.closePath(); mark(3);
    }
    if (k % 9 === 4) flower(643, 0, 42);
  }
  function pool(x, y, w, h, color) {
    c.save(); c.translate(x, y); c.scale(w, h);
    const light = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, color); light.addColorStop(1, color.slice(0, 7) + "00");
    c.fillStyle = light; c.fillRect(-1, -1, 2, 2); c.restore();
  }
  c.globalCompositeOperation = "screen";
  pool(-126, -400, 345, 927, "#9bdaff66");
  c.fillStyle = "#b5e3ff1b";
  for (let i = 0; i < 900; i++) {
    const y = Math.random() * full - r, x = -126 + (Math.random() - .5) * 430 + y * .14;
    c.fillRect(x, y, Math.random() * 88, Math.random() * 3.5);
  }
  for (let k = 0; k < 8; k++) {
    c.rotate(tau / 8);
    c.save(); c.rotate(tau / 16);
    pool(937, 0, 316, 151, "#ff83209f");
    pool(961, 0, 142, 81, "#ffd175b8");
    c.fillStyle = "#ffbd6424";
    for (let j = 0; j < 75; j++) c.fillRect(942 - Math.random() * 216, Math.random() * 115 - 61, 2.5, Math.random() * 22);
    c.restore();
  }
  c.globalCompositeOperation = "source-over";
  // Batch snow rim droplets into two layered path fills instead of 3,600 separate fills.
  c.fillStyle = "#dfedff44";
  for (let layer = 0; layer < 2; layer++) {
    c.beginPath();
    const count = 900;
    for (let k = 0; k < count; k++) {
      const a = (k + layer * .5) * tau / count;
      const dist = r - Math.random() * (49 + 25 * Math.sin(k * .16));
      const rad = 4 + Math.random() * 28;
      const cx = dist * Math.cos(a), cy = dist * Math.sin(a);
      c.moveTo(cx + rad, cy);
      c.arc(cx, cy, rad, 0, tau);
    }
    c.fill();
  }
  c.restore();
}

function makeCloudStamp(color) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "#829ddd00");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return cv;
}

function makeTreeStamp() {
  const cv = document.createElement("canvas");
  cv.width = 44; cv.height = 66;
  const g = cv.getContext("2d");
  g.translate(22, 0);
  for (let k = 0; k < 4; k++) {
    const w = 20 - k * 4;
    g.fillStyle = "#20356596";
    g.beginPath(); g.moveTo(-w, 0); g.lineTo(0, 31); g.lineTo(w, 0); g.fill();
    g.fillStyle = "#e7efffbb";
    g.beginPath(); g.moveTo(-w, 3); g.lineTo(0, 31); g.lineTo(w * .6, 6); g.lineTo(-3, 12); g.fill();
    g.translate(0, 10);
  }
  return cv;
}

function drawMist(c, s) {
  const scale = s / 1536;
  const full = 1536;
  c.save();
  c.scale(scale, scale);
  c.fillStyle = "#829ddd";
  c.fillRect(0, 0, full, full);
  const brightCloud = makeCloudStamp("#cedeff64");
  const darkCloud = makeCloudStamp("#334c947a");
  for (let j = 0; j < 280; j++) {
    const a = j * 2.4, rad = full * .4 * Math.sqrt(Math.random());
    const x = full * .5 + rad * Math.sin(a), y = full * .5 + rad * Math.cos(a);
    c.drawImage(j % 3 ? brightCloud : darkCloud, x - 118, y - 118, 236, 236);
  }
  const tree = makeTreeStamp();
  c.translate(full / 2, full / 2);
  for (let row = 0; row < 13; row++) {
    for (let j = 0; j < 88; j++) {
      c.rotate(tau / 88);
      const y = 610 - row * 37 + 12 * Math.sin(j * 3 + row);
      const sx = .6 + .4 * Math.random();
      c.drawImage(tree, -22 * sx, y, 44 * sx, 66);
    }
    c.rotate(.035);
  }
  c.restore();
}

let cachedHalo = null;
let cachedCourtyard = null;
let cachedMist = null;
let cachedSun = null;

export function halo() {
  if (cachedHalo) return cachedHalo;
  cachedHalo = texture(128, c => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [t, a] of [[0, 1], [.24, .7], [.59, .21], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`);
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  return cachedHalo;
}

export function warmCourtyardTexture() {
  if (!cachedCourtyard) cachedCourtyard = texture(COURTYARD_SIZE, courtyard);
  return cachedCourtyard;
}

export function warmMistTexture() {
  if (!cachedMist) cachedMist = texture(MIST_SIZE, drawMist);
  return cachedMist;
}

export function warmSunTexture() {
  if (!cachedSun) {
    cachedSun = texture(256, c => {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
      for (const [t, color] of [[0, "#ffffff"], [.29, "#fff8bf"], [.3, "#ffbd57ed"], [.53, "#ff791e71"], [1, "#ff813600"]]) g.addColorStop(t, color);
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    });
  }
  return cachedSun;
}

const skyBitmaps = [null, null];
let skyPromises = null;

function decodeSky(name, index) {
  return fetch("/" + name + ".webp")
    .then(r => r.ok ? r.blob() : null)
    .then(blob => blob && typeof createImageBitmap === "function"
      ? createImageBitmap(blob, { imageOrientation: "flipY" })
      : null)
    .then(bmp => {
      if (bmp) skyBitmaps[index] = bmp;
      return bmp;
    })
    .catch(() => null);
}

export function preloadSkies() {
  if (!skyPromises) {
    skyPromises = ["valley", "hall"].map((name, i) => decodeSky(name, i));
  }
  return skyPromises;
}

function makePlaceholderSkyTex() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 2;
  const g = cv.getContext("2d");
  g.fillStyle = "#101a44";
  g.fillRect(0, 0, 2, 2);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.repeat.x = -.92;
  tex.offset.x = .96;
  return tex;
}

function makeSkyTexFromImage(image, isBitmap) {
  const tex = new T.Texture(image);
  tex.colorSpace = T.SRGBColorSpace;
  tex.flipY = !isBitmap;
  tex.repeat.x = -.92;
  tex.offset.x = .96;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function buildEdgeGeometry() {
  const parts = [];
  const col = new T.Color();
  for (const [y, h, r, color] of [[-.08, .15, 18, 0xaac8f1], [-.19, .075, 17.98, 0xf5ba59], [-.54, .63, 17.95, 0x354679]]) {
    const g = new T.CylinderGeometry(r, r, h, 72);
    g.deleteAttribute("uv");
    g.translate(0, y, 0);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    col.set(color);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = col.r; colors[i + 1] = col.g; colors[i + 2] = col.b;
    }
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged;
}

export function stage(scene, glow) {
  scene.background = new T.Color(0x070e37);
  scene.fog = new T.FogExp2(0x829ddd, .021);
  const light = new T.DirectionalLight(0xffefdf, 2.05);
  light.position.set(-6, 10, 5);
  const rim = new T.DirectionalLight(0x99deff, 2.5);
  rim.position.set(4, 3, -7);
  scene.add(light, rim, new T.HemisphereLight(0xe6edff, 0xbea6cf, 1.8));

  const sky = new T.Group();
  const washed = { value: 0 }, sunrise = { value: 0 };
  const source = { value: new T.Vector3() }, spread = { value: 0 };

  function injectLandscape(shader) {
    Object.assign(shader.uniforms, { washed, sunrise, source, spread });
    shader.vertexShader = "varying vec3 direction;\n" + shader.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\ndirection=mvPosition.xyz;");
    shader.fragmentShader = "uniform float washed, sunrise, spread; uniform vec3 source; varying vec3 direction;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
      float light=dot(outgoingLight,vec3(.21,.72,.07));
      outgoingLight=mix(outgoingLight,vec3(light),washed);
      float warmth=sunrise;
      if(spread>0.) {
        float d=distance(normalize(direction),source);
        warmth+=1.7*(1.-sunrise)*(1.-smoothstep(.0,spread,d));
      }
      outgoingLight+=warmth*vec3(.45,.116,.033)*(.36+light);
      #include <opaque_fragment>`);
  }

  function landscape(map, options, cacheKey) {
    const mat = new T.MeshBasicMaterial({ map, ...options });
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = injectLandscape;
    return mat;
  }

  const skyNames = ["valley", "hall"];
  const skies = skyNames.map((_, i) => skyBitmaps[i] ? makeSkyTexFromImage(skyBitmaps[i], true) : makePlaceholderSkyTex());
  const skyMaterials = [];
  const neighborUniforms = [{ value: skies[1] }, { value: skies[0] }];
  for (let i = 0; i < 2; i++) {
    const half = new T.CylinderGeometry(54, 54, 56, 48, 1, true, (i + .5) * Math.PI, Math.PI);
    const neighborUniform = neighborUniforms[i];
    const material = new T.MeshBasicMaterial({ map: skies[i], side: T.BackSide, fog: false });
    material.customProgramCacheKey = () => "landscape-sky-half";
    material.onBeforeCompile = shader => {
      injectLandscape(shader);
      shader.uniforms.neighbor = neighborUniform;
      shader.fragmentShader = "uniform sampler2D neighbor;\n" + shader.fragmentShader.replace("#include <map_fragment>", `
        #include <map_fragment>
        float edge=min(vMapUv.x,1.-vMapUv.x);
        if(edge<.08) {
          vec2 other=vMapUv+vec2(vMapUv.x<.5?.92:-.92,0.);
          diffuseColor.rgb=mix(texture2D(neighbor,other).rgb,diffuseColor.rgb,smoothstep(0.,.08,edge));
        }`).replace("#include <opaque_fragment>", `
        outgoingLight=mix(vec3(.219,.328,.72),outgoingLight,smoothstep(.0,.25,vMapUv.y));
        outgoingLight=mix(outgoingLight,vec3(.00212,.00439,.0382),smoothstep(.88,1.,vMapUv.y));
        #include <opaque_fragment>`);
    };
    skyMaterials.push(material);
    const backdrop = new T.Mesh(half, material);
    backdrop.position.y = 10.5;
    sky.add(backdrop);
  }
  const promises = preloadSkies();
  for (let i = 0; i < 2; i++) {
    if (skyBitmaps[i]) continue;
    promises[i].then(bmp => {
      const replace = (img, isBitmap) => {
        const old = skies[i];
        const next = makeSkyTexFromImage(img, isBitmap);
        skies[i] = next;
        skyMaterials[i].map = next;
        neighborUniforms[1 - i].value = next;
        old.dispose();
      };
      if (bmp) replace(bmp, true);
      else new T.TextureLoader().load("/" + skyNames[i] + ".webp", loaded => replace(loaded.image, false));
    });
  }
  sky.rotation.y = -.31;
  scene.add(sky);

  const mistTex = warmMistTexture();
  const mist = new T.Mesh(new T.CircleGeometry(60, 48), landscape(mistTex, { fog: false }, "landscape-nofog"));
  mist.rotation.x = -Math.PI / 2;
  mist.position.y = -17.36;
  sky.add(mist);

  const sunTex = warmSunTexture();
  const sun = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, fog: false, map: sunTex }));
  sun.scale.set(28, 28, 1);
  scene.add(sun);

  const courtyardTex = warmCourtyardTexture();
  const base = new T.Mesh(new T.CircleGeometry(18, 72), landscape(courtyardTex, {}, "landscape-fog"));
  base.rotation.x = -Math.PI / 2;
  scene.add(base);

  const edgeMesh = new T.Mesh(buildEdgeGeometry(), paintedMaterial);
  scene.add(edgeMesh);

  // Batch all 8 lanterns and their 8 flames into 2 InstancedMeshes (16 draw calls -> 2),
  // pre-populating instanceColor so they share shader programs with bells and additive halos.
  const lanternBatch = new T.InstancedMesh(lanternGeometry(), paintedMaterial, 8);
  lanternBatch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  lanternBatch.frustumCulled = false;
  scene.add(lanternBatch);

  const fireMat = new T.MeshBasicMaterial({
    color: 0xff9635, map: glow, transparent: true,
    blending: T.AdditiveBlending, opacity: .72, depthWrite: false,
  });
  const fireBatch = new T.InstancedMesh(new T.PlaneGeometry(2.45, 2.45), fireMat, 8);
  fireBatch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  fireBatch.frustumCulled = false;
  scene.add(fireBatch);

  const white = new T.Color(0xffffff);
  const postMeta = [];
  const postMat4 = new T.Matrix4();
  const fireDummy = new T.Object3D();
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * tau / 8;
    const x = Math.sin(a) * 17, z = Math.cos(a) * 17;
    const rotY = a + Math.PI;
    postMat4.makeRotationY(rotY).setPosition(x, 0, z);
    // Flame sits at local (0, 1.26, 0.32) of the rotated lantern post.
    const fx = x + Math.sin(rotY) * .32;
    const fz = z + Math.cos(rotY) * .32;
    postMeta.push({
      pos: new T.Vector3(x, 0, z),
      matrix: postMat4.clone(),
      fx, fy: 1.26, fz,
    });
    lanternBatch.setMatrixAt(i, postMeta[i].matrix);
    lanternBatch.setColorAt(i, white);
    fireDummy.position.set(fx, 1.26, fz);
    fireDummy.updateMatrix();
    fireBatch.setMatrixAt(i, fireDummy.matrix);
    fireBatch.setColorAt(i, white);
  }
  lanternBatch.count = 8;
  fireBatch.count = 8;
  lanternBatch.instanceMatrix.needsUpdate = true;
  lanternBatch.instanceColor.needsUpdate = true;
  fireBatch.instanceMatrix.needsUpdate = true;
  fireBatch.instanceColor.needsUpdate = true;

  // Animate all 1,700 snow particles in the vertex shader (zero CPU loop & zero per-frame GPU upload).
  const snowCount = 1700;
  const dust = new Float32Array(snowCount * 3);
  const speeds = new Float32Array(snowCount);
  for (let k = 0; k < snowCount; k++) {
    const i = k * 3;
    dust[i] = Math.random() * 46 - 23;
    dust[i + 1] = Math.random() * 14;
    dust[i + 2] = Math.random() * 46 - 23;
    speeds[k] = .84 + ((i + 1) % 7) * .15;
  }
  const snowGeo = new T.BufferGeometry();
  snowGeo.setAttribute("position", new T.BufferAttribute(dust, 3));
  snowGeo.setAttribute("aSpeed", new T.BufferAttribute(speeds, 1));
  const snowTime = { value: 0 };
  const snowMat = new T.PointsMaterial({
    color: 0xefefff, size: .075, map: glow, transparent: true, opacity: .79, depthWrite: false,
  });
  snowMat.customProgramCacheKey = () => "snow-points";
  snowMat.onBeforeCompile = shader => {
    shader.uniforms.uSnowTime = snowTime;
    shader.vertexShader = "attribute float aSpeed; uniform float uSnowTime;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", `
        vec3 transformed = vec3(position.x, mod(position.y - uSnowTime * aSpeed, 14.0), position.z);`);
  };
  const snow = new T.Points(snowGeo, snowMat);
  scene.add(snow);

  const morning = new T.Color(0xffb789);
  const ray = new T.Vector3(), delta = new T.Vector3();

  const update = (dt, cam, finale, slow, hero, falling, lastBell) => {
    sky.position.copy(cam.position);
    mist.rotation.z += dt * .008;
    washed.value = slow ? .81 : 0;
    const dawn = T.MathUtils.smoothstep(finale, .33, 1.42);
    spread.value = lastBell && dawn < 1 ? Math.max(0, finale - .27) * 2 : 0;
    if (spread.value) source.value.set(lastBell.x, 1.2, lastBell.z).applyMatrix4(cam.matrixWorldInverse).normalize();
    sunrise.value = dawn;
    sun.visible = finale > 0;
    if (sun.visible) {
      sun.material.opacity = dawn;
      sun.position.set(-5, 3 + dawn * (cam.aspect < .87 ? 14 : 6), -36).applyQuaternion(cam.quaternion).add(cam.position);
    }
    scene.fog.color.set(0x829ddd).lerp(morning, dawn);
    for (const half of sky.children) half.material.color.setRGB(1 + dawn * .64, 1 - dawn * .14, 1 - dawn * .24);
    light.color.setRGB(1 + dawn * .65, .9 - dawn * .08, .81 - dawn * .21);
    snowTime.value += dt;
    snow.rotation.y += dt * .014;
    fireMat.opacity = falling ? .08 : .72;

    const length = ray.subVectors(hero, cam.position).setY(0).length();
    ray.normalize();
    let count = 0;
    fireDummy.quaternion.copy(cam.quaternion);
    for (let i = 0; i < 8; i++) {
      const m = postMeta[i];
      delta.subVectors(m.pos, cam.position).setY(0);
      const depth = delta.dot(ray);
      if (delta.lengthSq() > 31 && (depth < 0 || depth > length || Math.abs(delta.x * ray.z - delta.z * ray.x) > 3)) {
        lanternBatch.setMatrixAt(count, m.matrix);
        fireDummy.position.set(m.fx, m.fy, m.fz);
        fireDummy.updateMatrix();
        fireBatch.setMatrixAt(count, fireDummy.matrix);
        count++;
      }
    }
    lanternBatch.count = count;
    fireBatch.count = count;
    lanternBatch.visible = count > 0;
    fireBatch.visible = count > 0;
    if (count > 0) {
      lanternBatch.instanceMatrix.clearUpdateRanges();
      lanternBatch.instanceMatrix.addUpdateRange(0, count * 16);
      lanternBatch.instanceMatrix.needsUpdate = true;
      fireBatch.instanceMatrix.clearUpdateRanges();
      fireBatch.instanceMatrix.addUpdateRange(0, count * 16);
      fireBatch.instanceMatrix.needsUpdate = true;
    }
  };
  update.textures = [courtyardTex, mistTex, sunTex, ...skies];
  update.warmObjects = [sun];
  return update;
}
