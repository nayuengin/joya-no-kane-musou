import * as T from "three";

const tau = Math.PI*2;
const {sin,cos}=Math;

function paint(size,draw) {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext("2d");
  ctx.translate(size/2,size/2);
  ctx.scale(size/2,size/2);
  draw(ctx);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

// A dark lip, colour wash and fine white edge keep the wave legible over snow.
function wave(ink,light,angle=Math.PI,crest=false) {
  return paint(768,c=>{
    const gradient=c.createRadialGradient(0,0,.5,0,0,1);
    for (const [t,col] of [[0,ink+"00"],[.66,ink+"6b"],[.79,light+"ed"],[.83,"#ffffff"],
      [.88,"#ffffef"],[.905,ink],[.93,ink+"b3"],[1,light+"00"]]) gradient.addColorStop(t,col);
    c.strokeStyle=gradient;
    c.lineWidth=.5;
    c.beginPath(); c.arc(0,0,.75,Math.PI/2-angle,Math.PI/2+angle); c.stroke();
    for (let i=0;i<36;i++) {
      const a=Math.PI/2-angle+2*angle*i/36;
      c.beginPath(); c.arc(0,0,.735+.028*sin(i*3),a,a+angle/32);
      c.strokeStyle=i%2?light:"#ffffff"; c.lineWidth=.009; c.stroke();
    }
    if (!crest) return;
    for (let i=0;i<6;i++) {
      c.rotate(tau/6);
      c.beginPath(); c.moveTo(0,.49);
      c.bezierCurveTo(-.28,.87,-.04,.69,0,.88);
      c.bezierCurveTo(.04,.69,.28,.87,0,.49);
      c.fillStyle=ink+"33"; c.fill();
      c.lineWidth=.012; c.strokeStyle="#fff9c3aa"; c.stroke();
      c.beginPath(); c.arc(0,.62,.025,0,tau); c.fillStyle=light; c.fill();
    }
  });
}

function crescent(reverse) {
  return paint(768,c=>{
    if(reverse) c.scale(-1,1);
    const gradient=c.createRadialGradient(0,0,.55,0,0,1);
    for (const [t,col] of [[0,"#0854cc00"],[.56,"#0874efa1"],[.78,"#55faff"],[.86,"#ffffff"],
      [.92,"#ebffff"],[.94,"#0971cf"],[1,"#69ffff00"]]) gradient.addColorStop(t,col);
    const start=Math.PI/2-Math.acos(reverse?-.4:-.18);
    const length=Math.PI-2*start;
    for (let j=0;j<4;j++) {
      const r=.995-j*.083;
      c.beginPath();
      c.arc(0,0,r,start+.16*j,start+length-.12*j);
      for (let i=100;i>=0;i--) {
        const k=i/100,a=start+.16*j+(length-.28*j)*k;
        const inner=r-(j?.013:.39)*sin(k*Math.PI)**.6*(.28+k);
        c.lineTo(cos(a)*inner,sin(a)*inner);
      }
      c.closePath(); c.fillStyle=j?"#eeffffbb":gradient; c.fill();
    }
  });
}

export function effects(scene,glow,instances,imprint,reduced) {
  const maps={
    one:crescent(false),two:crescent(true),
    three:wave("#0949a4","#61edff"), skill:wave("#c25107","#ffcc41"),
    ult:wave("#c84909","#ffdd52",Math.PI,true),
    bloom:wave("#02634d","#41ffad",Math.PI,true), perfect:wave("#173bb3","#68ffff"),
    fan:wave("#b81741","#ff984c",Math.acos(.67)), circle:wave("#9d3a25","#ffd496")
  };
  const mark=paint(192,c=>{
    c.beginPath();
    for(let i=0;i<16;i++){
      const a=tau*i/16,r=i%2?.105:i%4?.43:.95;
      c.lineTo(cos(a)*r,sin(a)*r);
    }
    c.closePath(); c.strokeStyle="#37204dbc"; c.lineWidth=.052; c.stroke();
    c.fillStyle="white"; c.fill();
  });
  const petal=paint(64,c=>{
    c.beginPath(); c.moveTo(0,.89); c.bezierCurveTo(-.64,.12,-.78,-.93,-.14,-.89);
    c.lineTo(0,-.63); c.lineTo(.14,-.89); c.bezierCurveTo(.78,-.93,.64,.12,0,.89);
    c.fillStyle="white"; c.fill();
  });
  const soft={transparent:true,depthWrite:false};
  const plane=new T.PlaneGeometry();
  function sprites(map,count,add=false) {
    return instances(scene,plane,new T.MeshBasicMaterial({...soft,map,
      blending:add?T.AdditiveBlending:T.NormalBlending}),count);
  }
  const halos=sprites(glow,96,true), stars=sprites(mark,72), petals=sprites(petal,54);
  const chips=instances(scene,new T.OctahedronGeometry(),new T.MeshBasicMaterial(),384);
  const lances=instances(scene,new T.OctahedronGeometry(),new T.MeshBasicMaterial(soft),128);
  const batches=[chips,lances,petals,stars,halos];
  for (const batch of batches) batch.renderOrder=3;
  const waves=[], bits=[], flares=[], tracks=[];
  const inverse=new T.Quaternion(), tilt=new T.Quaternion(), spin=new T.Euler();
  function face(batch,camera,x,y,z,size,angle,tint,ratio=1) {
    if (batch.count>=batch.instanceMatrix.count) return;
    tilt.setFromEuler(spin.set(0,0,angle));
    inverse.copy(camera.quaternion).multiply(tilt);
    imprint(batch,x,y,z,size,size*ratio,1,0,0,0,tint,inverse);
  }
  function ripple(type,o,radius,life,height,delay=0,lean=0) {
    const mesh=new T.Mesh(plane,new T.MeshBasicMaterial({...soft,map:maps[type],side:T.DoubleSide}));
    mesh.material.forceSinglePass=true;
    mesh.renderOrder=2;
    mesh.rotation.set(-Math.PI/2+lean,o.angle??o.facing,0,"YXZ");
    mesh.position.set(o.x,height,o.z);
    mesh.visible=false;
    scene.add(mesh);
    waves.push({mesh,radius,life,t:-delay,type});
  }
  function scatter(o,count,kind) {
    const flower=kind==="heal";
    for(let i=0;i<count && bits.length<410;i++) {
      const a=i*2.4+Math.random(), speed=flower?1+Math.random()*2:2+Math.random()*6;
      const lift=flower?1.6+Math.random()*2.2:1+Math.random()*5;
      bits.push({x:o.x,y:flower?.1:1,z:o.z,a,speed,lift,flower,
        life:flower?.63+Math.random()*.45:.19+Math.random()*.23,t:0,
        color:flower?(i%3?0xffaec9:0x90ffda):i%2?0xffb213:0xfff7bd});
    }
  }
  function react(event,b) {
    switch(event.type) {
      case "dash":
        if(!reduced.matches) tracks.push({type:"dash",x:b.x,y:b.y,z:b.z,angle:b.facing,t:0,life:.34});
        break;
      case "perfect":
        ripple("perfect",b,4,.46,.11);
        break;
      case "heal":
        ripple("bloom",b,3,.78,.12);
        scatter(b,44,"heal");
        break;
      case "impact": {
        const c=event.cast;
        if (c.kind==="fan" || c.kind==="circle") ripple(c.kind,c,c.radius,.28,.24);
        tracks.push({...c,type:c.kind,t:0,life:c.kind==="line"?.19:.3});
        break;
      }
      case "slash": {
        const {move:m,hits}=event;
        if (m.name==="ult") {
          for(let j=0;j<(reduced.matches?1:3);j++) ripple("ult",b,18-j*4,.82,.12+j*.12,.115*j);
        } else if(m.name==="beam") {
          tracks.push({type:"beam",angle:b.facing,x:b.x,z:b.z,width:m.width,radius:m.reach,t:0,life:.39});
        } else if(m.name!=="shot") {
          const arc=m.name==="one" || m.name==="two";
          ripple(m.name,b,m.reach,arc?.19:.37,b.y+(arc?1.08:.49),0,arc?(m.name==="one"?.2:-.22):.045);
        }
        for(const [i,e] of hits.entries()){
          if(i<16) flares.push({x:e.x,y:e.heavy?1.54:1,z:e.z,type:m.name,t:0});
          scatter(e,e.hp<=0?6:3,m.name);
        }
        break;
      }
    }
  }
  function remove(mesh) {scene.remove(mesh);mesh.material.dispose();}
  function clear() {
    for(const w of waves) remove(w.mesh);
    waves.length=bits.length=flares.length=tracks.length=0;
  }
  function frame(b,dt,camera,sword) {
    for(const batch of batches) batch.count=0;
    const t=b.elapsed;
    for(let i=waves.length-1;i>=0;i--) {
      const w=waves[i], k=(w.t+=dt)/w.life;
      if(k<0) continue;
      if(k>=1) {remove(w.mesh); waves.splice(i,1); continue;}
      w.mesh.visible=true;
      const fast=w.type==="one"||w.type==="two";
      w.mesh.scale.setScalar(w.radius*2*(fast?.86+.14*sin(k*1.57):1-(1-k)**3));
      w.mesh.material.opacity=Math.min(1,(1-k)*1.75);
      if(w.type==="ult"||w.type==="bloom") w.mesh.rotation.y+=dt*.8;
    }
    for(let i=flares.length-1;i>=0;i--){
      const f=flares[i],k=(f.t+=dt)/.23;
      if(k>=1){flares.splice(i,1);continue;}
      const s=(f.type==="ult"?2.36:1.55)*(1-k*k);
      const tint=f.type==="shot"||f.type==="beam"?0x3eeaff:0xffaa22;
      face(halos,camera,f.x,f.y,f.z,s*1.45,0,tint);
      face(stars,camera,f.x,f.y,f.z,s,f.type==="beam"?.79:.23,0xfff8cc);
      if(f.type==="shot") face(stars,camera,f.x,f.y,f.z,s*.76,.79,0x9effff);
    }
    for(let i=bits.length-1;i>=0;i--){
      const g=bits[i],k=(g.t+=dt)/g.life;
      if (k>=1) {bits.splice(i,1);continue;}
      const a=g.a+(g.flower?g.t*2:0),r=(g.flower?.95:0)+g.speed*g.t*(1-k*.42);
      const x=g.x+r*sin(a),z=g.z+r*cos(a),y=g.y+g.t*(g.lift-(g.flower?.7:10)*g.t);
      if(g.flower) face(petals,camera,x,y,z,.28*(1-k*k),a+k*5,g.color);
      else {
        const s=1-k;
        imprint(chips,x,y,z,.065*s,.035*s,.29*s,-g.lift*.17+k*2,a,k*5,g.color);
      }
    }
    for(const s of b.shots) {
      const dx=sin(s.angle),dz=cos(s.angle);
      face(halos,camera,s.x,1,s.z,.97,0,0x19eaff);
      face(stars,camera,s.x,1,s.z,.47,.8,0xddffff);
      const tail=Math.min(1.7,(s.move.reach-s.left)*.5);
      for(let i=-1;i<=1;i++) {
        const d=tail*(i?1:.82);
        imprint(lances,s.x-dx*d+dz*i*.085,1+i*.04,s.z-dz*d-dx*i*.085,.067,.081,d,0,s.angle,0,i?0x10cbff:0xffffff);
      }
    }
    for(let i=tracks.length-1;i>=0;i--){
      const e=tracks[i],k=(e.t+=dt)/e.life;
      if(k>=1){tracks.splice(i,1);continue;}
      const dx=sin(e.angle),dz=cos(e.angle),w=(1-k)**2;
      if (e.type==="dash") {
        const x=b.x-e.x,z=b.z-e.z;
        for(let j=0;j<5;j++){
          const f=(j+1)/6;
          face(halos,camera,e.x+x*f,.5+e.y,e.z+z*f,1.15*w,0,0x1daaff);
          imprint(lances,e.x+x*.5+dz*(f-.5),.25+f*.73+e.y,e.z+z*.5-dx*(f-.5),.04*w,.095*w,Math.hypot(x,z)*.5,0,e.angle,0,j%2?0xe1ffff:0x52daff);
        }
      } else if(e.type==="line" || e.type==="beam") {
        const beam=e.type==="beam";
        for(let j=-4;j<=4;j++) {
          const offset=e.width*j*.22, d=e.radius*.5;
          const x=e.x+dx*d+dz*offset,z=e.z+dz*d-dx*offset;
          const color=beam?(j?0x40dfff:0xf0ffff):(j?0xff522d:0xffdfa1);
          const height=beam?.7+.45*cos(j*4)+k*.35:.13+.07*cos(j*3);
          imprint(lances,x,height,z,w*(j?.055:.14),w*(beam?j?.31:.79:.095),d,0,e.angle,0,color);
          face(halos,camera,x-dx*d*.8,height,z,w*1.25,0,color,beam?1.6:.54);
          if (beam && j%2===0) {
            const travel=d*(k*2-1)+cos(j)*.7;
            imprint(lances,x+dx*travel,.59,z+dz*travel,.03*w,1.08*w,.07,1.13,e.angle,.38,0xdbffff);
          }
        }
      } else {
        const n=e.type==="donut"?24:14;
        for(let j=0;j<n;j++) {
          const a=e.angle+(e.cos?Math.acos(e.cos)*(2*j/(n-1)-1):tau*j/n);
          const x=e.x+sin(a)*e.radius*.97,z=e.z+cos(a)*e.radius*.97;
          const high=e.type==="donut";
          const s=high?(1-k)*(1+.48*sin(j*3.5)):.42*(1-k);
          face(halos,camera,x,s,z,s*2,0,0xff6832,high?1.6:.74);
          imprint(lances,x,s,z,.085*w,s,.085*w,high?0:.6,a,0,0xffdc85);
        }
      }
    }
    if (b.boost || b.aiming) {
      sword.updateWorldMatrix(true,false);
      const p=new T.Vector3();
      for(let j=0;j<6;j++) {
        p.set(0,.03,.26+j*.12).applyMatrix4(sword.matrixWorld);
        face(halos,camera,p.x,p.y,p.z,.31,.1,b.boost?0xff799f:0x28bdff);
      }
      face(stars,camera,p.x,p.y,p.z,.31,t*4,b.boost?0xaaffd0:0xeaffff);
    }
    for(const batch of batches) {
      batch.instanceMatrix.needsUpdate=true;
      if(batch.instanceColor) batch.instanceColor.needsUpdate=true;
    }
  }
  return {react,clear,frame};
}
