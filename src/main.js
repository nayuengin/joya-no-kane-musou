import { arts, Battle } from "./battle.js";
import { clock, GOAL } from "./rules.js";
import { createView } from "./view.js";
import { bindInput, camera, clear, controls, followCrowd } from "./input.js";
import { enable, play, cue } from "./audio.js";
import { enroll, submission } from "./ranking.js";

const $=selector=>document.querySelector(selector);
const buttons=name=>$('[data-act="'+name+'"]');
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const delusions=["二度寝","物欲","深夜のラーメン","未読の山","三日坊主","買いすぎ","先延ばし","食べすぎ","寝正月","夜ふかし","積みゲー","承認欲求"];
let b,view,ticket,last,frameId,combat=false,muted=false,announcement,victory,countdown,lesson,best;
try {
  const times=JSON.parse(localStorage.getItem("joya.best"));
  if(Array.isArray(times) && times.length===GOAL && times.every(Number.isSafeInteger)) best=times;
} catch(e) { console.info("No local best",e.name); }
const difference=ms=>(ms>0?"＋":ms<0?"−":"±")+(Math.abs(ms)/1000).toFixed(3)+"秒";
for(let i=0;i<52;i++) {
  const flake=document.createElement("i"),size=1+Math.random()*4;
  flake.style.cssText=`left:${Math.random()*115}%;width:${size}px;height:${size}px;opacity:${Math.random()*.85};animation-duration:${5+Math.random()*10}s;animation-delay:-${Math.random()*18}s`;
  $(".snow").append(flake);
}
$("#audio").onclick=()=>{
  muted=!muted;
  enable(!muted);
  $("#audio").setAttribute("aria-pressed",String(!muted));
  $("#audio").setAttribute("aria-label",muted?"音を出す":"音を消す");
  $("#audio use").setAttribute("href",muted?"#silent":"#sound");
};

function animate(node,frames,duration) {
  if (reduced.matches) return;
  node.getAnimations().forEach(a=>a.cancel());
  node.animate(frames,{duration,easing:"ease-out"});
}
function announce(message,kind="",duration=1550) {
  clearTimeout(announcement);
  $("#announce").className=kind;
  $("#announce").textContent=message;
  animate($("#announce"),[{scale:"1.45",opacity:.25},{scale:1,opacity:1,offset:.2},{opacity:1,offset:.78},{opacity:0}],duration);
  announcement=setTimeout(()=>$("#announce").textContent="",duration);
}

function effects(event) {
  if(event.type==="slash") {
    for(const e of event.hits) if(e.hp<=0) e.delusion=delusions[(e.id-1)%delusions.length];
  }
  view.react(event,b);
  if(event.type==="wave") {
    announce("大鐘襲来","major",970);
    cue("gong");
  } else if(event.type==="echo") {
    cue("ult");
  } else if(event.type==="hurt") {
    cue("hurt");
    animate($("#damage"),[{opacity:.78},{opacity:0}],360);
  } else if(event.type==="perfect") {
    announce("ジャスト回避　＋24","perfect",500);
    animate($("#damage"),[{boxShadow:"inset 0 0 5vw #3fdaff",opacity:.62},{boxShadow:"inset 0 0 1vw #64faff",opacity:0}],370);
    cue("hit",4);
  } else if(event.type==="heal") {
    animate($("#vitals"),[{filter:"drop-shadow(0 0 15px #6fffa7)"},{filter:"none"}],680);
  } else if(event.type==="shot") cue("swing");
  else if(event.type==="start") {
    const art=arts[event.name];
    if(art) {
      clearTimeout(announcement);
      $("#announce").textContent="";
      const cut=$("#cutin");
      cut.className=event.name;
      cut.style.animationDuration=art.windup+"s";
      cut.querySelector("b").textContent=art.title;
      cut.hidden=false;
      if(event.name!=="ult") cue("hit",event.name==="heal"?5:2);
    } else if(event.name==="skill") {
      announce("月　輪");
    }
  } else if(event.type==="dash") cue("dash");
  else if(event.type==="slash") {
    const count=b.kills.length, down=event.hits.filter(e=>e.hp<=0).length;
    if(event.move.name!=="ult") {
      if(event.move.name!=="shot") cue("swing");
      if(event.hits.length) cue("hit",b.step);
    }
    if (down) {
      if (b.energy===100 && !buttons("ult").classList.contains("ready")) announce("奥義　開眼");
      $("#ticker").textContent="✦　"+event.hits.find(e=>e.delusion).delusion+"　消滅　／　残り "+(GOAL-count)+" 体　✦";
      animate($("#ticker"),[{opacity:.2,translate:"0 13px"},{opacity:1,translate:"0 0"}],220);
      animate($("#combo b"),[{scale:"1.35"},{scale:1}],180);
    }
  }
}

function put(selector,value) {
  const element=$(selector);
  if(element.textContent!==String(value)) element.textContent=value;
}
function hud() {
  put("#life",b.hp);
  $("#bar i").style.width=b.hp+"%";
  put("#clock",clock(b.ms));
  put("#buff",b.boost?"攻撃×2　"+Math.ceil(b.boost)+"秒":"");
  $(".score").hidden=!best || !b.kills.length;
  if(best && b.kills.length) put("#split",difference(b.kills.at(-1)-best[b.kills.length-1]));
  put("#kills",b.kills.length);
  $("#combo").hidden=b.stats.combo<2 || b.ms-b.kills.at(-1)>2500;
  put("#combo b",b.stats.combo);
  $("#lesson").hidden=!lesson || b.ms>4800 || !!b.move || !!b.kills.length || b.aiming || !!$("#announce").textContent;
  if(lesson) {
    buttons("attack").classList.toggle("hint",!b.kills.length && !b.move);
    if(!lesson.dash && b.enemies.some(e=>e.cast)) lesson.dash=b.ms+1800;
    if(!lesson.beam && b.energy>=40) lesson.beam=b.ms+2800;
    buttons("dash").classList.toggle("hint",lesson.dash>b.ms);
    buttons("beam").classList.toggle("hint",lesson.beam>b.ms && b.energy>=40);
  }
  $("#cutin").hidden=!b.move?.cost || b.move.age>=b.move.windup || b.cleared;
  $("#field").classList.toggle("ringing",b.move?.name==="ult" && b.move.age<b.move.windup+.32 && !b.cleared);
  const danger=$("#danger");
  danger.hidden=!Number.isFinite(b.danger) || b.invincible>0 || b.cleared;
  danger.classList.toggle("now",b.danger<=.2);
  if(!danger.hidden) put("#danger",b.danger<=.2?"回避！":"予兆　"+b.danger.toFixed(1));
  put('[data-act="skill"] small',b.cooldown ? Math.ceil(b.cooldown) : "");
  put("#energy",b.energy);
  $(".arts").style.setProperty("--energy",b.energy+"%");
  for(const name in arts) {
    const button=buttons(name), cost=arts[name].cost;
    button.style.setProperty("--charge",Math.min(100,100*b.energy/cost)+"%");
    button.classList.toggle("ready",b.energy>=cost);
  }
  buttons("dash").style.opacity=b.dashWait?.55:1;
}

function frame(now) {
  if(!combat) return;
  let elapsed=Math.max(0,(now-last)/1000);
  last=now;
  if(countdown>0) {
    const before=Math.ceil(countdown/.8);
    countdown=Math.max(0,countdown-elapsed);
    const step=Math.ceil(countdown/.8);
    if(step!==before) {
      put("#countdown",["始め","壱","弐","参"][step]);
      $("#countdown").classList.toggle("go",step===0);
      cue(step?"hit":"gong",step);
    }
    if(countdown>0) {
      view.frame(b,Math.min(.1,elapsed),camera.yaw,camera.pitch);
      frameId=requestAnimationFrame(frame);
      return;
    }
    ticket=enroll();
    elapsed=0;
  }
  const dt=Math.min(.1,elapsed);
  let remaining=dt;
  while(remaining>0 && b.hp && !b.cleared) {
    const tick=Math.min(1/120,remaining);
    // Limit physics catch-up, but a slow frame must still count against the time.
    b.update(tick,controls(b),tick*elapsed/dt);
    remaining-=tick;
  }
  for(const event of b.events) effects(event);
  b.events.length=0;
  if (b.cleared) {
    if(!victory) {
      $("#field").classList.add("cleared");
      clearTimeout(announcement);
      $("#announce").textContent="";
      cue("gong");
    }
    victory+=dt;
    if(victory>=1.05 && $("#field").classList.replace("cleared","sunrise")) {
      announce("百八煩悩　浄化","major",1650);
    }
  }
  followCrowd(b,dt);
  view.frame(b,dt,camera.yaw,camera.pitch,victory);
  $("#countdown").hidden=b.ms>=250;
  hud();
  if(!b.hp || victory>=2.3) finish();
  else frameId=requestAnimationFrame(frame);
}

function resume() {
  $("#paused").close();
  combat=true;
  play(true);
  last=performance.now();
  $("#field").classList.remove("stopped");
  frameId=requestAnimationFrame(frame);
}
function stop() {
  cancelAnimationFrame(frameId);
  $("#field").classList.add("stopped");
  combat=false;
  clear();
  play(false);
}
function pause() {
  if(!combat) return;
  stop();
  $("#paused").showModal();
}
function home() {
  stop();
  document.querySelectorAll("dialog[open]").forEach(el=>el.close());
  $("#title").hidden=false;
  $("#field").hidden=$("#stop").hidden=true;
  $("#play").focus({preventScroll:true});
}
function start() {
  $("#result").close();
  $("#field").hidden=$("#stop").hidden=false;
  $("#title").hidden=true;
  clear();
  try {
    view??=createView($("#arena"));
  } catch(error) {
    console.error("3D initialization",error.name);
    home();
    $("#failure").textContent="3D画面を開けません。WebGL 2対応のブラウザでお試しください。";
    return;
  }
  b=new Battle();
  victory=0;
  countdown=2.4;
  $("#countdown").classList.remove("go");
  $("#countdown").hidden=false;
  put("#countdown","参");
  $("#field").classList.remove("cleared","sunrise");
  lesson={};
  try {
    if(localStorage.getItem("joya.tutorial")) lesson=null;
    else localStorage.setItem("joya.tutorial","1");
  } catch(e) { console.info("Tutorial state unavailable",e.name); }
  for(const button of document.querySelectorAll(".hint")) button.classList.remove("hint");
  camera.pitch=.51;camera.yaw=camera.manualUntil=0;
  view.frame(b,0,camera.yaw,camera.pitch);
  $("#ticker").textContent="✦　煩悩　残り 108　✦";
  $("#lesson").textContent=matchMedia("(pointer:coarse),(max-width:950px)").matches?"「斬」を長押しで連続攻撃":"左クリック長押しで連続攻撃";
  hud();
  clearTimeout(announcement);
  $("#announce").textContent="";
  resume();
  cue("hit",3);
}
function finish() {
  stop();
  const score=b.stats.score.toLocaleString();
  put("#result h2",b.cleared?"百八煩悩　浄化":"討伐失敗");
  put("#total",score);
  put("#count",b.kills.length);
  put("#best",b.stats.best);
  put("#time",clock(b.ms));
  $("#field").classList.toggle("cleared",b.cleared);
  $("#result").classList.toggle("clear",b.cleared);
  const damage=b.hitsTaken?`被弾 ${b.hitsTaken}回`:"無傷";
  put("#condition",damage);
  put("#personal","");
  if(b.cleared) {
    const delta=best?b.ms-best.at(-1):0;
    put("#personal",best?difference(delta)+(delta<0?"　自己新記録":"　自己ベストとの差"):"初クリア！");
    if(!best || delta<0) {
      best=b.kills;
      try { localStorage.setItem("joya.best",JSON.stringify(best)); }
      catch(e) { console.info("Best time available for this session",e.name); }
    }
  }
  submission(ticket,b.record());
  const share=new URL("https://twitter.com/intent/tweet");
  const result=b.cleared?`除夜の鐘108体を ${clock(b.ms)} で討伐！`:`除夜の鐘を${b.kills.length}体討伐。残る煩悩はあと${GOAL-b.kills.length}個！`;
  share.searchParams.set("text",`${result}　${damage}。最大${b.stats.best}連撃。\n#除夜の鐘無双`);
  share.searchParams.set("url","https://joya.nayuengin.dev/");
  $("#share").href=share.href;
  $("#result").showModal();
}

bindInput(()=>combat,pause);
$("#stop").onclick=pause;
$("#resume").onclick=resume;
$("#play").onclick=$("#retry").onclick=start;
$("#paused").oncancel=e=>{e.preventDefault();resume();};
$("#result").oncancel=e=>e.preventDefault();
for(const el of document.querySelectorAll("[data-home]")) el.onclick=home;
for(const el of document.querySelectorAll("[data-help]")) el.onclick=()=>$("#info").showModal();
for(const el of document.querySelectorAll("[data-close],.close")) el.onclick=()=>el.closest("dialog").close();
document.addEventListener("visibilitychange",()=>{ if (document.hidden) pause(); });
window.addEventListener("blur",pause);
window.addEventListener("resize",()=>{
  if(!view || $("#field").hidden) return;
  view.resize();
  // A resize clears the canvas even when the result or pause dialog has stopped the loop.
  if(!combat) view.frame(b,0,camera.yaw,camera.pitch,victory);
});
