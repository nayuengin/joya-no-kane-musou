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
  for (const [t,color] of [[0,"#839dc7"],[.58,"#647ca8"],[.9,"#455f91"],[1,"#c8e4ff"]]) gradient.addColorStop(t,color);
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
    c.strokeStyle="#243c68bb";
    c.stroke();
    c.lineWidth=width;
    c.strokeStyle="#ffdc8bc4";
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
  for(let k=0;k<3600;k++) {
    c.rotate(tau/3600);
    c.fillStyle = "#dfedff38";
    c.beginPath(); c.arc(r-Math.random()*48,0,Math.random()*31,0,tau); c.fill();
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
  scene.background = new T.Color(0x081635);
  scene.fog = new T.FogExp2(0x829ddd,.021);
  const light = new T.DirectionalLight(0xffefdf,2.05);
  light.position.set(-6,10,5);
  const rim = new T.DirectionalLight(0x99deff,2.5);
  rim.position.set(4,3,-7);
  scene.add(light,rim,new T.HemisphereLight(0xe6edff,0xbea6cf,1.8));

  const sky = new T.Group();
  const loader = new T.TextureLoader();
  for (const [i,name] of ["valley","hall"].entries()) {
    const map = loader.load("/"+name+".webp");
    map.colorSpace=T.SRGBColorSpace;
    map.repeat.x=-1;
    map.offset.x=1;
    const half = new T.CylinderGeometry(54,54,56,96,1,true,(i+.5)*Math.PI,Math.PI);
    const backdrop = new T.Mesh(half,new T.MeshBasicMaterial({map,side:T.BackSide,fog:false}));
    backdrop.position.y=10.5;
    sky.add(backdrop);
  }
  sky.rotation.y=-.31;
  scene.add(sky);
  const base = new T.Mesh(new T.CircleGeometry(18,128),new T.MeshBasicMaterial({map:texture(2048,courtyard)}));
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

  return (dt,cam,count)=>{
    sky.position.copy(cam.position);
    const dawn = Math.min(count/108,1);
    for(const half of sky.children) half.material.color.setRGB(1+dawn*.64,1-dawn*.14,1-dawn*.24);
    light.color.setRGB(1+dawn*.65,.9-dawn*.08,.81-dawn*.21);
    for (let i=1;i<dust.length;i+=3) {
      dust[i] -= dt*(.84 + i%7 * .15);
      if(dust[i]<0) dust[i]+=14;
    }
    geometry.attributes.position.needsUpdate=true;
    snow.rotation.y+=dt*.014;
    for(const post of posts) post.visible = post.position.distanceToSquared(cam.position)>31;
  };
}
