import { clips } from "./sounds.js";
import { gains, loadSettings, sceneParams } from "./audioSettings.js";

const music = new Audio();
music.preload = "none";
music.src = "/fight.mp3";
music.loop = true;
music.volume = 1;

export let settings = loadSettings();
let ac, masterGain, musicGain, sfxGain, lowpass, duckGain;
let scene = "title", bank, bell, loading, loadingBell;
const last = new Map();
const levels = {
  chip: .08, land: .1, step: .14, jump: .18, warning: .16, strike: .2,
  select: .22, confirm: .29, small: .18, medium: .2, large: .22,
  alarm: .44, perfect: .48, bossIn: .54, bossOut: .52, clear: .52,
};

async function decode(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error(response.statusText);
  return new OfflineAudioContext(1, 1, 48000).decodeAudioData(await response.arrayBuffer());
}

export function preloadAudio() {
  loadingBell ??= decode("/bell.mp3").then(buffer => { bell = buffer; })
    .catch(e => { loadingBell = null; console.warn("Bell", e.name); });
  loading ??= decode("/strikes.mp3").then(buffer => { bank = buffer; })
    .catch(e => { loading = null; console.warn("Sound effects", e.name); });
  music.preload = "auto";
}

function ramp(param, target, seconds, delay = 0) {
  const now = ac.currentTime;
  const current = param.value;
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
  else param.cancelScheduledValues(now);
  param.setValueAtTime(current, now + delay);
  param.linearRampToValueAtTime(target, now + delay + seconds);
}

export function applySettings(next) {
  settings = next;
  if (!masterGain) return;
  const value = gains(next);
  ramp(musicGain.gain, value.music, .03);
  ramp(sfxGain.gain, value.sfx, .03);
  ramp(masterGain.gain, value.master, .03);
}

function playMusic() {
  if (ac.state !== "running") ac.resume().catch(e => console.warn("Audio context", e.name));
  if (music.paused) music.play().catch(e => console.info("Music", e.name));
}

export function setMusicScene(next) {
  if (scene === next) return;
  const params = sceneParams(next, scene);
  scene = next;
  if (!masterGain) return;
  if (!params) {
    music.pause();
    ac.suspend().catch(e => console.warn("Audio suspend", e.name));
    return;
  }
  playMusic();
  ramp(lowpass.frequency, params.hz, params.seconds);
  ramp(duckGain.gain, params.gain, params.seconds);
}

export function unlockAudio() {
  if (document.hidden) return false;
  if (masterGain) {
    if (ac.state !== "running" || music.paused) playMusic();
    return false;
  }
  try {
    preloadAudio();
    ac = new AudioContext();
    const limit = ac.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.knee.value = 6;
    limit.ratio.value = 12;
    limit.attack.value = .002;
    limit.release.value = .12;
    const value = gains(settings), params = sceneParams(scene);
    masterGain = ac.createGain();
    musicGain = ac.createGain();
    sfxGain = ac.createGain();
    duckGain = ac.createGain();
    lowpass = ac.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = params.hz;
    duckGain.gain.value = 0;
    musicGain.gain.value = value.music;
    sfxGain.gain.value = value.sfx;
    masterGain.gain.value = value.master;
    masterGain.connect(limit).connect(ac.destination);
    sfxGain.connect(masterGain);
    ac.createMediaElementSource(music).connect(lowpass).connect(duckGain).connect(musicGain).connect(masterGain);
    playMusic();
    ramp(duckGain.gain, params.gain, params.seconds, scene === "title" ? .8 : 0);
    return true;
  } catch (e) { console.warn("Audio unavailable", e.name); return false; }
}

function sound(buffer, level, step, start, duration) {
  const source = ac.createBufferSource(), gain = ac.createGain();
  source.buffer = buffer;
  source.playbackRate.value = 1 + step * .025;
  gain.gain.value = level;
  source.connect(gain).connect(sfxGain);
  source.start(ac.currentTime, start, duration);
}

export function playBell(gain) {
  if (!masterGain || settings.muted || !settings.sfxOn || document.hidden) return;
  if (!bell) {
    preloadAudio();
    const pendingScene = scene;
    loadingBell.then(() => { if (bell && scene === pendingScene) playBell(gain); });
    return;
  }
  sound(bell, gain, 0, 0, bell.duration);
}

export function cue(kind, step = 0, gainMul = 1) {
  if (!masterGain || settings.muted || !settings.sfxOn || document.hidden) return;
  if (!bank) {
    preloadAudio();
    const time = performance.now();
    loading.then(() => {
      if (bank && performance.now() - time < 300) cue(kind, step, gainMul);
    });
    return;
  }
  const now = ac.currentTime;
  const hit = kind === "small" || kind === "medium" || kind === "large";
  const group = hit ? "bell" : kind;
  if (kind !== "chip" && now - (last.get(group) ?? -1) < (hit || levels[kind] < .21 ? .115 : .045)) return;
  last.set(group, now);
  const [start, length] = clips[kind];
  sound(bank, (levels[kind] ?? .36) * .88 * gainMul, step, start / 1000, length / 1000);
}
