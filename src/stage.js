import * as T from "three";
import { lantern } from "./models.js";

const tau = Math.PI * 2;

function texture(size, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d"),size);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function courtyard(c,s) {
  const r = s / 2;
  c.translate(r,r);
  const gradient = c.createRadialGradient(0,0,0,0,0,r);
  for (const [t,color] of [[0,"#57759f"],[.58,"#394f79"],[.9,"#2c4268"],[1,"#aecfed"]]) gradient.addColorStop(t,color);
  c.fillStyle = gradient;
  c.fillRect(-r,-r,s,s);
  for (let i=-12;i<12;i++) for (let j=-12;j<12;j++) {
    const x = i*126 + (j%2)*63, y = j*92;
    c.fillStyle = Math.random()>.55 ? "#c0e9ff0e" : "#132b5012";
    c.fillRect(x,y,125,91);
    c.strokeStyle = "#2d487c65";
    c.strokeRect(x,y,126,92);
    c.strokeStyle = "#f6ffff40";
    c.strokeRect(x+1.5,y+1.5,123,89);
  }
  for(let i=0;i<62000;i++) {
    c.fillStyle = i%2 ? "#e7fbff26" : "#24376e24";
    c.fillRect(Math.random()*s-r,Math.random()*s-r,Math.random()*5,Math.random()*2);
  }
  function mark(width) {
    c.lineWidth=width+3;
    c.strokeStyle="#14284b52";
    c.stroke();
    c.lineWidth=width;
    c.strokeStyle="#ffdc8b32";
    c.stroke();
  }
  for (const radius of [205,219,474,478,801,809,849,952]) {
    c.beginPath(); c.arc(0,0,radius,0,tau);
    mark(radius===801 ? 5 : 2);
  }
  function flower(x,y,size) {
    c.save(); c.translate(x,y);
    for(let i=0;i<5;i++) {
      c.rotate(tau/5);
      c.beginPath(); c.moveTo(0,0);
      c.bezierCurveTo(-size,size*.47,-size*.28,size*1.28,0,size*.95);
      c.bezierCurveTo(size*.28,size*1.28,size,size*.47,0,0);
      mark(3);
    }
    c.restore();
  }
  flower(0,0,161);
  for (let k=0;k<108;k++) {
    c.rotate(tau/108);
    c.beginPath(); c.arc(825,0,k%9===0 ? 11 : 5,0,tau); mark(2);
    if (k%27===0) {
      c.beginPath(); c.moveTo(211,0); c.lineTo(565,14); c.lineTo(799,0); c.lineTo(565,-14); c.closePath(); mark(3);
    }
    if (k%9===4) flower(643,0,42);
  }
  function pool(x,y,w,h,color) {
    c.save(); c.translate(x,y); c.scale(w,h);
    const light=c.createRadialGradient(0,0,0,0,0,1);
    light.addColorStop(0,color);light.addColorStop(1,color.slice(0,7)+"00");
    c.fillStyle=light;c.fillRect(-1,-1,2,2);c.restore();
  }
  c.globalCompositeOperation="screen";
  pool(-126,-400,345,927,"#9bdaff66");
  for(let i=0;i<2300;i++) {
    const y=Math.random()*s-r,x=-126+(Math.random()-.5)*430+y*.14;
    c.fillStyle="#b5e3ff14";
    c.fillRect(x,y,Math.random()*74,Math.random()*3);
  }
  for(let k=0;k<8;k++) {
    c.rotate(tau/8);
    c.save(); c.rotate(tau/16);
    pool(937,0,316,151,"#ff83209f");
    pool(961,0,142,81,"#ffd175b8");
    c.fillStyle="#ffbd641c";
    for(let j=0;j<165;j++) c.fillRect(942-Math.random()*216,Math.random()*115-61,2,Math.random()*19);
    c.restore();
  }
  c.globalCompositeOperation="source-over";
  for(let k=0;k<3600;k++) {
    c.rotate(tau/3600);
    c.fillStyle = "#dfedff38";
    c.beginPath(); c.arc(r-Math.random()*(49+25*Math.sin(k*.04)),0,Math.random()*31,0,tau); c.fill();
  }
}

export function halo() {
  return texture(128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    for (const [t,a] of [[0,1],[.24,.7],[.59,.21],[1,0]]) g.addColorStop(t,`rgba(255,255,255,${a})`);
    c.fillStyle=g; c.fillRect(0,0,128,128);
  });
}

export function stage(scene,glow) {
  scene.background = new T.Color(0x070e37);
  scene.fog = new T.FogExp2(0x829ddd,.021);
  const light = new T.DirectionalLight(0xffefdf,2.05);
  light.position.set(-6,10,5);
  const rim = new T.DirectionalLight(0x99deff,2.5);
  rim.position.set(4,3,-7);
  scene.add(light,rim,new T.HemisphereLight(0xe6edff,0xbea6cf,1.8));

  const sky = new T.Group();
  const washed={value:0}, sunrise={value:0};
  const source={value:new T.Vector3()}, spread={value:0};
  function landscape(map,options) {
    const mat=new T.MeshBasicMaterial({map,...options});
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{washed,sunrise,source,spread});
      shader.vertexShader="varying vec3 direction;\n"+shader.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\ndirection=mvPosition.xyz;");
      shader.fragmentShader="uniform float washed, sunrise, spread; uniform vec3 source; varying vec3 direction;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
        float light=dot(outgoingLight,vec3(.21,.72,.07));
        outgoingLight=mix(outgoingLight,vec3(light),washed);
        float warmth=sunrise;
        if(spread>0.) {
          float d=distance(normalize(direction),source);
          warmth+=1.7*(1.-sunrise)*(1.-smoothstep(.0,spread,d));
        }
        outgoingLight+=warmth*vec3(.45,.116,.033)*(.36+light);
        #include <opaque_fragment>`);
    };
    return mat;
  }
  const loader = new T.TextureLoader();
  const skies=["valley","hall"].map(name=>loader.load("/"+name+".webp"));
  for (const [i,map] of skies.entries()) {
    map.colorSpace=T.SRGBColorSpace;
    // Reserve both margins to crossfade the two halves of the panorama.
    map.repeat.x=-.92;
    map.offset.x=.96;
    const half = new T.CylinderGeometry(54,54,56,96,1,true,(i+.5)*Math.PI,Math.PI);
    const material=landscape(map,{side:T.BackSide,fog:false});
    const paintSky=material.onBeforeCompile;
    material.onBeforeCompile=shader=>{
      paintSky(shader);
      shader.uniforms.neighbor={value:skies[1-i]};
      shader.fragmentShader="uniform sampler2D neighbor;\n"+shader.fragmentShader.replace("#include <map_fragment>",`
        #include <map_fragment>
        float edge=min(vMapUv.x,1.-vMapUv.x);
        if(edge<.08) {
          vec2 other=vMapUv+vec2(vMapUv.x<.5?.92:-.92,0.);
          diffuseColor.rgb=mix(texture2D(neighbor,other).rgb,diffuseColor.rgb,smoothstep(0.,.08,edge));
        }`).replace("#include <opaque_fragment>",`
        outgoingLight=mix(vec3(.219,.328,.72),outgoingLight,smoothstep(.0,.25,vMapUv.y));
        outgoingLight=mix(outgoingLight,vec3(.00212,.00439,.0382),smoothstep(.88,1.,vMapUv.y));
        #include <opaque_fragment>`);
    };
    const backdrop = new T.Mesh(half,material);
    backdrop.position.y=10.5;
    sky.add(backdrop);
  }
  sky.rotation.y=-.31;
  scene.add(sky);
  const mist=new T.Mesh(new T.CircleGeometry(60,64),landscape(texture(1536,(c,s)=>{
      c.fillStyle="#829ddd";c.fillRect(0,0,s,s);
      for(let j=0;j<620;j++){
        const a=j*2.4,r=s*.4*Math.sqrt(Math.random()),x=s*.5+r*Math.sin(a),y=s*.5+r*Math.cos(a);
        const cloud=c.createRadialGradient(x,y,0,x,y,92);
        cloud.addColorStop(0,j%3?"#cedeff58":"#334c9470");cloud.addColorStop(1,"#829ddd00");
        c.fillStyle=cloud;c.fillRect(x-92,y-92,184,184);
      }
      c.translate(s/2,s/2);
      for(let row=0;row<13;row++){
        for(let j=0;j<88;j++){
          c.rotate(tau/88);
          c.save();
          c.translate(0,610-row*37+12*Math.sin(j*3+row));
          c.scale(.6+.4*Math.random(),1);
          for(let k=0;k<4;k++){
            const w=20-k*4;
            c.fillStyle="#20356596";
            c.beginPath(); c.moveTo(-w,0); c.lineTo(0,31); c.lineTo(w,0); c.fill();
            c.fillStyle="#e7efffbb";
            c.beginPath(); c.moveTo(-w,3); c.lineTo(0,31); c.lineTo(w*.6,6); c.lineTo(-3,12); c.fill();
            c.translate(0,10);
          }
          c.restore();
        }
        c.rotate(.035);
      }
    }),{fog:false}));
  mist.rotation.x=-Math.PI/2;
  mist.position.y=-17.36;
  sky.add(mist);
  const sun = new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,fog:false,
    map:texture(256,c=>{
      const g=c.createRadialGradient(128,128,0,128,128,128);
      for(const [t,color] of [[0,"#ffffff"],[.29,"#fff8bf"],[.3,"#ffbd57ed"],[.53,"#ff791e71"],[1,"#ff813600"]]) g.addColorStop(t,color);
      c.fillStyle=g;c.fillRect(0,0,256,256);
    })}));
  sun.scale.set(28,28,1);
  scene.add(sun);
  const base = new T.Mesh(new T.CircleGeometry(18,128),landscape(texture(2048,courtyard)));
  base.rotation.x = -Math.PI/2;
  scene.add(base);
  for (const [y,h,r,color] of [[-.08,.15,18,0xaac8f1],[-.19,.075,17.98,0xf5ba59],[-.54,.63,17.95,0x354679]]) {
    const edge = new T.Mesh(new T.CylinderGeometry(r,r,h,128),new T.MeshLambertMaterial({color}));
    edge.position.y=y;
    scene.add(edge);
  }

  const posts = [], post=lantern();
  const warm = new T.SpriteMaterial({ color:0xff9635, map:glow, transparent:true,
    blending:T.AdditiveBlending, opacity:.72,depthWrite:false });
  for(let i=0;i<8;i++) {
    const a = (i+.5)*tau/8;
    const object = post.clone();
    object.position.set(Math.sin(a)*17,0,Math.cos(a)*17);
    object.rotation.y=a+Math.PI;
    const fire = new T.Sprite(warm);
    fire.scale.set(2.45,2.45,1);
    fire.position.set(0,1.26,.32);
    object.add(fire);
    scene.add(object);
    posts.push(object);
  }

  const dust = new Float32Array(1700*3);
  for(let i=0;i<dust.length;i+=3) {
    dust[i]=Math.random()*46-23; dust[i+1]=Math.random()*14; dust[i+2]=Math.random()*46-23;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(dust,3));
  const snow = new T.Points(geometry,new T.PointsMaterial({color:0xefefff,size:.075,
    map:glow,transparent:true,opacity:.79,depthWrite:false}));
  scene.add(snow);

  const morning=new T.Color(0xffb789);
  const ray=new T.Vector3(), delta=new T.Vector3();
  return (dt,cam,finale,slow,hero,falling,lastBell)=>{
    sky.position.copy(cam.position);
    mist.rotation.z+=dt*.008;
    washed.value=slow?.81:0;
    const dawn = T.MathUtils.smoothstep(finale,.33,1.42);
    spread.value=lastBell && dawn<1 ? Math.max(0,finale-.27)*2 : 0;
    if(spread.value) source.value.set(lastBell.x,1.2,lastBell.z).applyMatrix4(cam.matrixWorldInverse).normalize();
    sunrise.value=dawn;
    sun.visible=finale>0;
    sun.material.opacity=dawn;
    sun.position.set(-5,3+dawn*(cam.aspect<.87?14:6),-36).applyQuaternion(cam.quaternion).add(cam.position);
    scene.fog.color.set(0x829ddd).lerp(morning,dawn);
    for(const half of sky.children) half.material.color.setRGB(1+dawn*.64,1-dawn*.14,1-dawn*.24);
    light.color.setRGB(1+dawn*.65,.9-dawn*.08,.81-dawn*.21);
    for (let i=1;i<dust.length;i+=3) {
      dust[i] -= dt*(.84 + i%7 * .15);
      if(dust[i]<0) dust[i]+=14;
    }
    geometry.attributes.position.needsUpdate=true;
    snow.rotation.y+=dt*.014;
    warm.opacity=falling?.08:.72;
    const length=ray.subVectors(hero,cam.position).setY(0).length();
    ray.normalize();
    for(const post of posts) {
      delta.subVectors(post.position,cam.position).setY(0);
      const depth=delta.dot(ray);
      post.visible=delta.lengthSq()>31 && (depth<0 || depth>length || Math.abs(delta.x*ray.z-delta.z*ray.x)>3);
    }
  };
}
