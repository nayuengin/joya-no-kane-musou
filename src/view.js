import * as T from "three";
import { bell, bellPose, inkOutline, swordsman, pose } from "./models.js";
import { halo, stage } from "./stage.js";
import { GOAL, LIMIT } from "./rules.js";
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
    camera.fov=camera.aspect<.87?72:58;
    camera.updateProjectionMatrix();
  }
  const hero=swordsman(), glow=halo();
  scene.add(hero.root);
  const environment=stage(scene,glow);
  const bells={}, batches=[];
  for(const kind of ["circle","fan","line","donut"]) {
    const mesh=bell(kind).children[0];
    inkOutline(mesh);
    const veil=mesh.material.clone();
    veil.onBeforeCompile=mesh.material.onBeforeCompile;
    veil.transparent=true;
    veil.depthWrite=false;
    veil.opacity=.16;
    const body=instances(scene,mesh.geometry,mesh.material,LIMIT*2);
    const near=instances(scene,kind==="fan"?mesh.geometry.clone():mesh.geometry,veil,LIMIT*2);
    if(kind==="fan") for(const batch of [body,near]) {
      batch.geometry.setAttribute("opening",new T.InstancedBufferAttribute(new Float32Array(LIMIT*2),1));
    }
    const ink=instances(scene,mesh.geometry,mesh.children[0].material,LIMIT*2);
    bells[kind]={body,near,ink};
    batches.push(body,near,ink);
  }
  const eyes=instances(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:glow,blending:T.AdditiveBlending,transparent:true,depthWrite:false
  }),LIMIT*2);
  const floorShadow=instances(scene,new T.PlaneGeometry(), new T.MeshBasicMaterial({
    color:0x101035,transparent:true,opacity:.86,depthWrite:false,map:glow
  }),LIMIT*2+24);
  const zones=telegraphs(scene);
  const afterglow=new T.MeshBasicMaterial({color:0x53eaff,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending});
  const reticle=document.querySelector("#reticle");
  const temp=new T.Object3D(), color=new T.Color(), look=new T.Vector3(), project=new T.Vector3();
  const flying=[], words=[], warnings=[];
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const vfx=effects(scene,glow,instances,imprint,reduced,floorShadow);
  let kick=0, flash=0, previous, ghost, distance, lastBell, chime;
  function warning(index,x,y,remaining) {
    if (!warnings[index]) {
      const fang=document.createElement("i");
      fang.className="fang";
      document.querySelector("#numbers").append(fang);
      warnings.push(fang);
    }
    const fang=warnings[index], scale=Math.max(.001,Math.abs(x),Math.abs(y));
    fang.hidden=false;
    fang.style.left=(50+46*x/scale)+"%";
    fang.style.top=(48-34*y/scale)+"%";
    fang.style.transform=`translate(-50%,-50%) rotate(${Math.atan2(-34*y,46*x*camera.aspect)}rad) scale(${remaining<.2?1.4:1})`;
  }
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
  function glyph(e,y,value,type) {
    const {x,z}=e;
    if(type==="soul" && words.filter(w=>w.type==="soul").length>=5) return;
    const point=new T.Vector3(x,y,z).project(camera);
    if(point.z>1 || Math.abs(point.x)>1.1 || Math.abs(point.y)>1.1) return;
    if(type!=="soul") {
      for(const w of words) {
        if(w.type==="soul" || w.t<.52) continue;
        project.set(w.x,w.y,w.z).project(camera);
        if(Math.abs(point.x-project.x)*canvas.clientWidth<144 && Math.abs(point.y-project.y)*canvas.clientHeight<104) {
          w.node.textContent=Number(w.node.textContent)+value;
          return;
        }
      }
    }
    const node=document.createElement("b");
    node.className=type;
    node.textContent=value;
    document.querySelector("#numbers").append(node);
    words.push({node,x,y,z,e,type,t:type==="soul"?1.23:.78});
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
    if (event.type==="hurt" || event.type==="echo") kick=.14;
    if (event.type==="land" && event.bell.heavy) kick=.21;
    if (event.type!=="slash") return;
    const {move,hits}=event;
    const beam=move.name==="beam", shot=move.name==="shot";
    const area=move.arc===-1;
    if (hits.length) { kick=shot?.03:area?.14:.074; flash=shot?.03:area?.1:.055; }
    hits.forEach((e,i)=>{
      for(const w of words) if(w.e===e) w.t=0;
      if (e.hp>0 && i<10 && move.name!=="ult") glyph(e,1.8,e.damage,area||beam?"critical":"hit");
      if (e.hp<=0) {
        if(e.id===GOAL) lastBell=e;
        flying.push({...e,age:0});
        if(e.delusion) glyph(e,1.1,e.delusion,"soul");
      }
    });
  }

  batches.push(floorShadow,eyes);
  function frame(b,dt,yaw,pitch,finale=0) {
    if(previous!==b) {
      look.set(b.x,1.12,b.z);
      hero.root.rotation.y=b.facing;
      for (const w of words) w.node.remove();
      vfx.clear();
      flying.length=words.length=0;
      if(ghost) { scene.remove(ghost); ghost=null; }
      zones.clear();
      kick=flash=0;
      lastBell=null;
      chime=null;
      previous=b;
      resize();
      distance=camera.aspect<.87?10:8.1;
    }
    const cutIn=b.move?.name==="ult" && b.move.age<b.move.windup;
    // The .15 s crush finishes .273 s into the last bell's slow motion.
    if(finale && finale<.75) dt*=.55;
    pose(hero,b,dt,finale);
    const crowd=Math.min(1,b.enemies.length/22);
    const targetDistance=camera.aspect<.87?10+crowd*3:8.1+crowd*2.3;
    distance+=(targetDistance-distance)*(1-Math.exp(-dt*3));
    let zoom=reduced.matches||finale?0:b.sprint*2.4;
    let lift=.18;
    if (!reduced.matches && !finale && b.move?.name==="ult" && b.move!==chime?.move) {
      chime={move:b.move,yaw,hit:b.elapsed-b.move.age+b.move.windup};
    }
    if(chime) {
      const t=b.elapsed+finale-chime.hit;
      const rise=T.MathUtils.smoothstep(t,-chime.move.windup,-.02);
      const pull=T.MathUtils.smoothstep(t,.1,.48);
      const k=rise*(1-T.MathUtils.smoothstep(t,.93,1.35))*(1-T.MathUtils.smoothstep(finale,.12,.6));
      const turn=chime.yaw-yaw;
      yaw+=k*(Math.atan2(sin(turn),cos(turn))+.64);
      pitch+=(.08+.32*pull-pitch)*k;
      zoom+=(10.5+pull*2-distance)*k;
      lift+=3.62*k*(1-pull);
      if(t>=1.35 || finale>=.6) chime=null;
    }
    const result=T.MathUtils.smoothstep(finale,.78,1.67);
    const portrait=camera.aspect<.87;
    const panel=canvas.clientHeight<=500 && camera.aspect>1 ? T.MathUtils.smoothstep(finale,1.85,2.3) : 0;
    if(result) {
      pitch+=(.11-pitch)*result;
      zoom+=((portrait?4.8:3.32)-distance)*result;
      zoom+=panel*Math.max(0,2.1-camera.aspect)*3;
      const turn=b.facing+.36-yaw;
      yaw+=Math.atan2(sin(turn),cos(turn))*result;
      lift+=result*(portrait?-1.45:-.15);
    }
    const follow=1-Math.exp(-dt*13);
    const edge=1-.1*T.MathUtils.smoothstep(Math.hypot(b.x,b.z),10,14)*(1-result);
    look.x+=(b.x*edge-look.x)*follow;
    look.z+=(b.z*edge-look.z)*follow;
    look.y+=(1.07+hero.root.position.y*.58-look.y)*follow;
    const focus=lastBell && !reduced.matches ? T.MathUtils.smoothstep(finale,0,.27)*
      (1-T.MathUtils.smoothstep(finale,.66,1.31)) : 0;
    zoom-=focus*(portrait?2.8:2);
    const shake=reduced.matches?0:kick;
    kick=Math.max(0,kick-dt*.96);
    flash=Math.max(0,flash-dt);
    const h=(distance+zoom)*cos(pitch);
    camera.position.set(look.x+sin(yaw)*h+shake*sin(performance.now()*.091),
      look.y+(distance+zoom)*sin(pitch)+shake*cos(performance.now()*.082),look.z+cos(yaw)*h);
    const offset=portrait?0:Math.min(.92,.46*camera.aspect)*result;
    camera.lookAt(look.x+offset*cos(yaw),look.y+lift,look.z-offset*sin(yaw));
    if(focus) {
      camera.position.x+=(lastBell.x-look.x)*focus;
      camera.position.z+=(lastBell.z-look.z)*focus;
    }
    if(panel) camera.translateX(panel*Math.min(1.28,Math.max(0,3.1-camera.aspect)));
    camera.updateMatrixWorld();
    environment(dt*(b.slow?.2:1),camera,finale,b.slow,hero.root.position,b.enemies[0]?.drop && b.enemies[0].heavy,lastBell);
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
    const shadow=1-hero.root.position.y*.14;
    imprint(floorShadow,b.x,.018,b.z,1.85*shadow,1.34*shadow,1,-Math.PI/2,0,0);
    for(const {shin} of hero.limbs) {
      project.set(0,-.446,.04);
      shin.localToWorld(project);
      if(project.y<.13) imprint(floorShadow,project.x,.021,project.z,.52,.72,1,-Math.PI/2,b.facing,0);
    }
    function drawBell(e,pose,scale) {
      const {x,y,z,pitch,yaw:angle,roll,stretch,glow:charge}=pose;
      const depth=(x-b.x)*sin(yaw)+(z-b.z)*cos(yaw);
      const lateral=Math.abs((x-b.x)*cos(yaw)-(z-b.z)*sin(yaw));
      const hide=!lastBell && (depth>h*.58 || (depth>-.16 && lateral<scale*1.12+.21) || (e.drop && depth>0));
      const group=bells[e.kind];
      const batch=hide?group.near:group.body;
      if(e.kind==="fan") {
        const opening=batch.geometry.getAttribute("opening");
        opening.setX(batch.count,e.impact?1-T.MathUtils.smoothstep(e.impact.age,.12,.32):charge*.32);
        opening.needsUpdate=true;
      }
      const sx=scale/Math.sqrt(stretch);
      imprint(batch,x,y,z,sx,scale*stretch,sx,pitch,angle,roll,e.tint);
      if(hide) return;
      if(Math.hypot(x-b.x,z-b.z)<6) {
        group.ink.setMatrixAt(group.ink.count++,temp.matrix);
      }
      if(charge>0) {
        const height=e.kind==="line"?1.18:e.kind==="circle"?.81:1;
        const front=e.kind==="line"?.88:e.kind==="circle"?1.14:1;
        const mouth=e.kind==="fan" && e.impact;
        project.set(0,(mouth?.59:1.49)*height,.72*front).applyMatrix4(temp.matrix);
        const size=scale*(.35+.8*charge);
        imprint(eyes,project.x,project.y,project.z,size,size*(mouth?.83:.55),1,0,0,0,
          e.stun?0xffffbc:0xff5324,camera.quaternion);
      }
    }
    let warningCount=0;
    for(const e of b.enemies) {
      const point=bellPose(e,b.enemyTime);
      project.set(point.x,point.y+1,point.z).project(camera);
      e.offscreen=project.z>1 || project.z< -1 || Math.abs(project.x)>1 || Math.abs(project.y)>1;
      if(e.cast && e.offscreen) {
        const behind=project.z>1;
        warning(warningCount++,behind?-project.x:project.x,behind?-Math.abs(project.y):project.y,e.cast.remaining);
      }
      const scale=e.heavy?1.14:.72;
      if(b.freeze && e.stun && !reduced.matches) point.x+=.026*sin(performance.now()*.14);
      drawBell(e,point,scale);
      imprint(floorShadow,point.x,.019,point.z,scale*3.1,scale*2.3,1,-Math.PI/2,0,0);
    }
    for(let i=warningCount;i<warnings.length;i++) warnings[i].hidden=true;
    for(let i=flying.length-1;i>=0;i--) {
      const e=flying[i];
      e.age+=dt;
      if(e.age>=.15) { flying.splice(i,1); continue; }
      const k=e.age/.15;
      const jitter=reduced.matches?0:.026*sin(performance.now()*.14);
      drawBell(e,{x:e.x+jitter,y:k*.24,z:e.z,pitch:-k*.54,yaw:e.angle,roll:k*.32,
        stretch:1-.45*sin(k*Math.PI),glow:1},e.heavy?1.14:.72);
    }
    vfx.frame(b,dt,camera,hero);
    const labels=[];
    const {clientWidth:width,clientHeight:height}=canvas;
    const font=T.MathUtils.clamp(Math.min(width*.021,height*.038),20,36);
    words.sort((a,b)=>Number(a.type!=="soul")-Number(b.type!=="soul") || b.t-a.t);
    for(let i=0;i<words.length;i++) {
      const w=words[i];
      w.t-=dt;
      const name=w.type==="soul";
      if (w.t<=0 || (b.cleared && !name)) { w.node.remove(); words.splice(i--,1);continue; }
      project.set(w.x,w.y+(name?(1.08-w.t)*2.35:.85-w.t),w.z).project(camera);
      const half=name?font*(.54*w.node.textContent.length+.4):font*2;
      const x=T.MathUtils.clamp((1+project.x)*width/2,half,width-half);
      const y=(1-project.y)*height/2;
      const line=font*1.55;
      const overlaps=top=>labels.some(l=>Math.abs(x-l.x)<half+l.half && Math.abs(top-l.top)<line-.1);
      let top=y;
      if(name) {
        const base=Math.max(5*line+55,height*.42);
        const row=w.row ?? T.MathUtils.clamp(Math.round((base-y)/line),0,4);
        top=base-line*row;
        while(overlaps(top)) top-=line;
        if(top<base-4*line-.1) {
          top=base;
          while(overlaps(top)) top-=line;
        }
        w.row=Math.round((base-top)/line);
      } else if(overlaps(top)) {
        w.node.remove(); words.splice(i--,1);continue;
      }
      labels.push({x,top,half});
      w.node.style.transform=`translate(-50%,-50%) translate(${x}px,${top}px) scale(${name?1:1+Math.max(0,w.t-.6)*2})`;
      w.node.style.opacity=project.z>1 || (name && w.t>1.08)?0:Math.min(1,w.t*3);
    }
    for (const batch of batches) {
      batch.instanceMatrix.needsUpdate=true;
      if(batch.instanceColor) batch.instanceColor.needsUpdate=true;
    }
    canvas.style.filter=reduced.matches?"":cutIn?"saturate(.55) brightness(.82)":flash?`brightness(${1+flash})`:"";
    renderer.render(scene,camera);
  }
  return {frame,react,resize};
}
