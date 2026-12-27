import * as T from "three";
import { bell, swordsman, pose } from "./models.js";
import { halo, stage } from "./stage.js";
import { LIMIT } from "./rules.js";

function instances(parent, geometry, material, size) {
  const batch = new T.InstancedMesh(geometry,material,size);
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  batch.frustumCulled=false;
  parent.add(batch);
  return batch;
}

const tau = 2 * Math.PI;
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
  const struck=instances(scene,template.geometry,new T.MeshBasicMaterial({color:0xffedb2}),LIMIT);
  const veil=template.material.clone();
  veil.alphaHash=true;
  veil.opacity=.19;
  const near=instances(scene,template.geometry,veil,LIMIT);
  const floorShadow=instances(scene,new T.PlaneGeometry(), new T.MeshBasicMaterial({
    color:0x101035,transparent:true,opacity:.86,depthWrite:false,map:glow
  }),LIMIT+1);
  const warning=instances(scene,new T.RingGeometry(.87,1,32),new T.MeshBasicMaterial({
    color:0xff3c27,transparent:true,opacity:.91,depthWrite:false
  }),LIMIT);
  const sparks=instances(scene,new T.OctahedronGeometry(),new T.MeshBasicMaterial({
    blending:T.AdditiveBlending, transparent:true, depthWrite:false
  }),480);
  const temp=new T.Object3D(), color=new T.Color(), look=new T.Vector3(), project=new T.Vector3();
  const flying=[], grains=[], words=[], arcs=[];
  const ring=new T.RingGeometry(.978,1,80);
  const cut=new T.RingGeometry(.72,1,72,1,0,4.65);
  const moon=new T.RingGeometry(.89,1,96);
  const core=new T.RingGeometry(.943,.974,72,1,0,4.65);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let kick=0, flash=0, previous;
  function imprint(batch,x,y,z,sx,sy,sz,rx,ry,rz,tint) {
    if (batch.count===batch.instanceMatrix.count) return;
    temp.position.set(x,y,z);
    temp.scale.set(sx,sy,sz);
    temp.rotation.set(rx,ry,rz,"YXZ");
    temp.updateMatrix();
    batch.setMatrixAt(batch.count,temp.matrix);
    if (tint!==undefined) batch.setColorAt(batch.count,color.set(tint));
    batch.count++;
  }
  function burst(x,y,z,n,gold) {
    for(let j=0;j<n && grains.length<480;j++) {
      const a=Math.random()*tau,v=1+Math.random()*7;
      grains.push({x,y,z,dx:sin(a)*v,dy:Math.random()*8,dz:cos(a)*v,a,t:.24+Math.random()*.4,
        color:j%3===0 ? 0xffffff : gold ? 0xff961a : 0x59dfff});
    }
  }
  function glyph(x,y,z,value,type) {
    const node=document.createElement("b");
    node.className=type;
    node.textContent=value;
    document.querySelector("#numbers").append(node);
    words.push({node,x,y,z,t:.78});
  }
  function arc(g,x,y,z,angle,size,col,life,tilt) {
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({color:col,transparent:true,depthWrite:false,
      side:T.DoubleSide,blending:T.AdditiveBlending}));
    mesh.position.set(x,y,z);
    mesh.rotation.order="YXZ";
    mesh.rotation.set(-Math.PI/2+tilt,angle,g===ring ? 0 : -3.9);
    scene.add(mesh);
    arcs.push({mesh,life,size,age:0});
  }
  function react(event,b) {
    if (event.type==="dash") burst(b.x,.3,b.z,17,false);
    if (event.type==="hurt") kick=.14;
    if (event.type!=="slash") return;
    const {move,hits}=event;
    const area=move.arc===-1, ult=move.name==="ult", wide=move.name==="skill" || ult;
    const size=ult?18:move.reach;
    const tilt=area ? .03 : move.name==="one" ? .21 : -.25;
    arc(cut,b.x,1.14+b.y,b.z,b.facing,size,wide?0xffab39:0x26caff,.26,tilt);
    arc(core,b.x,1.14+b.y,b.z,b.facing,size,0xffffff,.21,tilt);
    if (area) arc(ring,b.x,.18,b.z,0,size,wide?0xffcd47:0x73ecff,.31,0);
    if (wide) {
      arc(moon,b.x,.83,b.z,0,size,0xffb318,.51,0);
      burst(b.x,1,b.z,67,true);
    }
    if (hits.length) { kick=area?.14:.074; flash=area?.23:.12; }
    hits.forEach((e,i)=>{
      if (i<10) glyph(e.x,1.8+(i%3)*.24,e.z,move.damage,area?"critical":"hit");
      burst(e.x,1,e.z,area?16:9,e.hp<=0);
      if (e.hp<=0) {
        flying.push({...e,age:0});
        if(i<5) arc(ring,e.x,.64,e.z,0,1.6,0xffca48,.33,.22);
      }
    });
  }

  const batches=[enemy,near,struck,floorShadow,warning,sparks];
  function frame(b,dt,yaw,pitch) {
    if(previous!==b) {
      look.set(b.x,1.12,b.z);
      hero.root.rotation.y=b.facing;
      for (const w of words) w.node.remove();
      for (const a of arcs) { scene.remove(a.mesh); a.mesh.material.dispose(); }
      flying.length=grains.length=words.length=arcs.length=0;
      kick=flash=0;
      previous=b;
      resize();
    }
    const t=b.elapsed;
    const cutIn=b.move?.name==="ult" && b.move.age<.85;
    pose(hero,b,dt);
    const distance=(camera.aspect<.87?6.6:5.6) + (b.sprint>0?.46:0);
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
    imprint(floorShadow,b.x,.018,b.z,1.85,1.34,1,-Math.PI/2,0,0);
    for(const e of b.enemies) {
      const scale=e.heavy?1.14:.72;
      const depth=(e.x-b.x)*sin(yaw)+(e.z-b.z)*cos(yaw);
      const lateral=Math.abs((e.x-b.x)*cos(yaw)-(e.z-b.z)*sin(yaw));
      const occluding=depth>.45 && depth<h+1 && lateral<scale*.94;
      const hop=Math.sin(t*7+e.id);
      const attack=e.tell>0;
      if(!occluding) {
        imprint(depth>h*.46?near:e.stun>.23&&!reduced.matches?struck:enemy,e.x,.05+Math.abs(hop)*.16+e.stun,e.z,scale,scale*(attack?.87:1),scale,
          attack?-.34:e.stun*1.83,e.angle,hop*.105,
          e.stun?0xffbaa0:attack?0xff7660:e.heavy?0xffb144:0xffffff);
      }
      imprint(floorShadow,e.x,.019,e.z,scale*3.1,scale*2.3,1,-Math.PI/2,0,0);
      if (attack) {
        const r=(e.heavy?3.1:2.2)*(1-e.tell*.34);
        imprint(warning,e.x,.04,e.z,r,r,1,-Math.PI/2,0,0);
      }
    }
    for(let i=flying.length-1;i>=0;i--) {
      const e=flying[i];
      e.age+=dt;
      if(e.age>.48) {flying.splice(i,1);continue;}
      const k=e.age/.48, s=(e.heavy?1.14:.72)*(1-k*k);
      imprint(k<.106&&!reduced.matches?struck:enemy,e.x-sin(e.angle)*k*1.7,k*(1-k)*5,e.z-cos(e.angle)*k*1.7,s,s,s,-k*4,e.angle,k*3,0xffc573);
    }
    for(let i=arcs.length-1;i>=0;i--) {
      const a=arcs[i], k=(a.age+=dt)/a.life;
      if(k>=1) {
        scene.remove(a.mesh); a.mesh.material.dispose(); arcs.splice(i,1);
      } else {
        a.mesh.scale.setScalar(a.size*(1-(1-k)**3));
        a.mesh.material.opacity=a.mesh.geometry===moon ? Math.min(1,(1-k)*3) : (1-k)*(a.mesh.geometry===cut?.87:1.65);
        if(a.mesh.geometry!==ring) a.mesh.rotation.y+=dt*6;
      }
    }
    for(let i=grains.length-1;i>=0;i--) {
      const g=grains[i];
      g.t-=dt;
      if (g.t<=0) {grains.splice(i,1);continue;}
      g.x+=g.dx*dt; g.z+=g.dz*dt; g.y+=(g.dy-=dt*22)*dt;
      imprint(sparks,g.x,g.y,g.z,.067*g.t,.32*g.t,.07*g.t,g.a,g.a*3,g.t*9,g.color);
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
    canvas.style.filter=reduced.matches?"":cutIn?"saturate(.2) brightness(.58)":flash?`brightness(${1+flash})`:"";
    renderer.render(scene,camera);
  }
  return {frame,react};
}
