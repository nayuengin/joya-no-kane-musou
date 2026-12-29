import { Battle } from "./battle.js";
import { getMove } from "./heroes.js";
import { clock, GOAL, HERO_IDS } from "./rules.js";
import "./mixer.js";
import { openDialog, closeDialog } from "./dialogs.js";
import { selectedHero, showTitle, depart, skipDeparture } from "./title.js";
import { deferPreparation, ensureViewReady, warmRoster, warmView } from "./view.js";
import { bindInput, camera, controls, followCrowd } from "./input.js";
import { setMusicScene, cue, preloadAudio, playBell, speak, stopVoice, stopFinaleSfx } from "./audio.js";
import { enroll, submission } from "./ranking.js";

const $ = selector => document.querySelector(selector);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const delusions = ["二度寝", "物欲", "深夜のラーメン", "未読の山", "三日坊主", "買いすぎ", "先延ばし", "食べすぎ", "寝正月", "夜ふかし", "積みゲー", "承認欲求"];

// Cache all frequently accessed DOM nodes once instead of querying every frame.
const el = {
  audioDialog: $("#audioDialog"),
  announce: $("#announce"),
  vitals: $("#vitals"),
  heroBadge: $("#heroBadge"),
  cutin: $("#cutin"),
  cutinTitle: $("#cutin b"),
  finale: $("#finale"),
  finaleKicker: $("#finaleKicker"),
  finaleHeading: $("#finaleHeading"),
  finaleSeal: $("#finaleSeal"),
  finaleSub: $("#finaleSub"),
  finaleSkip: $("#finaleSkip"),
  ticker: $("#ticker").children,
  stamp: $("#stamp"),
  keys: $(".keys"),
  gauge: $(".gauge"),
  fill: $(".gauge .gold"),
  marks: document.querySelectorAll(".gauge .mark"),
  dash: $('[data-act="dash"] svg'),
  combo: $("#combo"),
  comboNum: $("#combo b"),
  life: $("#life"),
  bar: $("#bar"),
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
  duel: $("#duel"),
  duelName: $("#duel span"),
  duelLife: $("#duel .meter"),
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

let b, view, ticket, last, frameId, combat = false, announcement, victory, defeat = 0, countdown, lesson, best;
let prevHud = {}, starting = false, pausePending = false, audioPending = false, finaleCuePlayed = false, finaleVoicePlayed = false;
let finaleSuspended = false, finaleSkipFocused = false;
let tickerIndex = 0, resultTimer;
const timers = [];
const animations = new WeakMap();
const finishers = { llh: "LLH", lhh: "LHH", hl: "HL", hhl: "HHL", beam: "HL", heal: "HHL", ult: "LHH" };
const strike = "cubic-bezier(.16,1,.3,1)";
const mobile = matchMedia("(pointer:coarse),(max-width:950px)");
const vibrate = ms => { if (mobile.matches) navigator.vibrate?.(ms); };

try {
  const times = JSON.parse(localStorage.getItem("joya.best"));
  if (Array.isArray(times) && times.length === GOAL && times.every(Number.isSafeInteger)) best = times;
} catch (e) { console.info("No local best", e.name); }
const difference = ms => (ms > 0 ? "＋" : ms < 0 ? "−" : "±") + (Math.abs(ms) / 1000).toFixed(3) + "秒";

function animate(node, frames, duration, easing = strike) {
  animations.get(node)?.cancel();
  const animation = reduced.matches ? node.animate([{ opacity: .35 }, { opacity: 1 }], 120)
    : node.animate(frames, { duration, easing });
  animations.set(node, animation);
  return animation;
}

function ring(node, scale, duration) {
  if (!reduced.matches) animate(node, [
    { transform: "scale(.7)", opacity: 1 }, { transform: "scale(" + scale + ")", opacity: 0 },
  ], duration);
}

function ticker(text) {
  const i = tickerIndex++ % el.ticker.length;
  const node = el.ticker[i];
  clearTimeout(timers[i]);
  setText(node, text);
  node.hidden = false;
  for (let n = 0; n < 3; n++) {
    const line = el.ticker[(i + 3 - n) % 3];
    line.style.setProperty("--row", n);
    line.classList.toggle("latest", n === 0);
  }
  timers[i] = setTimeout(() => { node.hidden = true; }, 1720);
}

function countIn(step) {
  setText(el.countdown, ["始め", "壱", "弐", "参"][step]);
  el.countdown.dataset.ink = el.countdown.textContent;
  el.countdown.classList.toggle("go", !step);
  el.countdown.hidden = false;
  const duration = step ? 800 : 250;
  animate(el.countdown, [
    { transform: "scale(1.35)", opacity: .45 },
    { transform: "scale(1)", opacity: 1, offset: 120 / duration },
    { transform: "scale(1)", opacity: 1, offset: Math.max(120, duration - 200) / duration },
    { transform: "scale(1.1)", opacity: 0 },
  ], duration, "linear");
  cue(step ? "count" : "go", step);
}

function announce(message, kind = "", duration = 1550) {
  clearTimeout(announcement);
  el.announce.className = kind;
  el.announce.textContent = message;
  animate(el.announce, [{ transform: "scale(1.45)", opacity: .25 }, { transform: "scale(1)", opacity: 1 }], Math.min(140, duration * .2));
  announcement = setTimeout(() => { el.announce.textContent = ""; }, duration);
}

function effects(event) {
  const hid = b.heroId;
  if (event.type === "slash") {
    for (const e of event.hits) if (e.hp <= 0) e.delusion = delusions[(e.id - 1) % delusions.length];
  }
  view.react(event, b);
  if (event.type === "wave") {
    announce(event.id === GOAL ? "最後の大鐘" : "大鐘襲来", "major", 970);
    cue(event.id === GOAL ? "bossIn" : "miniIn");
  } else if (event.type === "warning") {
    cue(event.heavy ? "alarm" : "warning");
  } else if (event.type === "impact") {
    cue(event.cast.heavy ? "quake" : "strike");
  } else if (event.type === "jump") {
    cue("jump");
  } else if (event.type === "brake" && event.landed) {
    cue("step");
  } else if (event.type === "slam") {
    cue("land");
  } else if (event.type === "wakeup") {
    cue("wakeup");
  } else if (event.type === "hurt") {
    if (event.fatal) {
      cue("knockdown");
      vibrate(45);
    } else if (event.knockdown) {
      cue("knockdown");
      speak(hid, "down");
      announce("ダウン！", "down", 760);
      vibrate(36);
    } else {
      cue(event.armored ? "armor" : "hurt");
      if (!event.armored) speak(hid, "hurt");
      vibrate(18);
    }
  } else if (event.type === "perfect") {
    const gain = Math.round(24 * b.hero.energyGain);
    announce(`ジャスト回避　＋${gain}`, "perfect", 520);
    cue("perfect");
    speak(hid, "perfect");
  } else if (event.type === "heal") {
    animate(el.vitals, [{ opacity: .55 }, { opacity: 1 }], 680);
  } else if (event.type === "shot") cue("shot");
  else if (event.type === "start") {
    prevHud.finishRoute = event.name === "ult" && prevHud.comboRoute === "LLLH" ? "LLHH" : finishers[event.name];
    const art = b.hero.arts[event.name];
    if (art) {
      clearTimeout(announcement);
      el.announce.textContent = "";
      el.cutin.className = event.name;
      el.cutin.dataset.hero = hid;
      if (event.name === "ult") setMusicScene("ult");
      setText(el.cutinTitle, art.title);
      el.cutinTitle.className = art.title.length > 4 ? "longest" : art.title.length === 4 ? "long" : "";
      prevHud.cutinEnd = b.elapsed + .56;
      el.field.classList.add("casting");
      el.cutin.hidden = false;
      prevHud.cutinHidden = false;
      cue(event.name);
      speak(hid, event.name);
    } else if (event.name !== "shot") {
      vibrate(/^l[123]$|l$/.test(event.name) ? 8 : 14);
      const isSlash = getMove(b.hero, event.name).sfx === "slash";
      cue(hid + (isSlash ? "Light" : "Heavy"), b.step);
      if (event.name === "llh" || event.name === "lllh") {
        cue("combo");
        speak(hid, "finisher");
        announce(event.title, "", 760);
      } else if (!isSlash) {
        speak(hid, "heavy");
      } else {
        speak(hid, "light");
      }
    }
  } else if (event.type === "dash") cue("dash");
  else if (event.type === "slash") {
    const count = b.kills.length;
    let down = 0;
    for (const e of event.hits) if (e.hp <= 0) down++;
    if (event.hits.length && event.move.name !== "ult") {
      const hit = event.move.sfx === "slash" ? "Hit" : "Smash";
      cue(event.move.isProjectile ? "bolt" : hid + hit, b.step);
    }
    if (down) {
      const elite = event.hits.find(e => e.heavy && e.hp <= 0);
      if (elite) cue(elite.id === GOAL ? "bossOut" : "miniOut");
      else cue(down >= 4 ? "large" : down >= 2 ? "medium" : "small");
      if (b.energy === 100 && !el.artChips.ult.classList.contains("ready")) announce("奥義　開眼");
      ticker("✦　" + event.hits.find(e => e.delusion).delusion + "　消滅　／　残り " + (GOAL - count) + " 体");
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

for (const command of document.querySelectorAll(".cmd,#helpCombo dt")) {
  const route = command.textContent.replaceAll("→", "");
  command.setAttribute("aria-label", [...route].join("、"));
  command.replaceChildren(...[...route].map(key => {
    const step = document.createElement("em");
    step.className = key === "弱" ? "l" : "h";
    step.textContent = key;
    return step;
  }));
}

function renderComboSteps(route) {
  const steps = el.comboSteps.children;
  if (steps[0].hidden !== !!route) steps[0].hidden = !!route;
  for (let i = 0; i < 4; i++) {
    const node = steps[i + 1];
    if (node.hidden !== !route[i]) node.hidden = !route[i];
    if (node.hidden) continue;
    const light = route[i] === "L";
    if (node.className !== (light ? "l" : "h")) node.className = light ? "l" : "h";
    setText(node, light ? "弱" : "強");
  }
}

function meter(node, ratio, loss) {
  const fill = "scaleX(" + Math.max(0, ratio) + ")";
  const [trail, life] = node.children;
  life.style.transform = fill;
  clearTimeout(node.trailTimer);
  if (loss && !reduced.matches) {
    node.trailTimer = setTimeout(() => { trail.style.transform = fill; }, 380);
  } else trail.style.transform = fill;
}

// The clock changes every frame. Keep its text accessible without reflowing the HUD.
const dial = document.createElement("canvas");
dial.width = 320;
dial.height = 72;
// fillText on an attached canvas resolves the page's styles synchronously.
const digits = (dial.transferControlToOffscreen?.() ?? dial).getContext("2d");
if (digits) {
  digits.font = "700 60px Oswald, sans-serif";
  digits.letterSpacing = "3.6px";
  digits.textAlign = "center";
  digits.strokeStyle = "#05060f";
  digits.lineWidth = 8;
  digits.lineJoin = "round";
  digits.fillStyle = "#eaf2ff";
  dial.append(el.clock.firstChild);
  el.clock.append(dial);
}
const shortScreen = matchMedia("(max-height:600px) and (orientation:landscape)");
function hud() {
  if (prevHud.hp !== b.hp) {
    meter(el.bar, b.hp / b.maxHp, b.hp < prevHud.hp);
    el.bar.classList.toggle("low", b.hp <= b.maxHp * .3);
    prevHud.hp = b.hp;
    setText(el.life, b.hp);
  }
  const elite = b.enemies.find(e => e.heavy && !e.drop);
  if (prevHud.elite !== elite || prevHud.eliteHp !== elite?.hp || prevHud.guard !== elite?.guard || prevHud.exposed !== elite?.exposed) {
    if (elite) {
      meter(el.duelLife, elite.hp / elite.max, prevHud.elite === elite && elite.hp < prevHud.eliteHp);
      if (elite.exposed && !prevHud.exposed && !reduced.matches) {
        animate(el.duel.querySelector("svg"), [{ opacity: 1 }, { opacity: 0 }], 180);
      }
    }
    prevHud.elite = elite;
    prevHud.eliteHp = elite?.hp;
    prevHud.guard = elite?.guard;
    prevHud.exposed = elite?.exposed;
    el.duel.hidden = !elite;
    if (elite) {
      const open = elite.exposed && elite.hp > elite.guard;
      el.duel.classList.toggle("open", open);
      setText(el.duelName, (elite.id === GOAL ? "最後の大鐘" : "大鐘") + (open ? "　反撃の隙！" : "　構え中・予兆を避けろ"));
    }
  }
  const timeText = clock(b.ms);
  if (prevHud.clock !== timeText) {
    prevHud.clock = timeText;
    if (digits) {
      if (!b.hp || b.cleared || !prevHud.spoken || b.ms >= prevHud.spoken || dial.firstChild.nodeValue === "0:00.000") {
        dial.firstChild.nodeValue = timeText;
        prevHud.spoken = b.ms + 500;
      }
      digits.clearRect(0, 0, dial.width, dial.height);
      digits.strokeText(timeText, dial.width / 2, 59, dial.width - 10);
      digits.fillText(timeText, dial.width / 2, 59, dial.width - 10);
    } else el.clock.firstChild.nodeValue = timeText;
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
    el.field.classList.toggle("split", !scoreHidden);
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
    if (comboHidden && !el.combo.hidden) {
      const exit = animate(el.combo, [{ opacity: 1 }, { opacity: 0, transform: "translateY(20px)" }], 200);
      exit.onfinish = () => { if (prevHud.comboHidden) el.combo.hidden = true; };
    } else {
      animations.get(el.combo)?.cancel();
      el.combo.hidden = comboHidden;
    }
  }
  if (!comboHidden && prevHud.combo !== b.stats.combo) {
    prevHud.combo = b.stats.combo;
    setText(el.comboNum, b.stats.combo);
    if (b.stats.combo % 10 === 0) {
      animate(el.comboNum, [{ transform: "scale(1.28)" }, { transform: "none" }], 140);
      ring(el.combo.querySelector("i"), 1.65, 520);
    }
    if (b.stats.combo % 50 === 0) ring(el.combo.querySelector("svg"), 1.45, 680);
  }
  const short = shortScreen.matches;
  const lessonHidden = !lesson || (short ? countdown > 0 || b.ms >= 3000 : b.ms >= 5600) ||
    !!killCount || b.aiming || !!el.announce.textContent;
  if (prevHud.lessonHidden !== lessonHidden) {
    prevHud.lessonHidden = lessonHidden;
    el.lesson.hidden = lessonHidden;
    el.comboSteps.closest("#comboGuide").hidden = !lessonHidden;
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
  const shown = activeRoute || (b.lastMoveTimer > 0 && prevHud.finishRoute) || "";
  if (prevHud.comboRoute !== shown) {
    renderComboSteps(shown);
    prevHud.comboRoute = shown;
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
    el.hintLBox.classList.toggle("next", !!activeRoute && hints.L.move !== "l1");
    el.hintHBox.classList.toggle("next", !!activeRoute && hints.H.move !== "h1");
    el.hintLBox.classList.toggle("artReady", hints.L.isArt);
    el.hintHBox.classList.toggle("artReady", hints.H.isArt);
  }

  const cutinHidden = !prevHud.cutinEnd || b.elapsed >= prevHud.cutinEnd || b.cleared;
  if (prevHud.cutinHidden !== cutinHidden) {
    if (cutinHidden && !prevHud.cutinHidden && el.cutin.classList.contains("ult") && !b.cleared) setMusicScene("battle");
    prevHud.cutinHidden = cutinHidden;
    el.field.classList.toggle("casting", !cutinHidden);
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
    setText(el.energy, b.energy);
    el.fill.style.clipPath = "inset(" + (37 - .33 * b.energy) / 48 * 100 + "% 0 0 0)";
    el.marks[0].classList.toggle("lit", b.energy >= 40);
    el.marks[1].classList.toggle("lit", b.energy >= 60);
    let reached = false;
    for (const name of ["beam", "heal", "ult"]) {
      const chip = el.artChips[name], cost = b.hero.arts[name].cost;
      chip.querySelector("i").style.transform = "scaleX(" + Math.min(1, b.energy / cost) + ")";
      chip.classList.toggle("ready", b.energy >= cost);
      if (prevHud.energy < cost && b.energy >= cost) reached = true;
    }
    if (reached) cue("perfect", 0, .35);
    if (b.energy === 100 && !reduced.matches) {
      ring(el.gauge.querySelector("i"), 1.42, 580);
      animate(el.fill, [{ stroke: "#fff", strokeWidth: 2.6 }, { stroke: "#ffe3a0", strokeWidth: 1 }], 420);
    }
    prevHud.energy = b.energy;
  }
  const waiting = b.dashWait > 0;
  if (prevHud.waiting !== waiting) {
    prevHud.waiting = waiting;
    el.btn.dash.classList.toggle("waiting", waiting);
  }
  if (waiting) {
    // Tie the cooldown to game time so it also stops during pause and hit stop.
    const arc = Math.round(16 * b.dashWait / b.hero.dashWait);
    if (arc !== prevHud.arc) {
      el.dash.firstElementChild.style.strokeDashoffset = 1 - arc / 16;
      prevHud.arc = arc;
    }
  }
  const downed = b.down > 0 && b.hp > 0;
  if (prevHud.downed !== downed) {
    prevHud.downed = downed;
    el.field.classList.toggle("downed", downed);
  }
  const hurtPulse = b.hitstun > 0 || downed;
  if (prevHud.hurtPulse !== hurtPulse) {
    prevHud.hurtPulse = hurtPulse;
    el.vitals.classList.toggle("hurtPulse", hurtPulse);
  }
  const wakeRollHint = downed && b.down <= .24 && !b.dashWait;
  if (prevHud.wakeRollHint !== wakeRollHint) {
    prevHud.wakeRollHint = wakeRollHint;
    el.btn.dash.classList.toggle("wakeHint", wakeRollHint);
  }
  if (prevHud.keysHidden !== (b.ms >= 12000)) {
    prevHud.keysHidden = b.ms >= 12000;
    el.keys.classList.toggle("faded", prevHud.keysHidden);
  }
}

function openFinale(kind) {
  look(false);
  finaleSuspended = false;
  finaleSkipFocused = false;
  el.finale.className = kind;
  el.finale.dataset.hero = b.heroId;
  el.finale.hidden = false;
  setText(el.finaleSkip, mobile.matches ? "タップで結果へ ›" : "クリック / Space・Enter で結果へ ›");
  el.finaleSkip.disabled = !reduced.matches;
  el.finaleSkip.classList.toggle("ready", reduced.matches);
  if (kind === "victory") {
    const isNewBest = !best || b.ms < best.at(-1);
    setText(el.finaleKicker, "除夜の108本ノック　完全達成");
    const w1 = document.createElement("span"), w2 = document.createElement("span");
    w1.className = w2.className = "finaleWord";
    w1.textContent = "百八煩悩";
    w2.textContent = "浄化";
    el.finaleHeading.replaceChildren(w1, w2);
    setText(el.finaleSeal, "浄");
    const timeEl = document.createElement("span");
    timeEl.className = "finaleClock";
    timeEl.textContent = clock(b.ms);
    if (isNewBest) {
      const bestEl = document.createElement("span");
      bestEl.className = "finaleBest";
      bestEl.textContent = "自己新記録";
      el.finaleSub.replaceChildren(timeEl, bestEl);
    } else {
      el.finaleSub.replaceChildren(timeEl);
    }
  } else {
    setText(el.finaleKicker, "煩悩に呑まれた");
    const w1 = document.createElement("span");
    w1.className = "finaleWord";
    w1.textContent = "討伐失敗";
    el.finaleHeading.replaceChildren(w1);
    setText(el.finaleSeal, "無念");
    setText(el.finaleSub, `撃破 ${b.kills.length} / ${GOAL}　―　残る煩悩 あと ${GOAL - b.kills.length} 体`);
  }
  if (reduced.matches) {
    finaleSkipFocused = true;
    el.finaleSkip.focus({ preventScroll: true });
  }
}

function enableFinaleSkip() {
  if (finaleSkipFocused) return;
  finaleSkipFocused = true;
  el.finaleSkip.disabled = false;
  el.finaleSkip.classList.add("ready");
  el.finaleSkip.focus({ preventScroll: true });
}

function skipFinale() {
  if (!combat || (!victory && !defeat)) return;
  if (!reduced.matches && Math.max(victory, defeat) < .42) return;
  finish();
}

function frame(now) {
  if (!combat) return;
  frameId = requestAnimationFrame(frame);
  let elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  if (countdown > 0) {
    const before = Math.ceil(countdown / .8);
    countdown = Math.max(0, countdown - elapsed);
    const step = Math.ceil(countdown / .8);
    if (step !== before) countIn(step);
    if (countdown > 0) {
      view.frame(b, Math.min(.1, elapsed), camera.yaw, camera.pitch);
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
      setMusicScene("clear");
      playBell(.92);
      view.react({ type: "victoryBurst", heroId: b.heroId }, b);
      openFinale("victory");
      el.field.classList.add("cleared", "sunrise");
      clearTimeout(announcement);
      el.announce.textContent = "";
    }
    victory += dt;
    if (victory >= .42) {
      enableFinaleSkip();
      if (!finaleCuePlayed) { finaleCuePlayed = true; cue("clear"); }
    }
    if (!finaleVoicePlayed && victory >= .92) {
      finaleVoicePlayed = true;
      speak(b.heroId, "win");
    }
  } else if (!b.hp) {
    if (!defeat) {
      setMusicScene("defeat");
      finaleCuePlayed = true;
      cue("fail");
      view.react({ type: "defeatBurst", heroId: b.heroId }, b);
      openFinale("defeat");
      el.field.classList.add("defeated");
      clearTimeout(announcement);
      el.announce.textContent = "";
    }
    defeat += dt;
    if (!finaleVoicePlayed && defeat >= .34) {
      finaleVoicePlayed = true;
      speak(b.heroId, "defeat");
    }
    if (defeat >= .42) enableFinaleSkip();
    // Advance dramatic slow-motion knockback & ground collapse without ticking the battle clock.
    const slowDt = dt * (defeat < .72 ? .30 : .65);
    b.elapsed += slowDt;
    if (b.recoil > 0) {
      const step = Math.min(slowDt, b.recoil);
      const dur = b.recoilDur || .42;
      const dist = b.knockDist || 2.6;
      const push = dist * ((b.recoil / dur) ** 2 - ((b.recoil - step) / dur) ** 2);
      b.x += Math.sin(b.away) * push;
      b.z += Math.cos(b.away) * push;
      const r = Math.hypot(b.x, b.z);
      if (r > 14) { b.x *= 14 / r; b.z *= 14 / r; }
      b.recoil -= step;
    }
    const wasAir = b.y > 0;
    b.vy -= 24 * slowDt;
    b.y = Math.max(0, b.y + b.vy * slowDt);
    if (!b.y && wasAir) {
      b.vy = 0;
      view.react({ type: "slam", x: b.x, z: b.z, heroId: b.heroId }, b);
      cue("land");
    }
    if (b.down > 0) b.down = Math.max(.001, b.down - slowDt);
  }
  followCrowd(b, dt);
  view.frame(b, dt, camera.yaw, camera.pitch, victory, null, defeat);
  const cdHidden = b.ms >= 250;
  if (prevHud.cdHidden !== cdHidden) {
    prevHud.cdHidden = cdHidden;
    el.countdown.hidden = cdHidden;
  }
  hud();
  const winLimit = reduced.matches ? 1.3 : 3.2;
  const loseLimit = reduced.matches ? 1.2 : 3.0;
  if (victory >= winLimit || defeat >= loseLimit) finish();
}

function battleMusic() {
  return victory ? "clear" : defeat ? "defeat" : b.move?.name === "ult" && b.move.age < b.move.windup ? "ult" : "battle";
}

function resume(capture = true) {
  if (document.hidden) { openDialog(el.paused); return; }
  combat = true;
  prevHud.spoken = 0;
  if (capture) look(true);
  setMusicScene(battleMusic());
  last = performance.now();
  el.field.classList.remove("stopped");
  frameId = requestAnimationFrame(frame);
}
function stop() {
  cancelAnimationFrame(frameId);
  el.field.classList.add("stopped");
  combat = false;
  look(false);
  if (b) { b.attackQueue.length = b.dashBuffer = b.jumpBuffer = 0; }
}
function pause() {
  if (starting) {
    pausePending = true;
    skipDeparture();
    look(false);
    return;
  }
  if (!combat) return;
  if (victory > 0 || defeat > 0) {
    skipFinale();
    return;
  }
  stopVoice();
  stop();
  setMusicScene(document.hidden ? "hidden" : "pause");
  openDialog(el.paused);
}
function suspendBackground() {
  if (combat && (victory > 0 || defeat > 0)) {
    // Environmental focus loss / tab hide pauses the finale clock & audio instead of skipping it;
    // elapsed-time triggers resume cleanly without losing voice/fanfare cues.
    stopVoice();
    stopFinaleSfx();
    stop();
    finaleSuspended = true;
    return;
  }
  pause();
}
function resumeFinaleIfSuspended() {
  if (!finaleSuspended || document.hidden || !b || el.result.open) return;
  if (victory > 0 || defeat > 0) {
    finaleSuspended = false;
    resume(false);
  }
}
function home() {
  clearTimeout(resultTimer);
  stopVoice();
  stopFinaleSfx();
  stop();
  finaleSuspended = false;
  finaleSkipFocused = false;
  el.finale.hidden = true;
  el.finale.className = "";
  el.finaleSkip.disabled = true;
  el.field.hidden = el.stop.hidden = true;
  el.title.hidden = el.title.inert = false;
  el.title.classList.remove("leaving", "pressed");
  showTitle(view, true);
  setMusicScene(document.hidden ? "hidden" : "title");
  el.play.focus({ preventScroll: true });
}
function prepareBattle() {
  stopVoice();
  stopFinaleSfx();
  b = new Battle(selectedHero);
  el.field.dataset.hero = b.heroId;
  el.keys.classList.remove("faded");
  el.heroBadge.dataset.hero = b.heroId;
  setText(el.heroBadge, b.hero.name);
  setText(el.artNames.beam, b.hero.arts.beam.title);
  setText(el.artNames.heal, b.hero.arts.heal.title);
  setText(el.artNames.ult, b.hero.arts.ult.title);
  victory = 0;
  defeat = 0;
  finaleCuePlayed = false;
  finaleVoicePlayed = false;
  finaleSuspended = false;
  finaleSkipFocused = false;
  countdown = 2.4;
  prevHud = {};
  el.duel.hidden = true;
  el.countdown.hidden = true;
  el.combo.hidden = true;
  el.finale.hidden = true;
  el.finale.className = "";
  el.finaleSkip.disabled = true;
  el.finaleSkip.classList.remove("ready");
  for (const node of el.ticker) node.hidden = true;
  for (const timer of timers) clearTimeout(timer);
  el.field.classList.remove("cleared", "sunrise", "defeated", "downed", "ringing", "casting");
  el.vitals.classList.remove("hurtPulse");
  el.btn.dash.classList.remove("wakeHint");
  lesson = {};
  try {
    if (localStorage.getItem("joya.tutorial.v3")) lesson = null;
    else localStorage.setItem("joya.tutorial.v3", "1");
  } catch (e) { console.info("Tutorial state unavailable", e.name); }
  for (const button of document.querySelectorAll(".hint")) button.classList.remove("hint");
  camera.pitch = .51; camera.yaw = camera.manualUntil = 0;
  setText(el.announce, "");
  setText(el.lesson, mobile.matches
    ? "攻撃はスティックを倒した方向へ出る！"
    : "左クリック＝弱、右クリック＝強。攻撃は向いている方向へ出る！");
  hud();
  clearTimeout(announcement);
}

function beginBattle() {
  starting = false;
  el.play.disabled = el.retry.disabled = false;
  el.field.classList.remove("entering");
  el.field.inert = false;
  view.frame(b, 0, camera.yaw, camera.pitch);
  ticker("✦　煩悩　残り 108　✦");
  countIn(3);
  prevHud.cdHidden = false;
  if (pausePending || document.hidden) {
    stop();
    setMusicScene(document.hidden ? "hidden" : "pause");
    openDialog(el.paused);
    if (audioPending) openDialog(el.audioDialog);
    return;
  }
  resume(false);
}

async function start() {
  if (starting || combat) return;
  const time = performance.now(), retry = el.title.hidden, cold = !view;
  if (!retry) deferPreparation();
  starting = true;
  pausePending = audioPending = false;
  // Keep the system pointer-lock prompt out of the first strike. Capture on the first mouse gesture.
  look(true, false);
  el.play.disabled = el.retry.disabled = true;
  el.title.inert = true;
  el.field.inert = true;
  el.field.classList.remove("stopped");
  setMusicScene("battle");
  if (!retry) {
    if (!view) playBell(.62);
    el.title.classList.add("pressed");
  }
  try {
    await new Promise(requestAnimationFrame);
    view = await ensureViewReady(el.arena, selectedHero);
    if (cold) await view.effectsReady;
    prepareBattle();
    if (!retry) el.field.classList.add("entering");
    el.field.hidden = false;
    // Lay out the HUD separately from the first full-size 3D draw.
    if (!retry) await new Promise(requestAnimationFrame);
    el.stop.hidden = false;
    if (retry) beginBattle();
    else {
      el.title.classList.remove("pressed");
      el.title.classList.add("leaving");
      depart(view, b, time, beginBattle);
      if (pausePending) skipDeparture();
    }
  } catch (error) {
    console.error("3D initialization", error.name);
    starting = false;
    el.play.disabled = el.retry.disabled = false;
    home();
    el.failure.textContent = "3D画面を開けません。WebGL 2対応のブラウザでお試しください。";
  }
}

function showTime() {
  const value = clock(b.ms);
  el.time.replaceChildren();
  el.time.setAttribute("aria-label", value);
  let delay = 0;
  for (const ch of value) {
    const digit = document.createElement("span");
    digit.textContent = ch;
    digit.setAttribute("aria-hidden", "true");
    if (/\d/.test(ch)) {
      digit.className = "digit";
      digit.style.animationDelay = (reduced.matches ? 0 : delay) + "ms";
      delay += 60;
    }
    el.time.append(digit);
  }
  el.stamp.hidden = !b.cleared || !!best && b.ms >= best.at(-1);
  el.stamp.style.animationDelay = (reduced.matches ? 0 : delay) + "ms";
  clearTimeout(resultTimer);
  if (b.cleared && !finaleCuePlayed) resultTimer = setTimeout(() => { finaleCuePlayed = true; cue("clear"); }, delay);
}

function finish() {
  if (el.result.open) return;
  stop();
  el.finale.hidden = true;
  el.finale.className = "";
  if (!b.cleared) {
    setMusicScene("defeat");
    if (!finaleCuePlayed) { finaleCuePlayed = true; cue("fail"); }
  }
  const score = b.stats.score.toLocaleString();
  setText(el.resultTitle, b.cleared ? "百八煩悩　浄化" : "討伐失敗");
  el.resultHero.dataset.hero = b.heroId;
  setText(el.resultHero, `${b.hero.name}（${b.hero.weapon}）`);
  setText(el.total, score);
  setText(el.count, b.kills.length);
  setText(el.best, b.stats.best);
  showTime();
  el.field.classList.toggle("cleared", b.cleared);
  el.field.classList.toggle("defeated", !b.cleared);
  el.result.classList.toggle("clear", b.cleared);
  el.result.classList.toggle("defeat", !b.cleared);
  const damage = b.hitsTaken ? `被弾 ${b.hitsTaken}回` : "無傷";
  setText(el.condition, damage);
  setText(el.personal, "");
  $("#firstClear").hidden = !b.cleared || !!best;
  if (b.cleared) {
    const delta = best ? b.ms - best.at(-1) : 0;
    if (best) setText(el.personal, difference(delta) + "　自己ベストとの差");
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
  share.searchParams.set("text", `${result}　${damage}。最大${b.stats.best}連撃。\n#除夜の108本ノック`);
  share.searchParams.set("url", "https://joya.nayuengin.dev/");
  el.share.href = share.href;
  openDialog(el.result);
}

const look = bindInput(() => combat && !victory && !defeat, pause);
el.finale.onclick = skipFinale;
el.finaleSkip.onclick = e => { e.stopPropagation(); skipFinale(); };
el.finaleSkip.addEventListener("keydown", e => {
  // Prevent native button activation via held-down Enter/NumpadEnter/Space repeats or modified chords.
  if (e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) {
    if (e.code === "Space" || e.key === "Enter") e.preventDefault();
  }
});
window.addEventListener("keydown", e => {
  if (!combat || (!victory && !defeat)) return;
  if (e.code !== "Space" && e.key !== "Enter" && e.code !== "Escape") return;
  if (e.repeat || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) {
    if (document.activeElement === el.finaleSkip) e.preventDefault();
    return;
  }
  e.preventDefault();
  skipFinale();
});
el.stop.onclick = pause;
el.resume.onclick = () => closeDialog(el.paused, resume);
el.play.onclick = start;
el.retry.onclick = () => closeDialog(el.result, start);
el.paused.oncancel = e => { e.preventDefault(); closeDialog(el.paused, resume); };
$("#audioSettingsBtn").onclick = () => {
  if (starting) { audioPending = true; pause(); return; }
  if (combat) pause();
  openDialog(el.audioDialog);
};
for (const node of document.querySelectorAll("[data-home]")) node.onclick = () => closeDialog(node.closest("dialog"), home);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    suspendBackground();
    setMusicScene("hidden");
  } else if (finaleSuspended) {
    resumeFinaleIfSuspended();
  } else {
    setMusicScene(starting ? "battle" : !el.title.hidden ? "title" : el.result.open ? (b?.cleared ? "clear" : "defeat") : (victory > 0 ? "clear" : defeat > 0 ? "defeat" : "pause"));
  }
});
window.addEventListener("blur", suspendBackground);
window.addEventListener("focus", resumeFinaleIfSuspended);
window.addEventListener("resize", () => {
  if (!view) return;
  if (lesson && !el.lesson.hidden) setText(el.lesson, mobile.matches ? "攻撃はスティックを倒した方向へ出る！" : "左クリック＝弱、右クリック＝強。攻撃は向いている方向へ出る！");
  if (!el.title.hidden) { view.resize(); return; }
  if (!b || starting) return;
  view.resize();
  if (!combat) view.frame(b, 0, camera.yaw, camera.pitch, victory, null, defeat);
});

// Start decoding the preloaded strike before the first graphics work.
preloadAudio();
warmView(el.arena, selectedHero).then(ready => {
  view = ready;
  if (!starting && !el.title.hidden) showTitle(view);
  const active = () => !starting && !combat && !el.title.hidden;
  return Promise.all([ready.effectsReady, warmRoster(ready, HERO_IDS.filter(id => id !== selectedHero).reverse(), active)]);
}).catch(error => {
  console.warn("Preview", error.name);
  el.title.classList.remove("intro");
  el.failure.textContent = "3D表示にはWebGL 2対応のブラウザが必要です。";
});
