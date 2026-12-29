import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { HERO_IDS } from "../src/heroes.js";
import { VOICE_KINDS, voiceClips, voiceClipKey, voicePolicy, shouldSpeak, pickVoiceKind } from "../src/voices.js";

test("all 4 heroes have valid non-overlapping 60-clip voice ranges and public/voices.mp3 exists", () => {
  assert.ok(existsSync("public/voices.mp3"), "public/voices.mp3 must exist");
  assert.ok(statSync("public/voices.mp3").size > 100000, "public/voices.mp3 must be non-empty");
  assert.equal(VOICE_KINDS.length, 15, "must include attack variations, down, and defeat lines");
  const entries = [];
  for (const hero of HERO_IDS) {
    for (const kind of VOICE_KINDS) {
      const key = voiceClipKey(hero, kind);
      const span = voiceClips[key];
      assert.ok(Array.isArray(span) && span.length === 2, `missing clip ${key}`);
      const [start, dur] = span;
      assert.ok(Number.isInteger(start) && start >= 0, `${key} start ${start}`);
      assert.ok(Number.isInteger(dur) && dur >= 200 && dur <= 5000, `${key} dur ${dur}`);
      entries.push({ key, start, end: start + dur });
    }
  }
  assert.equal(entries.length, 60);
  entries.sort((a, b) => a.start - b.start);
  for (let i = 1; i < entries.length; i++) {
    assert.ok(entries[i].start >= entries[i - 1].end + 50,
      `insufficient gap between ${entries[i - 1].key} (${entries[i - 1].end}) and ${entries[i].key} (${entries[i].start})`);
  }
});

test("voice variation rotation avoids back-to-back repeats and anti-spam throttle protects rapid combat", () => {
  const light = voicePolicy("light");
  const heavy = voicePolicy("heavy");
  const finisher = voicePolicy("finisher");
  const down = voicePolicy("down");
  const ult = voicePolicy("ult");
  const defeat = voicePolicy("defeat");
  const win = voicePolicy("win");
  assert.ok(light.priority < heavy.priority);
  assert.ok(heavy.priority < finisher.priority);
  assert.ok(finisher.priority < down.priority);
  assert.ok(down.priority < ult.priority);
  assert.ok(ult.priority < win.priority);
  assert.equal(defeat.priority, win.priority);

  // Variation rotation for light (3 variants) and heavy (2 variants) never repeats consecutive clips
  let prev = null;
  const seenLight = new Set();
  for (let i = 0; i < 6; i++) {
    const next = pickVoiceKind("light", prev);
    assert.notEqual(next, prev, `light variant repeated: ${next}`);
    seenLight.add(next);
    prev = next;
  }
  assert.equal(seenLight.size, 3, "light must cycle across all 3 attack shout variants");

  let prevH = null;
  const seenHeavy = new Set();
  for (let i = 0; i < 4; i++) {
    const next = pickVoiceKind("heavy", prevH);
    assert.notEqual(next, prevH, `heavy variant repeated: ${next}`);
    seenHeavy.add(next);
    prevH = next;
  }
  assert.equal(seenHeavy.size, 2, "heavy must cycle across both heavy shout variants");

  // Priority & global kiai anti-spam checks
  const activeUlt = { priority: ult.priority, endTime: 10.5 };
  assert.equal(shouldSpeak("light", 9.0, activeUlt, -10, -10), false);
  assert.equal(shouldSpeak("win", 9.0, activeUlt, -10, -10), true);
  assert.equal(shouldSpeak("defeat", 9.0, activeUlt, -10, -10), true);
  assert.equal(shouldSpeak("down", 9.0, { priority: finisher.priority, endTime: 10.0 }, -10, 8.9), true);
  assert.equal(shouldSpeak("light", 5.2, null, 4.9, 4.9), false);
  assert.equal(shouldSpeak("light", 5.5, null, -10, 5.2), false, "global kiai cooldown must prevent rapid cross-shout spam");
  assert.equal(shouldSpeak("finisher", 5.10, null, -10, 5.0), false, "finisher must respect short globalCooldown to avoid cutting off light start");
  assert.equal(shouldSpeak("finisher", 5.30, { priority: light.priority, endTime: 5.6 }, -10, 5.0), true, "finisher may speak cleanly after 250ms globalCooldown");
  assert.equal(shouldSpeak("finisher", 5.10, null, -10, 5.0), false, "heavy -> finisher within 100ms is throttled");
  assert.equal(shouldSpeak("light", 6.2, null, 4.9, 5.2), true);
});

test("audio voice playback keeps latest pending select, respects suspended context, and backs off on decode failure", async () => {
  // Minimal WebAudio / DOM mocks in isolated dynamic import (unique query avoids module cache pollution)
  const started = [], fetchCalls = [];
  let failVoices = false, deferDecode = null, ctxState = "running", ctxTime = 1.0;
  const makeParam = (v = 0) => ({
    value: v,
    cancelAndHoldAtTime() {},
    cancelScheduledValues() {},
    setValueAtTime(val) { this.value = val; },
    linearRampToValueAtTime(val) { this.value = val; },
  });
  const makeNode = () => ({ connect(dest) { return dest; } });
  const saved = {
    Audio: globalThis.Audio,
    AudioContext: globalThis.AudioContext,
    OfflineAudioContext: globalThis.OfflineAudioContext,
    document: globalThis.document,
    fetch: globalThis.fetch,
    localStorage: globalThis.localStorage,
  };
  try {
    globalThis.localStorage = { getItem: () => null, setItem() {} };
    globalThis.document = { hidden: false };
    globalThis.Audio = class {
      constructor() { this.paused = true; this.loop = false; this.volume = 1; this.preload = "none"; }
      play() { this.paused = false; return Promise.resolve(); }
      pause() { this.paused = true; }
    };
    globalThis.AudioContext = class {
      get state() { return ctxState; }
      get currentTime() { return ctxTime; }
      get destination() { return {}; }
      resume() { ctxState = "running"; return Promise.resolve(); }
      suspend() { ctxState = "suspended"; return Promise.resolve(); }
      createGain() { return { ...makeNode(), gain: makeParam(1) }; }
      createBiquadFilter() { return { ...makeNode(), type: "lowpass", frequency: makeParam(20000) }; }
      createDynamicsCompressor() { return { ...makeNode(), threshold: makeParam(), knee: makeParam(), ratio: makeParam(), attack: makeParam(), release: makeParam() }; }
      createMediaElementSource() { return makeNode(); }
      createBufferSource() {
        const src = {
          ...makeNode(), buffer: null, playbackRate: makeParam(1), onended: null, stopped: false, stopAt: null,
          start(when, offset, duration) { started.push({ offset: Math.round(offset * 1000), duration: Math.round(duration * 1000), src }); },
          stop(when) { src.stopped = true; src.stopAt = when; },
        };
        return src;
      }
    };
    globalThis.OfflineAudioContext = class {
      decodeAudioData() {
        if (deferDecode) return deferDecode;
        return Promise.resolve({ duration: 62.15 });
      }
    };
    globalThis.fetch = async (url) => {
      fetchCalls.push(url);
      if (url === "/voices.mp3" && failVoices) return { ok: false, statusText: "Not Found" };
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    };

    // 1. Pending select overwrite + stopVoice cancellation (M-01)
    let resolveDecode;
    deferDecode = new Promise(res => { resolveDecode = res; });
    const mod1 = await import("../src/audio.js?voice-test-1");
    mod1.unlockAudio();
    mod1.speak("kitsune", "select");
    mod1.speak("oni", "select");
    mod1.speak("miko", "select");
    resolveDecode({ duration: 62.15 });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(started.length, 1, "only latest pending select should play");
    assert.equal(started[0].offset, voiceClips[voiceClipKey("miko", "select")][0], "must play miko select, not kitsune select");

    // 2. Suspended AudioContext blocks speak() and hidden scene stops voice immediately (M-02)
    started.length = 0;
    ctxTime = 5.0;
    mod1.speak("oni", "ult");
    assert.equal(started.length, 1);
    const activeSrc = started[0].src;
    mod1.setMusicScene("hidden");
    assert.equal(ctxState, "suspended");
    assert.equal(activeSrc.stopped, true);
    assert.equal(activeSrc.stopAt, undefined, "hidden suspend must stop voice immediately without scheduling into suspended clock");
    mod1.setMusicScene("battle");
    ctxState = "suspended"; // simulate browser refusing resume
    started.length = 0;
    mod1.speak("kitsune", "ult");
    assert.equal(started.length, 0, "speak() must not schedule audio while AudioContext is suspended");

    // 3. Offline/404 decode failure backs off instead of retrying on every speak(), and explicit unlockAudio() resets backoff (M-03)
    fetchCalls.length = 0;
    failVoices = true;
    deferDecode = null;
    ctxState = "running";
    const mod2 = await import("../src/audio.js?voice-test-2");
    mod2.unlockAudio();
    await new Promise(r => setTimeout(r, 20));
    const voiceFetchesBefore = fetchCalls.filter(u => u === "/voices.mp3").length;
    assert.equal(voiceFetchesBefore, 1);
    mod2.speak("kitsune", "light");
    mod2.speak("kitsune", "heavy");
    mod2.speak("kitsune", "ult");
    await new Promise(r => setTimeout(r, 20));
    const voiceFetchesAfter = fetchCalls.filter(u => u === "/voices.mp3").length;
    assert.equal(voiceFetchesAfter, 1, "failed /voices.mp3 load must back off rather than refetching on every speak()");
    // Explicit re-unlock after recovery must clear backoff and retry immediately.
    failVoices = false;
    mod2.unlockAudio();
    await new Promise(r => setTimeout(r, 20));
    assert.equal(fetchCalls.filter(u => u === "/voices.mp3").length, 2, "explicit unlockAudio() must clear backoff and retry /voices.mp3");

    // 4. Expired pending high-priority voice must not block a fresh lower-priority voice (M-01)
    started.length = 0;
    let resolveDecode3;
    deferDecode = new Promise(res => { resolveDecode3 = res; });
    const mod3 = await import("../src/audio.js?voice-test-3");
    mod3.unlockAudio();
    ctxTime = 2.0;
    mod3.speak("oni", "ult");
    await new Promise(r => setTimeout(r, 380)); // exceed 350ms combat TTL
    mod3.speak("kitsune", "light");
    resolveDecode3({ duration: 62.15 });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(started.length, 1, "fresh light voice must play after expired ult pending is discarded");
    assert.equal(started[0].offset, voiceClips[voiceClipKey("kitsune", "light")][0]);

    // 5. Fast hero switching plays each new hero's select voice without cross-hero cooldown blocking (Codex LOW-01)
    started.length = 0;
    ctxTime = 10.0;
    mod3.speak("kitsune", "select");
    ctxTime = 10.1;
    mod3.speak("oni", "select");
    ctxTime = 10.18;
    mod3.speak("tengu", "select");
    assert.equal(started.length, 3, "switching between distinct heroes within 250ms must play each hero's select line");
    assert.equal(started[2].offset, voiceClips[voiceClipKey("tengu", "select")][0]);

    // 6. Long finale SFX (`clear` / `fail`) are cleanly stopped by stopFinaleSfx() on skip/retry (Codex MEDIUM-04)
    started.length = 0;
    ctxTime = 15.0;
    mod3.cue("clear");
    assert.equal(started.length, 1, "clear cue must start");
    const clearSrc = started[0].src;
    mod3.stopFinaleSfx();
    assert.equal(clearSrc.stopped, true, "stopFinaleSfx() must fade & stop active clear SFX");
    assert.ok(clearSrc.stopAt > ctxTime, "non-immediate stop must schedule short fade-out");

    // 7. Muting SFX / master suppresses subsequent speak() and cue() cleanly
    started.length = 0;
    mod3.applySettings({ ...mod3.settings, sfxOn: false });
    ctxTime = 17.0;
    mod3.speak("kitsune", "ult");
    mod3.cue("fail");
    assert.equal(started.length, 0, "sfxOn=false must block both voice and SFX");
    mod3.applySettings({ ...mod3.settings, sfxOn: true, muted: true });
    ctxTime = 18.0;
    mod3.speak("kitsune", "ult");
    assert.equal(started.length, 0, "muted=true must block voice");
  } finally {
    Object.assign(globalThis, saved);
  }
});
