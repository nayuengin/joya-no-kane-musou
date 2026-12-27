import { arts, Battle } from "./battle.js";
import { clock, GOAL } from "./rules.js";
import { createView } from "./view.js";
import { bindInput, camera, clear, controls } from "./input.js";
import { enable, play, cue } from "./audio.js";
import { enroll, submission } from "./ranking.js";

const $=selector=>document.querySelector(selector);
const buttons=name=>$('[data-act="'+name+'"]');
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const delusions=["二度寝","物欲","深夜のラーメン","未読の山","三日坊主","買いすぎ","先延ばし","食べすぎ","寝正月","夜ふかし","積みゲー","承認欲求"];
let b,view,ticket,last,frameId,combat=false,muted=false,announcement,victory;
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
  } else if(event.type==="perfect") {
    announce("ジャスト回避　＋24");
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
      cue(event.name==="ult"?"gong":"hit",event.name==="heal"?5:2);
    } else if(event.name==="skill") {
      announce("月　輪");
    }
  } else if(event.type==="dash") cue("dash");
  else if(event.type==="slash") {
    const count=b.kills.length, down=event.hits.filter(e=>e.hp<=0).length;
    if(event.move.name!=="shot") cue("swing");
    if (event.hits.length) cue(event.move.name==="ult"?"ult":"hit",b.step);
    if (down) {
      if (b.energy===100 && !buttons("ult").classList.contains("ready")) announce("奥義　開眼");
      $("#ticker").textContent="✦　"+delusions[(count-1)%delusions.length]+"　消滅　／　残り "+(GOAL-count)+" 体　✦";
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
  put("#wave","第 "+b.wave+" 波");
  put("#buff",b.boost?"攻撃×2　"+Math.ceil(b.boost)+"秒":"");
  put("#points",b.stats.score.toLocaleString());
  put("#kills",b.kills.length);
  $("#combo").hidden=b.stats.combo<2 || b.ms-b.kills.at(-1)>2500;
  put("#combo b",b.stats.combo);
  $("#lesson").hidden=b.ms>4800 || !!b.move || !!b.kills.length || b.aiming || !!$("#announce").textContent;
  $("#cutin").hidden=!b.move?.cost || b.move.age>=b.move.windup || b.cleared;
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
  const elapsed=Math.max(0,(now-last)/1000);
  const dt=Math.min(.1,elapsed);
  last=now;
  let remaining=dt;
  while(remaining>0 && b.hp && !b.cleared) {
    const tick=Math.min(1/120,remaining);
    // Limit physics catch-up, but a slow frame must still count against the time.
    b.update(tick,controls(b),tick*elapsed/dt);
    remaining-=tick;
  }
  for(const event of b.events) effects(event);
  b.events.length=0;
  if (b.cleared && !victory) {
    victory=now+1050;
    announce("百八煩悩　浄化");
    animate($("#damage"),[{boxShadow:"inset 0 0 10vw #ffbe54",opacity:.75},{boxShadow:"inset 0 0 3vw #ffdc8b",opacity:0}],1000);
    cue("gong");
  }
  view.frame(b,dt,camera.yaw,camera.pitch);
  hud();
  if(!b.hp || (victory && now>=victory)) finish();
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
  ticket=enroll();
  camera.pitch=.4;camera.yaw=0;
  view.frame(b,0,camera.yaw,camera.pitch);
  $("#ticker").textContent="✦　煩悩　残り 108　✦";
  $("#lesson").textContent=matchMedia("(pointer:coarse),(max-width:950px)").matches?"「斬」を長押しで連続攻撃":"左クリック長押しで連続攻撃";
  hud();
  clearTimeout(announcement);
  $("#announce").textContent="";
  resume();
}
function finish() {
  stop();
  const score=b.stats.score.toLocaleString();
  put("#result h2",b.cleared?"百八煩悩　浄化":"討伐失敗");
  put("#total",score);
  put("#count",b.kills.length);
  put("#best",b.stats.best);
  put("#time",clock(b.ms));
  submission(ticket,b.record());
  const share=new URL("https://twitter.com/intent/tweet");
  const result=b.cleared?`除夜の鐘108体を ${clock(b.ms)} で討伐！`:`除夜の鐘を${b.kills.length}体討伐。残る煩悩はあと${GOAL-b.kills.length}個！`;
  share.searchParams.set("text",`${result}　最大${b.stats.best}連撃。\n#除夜の鐘無双`);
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
