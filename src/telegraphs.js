import * as T from "three";

// Draw both the countdown and the impact on the exact footprint locked at cast time.
export function telegraphs(scene) {
  const capacity = 8; // Three casts, their fading impacts and the player's beam.
  const plane = new T.PlaneGeometry(2, 2);
  const bounds = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const phase = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  bounds.setUsage(T.DynamicDrawUsage);
  phase.setUsage(T.DynamicDrawUsage);
  plane.setAttribute("bounds", bounds);
  plane.setAttribute("phase", phase);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 bounds;
      attribute vec2 phase;
      varying vec2 p;
      varying vec4 shape;
      varying float progress;
      varying float priority;
      void main() {
        shape=bounds;
        progress=phase.x;
        priority=phase.y;
        p=vec2(position.x,-position.y)*bounds.x;
        if (bounds.w>0.) p=vec2(position.x*sqrt(1.-bounds.w*bounds.w),.5-.5*position.y)*bounds.x;
        if (bounds.z>0.) p=vec2(position.x*bounds.z,(1.-position.y)*bounds.x*.5);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p.x,0.,p.y,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec4 shape;
      varying float progress;
      varying float priority;
      void main() {
        float d=length(p);
        float edge=shape.x-d;
        if (shape.y>0.) edge=min(edge,d-shape.y);
        if (shape.w>0.) edge=min(edge,p.y-shape.w*d);
        if (shape.z>0.) {
          edge=min(shape.z-abs(p.x),min(p.y,shape.x-p.y));
          d=p.y;
        }
        if (edge<0.) discard;
        float border=1.-smoothstep(.065,.13,edge);
        float fill=abs(progress);
        float sweep=shape.y+(shape.x-shape.y)*min(fill,1.);
        float rim=1.-smoothstep(.015,.075,abs(sweep-d));
        float rail=1.-smoothstep(.012,.038,abs(.19-edge));
        float marks=0.;
        if (rail>0.) marks=shape.z>0. ? step(.60,fract(p.y-abs(p.x)*.65)) : step(.64,fract(atan(p.x,p.y)*5.73));
        float fired=step(1.,fill);
        float fade=1.-max(0.,fill-1.);
        float hot=smoothstep(.68,.98,fill);
        float band=max(border,rail*marks);
        float a=.52+(.12+.11*hot)*step(d,sweep)+.6*band+.42*rim;
        vec3 base=vec3(.62,.044,.006);
        vec3 light=progress<0.?vec3(.3,.94,1.):vec3(1.,.16+.22*hot,.025);
        vec3 col=mix(base,light,band);
        col=mix(vec3(.12,.003,.006),col,smoothstep(.0,.045,edge));
        col=mix(col,vec3(1.,.94,.76),max(.42*rim,border*max(fired,hot*.64)));
        // Precompose the ink underlay so the blue floor can't tint the wash purple.
        float cover=mix(.48,1.,priority);
        float wash=mix(1.,band,smoothstep(1.,1.4,fill));
        gl_FragColor=vec4(col*priority,min(a+.16,1.)*fade*cover*wash);
        #include <colorspace_fragment>
      }`
  });
  const batch = new T.InstancedMesh(plane, material, capacity);
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  batch.frustumCulled = false;
  batch.renderOrder = 1;
  batch.count = 0;
  batch.visible = false;
  scene.add(batch);
  const transform = new T.Matrix4(), impacts = [];
  function draw(c, progress, priority = 1) {
    if (batch.count >= capacity) return;
    const i = batch.count++;
    bounds.setXYZW(i, c.radius, c.hole || 0, c.width || 0, c.cos || 0);
    phase.setXY(i, progress, priority);
    transform.makeRotationY(c.angle).setPosition(c.x, .049, c.z);
    batch.setMatrixAt(i, transform);
  }

  return {
    batch,
    impact(cast) { impacts.push({ cast, age: 0 }); },
    clear() { impacts.length = 0; batch.count = 0; batch.visible = false; },
    frame(b, dt) {
      batch.count = 0;
      let next;
      for (const { cast } of b.enemies) {
        if (cast && (!next || cast.remaining < next.remaining)) next = cast;
      }
      for (const { cast } of b.enemies) {
        if (cast && cast !== next) draw(cast, 1 - cast.remaining / cast.delay, .64);
      }
      if (next) draw(next, 1 - next.remaining / next.delay);
      for (let i = impacts.length - 1; i >= 0; i--) {
        const effect = impacts[i];
        effect.age += dt;
        if (effect.age >= .24) impacts.splice(i, 1);
        else draw(effect.cast, 1 + effect.age / .24);
      }
      const m = b.move;
      if (!b.cleared && m?.name === "beam" && m.age < m.windup + .22) {
        const p = m.age < m.windup ? m.age / m.windup : 1 + (m.age - m.windup) / .22;
        draw({ x: b.x, z: b.z, angle: b.facing, radius: m.reach, width: .036 }, -p);
      }
      const n = batch.count;
      batch.visible = n > 0;
      if (n > 0) {
        batch.instanceMatrix.clearUpdateRanges();
        batch.instanceMatrix.addUpdateRange(0, n * 16);
        batch.instanceMatrix.needsUpdate = true;
        bounds.clearUpdateRanges();
        bounds.addUpdateRange(0, n * 4);
        bounds.needsUpdate = true;
        phase.clearUpdateRanges();
        phase.addUpdateRange(0, n * 2);
        phase.needsUpdate = true;
      }
    }
  };
}
