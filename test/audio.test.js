import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { loadSettings, saveSettings, adjust, gains, sceneParams } from "../src/audioSettings.js";
import { clips } from "../src/sounds.js";

test("all 49 SFX clips have non-overlapping ranges and bell.mp3/strikes.mp3 exist", () => {
  assert.ok(existsSync("public/bell.mp3") && statSync("public/bell.mp3").size > 100000);
  assert.ok(existsSync("public/strikes.mp3") && statSync("public/strikes.mp3").size > 300000);
  for (const required of ["knockdown", "wakeup", "clear", "fail", "bossIn", "bossOut", "small", "medium", "large", "hurt", "armor"]) {
    assert.ok(Array.isArray(clips[required]) && clips[required].length === 2, `missing clip ${required}`);
  }
  const entries = Object.entries(clips).map(([key, [start, dur]]) => {
    assert.ok(Number.isInteger(start) && start >= 0, `${key} start`);
    assert.ok(Number.isInteger(dur) && dur >= 150 && dur <= 6000, `${key} dur ${dur}`);
    return { key, start, end: start + dur };
  }).sort((a, b) => a.start - b.start);
  assert.equal(entries.length, 49);
  for (let i = 1; i < entries.length; i++) {
    assert.ok(entries[i].start >= entries[i - 1].end + 40,
      `overlap/tight gap between ${entries[i - 1].key} and ${entries[i].key}`);
  }
});

const defaults = { v: 1, music: 70, sfx: 80, musicOn: true, sfxOn: true, muted: false };
const read = raw => loadSettings({ getItem: () => raw });

test("joya.audio v1 round trips without leaking unrelated properties", () => {
  let saved;
  const storage = {
    setItem(key, value) { assert.equal(key, "joya.audio"); saved = value; },
    getItem(key) { assert.equal(key, "joya.audio"); return saved; },
  };
  assert.deepEqual(loadSettings(storage), defaults);
  const value = { ...defaults, music: 45, sfx: 100, muted: true, sfxOn: false };
  saveSettings(storage, value);
  assert.deepEqual(JSON.parse(saved), value);
  assert.deepEqual(loadSettings(storage), value);
  assert.deepEqual(read(JSON.stringify({ ...value, extra: 1 })), value);
});

test("missing, corrupt, out of range or wrong version uses defaults", () => {
  for (const raw of [null, "", "{", "false", "null", "[]", "{}", "1e999"]) assert.deepEqual(read(raw), defaults);
  for (const patch of [{ v: 2 }, { music: "70" }, { sfx: null }, { music: -1 }, { sfx: 101 },
    { musicOn: 1 }, { sfxOn: "false" }, { muted: undefined }]) {
    assert.deepEqual(read(JSON.stringify({ ...defaults, music: 25, ...patch })), defaults);
  }
});

test("storage failures leave settings usable in memory", () => {
  const denied = { getItem() { throw Error("denied"); }, setItem() { throw Error("quota"); } };
  const next = adjust(loadSettings(denied), "music", 35);
  assert.doesNotThrow(() => saveSettings(denied, next));
  assert.equal(next.music, 35);
});

test("quadratic channel gains and independent master mute", () => {
  assert.deepEqual(gains(defaults), { music: .27, sfx: 1, master: .86 });
  assert.deepEqual(gains({ ...defaults, music: 35, sfx: 40, muted: true }), { music: .0675, sfx: .25, master: 0 });
  assert.deepEqual(gains({ ...defaults, musicOn: false, sfxOn: false }), { music: 0, sfx: 0, master: .86 });
  assert.deepEqual(gains({ ...defaults, music: 100, sfx: 100 }), { music: .27 * (100 / 70) ** 2, sfx: 1.5625, master: .86 });
});

for (const channel of ["music", "sfx"]) {
  test(channel + " remembers the last nonzero value across zero, reload, mute and toggle", () => {
    const value = Object.freeze(adjust(defaults, channel, 55));
    const off = adjust(value, channel, 0);
    assert.equal(off[channel + "On"], false);
    assert.equal(gains(off)[channel], 0);
    assert.deepEqual(adjust(read(JSON.stringify(off)), channel), value);
    assert.deepEqual(adjust(adjust(value, channel), channel), value);
    const muted = adjust(value, "muted");
    assert.deepEqual(muted, { ...value, muted: true });
    assert.deepEqual(adjust(muted, "muted"), value);
    assert.deepEqual(adjust(muted, channel, 10), { ...value, [channel]: 10 });
    assert.deepEqual(adjust(adjust(off, "muted"), channel), value);
  });
  test(channel + " zero in storage is off and turns on at 20", () => {
    const zero = read(JSON.stringify({ ...defaults, [channel]: 0 }));
    assert.equal(zero[channel + "On"], false);
    assert.deepEqual(adjust(zero, channel), { ...defaults, [channel]: 20 });
  });
}

test("scene filter frequency, ducking, delay, release and immediate background stop", () => {
  assert.deepEqual(sceneParams("title"), { hz: 620, gain: .52, seconds: 2.4 });
  assert.deepEqual(sceneParams("battle"), { hz: 18000, gain: 1, seconds: 1.4 });
  assert.deepEqual(sceneParams("pause"), { hz: 420, gain: .35, seconds: .18 });
  assert.deepEqual(sceneParams("ult"), { hz: 1400, gain: .6, seconds: .12 });
  assert.deepEqual(sceneParams("battle", "ult"), { hz: 18000, gain: 1, seconds: .3 });
  assert.deepEqual(sceneParams("clear"), { hz: 900, gain: .3, seconds: .4 });
  assert.deepEqual(sceneParams("defeat"), { hz: 240, gain: .22, seconds: .45 });
  assert.equal(sceneParams("hidden"), null);
});
