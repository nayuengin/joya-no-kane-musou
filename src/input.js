const keyboard = {
  KeyJ: "light", KeyU: "heavy", KeyE: "shot", KeyK: "shot",
  Space: "jump", ShiftLeft: "dash", ShiftRight: "dash",
};

const stick = document.querySelector("#stick");
const buttons = [...document.querySelectorAll("[data-act]")];
const actionButton = new Map(buttons.map(button => [button.dataset.act, button]));
const held = new Map();
const heldCounts = { light: 0, shot: 0 };
// A tap throws where the body faces; holding this long starts aiming with the camera.
const AIM_AFTER = 160;
let shotSince = 0;
// Strict FIFO edge queue so rapid L/H combinations preserve exact press order and fire once per press.
const edges = [];
let drag = null, freeLook = false;
let thumb = null, sx = 0, sz = 0;
export const camera = { yaw: 0, pitch: .51, manualUntil: 0 };

export function followCrowd(b, dt) {
  if (freeLook || performance.now() < camera.manualUntil || b.aiming || b.move?.cost || b.cleared) return;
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
  held.clear();
  edges.length = 0;
  heldCounts.light = heldCounts.shot = 0;
  drag = thumb = null;
  sx = sz = 0;
  if (stick?.firstElementChild) stick.firstElementChild.style.transform = "";
  for (const btn of buttons) btn.classList.remove("pressed");
}

function pushEdge(act, now = performance.now(), aim = null) {
  if (!act) return;
  // Cap queue length to prevent runaway buffered spam while preserving intentional rapid combos.
  if (edges.length >= 4) edges.shift();
  edges.push({ act, aim, until: now + 320 });
}

function press(id, act, now = performance.now()) {
  const prev = held.get(id);
  if (prev === "light" || prev === "shot") heldCounts[prev]--;
  held.set(id, act);
  actionButton.get(act)?.classList.add("pressed");
  if (act === "shot" && !heldCounts.shot) shotSince = now;
  if (act === "light" || act === "shot") heldCounts[act]++;
  if (act && act !== "shot") pushEdge(act, now);
}

function releaseButton(id, cancelled = false, now = performance.now()) {
  const prev = held.get(id);
  if (prev === "light" || prev === "shot") heldCounts[prev]--;
  if (prev === "shot" && !cancelled) pushEdge("shot", now, now - shotSince >= AIM_AFTER ? camera.yaw + Math.PI : null);
  held.delete(id);
  if (prev) {
    for (const action of held.values()) if (action === prev) return;
    actionButton.get(prev)?.classList.remove("pressed");
  }
}

// Consumes at most one edge action per frame so substeps never duplicate a single click.
export function controls(b, now = performance.now(), consumeEdges = true) {
  const right = sx + (held.has("KeyD") ? 1 : 0) - (held.has("KeyA") ? 1 : 0);
  const back = sz + (held.has("KeyS") ? 1 : 0) - (held.has("KeyW") ? 1 : 0);
  const { sin, cos } = Math, yaw = camera.yaw;
  const s = sin(yaw), c = cos(yaw);

  let light = false, heavy = false, shot = false, shotAim = null, jump = false, dash = false;
  if (consumeEdges) {
    // Drop expired edges.
    while (edges.length && edges[0].until <= now) edges.shift();
    // Always prioritize dodge if buffered anywhere in the queue.
    const dashIdx = edges.findIndex(e => e.act === "dash");
    if (dashIdx !== -1) {
      edges.splice(dashIdx, 1);
      dash = true;
    } else if (edges.length) {
      const next = edges.shift();
      if (next.act === "light") light = true;
      else if (next.act === "heavy") heavy = true;
      else if (next.act === "shot") { shot = true; shotAim = next.aim; }
      else if (next.act === "jump") jump = true;
    }
  }

  return {
    x: right * c + back * s,
    z: back * c - right * s,
    light,
    lightHold: heldCounts.light > 0,
    heavy,
    aim: yaw + Math.PI,
    aiming: heldCounts.shot > 0 && now - shotSince >= AIM_AFTER,
    shot,
    shotAim,
    jump,
    dash,
  };
}

export function bindInput(active, toggle) {
  const arena = document.querySelector("#arena");

  let playing = false, tab = false, releasing = false, capture = false;
  const desktop = matchMedia("(any-pointer: fine)");
  function updateLock() {
    freeLook = playing && !tab && desktop.matches;
    document.body.classList.toggle("looking", freeLook);
    if (!freeLook) {
      if (document.pointerLockElement === arena && !releasing) {
        releasing = true;
        document.exitPointerLock();
      }
    } else if (capture && !releasing && document.pointerLockElement !== arena) {
      // Movement deltas still work inside the window when the browser denies capture.
      try {
        arena.requestPointerLock?.()?.catch(err => console.info("Windowed mouse", err.name));
      } catch (err) { console.info("Windowed mouse", err.name); }
    }
  }
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === arena) {
      if (!freeLook) updateLock();
    } else if (releasing) {
      releasing = false;
      if (freeLook) updateLock();
    } else if (freeLook) toggle();
  });
  window.addEventListener("keydown", e => {
    if (!playing) return;
    if (e.code === "Tab") {
      e.preventDefault();
      if (!e.repeat) {
        tab = true;
        clear();
        updateLock();
      }
    } else if (e.code === "Escape" || e.code === "KeyP") {
      e.preventDefault();
      if (!e.repeat) toggle();
    } else if (!tab && active() && (keyboard[e.code] || ["KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code))) {
      e.preventDefault();
      if (!e.repeat) press(e.code, keyboard[e.code]);
    }
  });
  window.addEventListener("keyup", e => {
    if (e.code === "Tab" && tab) {
      e.preventDefault();
      tab = false;
      updateLock();
    }
    releaseButton(e.code);
  });

  for (const btn of buttons) {
    btn.onpointerdown = e => {
      if (!active() || tab) return;
      // Before capture the hidden mouse cursor can still be over a touch button.
      if (freeLook && e.pointerType === "mouse") return mouseDown(e);
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch {}
      if (e.pointerType !== "mouse" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        btn.animate([{ transform: "scale(.77)", opacity: 1 }, { transform: "scale(1)", opacity: 0 }],
          { pseudoElement: "::after", duration: 460, easing: "cubic-bezier(.16,1,.3,1)" });
      }
      press("btn:" + e.pointerId, btn.dataset.act);
      if (btn.dataset.act === "shot") drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    btn.onlostpointercapture = () => btn.classList.remove("pressed");
    btn.onclick = e => {
      if (!e.detail && active() && !tab) pushEdge(btn.dataset.act);
    };
  }

  arena.oncontextmenu = e => e.preventDefault();

  // Track mouse buttons independently via mousedown/mouseup so pressing Right while holding Left
  // always fires a clean heavy-combo trigger (W3C PointerEvents reuses one pointerId for mouse chords).
  function mouseDown(e) {
    if (!active() || tab || e.sourceCapabilities?.firesTouchEvents) return;
    e.preventDefault();
    if (document.pointerLockElement !== arena) { capture = true; updateLock(); }
    if (e.button === 0) press("mouse:0", "light");
    else if (e.button === 2) press("mouse:2", "heavy");
    else if (e.button === 1) press("mouse:1", "shot");
  }
  arena.addEventListener("mousedown", mouseDown);
  function syncMouseButtons(buttonsMask) {
    // Reconcile held mouse buttons against live event bitmask to prevent stuck holds when mouseup occurs outside window.
    if (held.has("mouse:0") && !(buttonsMask & 1)) releaseButton("mouse:0", true);
    if (held.has("mouse:2") && !(buttonsMask & 2)) releaseButton("mouse:2", true);
    if (held.has("mouse:1") && !(buttonsMask & 4)) releaseButton("mouse:1", true);
  }
  window.addEventListener("mousemove", e => {
    syncMouseButtons(e.buttons);
    if (!freeLook || !active() || e.sourceCapabilities?.firesTouchEvents) return;
    const dx = e.movementX, dy = e.movementY;
    if (dx || dy) {
      if (!capture && navigator.userActivation?.isActive) { capture = true; updateLock(); }
      camera.manualUntil = performance.now() + 800;
      camera.yaw -= dx * .006;
      camera.pitch = Math.max(.1, Math.min(.91, camera.pitch + dy * .004));
    }
  });
  window.addEventListener("mouseup", e => {
    if (e.button === 0) releaseButton("mouse:0");
    else if (e.button === 2) releaseButton("mouse:2");
    else if (e.button === 1) releaseButton("mouse:1");
    syncMouseButtons(e.buttons);
  });

  // Capture both mouse and touch pointers on the arena so releases outside the window still fire reliably.
  arena.onpointerdown = e => {
    if (!active() || tab || document.pointerLockElement === arena) return;
    try { arena.setPointerCapture(e.pointerId); } catch {}
    if (e.pointerType === "mouse") return;
    if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  arena.onlostpointercapture = e => {
    if (e.pointerType === "mouse" && document.pointerLockElement !== arena) syncMouseButtons(0);
  };
  window.addEventListener("pointermove", e => {
    if (e.pointerType === "mouse") {
      // Chorded button release delivers pointermove with e.button indicating the released button.
      if (e.button === 1 && !(e.buttons & 4)) releaseButton("mouse:1", false);
      syncMouseButtons(e.buttons);
      return;
    }
    if (drag?.id !== e.pointerId) return;
    camera.manualUntil = performance.now() + 800;
    camera.yaw -= (e.clientX - drag.x) * .006;
    camera.pitch = Math.max(.1, Math.min(.91, camera.pitch + (e.clientY - drag.y) * .004));
    drag.x = e.clientX;
    drag.y = e.clientY;
  });

  if (stick) {
    stick.onpointerdown = e => {
      if (thumb != null || !active()) return;
      thumb = e.pointerId;
      try { stick.setPointerCapture(thumb); } catch {}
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
  }

  function release(e) {
    if (e.pointerType === "mouse") {
      if (e.type === "pointercancel") {
        syncMouseButtons(0);
      } else {
        if (e.button === 0) releaseButton("mouse:0");
        else if (e.button === 2) releaseButton("mouse:2");
        else if (e.button === 1) releaseButton("mouse:1");
        syncMouseButtons(e.buttons ?? 0);
      }
    }
    releaseButton("btn:" + e.pointerId, e.type === "pointercancel");
    if (e.pointerId === thumb) {
      sx = sz = 0;
      thumb = null;
      if (stick?.firstElementChild) stick.firstElementChild.style.transform = "";
    }
    if (e.pointerId === drag?.id) drag = null;
  }
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  return (enabled, captureNow = true) => {
    capture = captureNow;
    playing = enabled;
    tab = false;
    clear();
    updateLock();
  };
}
