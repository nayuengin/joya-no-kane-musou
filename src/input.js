const keyboard = { KeyJ:"attack", Space:"jump", ShiftLeft:"dash", ShiftRight:"dash", KeyE:"skill", KeyQ:"ult" };
const stick = document.querySelector("#stick");
const buttons = [...document.querySelectorAll("[data-act]")];
const held = new Map(), queue=new Map();
let drag, thumb, sx=0, sz=0;
export const camera = {yaw:0, pitch:.27};

export function clear() {
  held.clear(); queue.clear();
  drag=thumb=null;
  sx=sz=0;
  stick.firstElementChild.style.transform="";
  for(const btn of buttons) btn.classList.remove("pressed");
}

function press(id,act) {
  held.set(id,act);
  if (act) queue.set(act,performance.now()+260);
}

export function controls(b) {
  const now=performance.now(), actions=new Set(held.values());
  const ready = name => (queue.get(name)??0)>now;
  const right=sx+(held.has("KeyD")?1:0)-(held.has("KeyA")?1:0);
  const back=sz+(held.has("KeyS")?1:0)-(held.has("KeyW")?1:0);
  const {sin,cos}=Math, yaw=camera.yaw;
  const input={
    x:right*cos(yaw)+back*sin(yaw),z:back*cos(yaw)-right*sin(yaw),
    attack:actions.has("attack")||ready("attack"),
    skill:ready("skill"),jump:ready("jump"),dash:ready("dash"),ult:ready("ult")
  };
  if (!b.freeze) {
    if (!b.sprint && !b.move) {queue.delete("attack");queue.delete("jump");}
    if (!b.dashWait && b.move?.name!=="ult") queue.delete("dash");
    if (!b.sprint && (!b.move || b.move.reach<5)) {
      if (!b.cooldown) queue.delete("skill");
      if (b.energy===100) queue.delete("ult");
    }
  }
  return input;
}

export function bindInput(active,toggle) {
  const arena=document.querySelector("#arena");
  window.addEventListener("keydown",e=>{
    if (!active()) return;
    if (e.code==="Escape" || e.code==="KeyP") {
      e.preventDefault();
      if(!e.repeat) toggle();
    } else if (keyboard[e.code] || ["KeyW","KeyA","KeyS","KeyD"].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) press(e.code,keyboard[e.code]);
    }
  });
  window.addEventListener("keyup",e=>held.delete(e.code));
  for(const btn of buttons) {
    btn.onpointerdown=e=>{
      if (!active()) return;
      btn.setPointerCapture(e.pointerId);
      btn.classList.add("pressed");
      press(e.pointerId,btn.dataset.act);
    };
    btn.onlostpointercapture=()=>btn.classList.remove("pressed");
    btn.onclick=e=>{if(!e.detail && active()) queue.set(btn.dataset.act,performance.now()+260);};
  }
  arena.oncontextmenu=e=>e.preventDefault();
  arena.onpointerdown=e=>{
    if (!active()) return;
    arena.setPointerCapture(e.pointerId);
    if (!drag) drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    if (e.pointerType==="mouse" && e.button===0) press(e.pointerId,"attack");
  };
  arena.onpointermove=e=>{
    if (drag?.id!==e.pointerId) return;
    camera.yaw-=(e.clientX-drag.x)*.006;
    camera.pitch=Math.max(.1,Math.min(.91,camera.pitch+(e.clientY-drag.y)*.004));
    drag.x=e.clientX;drag.y=e.clientY;
  };
  stick.onpointerdown=e=>{
    if (thumb!=null || !active()) return;
    thumb=e.pointerId;
    stick.setPointerCapture(thumb);
    stick.onpointermove(e);
  };
  stick.onpointermove=e=>{
    if(thumb!==e.pointerId) return;
    const box=stick.getBoundingClientRect(),r=box.width*.5;
    const x=e.clientX-box.x-r,z=e.clientY-box.y-r;
    const d=Math.max(r*.74,Math.hypot(x,z));
    sx=x/d; sz=z/d;
    stick.firstElementChild.style.transform=`translate(${sx*r*.74}px,${sz*r*.74}px)`;
  };
  function release(e) {
    held.delete(e.pointerId);
    if(e.pointerId===thumb) { sx=sz=0; thumb=null; stick.firstElementChild.style.transform=""; }
    if(e.pointerId===drag?.id) drag=null;
  }
  window.addEventListener("pointerup",release);
  window.addEventListener("pointercancel",release);
}
