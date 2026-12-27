import { arts } from "./battle.js";

const keyboard = {
  KeyJ: "attack", KeyK: "shot", Space: "jump", ShiftLeft: "dash", ShiftRight: "dash",
  KeyE: "skill", KeyQ: "ult", KeyR: "beam", KeyF: "heal"
};
const stick = document.querySelector("#stick");
const buttons = [...document.querySelectorAll("[data-act]")];
const held = new Map(), queue = new Map();
const heldCounts = { attack: 0, shot: 0 };
let drag, thumb, sx = 0, sz = 0;
export const camera = { yaw: 0, pitch: .51, manualUntil: 0 };

export function followCrowd(b, dt) {
  if (performance.now() < camera.manualUntil || b.aiming || b.move?.cost || b.cleared) return;
  let x = 0, z = 0;
  for (const e of b.enemies) {
    const dx = b.x - e.x, dz = b.z - e.z, weight = (e.cast ? 2 : 1) / Math.max(3, Math.hypot(dx, dz));
    x += dx * weight;
    z += dz * weight;
  }
  if (Math.hypot(x, z) < b.enemies.length * .12) return;
  const turn = Math.atan2(x, z) - camera.yaw;
  const delta = Math.atan2(Math.sin(turn), Math.cos(turn));
  camera.yaw += Math.max(-1.12, Math.min(1.12, delta * 2.4)) * dt;
}

export function clear() {
  held.clear(); queue.clear();
  heldCounts.attack = heldCounts.shot = 0;
  drag = thumb = null;
  sx = sz = 0;
  stick.firstElementChild.style.transform = "";
  for (const btn of buttons) btn.classList.remove("pressed");
}

function press(id, act) {
  const prev = held.get(id);
  if (prev === "attack" || prev === "shot") heldCounts[prev]--;
  held.set(id, act);
  if (act === "attack" || act === "shot") heldCounts[act]++;
  if (act && act !== "shot") queue.set(act, performance.now() + 260);
}

function releaseButton(id, cancelled = false) {
  const prev = held.get(id);
  if (prev === "attack" || prev === "shot") heldCounts[prev]--;
  if (prev === "shot" && !cancelled) queue.set("shot", performance.now() + 350);
  held.delete(id);
}

export function controls(b, now = performance.now()) {
  const ready = name => (queue.get(name) ?? 0) > now;
  const right = sx + (held.has("KeyD") ? 1 : 0) - (held.has("KeyA") ? 1 : 0);
  const back = sz + (held.has("KeyS") ? 1 : 0) - (held.has("KeyW") ? 1 : 0);
  const { sin, cos } = Math, yaw = camera.yaw;
  const s = sin(yaw), c = cos(yaw);
  const input = {
    x: right * c + back * s, z: back * c - right * s,
    attack: heldCounts.attack > 0 || ready("attack"),
    aim: yaw + Math.PI, aiming: heldCounts.shot > 0, shot: ready("shot"),
    skill: ready("skill"), jump: ready("jump"), dash: ready("dash"),
    ult: ready("ult"), beam: ready("beam"), heal: ready("heal")
  };
  if (!b.freeze) {
    if (!b.sprint && !b.move) { queue.delete("attack"); queue.delete("shot"); }
    if (!b.sprint && !b.move?.cost) queue.delete("jump");
    if (!b.dashWait && !b.move?.cost) queue.delete("dash");
    if (!b.sprint && !b.move?.cost && b.move?.name !== "skill") {
      if (!b.cooldown) queue.delete("skill");
      for (const name in arts) if (b.energy >= arts[name].cost) queue.delete(name);
    }
  }
  return input;
}

export function bindInput(active, toggle) {
  const arena = document.querySelector("#arena");
  window.addEventListener("keydown", e => {
    if (!active()) return;
    if (e.code === "Escape" || e.code === "KeyP") {
      e.preventDefault();
      if (!e.repeat) toggle();
    } else if (keyboard[e.code] || ["KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) press(e.code, keyboard[e.code]);
    }
  });
  window.addEventListener("keyup", e => releaseButton(e.code));
  for (const btn of buttons) {
    btn.onpointerdown = e => {
      if (!active()) return;
      btn.setPointerCapture(e.pointerId);
      btn.classList.add("pressed");
      press(e.pointerId, btn.dataset.act);
      if (btn.dataset.act === "shot") drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    btn.onlostpointercapture = () => btn.classList.remove("pressed");
    btn.onclick = e => { if (!e.detail && active()) queue.set(btn.dataset.act, performance.now() + 260); };
  }
  arena.oncontextmenu = e => e.preventDefault();
  arena.onpointerdown = e => {
    if (!active()) return;
    arena.setPointerCapture(e.pointerId);
    if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (e.pointerType === "mouse" && e.button === 0) press(e.pointerId, "attack");
    if (e.pointerType === "mouse" && e.button === 2) press(e.pointerId, "shot");
  };
  window.addEventListener("pointermove", e => {
    if (drag?.id !== e.pointerId) return;
    camera.manualUntil = performance.now() + 800;
    camera.yaw -= (e.clientX - drag.x) * .006;
    camera.pitch = Math.max(.1, Math.min(.91, camera.pitch + (e.clientY - drag.y) * .004));
    drag.x = e.clientX; drag.y = e.clientY;
  });
  stick.onpointerdown = e => {
    if (thumb != null || !active()) return;
    thumb = e.pointerId;
    stick.setPointerCapture(thumb);
    stick.onpointermove(e);
  };
  stick.onpointermove = e => {
    if (thumb !== e.pointerId) return;
    const box = stick.getBoundingClientRect(), r = box.width * .5;
    const x = e.clientX - box.x - r, z = e.clientY - box.y - r;
    const d = Math.max(r * .74, Math.hypot(x, z));
    sx = x / d; sz = z / d;
    stick.firstElementChild.style.transform = `translate(${sx * r * .74}px,${sz * r * .74}px)`;
  };
  function release(e) {
    releaseButton(e.pointerId, e.type === "pointercancel");
    if (e.pointerId === thumb) { sx = sz = 0; thumb = null; stick.firstElementChild.style.transform = ""; }
    if (e.pointerId === drag?.id) drag = null;
  }
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
}
