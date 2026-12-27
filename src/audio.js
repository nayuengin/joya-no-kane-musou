import { clips } from "./sounds.js";

const music = new Audio();
music.preload = "none";
music.src = "/fight.mp3";
music.loop = true;
music.volume = .27;

let ac, master, bank, loading, enabled = true;
const last = new Map();
const levels = {
  chip: .08, land: .1, step: .14, jump: .18, warning: .16, strike: .2,
  select: .22, confirm: .29, small: .18, medium: .2, large: .22,
  alarm: .44, perfect: .48, bossIn: .54, bossOut: .52, clear: .52,
};

export function preloadAudio() {
  // Decode off the start button's path. Only user gestures open the output device.
  loading ??= fetch("/strikes.mp3").then(r => r.arrayBuffer())
    .then(data => new OfflineAudioContext(1, 1, 48000).decodeAudioData(data))
    .then(buffer => { bank = buffer; })
    .catch(e => { loading = null; console.warn("Sound effects", e.name); });
  music.preload = "auto";
}

export function enable(value) {
  enabled = value;
  if (master) master.gain.value = value ? .86 : 0;
  music.muted = !value;
}

export function unlockAudio() {
  try {
    if (!ac) {
      ac = new AudioContext();
      const limit = ac.createDynamicsCompressor();
      limit.threshold.value = -9;
      limit.knee.value = 6;
      limit.ratio.value = 12;
      limit.attack.value = .002;
      limit.release.value = .12;
      master = ac.createGain();
      master.connect(limit).connect(ac.destination);
      ac.createMediaElementSource(music).connect(master);
      enable(enabled);
    }
    if (ac.state !== "running") ac.resume().catch(e => console.warn("Audio context", e.name));
  } catch (e) { console.warn("Audio unavailable", e.name); }
}

export function play(active) {
  if (!active) { music.pause(); return; }
  unlockAudio();
  music.play().catch(e => console.warn("Music", e.name));
}

export function cue(kind, step = 0) {
  if (!master || !enabled) return;
  if (!bank) {
    preloadAudio();
    const time = performance.now();
    loading.then(() => {
      if (bank && performance.now() - time < 300) cue(kind, step);
    });
    return;
  }
  const now = ac.currentTime;
  const bell = kind === "small" || kind === "medium" || kind === "large";
  const group = bell ? "bell" : kind;
  if (now - (last.get(group) ?? -1) < (bell || levels[kind] < .21 ? .115 : .045)) return;
  last.set(group, now);

  const [start, length] = clips[kind];
  const source = ac.createBufferSource(), gain = ac.createGain();
  source.buffer = bank;
  source.playbackRate.value = 1 + step * .025;
  gain.gain.value = (levels[kind] ?? .36) * .88;
  source.connect(gain).connect(master);
  source.start(now, start / 1000, length / 1000);
}
