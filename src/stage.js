import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { lanternGeometry, paintedMaterial } from "./models.js";

const tau = Math.PI * 2;
function texture(size, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d"), size);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

let cachedHalo = null;

export function halo() {
  if (cachedHalo) return cachedHalo;
  cachedHalo = texture(128, c => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [t, a] of [[0, 1], [.24, .7], [.59, .21], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`);
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  return cachedHalo;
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

// Screen-space drift, with depth testing to put each bank behind the correct silhouettes.
function titleAir(scene) {
  const time = { value: 0 }, size = { value: new T.Vector2() }, mouse = { value: new T.Vector2() };
  const face = { value: new T.Vector2() }, fade = { value: 1 };
  const objects = [];
  for (const far of [true, false]) {
    const layer = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time, size, mouse, fade },
      vertexShader: `
        uniform vec2 size, mouse;
        varying vec2 p;
        varying float height;
        void main() {
          bool portrait=size.x<.87*size.y;
          vec4 depth=projectionMatrix*vec4(0.,0.,-${far ? "26." : "(portrait?13.:10.)"},1.);
          vec2 screen=vec2(position.x,position.y*.23+${far ? "(portrait?.34:.56)" : "(portrait?.08:-.035)"}) + 2.*mouse*${far ? "2." : "6."}/size;
          screen.y-=projectionMatrix[2][1];
          gl_Position=vec4(screen*depth.w,depth.z,depth.w);
          // Fade above the paving before its depth test can slice the mist.
          vec2 ray=(screen+projectionMatrix[2].xy)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
          height=cameraPosition.y/depth.w+dot(viewMatrix[1].xyz,vec3(ray,-1.));
          p=position.xy;
        }`,
      fragmentShader: `
        uniform float fade, time;
        uniform vec2 size;
        varying vec2 p;
        varying float height;
        float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
        float noise(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
        void main() {
          vec2 q=vec2(p.x*size.x*.5+time*${far ? "14." : "34."},p.y*size.y*.115);
          q.y+=${far ? "7." : "12."}*sin(q.x*${far ? ".021" : ".011"});
          q=mat2(.985,.174,-.174,.985)*q/${far ? "vec2(74.,21.)" : "vec2(150.,34.)"};
          float n=.64*noise(q)+.36*noise(q*2.03+vec2(7.1,3.7));
          float edge=(1.-smoothstep(.2,1.,abs(p.y)))*(1.-smoothstep(.76,1.,abs(p.x)));
          float a=smoothstep(${far ? ".40,.72" : ".30,.78"},n)*edge*fade*smoothstep(.001,.031,height);
          gl_FragColor=vec4(.93,.97,1.,a*${far ? "(size.x<.87*size.y?.76:.62)" : ".60"});
        }`,
    }));
    layer.frustumCulled = false;
    layer.renderOrder = far ? -2 : -1;
    objects.push(layer);
  }
  const flakes = new T.InstancedMesh(new T.PlaneGeometry(), new T.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { time, size, mouse, face, fade },
    vertexShader: `
      uniform float time, fade;
      uniform vec2 size, mouse, face;
      varying float alpha;
      varying vec2 at;
      void main() {
        float i=float(gl_InstanceID);
        float diameter=8.+14.*sqrt(fract(i*.618));
        vec2 pos=vec2((i+.5)*size.x/18.,mod(fract(i*.618)*size.y+time*(60.+mod(i*17.9,51.)),size.y+24.)-12.);
        pos.x+=12.*sin(i+time*.63);
        pos+=18.*mouse*vec2(1.,-1.);
        alpha=fade*(.25+.25*sqrt(fract(i*.73)))*smoothstep(131.,157.,distance(pos,face));
        at=position.xy*2.;
        vec2 center=(2.*pos/size-1.)*vec2(1.,-1.);
        gl_Position=vec4(center+position.xy*diameter*2./size,0.,1.);
      }`,
    fragmentShader: `
      varying float alpha;
      varying vec2 at;
      void main() { gl_FragColor=vec4(.89,.96,1.,alpha*(1.-smoothstep(.12,1.,dot(at,at)))); }`,
  }), 18);
  flakes.frustumCulled = false;
  flakes.renderOrder = 7;
  objects.push(flakes);
  scene.add(...objects);
  const head = new T.Vector3();
  return (dt, cam, title, hero) => {
    for (const o of objects) o.visible = !!title && title.turn < .42;
    if (!flakes.visible) return;
    const { width, height } = cam.view;
    time.value += dt;
    size.value.set(width, height);
    mouse.value.set(-10 * title.dx, 20 * title.dy);
    fade.value = 1 - T.MathUtils.smoothstep(title.turn, .02, .42);
    hero.head.getWorldPosition(head).project(cam);
    face.value.set((1 + head.x) * width / 2, (1 - head.y) * height / 2);
  };
}

export async function stage(scene, glow, courtyardTex, mistTex, skies, nextFrame) {
  scene.background = new T.Color(0x070e37);
  scene.fog = new T.FogExp2(0x829ddd, .021);
  const light = new T.DirectionalLight(0xffefdf, 2.05);
  light.position.set(-6, 10, 5);
  const rim = new T.DirectionalLight(0x99deff, 2.5);
  rim.position.set(4, 3, -7);
  scene.add(light, rim, new T.HemisphereLight(0xe6edff, 0xbea6cf, 1.8));

  const sky = new T.Group();
  // Let early depth testing reject the landscape behind the courtyard and actors.
  sky.renderOrder = 2;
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

  for (const skyMap of skies) {
    skyMap.repeat.x = -.92;
    skyMap.offset.x = .96;
  }
  const dawnCenter = { value: new T.Vector2() };
  const neighborUniforms = [{ value: skies[1] }, { value: skies[0] }];
  for (let i = 0; i < 2; i++) {
    const half = new T.CylinderGeometry(54, 54, 56, 48, 1, true, (i + .5) * Math.PI, Math.PI);
    const neighborUniform = neighborUniforms[i];
    const material = new T.MeshBasicMaterial({ map: skies[i], side: T.BackSide, fog: false });
    material.customProgramCacheKey = () => "landscape-sky-half";
    material.onBeforeCompile = shader => {
      injectLandscape(shader);
      shader.uniforms.neighbor = neighborUniform;
      shader.uniforms.dawnCenter = dawnCenter;
      shader.fragmentShader = "uniform vec2 dawnCenter; uniform sampler2D neighbor;\n" + shader.fragmentShader.replace("#include <map_fragment>", `
        #include <map_fragment>
        float edge=min(vMapUv.x,1.-vMapUv.x);
        if(edge<.08) {
          vec2 other=vMapUv+vec2(vMapUv.x<.5?.92:-.92,0.);
          diffuseColor.rgb=mix(texture2D(neighbor,other).rgb,diffuseColor.rgb,smoothstep(0.,.08,edge));
        }`).replace("#include <opaque_fragment>", `
        outgoingLight=mix(vec3(.219,.328,.72),outgoingLight,smoothstep(.0,.25,vMapUv.y));
        outgoingLight=mix(outgoingLight,vec3(.00212,.00439,.0382),smoothstep(.88,1.,vMapUv.y));
        if(sunrise>0.) {
          vec2 ray=direction.xy/(-direction.z);
          float r=distance(ray,dawnCenter);
          float sky=smoothstep(.705,.758,vMapUv.y)*smoothstep(.045,.155,diffuseColor.b);
          float haze=exp(-135.*r*r)*(1.-smoothstep(.09,.16,r));
          outgoingLight+=sunrise*sky*(vec3(1.,.36,.086)*haze+vec3(1.,.85,.46)*exp(-1000.*r*r));
        }
        #include <opaque_fragment>`);
    };
    const backdrop = new T.Mesh(half, material);
    backdrop.position.y = 10.5;
    sky.add(backdrop);
  }
  sky.rotation.y = -.31;
  scene.add(sky);

  const mist = new T.Mesh(new T.CircleGeometry(60, 48), landscape(mistTex, { fog: false }, "landscape-nofog"));
  mist.rotation.x = -Math.PI / 2;
  mist.position.y = -17.36;
  sky.add(mist);

  const base = new T.Mesh(new T.CircleGeometry(18, 72), landscape(courtyardTex, {}, "landscape-fog"));
  base.renderOrder = 1;
  base.rotation.x = -Math.PI / 2;
  scene.add(base);

  await nextFrame();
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
      bounds: new T.Sphere(new T.Vector3(fx, 1.26, fz), 2),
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

  const air = titleAir(scene);
  const morning = new T.Color(0xffb789);
  const gloomFog = new T.Color(0x160912);
  const ray = new T.Vector3(), delta = new T.Vector3();

  fireBatch.instanceColor.setUsage(T.DynamicDrawUsage);
  const update = (dt, cam, finale, slow, hero, falling, lastBell, reduced, frustum, title, rig, defeat = 0) => {
    if (reduced) dt = 0;
    air(dt, cam, reduced ? null : title, rig);
    snow.visible = !reduced;
    sky.rotation.y = -.31 + (title ? title.dx * 40 * Math.tan(cam.fov * Math.PI / 360) / cam.view.height : 0);
    sky.position.copy(cam.position);
    mist.rotation.z += dt * .008;
    const gloom = defeat > 0 ? (reduced ? .88 : T.MathUtils.smoothstep(defeat, 0, .85)) : 0;
    washed.value = slow ? .81 : gloom * .88;
    const dawn = reduced ? (finale > 0 ? 1 : 0) : T.MathUtils.smoothstep(finale, .22, 1.35);
    spread.value = !reduced && lastBell && dawn < 1 ? Math.max(0, finale - .22) * 2.3 : 0;
    if (spread.value) source.value.set(lastBell.x, 1.2, lastBell.z).applyMatrix4(cam.matrixWorldInverse).normalize();
    sunrise.value = dawn * 1.15;
    if (dawn) {
      // Only the sky above the painted ridge receives the glow.
      const portrait = cam.aspect < .87;
      if (!reduced) sky.position.y -= dawn * (portrait ? 20 : 11);
      dawnCenter.value.set(portrait ? 0 : .08, (portrait ? .24 : .34) * dawn);
    }
    scene.fog.color.set(0x829ddd).lerp(morning, dawn).lerp(gloomFog, gloom * .88);
    for (const half of sky.children) {
      half.material.color.setRGB(
        (1 + dawn * .72) * (1 - gloom * .42),
        (1 - dawn * .12) * (1 - gloom * .62),
        (1 - dawn * .22) * (1 - gloom * .55),
      );
    }
    light.color.setRGB(
      (1 + dawn * .72) * (1 - gloom * .38),
      (.9 - dawn * .06) * (1 - gloom * .62),
      (.81 - dawn * .18) * (1 - gloom * .54),
    );
    snowTime.value += dt * (1 - gloom * .55);
    snow.rotation.y += dt * .014;
    fireMat.opacity = falling ? .08 / .72 : Math.max(.22, 1 - gloom * .72);
    const t = snowTime.value;

    const length = ray.subVectors(hero, cam.position).setY(0).length();
    ray.normalize();
    let count = 0;
    fireDummy.quaternion.copy(cam.quaternion);
    for (let i = 0; i < 8; i++) {
      const m = postMeta[i];
      if (!frustum.intersectsSphere(m.bounds)) continue;
      delta.subVectors(m.pos, cam.position).setY(0);
      const depth = delta.dot(ray);
      if (delta.lengthSq() > 31 && (depth < 0 || depth > length || Math.abs(delta.x * ray.z - delta.z * ray.x) > 3)) {
        lanternBatch.setMatrixAt(count, m.matrix);
        fireDummy.position.set(m.fx, m.fy, m.fz);
        fireDummy.updateMatrix();
        fireBatch.setMatrixAt(count, fireDummy.matrix);
        const intensity = .72 + .07 * Math.sin(t * 7.3 + i) + .05 * Math.sin(t * 13.1 + i * 2.4);
        fireBatch.instanceColor.setXYZ(count, intensity, intensity, intensity);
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
      fireBatch.instanceColor.needsUpdate = true;
      fireBatch.instanceMatrix.clearUpdateRanges();
      fireBatch.instanceMatrix.addUpdateRange(0, count * 16);
      fireBatch.instanceMatrix.needsUpdate = true;
    }
  };
  update.textures = [courtyardTex, mistTex, ...skies];
  return update;
}
