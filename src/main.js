import { Battle } from "./battle.js";
import { getHero, HEROES } from "./heroes.js";
import { clock, DEFAULT_HERO, GOAL, heroId } from "./rules.js";
import { createView, ensureViewReady, isViewReady, warmHeroAsync, warmView } from "./view.js";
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
  heroBadge: $("#heroBadge"),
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
  resultHero: $("#resultHero"),
  total: $("#total"),
  count: $("#count"),
  best: $("#best"),
  time: $("#time"),
  condition: $("#condition"),
  personal: $("#personal"),
  share: $("#share"),
  info: $("#info"),
  heroCards: [...document.querySelectorAll(".heroCard")],
  heroTitle: $("#heroTitle"),
  heroHp: $("#heroHp"),
  heroSummary: $("#heroSummary"),
  statPower: $("#statPower"),
  statRange: $("#statRange"),
  statSpeed: $("#statSpeed"),
  statGuard: $("#statGuard"),
  comboSteps: $("#comboSteps"),
  moveName: $("#moveName"),
  hintLBox: $("#hintLBox"),
  hintHBox: $("#hintHBox"),
  hintL: $("#hintL"),
  hintH: $("#hintH"),
  artNames: {
    beam: $("#artBeamName"),
    heal: $("#artHealName"),
    ult: $("#artUltName"),
  },
  artChips: {
    beam: $('[data-art="beam"]'),
    heal: $('[data-art="heal"]'),
    ult: $('[data-art="ult"]'),
  },
  btn: {
    light: $('[data-act="light"]'),
    heavy: $('[data-act="heavy"]'),
    dash: $('[data-act="dash"]'),
    shot: $('[data-act="shot"]'),
  },
};

let selectedHero = DEFAULT_HERO;
try {
  selectedHero = heroId(localStorage.getItem("joya.hero")) ?? DEFAULT_HERO;
} catch (e) { console.info("Hero preference unavailable", e.name); }

let b, view, ticket, last, frameId, combat = false, muted = false, announcement, victory, countdown, lesson, best;
let prevHud = {}, starting = false, startGen = 0;

try {
  const times = JSON.parse(localStorage.getItem("joya.best"));
  if (Array.isArray(times) && times.length === GOAL && times.every(Number.isSafeInteger)) best = times;
} catch (e) { console.info("No local best", e.name); }
const difference = ms => (ms > 0 ? "＋" : ms < 0 ? "−" : "±") + (Math.abs(ms) / 1000).toFixed(3) + "秒";

function selectHero(id, shouldWarm = false) {
  const valid = heroId(id) ?? DEFAULT_HERO;
  selectedHero = valid;
  const h = getHero(valid);
  for (const card of el.heroCards) {
    const active = card.dataset.hero === valid;
    card.classList.toggle("active", active);
    card.setAttribute("aria-checked", String(active));
  }
  setText(el.heroTitle, `${h.name} — ${h.title}（${h.weapon}）`);
  setText(el.heroHp, `HP ${h.maxHp}`);
  setText(el.heroSummary, h.summary);
  el.statPower.style.setProperty("--v", (h.ratings.power * 20) + "%");
  el.statRange.style.setProperty("--v", (h.ratings.range * 20) + "%");
  el.statSpeed.style.setProperty("--v", (h.ratings.speed * 20) + "%");
  el.statGuard.style.setProperty("--v", (h.ratings.guard * 20) + "%");
  el.title.dataset.hero = valid;
  try { localStorage.setItem("joya.hero", valid); } catch {}
  if (shouldWarm) warmHeroAsync(valid);
}

for (const card of el.heroCards) {
  card.onclick = () => selectHero(card.dataset.hero, true);
}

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
  const hid = b.heroId;
  if (event.type === "slash") {
    for (const e of event.hits) if (e.hp <= 0) e.delusion = delusions[(e.id - 1) % delusions.length];
  }
  view.react(event, b);
  if (event.type === "wave") {
    announce("大鐘襲来", "major", 970);
    cue("gong", 0, hid);
  } else if (event.type === "echo") {
    cue("ult", 0, hid);
  } else if (event.type === "hurt") {
    cue(event.armored ? "armor" : "hurt", 0, hid);
    animate(el.damage, event.armored
      ? [{ boxShadow: "inset 0 0 4vw #ffbe3b", opacity: .55 }, { opacity: 0 }]
      : [{ opacity: .78 }, { opacity: 0 }], 340);
  } else if (event.type === "perfect") {
    const gain = Math.round(24 * b.hero.energyGain);
    announce(`ジャスト回避　＋${gain}`, "perfect", 520);
    animate(el.damage, [{ boxShadow: "inset 0 0 5vw #3fdaff", opacity: .62 }, { boxShadow: "inset 0 0 1vw #64faff", opacity: 0 }], 370);
    cue("hit", 4, hid);
  } else if (event.type === "heal") {
    animate(el.vitals, [{ filter: "drop-shadow(0 0 15px #6fffa7)" }, { filter: "none" }], 680);
  } else if (event.type === "shot") cue("swing", 1, hid);
  else if (event.type === "start") {
    const art = b.hero.arts[event.name];
    if (art) {
      clearTimeout(announcement);
      el.announce.textContent = "";
      el.cutin.className = event.name;
      el.cutin.dataset.hero = hid;
      el.cutin.style.animationDuration = art.windup + "s";
      el.cutinTitle.textContent = art.title;
      el.cutin.hidden = false;
      prevHud.cutinHidden = false;
      cue("art", 0, hid);
      if (event.name !== "ult") cue("hit", event.name === "heal" ? 5 : 2, hid);
    } else if (event.name === "llh" || event.name === "lllh") {
      announce(event.title, "", 760);
    }
  } else if (event.type === "dash") cue("dash", 0, hid);
  else if (event.type === "slash") {
    const count = b.kills.length, down = event.hits.filter(e => e.hp <= 0).length;
    if (event.move.name !== "ult") {
      if (event.move.name !== "shot") cue(event.move.sfx === "wide" ? "wide" : event.move.sfx === "heavy" ? "heavy" : "swing", b.step, hid);
      if (event.hits.length) cue(event.move.sfx === "heavy" || event.move.sfx === "wide" ? "heavy" : "hit", b.step, hid);
    }
    if (down) {
      if (b.energy === 100 && !el.artChips.ult.classList.contains("ready")) announce("奥義　開眼");
      el.ticker.textContent = "✦　" + event.hits.find(e => e.delusion).delusion + "　消滅　／　残り " + (GOAL - count) + " 体　✦";
      animate(el.ticker, [{ opacity: .2, translate: "0 13px" }, { opacity: 1, translate: "0 0" }], 220);
      animate(el.comboNum, [{ scale: "1.35" }, { scale: 1 }], 180);
    }
  }
}

function setText(node, value) {
  const s = String(value);
  if (node.firstChild?.nodeType === 3) {
    if (node.firstChild.nodeValue !== s) node.firstChild.nodeValue = s;
  } else if (node.textContent !== s) {
    node.textContent = s;
  }
}

function renderComboSteps(route) {
  if (!route) {
    el.comboSteps.innerHTML = '<span class="idle">弱・強を組み合わせて技を変化</span>';
    return;
  }
  let html = "";
  for (let i = 0; i < route.length; i++) {
    const ch = route[i];
    if (i) html += '<i class="sep">›</i>';
    html += `<em class="pip ${ch === "L" ? "l" : "h"}">${ch === "L" ? "弱" : "強"}</em>`;
  }
  el.comboSteps.innerHTML = html;
}

function hud() {
  if (prevHud.hp !== b.hp) {
    prevHud.hp = b.hp;
    setText(el.life, b.hp);
    el.barFill.style.width = (100 * b.hp / b.maxHp).toFixed(1) + "%";
  }
  const timeText = clock(b.ms);
  if (prevHud.clock !== timeText) {
    prevHud.clock = timeText;
    setText(el.clock, timeText);
  }
  const buffSec = b.boost ? Math.ceil(b.boost) : 0;
  if (prevHud.buffSec !== buffSec) {
    prevHud.buffSec = buffSec;
    const tag = b.hero.boostArmor ? "剛体・強化" : b.hero.boostAtkSpeed > 1.1 ? "神速・強化" : "強化";
    setText(el.buff, buffSec ? `${tag}　${buffSec}秒` : "");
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
  const lessonHidden = !lesson || b.ms > 5600 || !!killCount || b.aiming || !!el.announce.textContent;
  if (prevHud.lessonHidden !== lessonHidden) {
    prevHud.lessonHidden = lessonHidden;
    el.lesson.hidden = lessonHidden;
  }
  if (lesson) {
    const atkHint = !killCount && !b.move;
    if (prevHud.atkHint !== atkHint) {
      prevHud.atkHint = atkHint;
      el.btn.light.classList.toggle("hint", atkHint);
      el.btn.heavy.classList.toggle("hint", atkHint);
    }
    if (!lesson.dash && b.enemies.some(e => e.cast)) lesson.dash = b.ms + 1800;
    const dashHint = lesson.dash > b.ms;
    if (prevHud.dashHint !== dashHint) { prevHud.dashHint = dashHint; el.btn.dash.classList.toggle("hint", dashHint); }
  }

  // Real-time combo chain & next-input hint display (cached diff update).
  const activeRoute = b.comboTimer > 0 ? b.comboRoute : "";
  if (prevHud.comboRoute !== activeRoute) {
    prevHud.comboRoute = activeRoute;
    renderComboSteps(activeRoute);
  }
  const moveTitle = b.lastMoveTimer > 0 ? b.lastMoveTitle : "";
  if (prevHud.moveTitle !== moveTitle) {
    prevHud.moveTitle = moveTitle;
    setText(el.moveName, moveTitle);
  }
  const hintsKey = activeRoute + "|" + (b.energy >= 100 ? 3 : b.energy >= 60 ? 2 : b.energy >= 40 ? 1 : 0);
  if (prevHud.hintsKey !== hintsKey) {
    prevHud.hintsKey = hintsKey;
    const hints = b.hints();
    setText(el.hintL, hints.L.isArt ? `★奥義 ${hints.L.title}` : hints.L.title);
    setText(el.hintH, hints.H.isArt ? `★奥義 ${hints.H.title}` : hints.H.title);
    el.hintLBox.classList.toggle("artReady", hints.L.isArt);
    el.hintHBox.classList.toggle("artReady", hints.H.isArt);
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
  if (prevHud.energy !== b.energy) {
    prevHud.energy = b.energy;
    setText(el.energy, b.energy);
    el.arts.style.setProperty("--energy", b.energy + "%");
    for (const name of ["beam", "heal", "ult"]) {
      const chip = el.artChips[name], cost = b.hero.arts[name].cost;
      chip.style.setProperty("--charge", Math.min(100, 100 * b.energy / cost) + "%");
      chip.classList.toggle("ready", b.energy >= cost);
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
      cue(step ? "hit" : "gong", step, b.heroId);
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
  let firstTick = true;
  while (remaining > 0 && b.hp && !b.cleared) {
    const tick = Math.min(1 / 120, remaining);
    // Consume queued click edges on the first substep only so high-dt frames never double-fire a click.
    b.update(tick, controls(b, inputNow, firstTick), tick * elapsed / dt);
    firstTick = false;
    remaining -= tick;
  }
  for (const event of b.events) effects(event);
  b.events.length = 0;
  if (b.cleared) {
    if (!victory) {
      el.field.classList.add("cleared");
      clearTimeout(announcement);
      el.announce.textContent = "";
      cue("gong", 0, b.heroId);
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
  b = new Battle(selectedHero);
  view.setHero(b.heroId);
  el.field.dataset.hero = b.heroId;
  el.heroBadge.dataset.hero = b.heroId;
  setText(el.heroBadge, b.hero.name);
  setText(el.artNames.beam, b.hero.arts.beam.title);
  setText(el.artNames.heal, b.hero.arts.heal.title);
  setText(el.artNames.ult, b.hero.arts.ult.title);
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
    if (localStorage.getItem("joya.tutorial.v2")) lesson = null;
    else localStorage.setItem("joya.tutorial.v2", "1");
  } catch (e) { console.info("Tutorial state unavailable", e.name); }
  for (const button of document.querySelectorAll(".hint")) button.classList.remove("hint");
  camera.pitch = .51; camera.yaw = camera.manualUntil = 0;
  view.frame(b, 0, camera.yaw, camera.pitch);
  setText(el.ticker, "✦　煩悩　残り 108　✦");
  setText(el.lesson, matchMedia("(pointer:coarse),(max-width:950px)").matches
    ? "「弱」「強」の組み合わせで技と奥義が変化！"
    : "左クリック＝弱、右クリック＝強。組み合わせで技と奥義が変化！");
  hud();
  clearTimeout(announcement);
  setText(el.announce, "");
  if (document.hidden) {
    stop();
    el.paused.showModal();
    return;
  }
  resume();
  cue("hit", 3, b.heroId);
}
async function start() {
  if (starting) return;
  unlockAudio();
  el.result.close();
  el.field.hidden = false;
  el.title.hidden = true;
  clear();

  if (view || isViewReady(el.arena)) {
    try {
      view ??= createView(el.arena, selectedHero);
      view.setHero(selectedHero);
    } catch (error) {
      console.error("3D initialization", error.name);
      home();
      el.failure.textContent = "3D画面を開けません。WebGL 2対応のブラウザでお試しください。";
      return;
    }
    beginBattle();
    return;
  }

  starting = true;
  const gen = ++startGen;
  el.stop.hidden = true;
  el.play.disabled = el.retry.disabled = true;
  el.countdown.classList.remove("go");
  el.countdown.hidden = false;
  setText(el.countdown, "参");
  try {
    view = await ensureViewReady(el.arena, selectedHero);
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
  el.resultHero.dataset.hero = b.heroId;
  setText(el.resultHero, `${b.hero.name}（${b.hero.weapon}）`);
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
  const result = b.cleared
    ? `【${b.hero.name}】で除夜の鐘108体を ${clock(b.ms)} で討伐！`
    : `【${b.hero.name}】で除夜の鐘を${b.kills.length}体討伐。残る煩悩はあと${GOAL - b.kills.length}個！`;
  share.searchParams.set("text", `${result}　${damage}。最大${b.stats.best}連撃。\n#除夜の鐘無双`);
  share.searchParams.set("url", "https://joya.nayuengin.dev/");
  el.share.href = share.href;
  el.result.showModal();
}

selectHero(selectedHero, false);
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
  if (!combat) view.frame(b, 0, camera.yaw, camera.pitch, victory);
});

// Warm only the active hero + shared arena assets incrementally after the title screen paints.
requestAnimationFrame(() => requestAnimationFrame(() => {
  preloadAudio();
  warmView(el.arena, () => combat, selectedHero);
}));
