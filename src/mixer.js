import { applySettings, cue, playBell, settings, unlockAudio } from "./audio.js";
import { adjust, saveSettings } from "./audioSettings.js";

const audio = document.querySelector("#audio");
const prompt = document.querySelector("#soundPrompt");
const panels = document.querySelectorAll("[data-mix]");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const level = channel => settings[channel + "On"] ? settings[channel] : 0;

function sync() {
  if (settings.muted) prompt.hidden = true;
  audio.setAttribute("aria-pressed", String(!settings.muted));
  audio.setAttribute("aria-label", settings.muted ? "音を出す" : "音を消す");
  audio.querySelector("use").setAttribute("href", settings.muted ? "#silent" : "#sound");
  for (const panel of panels) {
    panel.querySelector(".mute input").checked = settings.muted;
    for (const row of panel.querySelectorAll("[data-channel]")) {
      const n = level(row.dataset.channel);
      const button = row.querySelector("button"), input = row.querySelector("input");
      button.setAttribute("aria-checked", String(n > 0));
      button.textContent = n ? "入" : "切";
      input.value = n;
      input.setAttribute("aria-valuetext", n + "パーセント");
      row.querySelector("output").value = n;
      row.style.setProperty("--level", n + "%");
    }
  }
}

function toggle(channel) {
  applySettings(adjust(settings, channel));
  if (channel !== "muted" && level(channel)) cue("select");
  saveSettings(null, settings);
  sync();
}

for (const panel of panels) {
  panel.append(document.querySelector("#mixControls").content.cloneNode(true));
  panel.querySelector(".mute input").onchange = () => toggle("muted");
  for (const row of panel.querySelectorAll("[data-channel]")) {
    const channel = row.dataset.channel;
    const input = row.querySelector("input"), thumb = row.querySelector("svg");
    row.querySelector("button").onclick = () => toggle(channel);
    let drag;
    input.onpointerdown = e => {
      if (!e.isPrimary) return;
      input.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, t: e.timeStamp, tilt: 0 };
      thumb.getAnimations().forEach(a => a.cancel());
      row.classList.add("held");
    };
    input.onpointermove = e => {
      if (!drag || !e.isPrimary || reduced.matches) return;
      const velocity = (e.clientX - drag.x) / Math.max(1, e.timeStamp - drag.t);
      drag.tilt = Math.max(-14, Math.min(14, velocity * 10));
      drag.x = e.clientX;
      drag.t = e.timeStamp;
      thumb.style.setProperty("--tilt", drag.tilt + "deg");
    };
    input.oninput = () => {
      const old = level(channel), n = input.valueAsNumber;
      applySettings(adjust(settings, channel, n));
      sync();
      if (channel === "sfx") {
        const dir = Math.sign(n - old);
        for (let i = old; i !== n && dir * (n - i) > 0;) {
          i = dir > 0 ? (Math.floor(i / 10) + 1) * 10 : (Math.ceil(i / 10) - 1) * 10;
          if (dir * (n - i) >= 0) cue("chip", Math.round(i * .12 - 6));
        }
      }
    };
    input.onchange = () => {
      if (!drag) saveSettings(null, settings);
    };
    input.onlostpointercapture = e => {
      if (!drag || !e.isPrimary) return;
      row.classList.remove("held");
      thumb.style.removeProperty("--tilt");
      if (!reduced.matches) {
        thumb.animate([drag.tilt, -.55 * drag.tilt, .24 * drag.tilt, 0].map((deg, i) => ({
          transform: "scale(" + (i ? 1 : 1.12) + ") rotate(" + deg + "deg)",
        })), { duration: 480, easing: "ease-out" });
      }
      if (channel === "sfx") cue("medium");
      drag = null;
      saveSettings(null, settings);
    };
  }
}
audio.onclick = () => toggle("muted");
sync();

prompt.hidden = settings.muted || !(settings.musicOn || settings.sfxOn);
function firstGesture(e) {
  if (e.type === "pointerdown" && e.pointerType !== "mouse") return;
  if (e.key === "Escape" || navigator.userActivation?.isActive === false) return;
  if (!unlockAudio()) return;
  for (const type of gestures) document.removeEventListener(type, firstGesture, true);
  if (prompt.hidden || e.target.closest?.("#audio")) return;
  const launching = e.target.closest?.("#play") || (e.key === "Enter" && e.target.closest?.(".heroCard"));
  if (!launching) playBell(.34);
  prompt.querySelector("span").textContent = "音 入";
  prompt.classList.add("unlocked");
  setTimeout(() => { prompt.hidden = true; }, 1400);
}
const gestures = ["pointerdown", "pointerup", "keydown", "click"];
for (const type of gestures) document.addEventListener(type, firstGesture, true);

document.addEventListener("click", e => {
  const button = e.target.closest?.("button");
  if (button && !button.closest("[data-act],.heroCard,[data-mix],.close,[data-close],#audio,#soundPrompt")) cue("confirm");
}, true);
