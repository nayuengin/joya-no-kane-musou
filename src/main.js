import { Battle } from "./battle.js";
import { createView } from "./view.js";
import { bindInput, camera, clear, controls } from "./input.js";
import { enable, play, cue } from "./audio.js";
import { enroll, submission } from "./ranking.js";

const $=selector=>document.querySelector(selector);
const buttons=name=>$('[data-act="'+name+'"]');
const clock=ms=>Math.floor(ms/60000)+":"+String(Math.floor(ms/1000)%60).padStart(2,"0");
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const delusions=["二度寝","物欲","深夜のラーメン","未読の山","三日坊主","買いすぎ","先延ばし","食べすぎ","寝正月","夜ふかし","積みゲー","承認欲求"];
let b,view,ticket,last,frameId,combat=false,muted=false,announcement;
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
function announce(message) {
  clearTimeout(announcement);
  $("#announce").textContent=message;
  animate($("#announce"),[{scale:"1.45",opacity:.25},{scale:1,opacity:1,offset:.2},{opacity:1,offset:.78},{opacity:0}],1550);
  announcement=setTimeout(()=>$("#announce").textContent="",1540);
}

function effects(event) {
  view.react(event,b);
  if(event.type==="wave") {
    announce("第 "+b.wave+" 波　大鐘襲来");
    cue("gong");
  } else if(event.type==="hurt") {
    cue("hurt");
    animate($("#damage"),[{opacity:.78},{opacity:0}],360);
  } else if(event.type==="start") {
    if(event.name==="ult") {
      clearTimeout(announcement);
      $("#announce").textContent="";
      $("#cutin").hidden=false;
      cue("gong");
    } else if(event.name==="skill") {
      announce("月　輪");
    }
  } else if(event.type==="dash") cue("dash");
  else if(event.type==="slash") {
    const count=b.kills.length, down=event.hits.filter(e=>e.hp<=0).length;
    cue("swing");
    if (event.hits.length) cue(event.move.name==="ult"?"ult":"hit",b.step);
    if (down) {
      if(Math.floor(count/108)>Math.floor((count-down)/108)) {
        announce("百八煩悩　浄化");
        cue("gong");
      } else if (b.energy===100 && !buttons("ult").classList.contains("ready")) announce("奥義　開眼");
      $("#ticker").textContent="✦　"+delusions[(count-1)%delusions.length]+"　消滅　／　"+(108-count%108)+" 煩悩　✦";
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
  put("#wave","第 "+b.wave+" 波　×"+b.wave);
  put("#points",b.stats.score.toLocaleString());
  put("#kills",b.kills.length);
  $("#combo").hidden=b.stats.combo<2 || b.ms-b.kills.at(-1)>2500;
  put("#combo b",b.stats.combo);
  $("#lesson").hidden=b.ms>4800 || !!b.move || !!b.kills.length;
  $("#cutin").hidden=b.move?.name!=="ult" || b.move.age>.85;
  put('[data-act="skill"] small',b.cooldown ? Math.ceil(b.cooldown) : "");
  put('[data-act="ult"] small',b.energy+"%");
  buttons("ult").style.setProperty("--charge",b.energy+"%");
  buttons("ult").classList.toggle("ready",b.energy===100);
  buttons("dash").style.opacity=b.dashWait?.55:1;
}

function frame(now) {
  if(!combat) return;
  const dt=Math.max(0,Math.min(.1,(now-last)/1000));
  last=now;
  let remaining=dt;
  while(remaining>0) {
    const tick=Math.min(1/120,remaining);
    b.update(tick,controls(b));
    remaining-=tick;
  }
  for(const event of b.events) effects(event);
  b.events.length=0;
  view.frame(b,dt,camera.yaw,camera.pitch);
  hud();
  if(!b.hp) finish();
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
  ticket=enroll();
  camera.pitch=.27;camera.yaw=0;
  $("#ticker").textContent="✦　残り 108 煩悩　✦";
  $("#lesson").textContent=matchMedia("(pointer:coarse),(max-width:950px)").matches?"「斬」を長押しで連続攻撃":"左クリック長押しで連続攻撃";
  hud();
  announce("第一波　開戦");
  resume();
}
function finish() {
  stop();
  const score=b.stats.score.toLocaleString();
  put("#total",score);
  put("#count",b.kills.length);
  put("#best",b.stats.best);
  put("#time",clock(b.ms));
  submission(ticket,b.record());
  const share=new URL("https://twitter.com/intent/tweet");
  share.searchParams.set("text",`除夜の鐘を${b.kills.length}体倒した！　${score}点、最大${b.stats.best}連撃。\n#除夜の鐘無双`);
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
