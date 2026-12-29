import { Battle } from "./battle.js";
import { getHero, HERO_IDS } from "./heroes.js";
import { DEFAULT_HERO, heroId } from "./rules.js";
import { prepareHero } from "./avatars/index.js";
import { deferPreparation, ensureViewReady } from "./view.js";
import { cue, playBell, speak } from "./audio.js";

const $ = selector => document.querySelector(selector);
const title = $("#title"), portrait = $("#portrait"), logo = $("h1"), play = $("#play");
const cards = [...document.querySelectorAll(".heroCard")];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const moves = { kitsune: "h1", oni: "h1", tengu: "l3", miko: "llh" };
const homeAngle = { kitsune: -.32, oni: .48, tengu: .64, miko: 0 };
const state = { land: Infinity, turn: 0, dx: 0, dy: 0, dz: 0, intro: 0, halo: 0, pull: 1, ring: Infinity };
const strike = "cubic-bezier(.16,1,.3,1)";
const band = $("#inkBand"), streak = $("#streak"), light = $("#strikeLight");
const ink = getComputedStyle(band).getPropertyValue("--ink");
const ratings = Object.entries(getHero(DEFAULT_HERO).ratings).map(([name], i) => {
  const max = Math.max(...HERO_IDS.map(id => getHero(id).ratings[name]));
  const bar = document.querySelectorAll(".heroBars i")[i];
  bar.setAttribute("role", "img");
  for (let j = 0; j < 10; j++) {
    const pip = document.createElement("u");
    pip.style.transitionDelay = j * 28 + "ms";
    bar.append(pip);
  }
  return { name, max, bar };
});

export let selectedHero = DEFAULT_HERO;
let repeat = false;
try { selectedHero = heroId(localStorage.getItem("joya.hero")) ?? DEFAULT_HERO; }
catch (e) { console.info("Hero preference unavailable", e.name); }
try { repeat = !!sessionStorage.getItem("joya.intro"); sessionStorage.setItem("joya.intro", "1"); }
catch (e) { console.info("Intro history unavailable", e.name); }
const initialHero = selectedHero;
prepareHero(initialHero);

let view, preview, frameId, last = 0, entry, drag, change, launch;
let rotation = 0, speed = 0, px = 0, py = 0, idle = 0, slow = false, sample = 0, frames = 0;
const clamp = n => Math.max(0, Math.min(1, n));
const ease = k => k * k * (3 - 2 * k);
// Invert the time coordinate of the same cubic-bezier as --strike.
function easeOut(t) {
  let a = 0, b = 1;
  for (let i = 0; i < 12; i++) {
    const u = (a + b) / 2;
    if (u * (.48 + u * (-.06 + .58 * u)) < t) a = u;
    else b = u;
  }
  return 1 - (1 - a) ** 3;
}

function describe(id, animate) {
  const hero = getHero(id);
  title.dataset.hero = id;
  title.style.setProperty("--tone", hero.color);
  $("#heroTitle").textContent = hero.title + "　" + hero.name;
  $("#heroHp").textContent = "HP " + hero.maxHp;
  $("#heroSummary").textContent = hero.summary;
  $("#play use").setAttribute("href", $('.heroCard[data-hero="' + id + '"] use').getAttribute("href"));
  for (const { name, max, bar } of ratings) {
    const n = Math.round(hero.ratings[name] * 10 / max);
    bar.setAttribute("aria-label", n + " / 10");
    for (let i = 0; i < 10; i++) bar.children[i].classList.toggle("on", i < n);
  }
  if (animate) [...$("#heroDetail").children].forEach((node, i) => {
    node.animate(reduced.matches ? [{ opacity: 0 }, { opacity: 1 }] :
      [{ opacity: 0, transform: "translateX(-12px)" }, { opacity: 1, transform: "none" }],
    { delay: reduced.matches ? 0 : i * 40, duration: reduced.matches ? 120 : 280, easing: strike, fill: "backwards" });
  });
}

function buildPreview(id) {
  preview = new Battle(id);
  preview.enemies.length = 0;
  state.land = Infinity;
  rotation = homeAngle[id];
  preview.facing = rotation;
  speed = 0;
  drag = null;
}

function select(id, animate) {
  if (launch || title.inert) return;
  if (animate) deferPreparation();
  selectedHero = id;
  for (const card of cards) {
    const active = card.dataset.hero === id;
    card.tabIndex = active ? 0 : -1;
    card.classList.toggle("active", active);
    card.setAttribute("aria-checked", String(active));
  }
  if (!animate) { describe(id, false); return; }
  try { localStorage.setItem("joya.hero", id); }
  catch (e) { console.info("Hero preference kept for this session", e.name); }
  cue("select");
  band.getAnimations({ subtree: true }).forEach(a => a.cancel());
  streak.getAnimations().forEach(a => a.cancel());
  $("#arena").getAnimations().forEach(a => a.cancel());
  const next = change = { id, start: performance.now() };
  if (reduced.matches) sweepInk(next);
  // During keyboard repeats only prepare the card still selected at the next paint.
  requestAnimationFrame(() => {
    if (change !== next) return;
    ensureViewReady($("#arena"), id).then(ready => {
      if (change !== next || title.inert) return;
      next.ready = true;
      if (!view) {
        band.getAnimations({ subtree: true }).forEach(a => a.cancel());
        $("#arena").getAnimations().forEach(a => a.cancel());
        showTitle(ready, true);
      } else if (!reduced.matches) {
        next.start = performance.now();
        deferPreparation(700);
        sweepInk(next);
      }
    }, error => {
      console.warn("Preview", error.message);
      if (change !== next) return;
      band.getAnimations({ subtree: true }).forEach(a => a.cancel());
      $("#arena").getAnimations().forEach(a => a.cancel());
      change = null;
      describe(id, false);
    });
  });
  const card = $(".heroCard.active");
  if (!reduced.matches) card.animate([{ transform: "translateY(2px) scale(.98)" }, { transform: "translateY(2px) scale(.98)", offset: .25 },
    { transform: "translateY(-10px)" }], { duration: 320, easing: "ease-out" });
}

function sweepInk(next) {
  if (reduced.matches) {
    $("#arena").animate([{ opacity: 1 }, { opacity: .15 }], { duration: 120, fill: "forwards" });
    return;
  }
  for (const [i, stroke] of [...band.children].entries()) {
    const sweep = stroke.animate([
      { transform: "translateX(-45%) scaleX(0)", easing: i === 2 ? "cubic-bezier(.92,0,1,.5)" : ink },
      { transform: "none", offset: (i === 2 ? 90 : 110) / 290 },
      { transform: "none", offset: 150 / 290, easing: i ? "cubic-bezier(.18,.73,.39,1)" : "cubic-bezier(.42,0,.32,1)" },
      { transform: "translateX(65%) scaleX(0)" },
    ], { delay: 60 + i * 40, duration: 290, fill: "backwards" });
    sweep.startTime = next.start;
  }
}

function switchFrame(now) {
  const c = change;
  if (!c.swapped && c.ready && now - c.start >= (reduced.matches ? 120 : 230)) {
    if (!reduced.matches && now - c.start > 245) {
      for (const stroke of band.getAnimations({ subtree: true })) stroke.currentTime = 230;
    }
    buildPreview(c.id);
    requestAnimationFrame(() => {
      if (selectedHero === c.id && !title.inert) describe(c.id, true);
    });
    if (reduced.matches) {
      $("#arena").getAnimations().forEach(a => a.cancel());
      $("#arena").animate([{ opacity: .15 }, { opacity: 1 }], 120);
      speak(c.id, "select");
    } else preview.attack(moves[c.id]);
    c.swapped = now;
  }
  if (!c.swapped || (preview.move && preview.move.age < preview.move.windup)) return;
  const def = preview.hero.moves[moves[c.id]];
  cue(c.id + (def.sfx === "slash" ? "Light" : "Heavy"), 0, .3);
  if (!reduced.matches) {
    speak(c.id, "select");
    streak.style.color = preview.hero.color;
    streak.animate([{ transform: "scaleX(0)", opacity: 1 },
      { transform: "scaleX(1)", opacity: 1, offset: .26 }, { transform: "scaleX(1)", opacity: 0 }],
    { duration: 180, easing: strike });
  }
  change = null;
}

function rotate(angle) {
  const quarter = Math.PI / 2;
  const origin = homeAngle[preview.heroId];
  if (Math.trunc((rotation - origin) / quarter) !== Math.trunc((angle - origin) / quarter)) cue("step", 0, .3);
  rotation = angle;
}

function introDone() {
  title.classList.remove("intro");
  state.intro = 0;
}

function draw(now) {
  if (title.hidden) return;
  frameId = requestAnimationFrame(draw);
  if (slow && !launch && !change && now - last < 32) return;
  const dt = Math.min(.1, Math.max(0, now - last) / 1000);
  last = now;
  if (!sample) sample = now;
  else if (!slow && ++frames === 60) {
    slow = now - sample > 1200;
    sample = now;
    frames = 0;
  }
  const still = reduced.matches;
  if (title.classList.contains("intro")) {
    const ms = (now - entry) * (repeat ? 1300 / 600 : 1);
    state.intro = ms >= 1100 || still ? 0 : 1 - easeOut(clamp((ms - 200) / 900));
    if (ms > 1850 || still) introDone();
  }

  if (!drag && !still && Math.abs(speed) > .003) {
    rotate(rotation + speed * dt);
    speed *= Math.exp(-dt * 3.2);
  }
  state.halo = drag ? .54 : portrait.matches(":hover") ? .18 : 0;
  state.ring += dt;
  if (!launch && (idle += dt) >= 36) {
    idle -= 36;
    state.ring = 0;
    playBell(.34);
  }
  if (!still) preview.elapsed += dt;
  if (preview.move && (still || (preview.move.age += dt) >= preview.move.duration)) preview.move = null;
  if (change) switchFrame(now);
  state.land += dt;
  if (!still && preview.heroId === "oni" && preview.move && preview.move.age >= preview.move.windup && state.land === Infinity) {
    state.land = 0;
    $("#arena").animate([{ transform: "translateY(0)" }, { transform: "translateY(2px)" }, { transform: "translateY(0)" }], 80);
  }
  const follow = launch ? 0 : 1 - Math.exp(-dt * 4);
  state.dx = still ? 0 : state.dx + (px * .1 - state.dx) * follow;
  state.time = preview.elapsed;
  state.dy = still ? 0 : state.dy + (py * .05 - state.dy) * follow;
  state.dz = still || launch ? 0 : .03 * Math.sin(preview.elapsed * 2 * Math.PI / 11);
  // Pull back under the ink sweep. Hold through the wide arc, then settle with the club.
  if (!still && !launch) {
    const windup = change?.id === "oni" && change.ready && !change.swapped ? ease(clamp((now - change.start) / 220)) : 0;
    const swing = preview.heroId === "oni" && preview.move ? 1 - ease(clamp((preview.move.age - .36) / .18)) : 0;
    state.dz += (state.portrait ? 3.85 : 2.14) * Math.max(windup, swing);
  }
  const shift = still ? "" : "translate(" + (-60 * state.dx).toFixed(2) + "px," + (120 * state.dy).toFixed(2) + "px)";
  if (logo.style.transform !== shift) logo.style.transform = shift;
  preview.facing = rotation + (still || drag ? 0 : (preview.heroId === "kitsune" ? .19 : .035) * Math.sin(preview.elapsed * .72));
  let contact = false;
  if (launch) {
    const elapsed = Math.max(0, now - launch.start);
    if (!launch.ready) launch.wait = Math.min(400, Math.max(0, elapsed - 120));
    // A still camera needs no extra contact hold once the effects are ready.
    let ms = launch.skip ? 1200 : still && launch.ready ? elapsed : elapsed - launch.wait;
    // Even after a missed frame, draw contact before the camera leaves the bell.
    if (!still && !launch.hit && !launch.skip && ms > 190) {
      launch.start += ms - 120;
      ms = 120;
    }
    state.pull = ms < 50 ? 1 + .16 * ease(ms / 50) : ms < 120 ? 1.16 * (1 - ((ms - 50) / 70) ** 2)
      : ease(clamp((ms - 190) / 580));
    if (!launch.hit && ms >= 120) {
      launch.hit = true;
      state.ring = 0;
      if (!launch.cold) playBell(.62);
      contact = !still && !launch.skip;
    }
    state.ring = ms < 120 ? Infinity : Math.max(0, ms - 190) / 1000;
    state.turn = still ? 0 : ease(clamp((ms - 330) / 820));
    state.push = still ? 0 : .02 * ease(clamp((ms - 190) / 140));
    const turn = Math.PI - launch.angle;
    preview.facing = launch.angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * ease(clamp((ms - 330) / 720));
    if (still) preview.facing = launch.angle;
    preview.elapsed = launch.elapsed * (1 - state.turn);
    if (ms >= 1200) {
      const done = launch.done;
      launch = null;
      cancelAnimationFrame(frameId);
      light.classList.remove("hit");
      title.hidden = true;
      title.classList.remove("leaving");
      done();
      return;
    }
  }
  const hold = launch && launch.hit && state.ring === 0;
  view.frame(preview, hold ? 0 : dt, 0, .51, 0, state);
  if (contact) {
    light.style.left = state.seatX + "px";
    light.style.top = state.seatY + "px";
    light.classList.add("hit");
  }
}

export function showTitle(ready, returning = false, departing = false) {
  view = ready;
  if (!view) return;
  $("#failure").textContent = "";
  cancelAnimationFrame(frameId);
  launch = null;
  if (returning) {
    repeat = true;
    change = null;
    title.classList.add("intro");
    describe(selectedHero, false);
  }
  title.hidden = title.inert = false;
  title.classList.remove("leaving");
  title.style.setProperty("--unit", repeat ? .461538 + "ms" : "1ms");
  buildPreview(change ? initialHero : selectedHero);
  portrait.classList.add("ready");
  state.id = null;
  state.push = state.turn = idle = frames = sample = 0;
  slow = false;
  state.pull = 1;
  state.ring = Infinity;
  entry = last = performance.now();
  if (!departing) draw(last);
}

export function depart(ready, battle, start, done) {
  const cold = !preview || title.hidden;
  if (cold) {
    showTitle(ready, false, true);
    title.inert = true;
    title.classList.add("leaving");
    // Count time spent building the scene against the hold. Start at contact even on a late first draw.
    start = Math.max(start, performance.now() - 120 - 400);
  } else if (performance.now() - start > 120) {
    // An uncached hero can take longer to prepare than the whole windup.
    start = performance.now();
  }
  introDone();
  if (change) {
    band.getAnimations({ subtree: true }).forEach(a => a.cancel());
    change = null;
    if (preview.heroId !== selectedHero) buildPreview(selectedHero);
    describe(selectedHero, false);
  }
  $("#arena").getAnimations().forEach(a => a.cancel());
  speed = 0;
  drag = null;
  preview.move = null;
  preview.enemies = battle.enemies;
  const departure = launch = {
    start, done, cold, angle: preview.facing, elapsed: preview.elapsed, wait: Math.min(400, Math.max(0, performance.now() - start - 120)),
  };
  ready.effectsReady.then(() => { departure.ready = true; });
  if (cold) draw(performance.now());
}
export function skipDeparture() {
  if (launch) launch.skip = true;
}

function interact(e) {
  if (title.hidden) return;
  if (title.classList.contains("intro")) introDone();
  if (launch && !e.repeat && !e.target.closest?.(".tools")) {
    e.preventDefault();
    skipDeparture();
  }
}
document.addEventListener("pointerdown", interact, true);
document.addEventListener("keydown", interact, true);
document.addEventListener("click", introDone, { once: true, capture: true });
document.addEventListener("visibilitychange", () => { sample = frames = 0; });
document.addEventListener("pointermove", e => {
  if (title.hidden || e.pointerType !== "mouse") return;
  px = 2 * e.clientX / innerWidth - 1;
  py = 1 - 2 * e.clientY / innerHeight;
});
portrait.onpointerdown = e => {
  if (!preview || !e.isPrimary) return;
  portrait.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, time: e.timeStamp };
  speed = 0;
};
portrait.onpointermove = e => {
  if (!drag || !e.isPrimary) return;
  const delta = (e.clientX - drag.x) * .016;
  speed = Math.max(-7, Math.min(7, delta * 1000 / Math.max(1, e.timeStamp - drag.time)));
  rotate(rotation + delta);
  drag.x = e.clientX;
  drag.time = e.timeStamp;
};
portrait.onlostpointercapture = e => {
  if (drag && e.timeStamp - drag.time > 90) speed = 0;
  drag = null;
};
$("#abilities").onclick = e => {
  const expanded = $("#heroDetail").classList.toggle("expanded");
  e.target.setAttribute("aria-expanded", String(expanded));
  e.target.textContent = expanded ? "閉じる" : "能力を見る";
};
for (const card of cards) {
  card.onclick = () => select(card.dataset.hero, true);
  card.onkeydown = e => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step && e.key !== "Enter") return;
    e.preventDefault();
    if (step) {
      const next = cards[(cards.indexOf(card) + step + cards.length) % cards.length];
      next.focus();
      select(next.dataset.hero, true);
    } else if (!e.repeat) play.click();
  };
}
for (const button of title.querySelectorAll("button")) {
  button.onpointerenter = e => {
    if (e.pointerType === "mouse" && matchMedia("(hover:hover)").matches) {
      cue("chip", 0, button === play ? .6 : button.matches(".heroCard") ? .5 : .4);
    }
  };
}
select(selectedHero, false);
