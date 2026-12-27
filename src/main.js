import { arts, Battle } from "./battle.js";
import { clock, GOAL } from "./rules.js";
import { createView, ensureViewReady, isViewReady, warmView } from "./view.js";
import { bindInput, camera, clear, controls, followCrowd } from "./input.js";
import { enable, play, cue, preloadAudio, unlockAudio } from "./audio.js";
import { enroll, submission } from "./ranking.js";

const $ = selector => document.querySelector(selector);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const delusions = ["二度寝", "物欲", "深夜のラーメン", "未読の山", "三日坊主", "買いすぎ", "先延ばし", "食べすぎ", "寝正月", "夜ふかし", "積みゲー", "承認欲求"];

// Cache all frequently accessed DOM nodes once instead of querying every frame.
const el = {
  snow: $(".snow"),
  audio: $("#audio"),
  audioUse: $("#audio use"),
  announce: $("#announce"),
  damage: $("#damage"),
  vitals: $("#vitals"),
  cutin: $("#cutin"),
  cutinTitle: $("#cutin b"),
  ticker: $("#ticker"),
  combo: $("#combo"),
  comboNum: $("#combo b"),
  life: $("#life"),
  barFill: $("#bar i"),
  clock: $("#clock"),
  buff: $("#buff"),
  score: $(".score"),
  split: $("#split"),
  kills: $("#kills"),
  lesson: $("#lesson"),
  field: $("#field"),
  danger: $("#danger"),
  skillSmall: $('[data-act="skill"] small'),
  energy: $("#energy"),
  arts: $(".arts"),
  countdown: $("#countdown"),
  paused: $("#paused"),
  title: $("#title"),
  stop: $("#stop"),
  play: $("#play"),
  retry: $("#retry"),
  resume: $("#resume"),
  arena: $("#arena"),
  failure: $("#failure"),
  result: $("#result"),
  resultTitle: $("#result h2"),
  total: $("#total"),
  count: $("#count"),
  best: $("#best"),
  time: $("#time"),
  condition: $("#condition"),
  personal: $("#personal"),
  share: $("#share"),
  info: $("#info"),
  btn: {
    attack: $('[data-act="attack"]'),
    dash: $('[data-act="dash"]'),
    beam: $('[data-act="beam"]'),
    heal: $('[data-act="heal"]'),
    ult: $('[data-act="ult"]'),
  },
};

let b, view, ticket, last, frameId, combat = false, muted = false, announcement, victory, countdown, lesson, best;
let prevHud = {}, starting = false, startGen = 0;

try {
  const times = JSON.parse(localStorage.getItem("joya.best"));
  if (Array.isArray(times) && times.length === GOAL && times.every(Number.isSafeInteger)) best = times;
} catch (e) { console.info("No local best", e.name); }
const difference = ms => (ms > 0 ? "＋" : ms < 0 ? "−" : "±") + (Math.abs(ms) / 1000).toFixed(3) + "秒";

{
  const frag = document.createDocumentFragment();
  for (let i = 0; i < 40; i++) {
    const flake = document.createElement("i"), size = 2 + Math.random() * 4;
    flake.style.cssText = `left:${Math.random() * 115}%;width:${size}px;height:${size}px;opacity:${Math.random() * .85};animation-duration:${5 + Math.random() * 10}s;animation-delay:-${Math.random() * 18}s`;
    frag.append(flake);
  }
  el.snow.append(frag);
}

el.audio.onclick = () => {
  muted = !muted;
  enable(!muted);
  el.audio.setAttribute("aria-pressed", String(!muted));
  el.audio.setAttribute("aria-label", muted ? "音を出す" : "音を消す");
  el.audioUse.setAttribute("href", muted ? "#silent" : "#sound");
};

function animate(node, frames, duration) {
  if (reduced.matches) return;
  node.getAnimations().forEach(a => a.cancel());
  node.animate(frames, { duration, easing: "ease-out" });
}
function announce(message, kind = "", duration = 1550) {
  clearTimeout(announcement);
  el.announce.className = kind;
  el.announce.textContent = message;
  animate(el.announce, [{ scale: "1.45", opacity: .25 }, { scale: 1, opacity: 1, offset: .2 }, { opacity: 1, offset: .78 }, { opacity: 0 }], duration);
  announcement = setTimeout(() => { el.announce.textContent = ""; }, duration);
}

function effects(event) {
  if (event.type === "slash") {
    for (const e of event.hits) if (e.hp <= 0) e.delusion = delusions[(e.id - 1) % delusions.length];
  }
  view.react(event, b);
  if (event.type === "wave") {
    announce("大鐘襲来", "major", 970);
    cue("gong");
  } else if (event.type === "echo") {
    cue("ult");
  } else if (event.type === "hurt") {
    cue("hurt");
    animate(el.damage, [{ opacity: .78 }, { opacity: 0 }], 360);
  } else if (event.type === "perfect") {
    announce("ジャスト回避　＋24", "perfect", 500);
    animate(el.damage, [{ boxShadow: "inset 0 0 5vw #3fdaff", opacity: .62 }, { boxShadow: "inset 0 0 1vw #64faff", opacity: 0 }], 370);
    cue("hit", 4);
  } else if (event.type === "heal") {
    animate(el.vitals, [{ filter: "drop-shadow(0 0 15px #6fffa7)" }, { filter: "none" }], 680);
  } else if (event.type === "shot") cue("swing");
  else if (event.type === "start") {
    const art = arts[event.name];
    if (art) {
      clearTimeout(announcement);
      el.announce.textContent = "";
      el.cutin.className = event.name;
      el.cutin.style.animationDuration = art.windup + "s";
      el.cutinTitle.textContent = art.title;
      el.cutin.hidden = false;
      prevHud.cutinHidden = false;
      if (event.name !== "ult") cue("hit", event.name === "heal" ? 5 : 2);
    } else if (event.name === "skill") {
      announce("月　輪");
    }
  } else if (event.type === "dash") cue("dash");
  else if (event.type === "slash") {
    const count = b.kills.length, down = event.hits.filter(e => e.hp <= 0).length;
    if (event.move.name !== "ult") {
      if (event.move.name !== "shot") cue("swing");
      if (event.hits.length) cue("hit", b.step);
    }
    if (down) {
      if (b.energy === 100 && !el.btn.ult.classList.contains("ready")) announce("奥義　開眼");
      el.ticker.textContent = "✦　" + event.hits.find(e => e.delusion).delusion + "　消滅　／　残り " + (GOAL - count) + " 体　✦";
      animate(el.ticker, [{ opacity: .2, translate: "0 13px" }, { opacity: 1, translate: "0 0" }], 220);
      animate(el.comboNum, [{ scale: "1.35" }, { scale: 1 }], 180);
    }
  }
}

function setText(node, value) {
  const s = String(value);
  // Mutate the existing Text node in place to avoid creating/GCing 60 Text nodes per second.
  if (node.firstChild?.nodeType === 3) {
    if (node.firstChild.nodeValue !== s) node.firstChild.nodeValue = s;
  } else if (node.textContent !== s) {
    node.textContent = s;
  }
}

function hud() {
  if (prevHud.hp !== b.hp) {
    prevHud.hp = b.hp;
    setText(el.life, b.hp);
    el.barFill.style.width = b.hp + "%";
  }
  const timeText = clock(b.ms);
  if (prevHud.clock !== timeText) {
    prevHud.clock = timeText;
    setText(el.clock, timeText);
  }
  const buffSec = b.boost ? Math.ceil(b.boost) : 0;
  if (prevHud.buffSec !== buffSec) {
    prevHud.buffSec = buffSec;
    setText(el.buff, buffSec ? "攻撃×2　" + buffSec + "秒" : "");
  }
  const killCount = b.kills.length;
  const scoreHidden = !best || !killCount;
  if (prevHud.scoreHidden !== scoreHidden) {
    prevHud.scoreHidden = scoreHidden;
    el.score.hidden = scoreHidden;
  }
  if (!scoreHidden && prevHud.killCount !== killCount) {
    setText(el.split, difference(b.kills.at(-1) - best[killCount - 1]));
  }
  if (prevHud.killCount !== killCount) {
    prevHud.killCount = killCount;
    setText(el.kills, killCount);
  }
  const comboHidden = b.stats.combo < 2 || b.ms - b.kills.at(-1) > 2500;
  if (prevHud.comboHidden !== comboHidden) {
    prevHud.comboHidden = comboHidden;
    el.combo.hidden = comboHidden;
  }
  if (!comboHidden && prevHud.combo !== b.stats.combo) {
    prevHud.combo = b.stats.combo;
    setText(el.comboNum, b.stats.combo);
  }
  const lessonHidden = !lesson || b.ms > 4800 || !!b.move || !!killCount || b.aiming || !!el.announce.textContent;
  if (prevHud.lessonHidden !== lessonHidden) {
    prevHud.lessonHidden = lessonHidden;
    el.lesson.hidden = lessonHidden;
  }
  if (lesson) {
    const atkHint = !killCount && !b.move;
    if (prevHud.atkHint !== atkHint) { prevHud.atkHint = atkHint; el.btn.attack.classList.toggle("hint", atkHint); }
    if (!lesson.dash && b.enemies.some(e => e.cast)) lesson.dash = b.ms + 1800;
    if (!lesson.beam && b.energy >= 40) lesson.beam = b.ms + 2800;
    const dashHint = lesson.dash > b.ms;
    const beamHint = lesson.beam > b.ms && b.energy >= 40;
    if (prevHud.dashHint !== dashHint) { prevHud.dashHint = dashHint; el.btn.dash.classList.toggle("hint", dashHint); }
    if (prevHud.beamHint !== beamHint) { prevHud.beamHint = beamHint; el.btn.beam.classList.toggle("hint", beamHint); }
  }
  const cutinHidden = !b.move?.cost || b.move.age >= b.move.windup || b.cleared;
  if (prevHud.cutinHidden !== cutinHidden) {
    prevHud.cutinHidden = cutinHidden;
    el.cutin.hidden = cutinHidden;
  }
  const ringing = b.move?.name === "ult" && b.move.age < b.move.windup + .32 && !b.cleared;
  if (prevHud.ringing !== ringing) {
    prevHud.ringing = ringing;
    el.field.classList.toggle("ringing", ringing);
  }
  const dangerHidden = !Number.isFinite(b.danger) || b.invincible > 0 || b.cleared;
  if (prevHud.dangerHidden !== dangerHidden) {
    prevHud.dangerHidden = dangerHidden;
    el.danger.hidden = dangerHidden;
  }
  if (!dangerHidden) {
    const dangerNow = b.danger <= .2;
    if (prevHud.dangerNow !== dangerNow) {
      prevHud.dangerNow = dangerNow;
      el.danger.classList.toggle("now", dangerNow);
    }
    const dangerText = dangerNow ? "回避！" : "予兆　" + b.danger.toFixed(1);
    if (prevHud.dangerText !== dangerText) {
      prevHud.dangerText = dangerText;
      setText(el.danger, dangerText);
    }
  }
  const cdSec = b.cooldown ? Math.ceil(b.cooldown) : 0;
  if (prevHud.cdSec !== cdSec) {
    prevHud.cdSec = cdSec;
    setText(el.skillSmall, cdSec ? String(cdSec) : "");
  }
  if (prevHud.energy !== b.energy) {
    prevHud.energy = b.energy;
    setText(el.energy, b.energy);
    el.arts.style.setProperty("--energy", b.energy + "%");
    for (const name in arts) {
      const button = el.btn[name], cost = arts[name].cost;
      button.style.setProperty("--charge", Math.min(100, 100 * b.energy / cost) + "%");
      button.classList.toggle("ready", b.energy >= cost);
    }
  }
  const dashDim = b.dashWait > 0;
  if (prevHud.dashDim !== dashDim) {
    prevHud.dashDim = dashDim;
    el.btn.dash.style.opacity = dashDim ? ".55" : "1";
  }
}

function frame(now) {
  if (!combat) return;
  let elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  if (countdown > 0) {
    const before = Math.ceil(countdown / .8);
    countdown = Math.max(0, countdown - elapsed);
    const step = Math.ceil(countdown / .8);
    if (step !== before) {
      setText(el.countdown, ["始め", "壱", "弐", "参"][step]);
      el.countdown.classList.toggle("go", step === 0);
      cue(step ? "hit" : "gong", step);
    }
    if (countdown > 0) {
      view.frame(b, Math.min(.1, elapsed), camera.yaw, camera.pitch);
      frameId = requestAnimationFrame(frame);
      return;
    }
    ticket = enroll();
    elapsed = 0;
  }
  const dt = Math.min(.1, elapsed);
  const inputNow = performance.now();
  let remaining = dt;
  while (remaining > 0 && b.hp && !b.cleared) {
    const tick = Math.min(1 / 120, remaining);
    // Limit physics catch-up, but a slow frame must still count against the time.
    b.update(tick, controls(b, inputNow), tick * elapsed / dt);
    remaining -= tick;
  }
  for (const event of b.events) effects(event);
  b.events.length = 0;
  if (b.cleared) {
    if (!victory) {
      el.field.classList.add("cleared");
      clearTimeout(announcement);
      el.announce.textContent = "";
      cue("gong");
    }
    victory += dt;
    if (victory >= 1.05 && el.field.classList.replace("cleared", "sunrise")) {
      announce("百八煩悩　浄化", "major", 1650);
    }
  }
  followCrowd(b, dt);
  view.frame(b, dt, camera.yaw, camera.pitch, victory);
  const cdHidden = b.ms >= 250;
  if (prevHud.cdHidden !== cdHidden) {
    prevHud.cdHidden = cdHidden;
    el.countdown.hidden = cdHidden;
  }
  hud();
  if (!b.hp || victory >= 2.3) finish();
  else frameId = requestAnimationFrame(frame);
}

function resume() {
  el.paused.close();
  combat = true;
  play(true);
  last = performance.now();
  el.field.classList.remove("stopped");
  frameId = requestAnimationFrame(frame);
}
function stop() {
  cancelAnimationFrame(frameId);
  el.field.classList.add("stopped");
  combat = false;
  clear();
  play(false);
}
function pause() {
  if (!combat) return;
  stop();
  el.paused.showModal();
}
function home() {
  startGen++;
  starting = false;
  el.play.disabled = el.retry.disabled = false;
  stop();
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  el.title.hidden = false;
  el.field.hidden = el.stop.hidden = true;
  el.play.focus({ preventScroll: true });
}
function beginBattle() {
  el.stop.hidden = false;
  b = new Battle();
  victory = 0;
  countdown = 2.4;
  prevHud = {};
  el.countdown.classList.remove("go");
  el.countdown.hidden = false;
  prevHud.cdHidden = false;
  setText(el.countdown, "参");
  el.field.classList.remove("cleared", "sunrise", "ringing");
  lesson = {};
  try {
    if (localStorage.getItem("joya.tutorial")) lesson = null;
    else localStorage.setItem("joya.tutorial", "1");
  } catch (e) { console.info("Tutorial state unavailable", e.name); }
  for (const button of document.querySelectorAll(".hint")) button.classList.remove("hint");
  camera.pitch = .51; camera.yaw = camera.manualUntil = 0;
  view.frame(b, 0, camera.yaw, camera.pitch);
  setText(el.ticker, "✦　煩悩　残り 108　✦");
  setText(el.lesson, matchMedia("(pointer:coarse),(max-width:950px)").matches ? "「斬」を長押しで連続攻撃" : "左クリック長押しで連続攻撃");
  hud();
  clearTimeout(announcement);
  setText(el.announce, "");
  if (document.hidden) {
    stop();
    el.paused.showModal();
    return;
  }
  resume();
  cue("hit", 3);
}
async function start() {
  if (starting) return;
  // Unlock Web Audio synchronously inside the user gesture before any async warmup continuation.
  unlockAudio();
  el.result.close();
  el.field.hidden = false;
  el.title.hidden = true;
  clear();

  if (view || isViewReady(el.arena)) {
    try {
      view ??= createView(el.arena);
    } catch (error) {
      console.error("3D initialization", error.name);
      home();
      el.failure.textContent = "3D画面を開けません。WebGL 2対応のブラウザでお試しください。";
      return;
    }
    beginBattle();
    return;
  }

  // Early click while background warmup is still running: continue remaining chunks asynchronously
  // without blocking the click handler, and guard against double-start or navigation away.
  starting = true;
  const gen = ++startGen;
  el.stop.hidden = true;
  el.play.disabled = el.retry.disabled = true;
  el.countdown.classList.remove("go");
  el.countdown.hidden = false;
  setText(el.countdown, "参");
  try {
    view = await ensureViewReady(el.arena);
  } catch (error) {
    console.error("3D initialization", error.name);
    if (gen === startGen) {
      home();
      el.failure.textContent = "3D画面を開けません。WebGL 2対応のブラウザでお試しください。";
    }
    return;
  } finally {
    if (gen === startGen) {
      starting = false;
      el.play.disabled = el.retry.disabled = false;
    }
  }
  if (gen !== startGen || el.field.hidden) return;
  beginBattle();
}
function finish() {
  stop();
  const score = b.stats.score.toLocaleString();
  setText(el.resultTitle, b.cleared ? "百八煩悩　浄化" : "討伐失敗");
  setText(el.total, score);
  setText(el.count, b.kills.length);
  setText(el.best, b.stats.best);
  setText(el.time, clock(b.ms));
  el.field.classList.toggle("cleared", b.cleared);
  el.result.classList.toggle("clear", b.cleared);
  const damage = b.hitsTaken ? `被弾 ${b.hitsTaken}回` : "無傷";
  setText(el.condition, damage);
  setText(el.personal, "");
  if (b.cleared) {
    const delta = best ? b.ms - best.at(-1) : 0;
    setText(el.personal, best ? difference(delta) + (delta < 0 ? "　自己新記録" : "　自己ベストとの差") : "初クリア！");
    if (!best || delta < 0) {
      best = b.kills;
      try { localStorage.setItem("joya.best", JSON.stringify(best)); }
      catch (e) { console.info("Best time available for this session", e.name); }
    }
  }
  submission(ticket, b.record());
  const share = new URL("https://twitter.com/intent/tweet");
  const result = b.cleared ? `除夜の鐘108体を ${clock(b.ms)} で討伐！` : `除夜の鐘を${b.kills.length}体討伐。残る煩悩はあと${GOAL - b.kills.length}個！`;
  share.searchParams.set("text", `${result}　${damage}。最大${b.stats.best}連撃。\n#除夜の鐘無双`);
  share.searchParams.set("url", "https://joya.nayuengin.dev/");
  el.share.href = share.href;
  el.result.showModal();
}

bindInput(() => combat, pause);
el.stop.onclick = pause;
el.resume.onclick = resume;
el.play.onclick = el.retry.onclick = start;
el.paused.oncancel = e => { e.preventDefault(); resume(); };
el.result.oncancel = e => e.preventDefault();
for (const node of document.querySelectorAll("[data-home]")) node.onclick = home;
for (const node of document.querySelectorAll("[data-help]")) node.onclick = () => el.info.showModal();
for (const node of document.querySelectorAll("[data-close],.close")) node.onclick = () => node.closest("dialog").close();
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
window.addEventListener("blur", pause);
window.addEventListener("resize", () => {
  if (!view || !b || el.field.hidden) return;
  view.resize();
  // A resize clears the canvas even when the result or pause dialog has stopped the loop.
  if (!combat) view.frame(b, 0, camera.yaw, camera.pitch, victory);
});

// Warm 3D assets, shaders and audio incrementally after the title screen finishes painting.
requestAnimationFrame(() => requestAnimationFrame(() => {
  preloadAudio();
  warmView(el.arena, () => combat);
}));
