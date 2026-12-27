import * as T from "three";
import { bell, swordsman, pose } from "./models.js";
import { halo, stage } from "./stage.js";
import { LIMIT } from "./rules.js";
import { effects } from "./effects.js";
import { telegraphs } from "./telegraphs.js";

function instances(parent, geometry, material, size) {
  const batch = new T.InstancedMesh(geometry,material,size);
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  batch.frustumCulled=false;
  parent.add(batch);
  return batch;
}

const { sin, cos } = Math;

export function createView(canvas) {
  const renderer = new T.WebGLRenderer({canvas, antialias:true, powerPreference:"high-performance"});
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(54,1,.08,140);
  const pixelLimit = matchMedia("(pointer: coarse)").matches ? 1.2 : 1.65;
  function resize() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio,pixelLimit,Math.sqrt(2300000/(w*h))));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize",resize);
  const hero=swordsman(), template=bell().children[0], glow=halo();
  scene.add(hero.root);
  const environment=stage(scene,glow);
  const enemy=instances(scene,template.geometry,template.material,LIMIT*2);
  const illuminated=template.material.clone();
  illuminated.emissive.set(0x923d0c);
  const struck=instances(scene,template.geometry,illuminated,LIMIT);
  const veil=template.material.clone();
  veil.transparent=true;
  veil.depthWrite=false;
  veil.opacity=.12;
  const near=instances(scene,template.geometry,veil,LIMIT);
  const floorShadow=instances(scene,new T.PlaneGeometry(), new T.MeshBasicMaterial({
    color:0x101035,transparent:true,opacity:.86,depthWrite:false,map:glow
  }),LIMIT+1);
  const zones=telegraphs(scene);
  const afterglow=new T.MeshBasicMaterial({color:0x53eaff,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending});
  const reticle=document.querySelector("#reticle");
  const temp=new T.Object3D(), color=new T.Color(), look=new T.Vector3(), project=new T.Vector3();
  const flying=[], words=[];
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const vfx=effects(scene,glow,instances,imprint,reduced);
  let kick=0, flash=0, previous, ghost;
  function imprint(batch,x,y,z,sx,sy,sz,rx,ry,rz,tint,orientation) {
    if (batch.count===batch.instanceMatrix.count) return;
    temp.position.set(x,y,z);
    temp.scale.set(sx,sy,sz);
    if (orientation) temp.quaternion.copy(orientation);
    else temp.rotation.set(rx,ry,rz,"YXZ");
    temp.updateMatrix();
    batch.setMatrixAt(batch.count,temp.matrix);
    if (tint!==undefined) batch.setColorAt(batch.count,color.set(tint));
    batch.count++;
  }
  function glyph(x,y,z,value,type) {
    const node=document.createElement("b");
    node.className=type;
    node.textContent=value;
    document.querySelector("#numbers").append(node);
    words.push({node,x,y,z,t:.78});
  }
  function react(event,b) {
    vfx.react(event,b);
    if (event.type==="dash" && !reduced.matches) {
      ghost=hero.root.clone();
      ghost.traverse(node=>{ if (node.isMesh) node.material=afterglow; });
      scene.add(ghost);
      afterglow.opacity=b.slow?.42:.21;
    }
    if (event.type==="impact") zones.impact(event.cast);
    if (event.type==="hurt") kick=.14;
    if (event.type!=="slash") return;
    const {move,hits}=event;
    const beam=move.name==="beam", shot=move.name==="shot";
    const area=move.arc===-1;
    if (hits.length) { kick=shot?.03:area?.14:.074; flash=shot?.03:area?.1:.055; }
    hits.forEach((e,i)=>{
      if (i<10) glyph(e.x,1.8+(i%3)*.24,e.z,move.damage,area||beam?"critical":"hit");
      if (e.hp<=0) flying.push({...e,age:0});
    });
  }

  const batches=[enemy,near,struck,floorShadow];
  function frame(b,dt,yaw,pitch) {
    if(previous!==b) {
      look.set(b.x,1.12,b.z);
      hero.root.rotation.y=b.facing;
      for (const w of words) w.node.remove();
      vfx.clear();
      flying.length=words.length=0;
      if(ghost) { scene.remove(ghost); ghost=null; }
      zones.clear();
      kick=flash=0;
      previous=b;
      resize();
    }
    const t=b.elapsed;
    const cutIn=b.move?.name==="ult" && b.move.age<b.move.windup;
    pose(hero,b,dt);
    const distance=(camera.aspect<.87?6.9:6.1) + (reduced.matches?0:b.sprint*2.4);
    const zoom=cutIn?-.65:0;
    const follow=1-Math.exp(-dt*13);
    look.x+=(b.x-look.x)*follow;
    look.z+=(b.z-look.z)*follow;
    look.y+=(1.07+b.y*.58-look.y)*follow;
    const shake=reduced.matches?0:kick;
    kick=Math.max(0,kick-dt*.96);
    flash=Math.max(0,flash-dt);
    const h=(distance+zoom)*cos(pitch);
    camera.position.set(look.x+sin(yaw)*h+shake*sin(performance.now()*.091),
      look.y+(distance+zoom)*sin(pitch)+shake*cos(performance.now()*.082),look.z+cos(yaw)*h);
    camera.lookAt(look.x,look.y+.18,look.z);
    camera.updateMatrixWorld();
    environment(dt,camera,b.kills.length);
    for(const batch of batches) batch.count=0;
    zones.frame(b,dt);
    if(ghost) {
      afterglow.opacity-=dt*1.85;
      if (afterglow.opacity<=0) { scene.remove(ghost); ghost=null; }
    }
    if (reticle) {
      reticle.hidden=!b.aiming;
      if(b.aiming) {
        const target=b.target??{x:b.x+sin(b.aim)*10,z:b.z+cos(b.aim)*10};
        project.set(target.x,target.heavy?1.78:1.24,target.z).project(camera);
        const y=(1-project.y)*50;
        const obscured=Math.abs(project.x)<.09 && y>34;
        reticle.style.top=(obscured?34:y)+"%";
        reticle.classList.toggle("locked",!!b.target);
        reticle.style.left=(project.x+1)*50+"%";
      }
    }
    vfx.frame(b,dt,camera,hero.sword);
    imprint(floorShadow,b.x,.018,b.z,1.85,1.34,1,-Math.PI/2,0,0);
    function bells(x,z,scale,hit) {
      const depth=(x-b.x)*sin(yaw)+(z-b.z)*cos(yaw);
      const lateral=Math.abs((x-b.x)*cos(yaw)-(z-b.z)*sin(yaw));
      if (depth>h*.35 || (depth>-.16 && lateral<scale*1.12+.21)) return near;
      return hit&&!reduced.matches?struck:enemy;
    }
    for(const e of b.enemies) {
      const scale=e.heavy?1.14:.72;
      const hop=Math.sin(t*7+e.id);
      const attack=e.cast;
      const charge=attack?1-attack.remaining/attack.delay:0;
      const lift=e.kind==="circle"?charge*charge*.81:0;
      const lean=e.kind==="line"?charge*.6:charge*.31;
      const sway=e.kind==="donut" && attack?sin(t*36)*.13:hop*.105;
      const batch=bells(e.x,e.z,scale,e.stun>.23);
      imprint(batch,e.x,.05+Math.abs(hop)*.16+e.stun+lift,e.z,scale,scale*(1-charge*.13),scale,
        attack?-lean:e.stun*1.83,e.angle+(e.kind==="fan"?charge*.92:0),sway,
        e.stun?0xffbaa0:attack?0xff7660:e.tint);
      imprint(floorShadow,e.x,.019,e.z,scale*3.1,scale*2.3,1,-Math.PI/2,0,0);
    }
    for(let i=flying.length-1;i>=0;i--) {
      const e=flying[i];
      e.age+=dt;
      if(e.age>.48) {flying.splice(i,1);continue;}
      const k=e.age/.48, s=(e.heavy?1.14:.72)*(1-k*k);
      const x=e.x-sin(e.angle)*k*1.7, z=e.z-cos(e.angle)*k*1.7;
      const batch=bells(x,z,s,k<.11);
      imprint(batch,x,k*(1-k)*5,z,s,s*(1-.5*Math.max(0,1-k*6)),s,-k*4,e.angle,k*3,0xffc573);
    }
    for(let i=words.length-1;i>=0;i--) {
      const w=words[i];
      w.t-=dt;
      if (w.t<0) { w.node.remove(); words.splice(i,1);continue; }
      project.set(w.x,w.y+.85-w.t,w.z).project(camera);
      w.node.style.transform=`translate(-50%,-50%) translate(${(1+project.x)*50}vw,${(1-project.y)*50}dvh) scale(${1+Math.max(0,w.t-.6)*2})`;
      w.node.style.opacity=project.z>1?0:Math.min(1,w.t*3);
    }
    for (const batch of batches) {
      batch.instanceMatrix.needsUpdate=true;
      if(batch.instanceColor) batch.instanceColor.needsUpdate=true;
    }
    canvas.style.filter=reduced.matches?"":cutIn?"saturate(.55) brightness(.82)":flash?`brightness(${1+flash})`:"";
    renderer.render(scene,camera);
  }
  return {frame,react};
}
