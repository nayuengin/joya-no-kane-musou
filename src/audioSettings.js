const key = "joya.audio";
const defaults = { v: 1, music: 70, sfx: 80, musicOn: true, sfxOn: true, muted: false };
const valid = n => Number.isFinite(n) && n >= 0 && n <= 100;

export function loadSettings(storage) {
  try {
    const { v, music, sfx, musicOn, sfxOn, muted } = JSON.parse((storage ?? localStorage).getItem(key)) ?? {};
    if (v === 1 && valid(music) && valid(sfx) && [musicOn, sfxOn, muted].every(x => typeof x === "boolean")) {
      return { v, music, sfx, musicOn: musicOn && music > 0, sfxOn: sfxOn && sfx > 0, muted };
    }
  } catch (e) { console.info("Audio preferences unavailable", e.name); }
  return { ...defaults };
}

export function saveSettings(storage, settings) {
  try { (storage ?? localStorage).setItem(key, JSON.stringify(settings)); }
  catch (e) { console.info("Audio preferences kept for this session", e.name); }
}

export function adjust(settings, channel, volume) {
  if (channel === "muted") return { ...settings, muted: !settings.muted };
  const on = channel + "On";
  // Keep the last audible level in the v1 record even when the thumb reaches zero.
  const next = volume ?? (settings[on] ? 0 : settings[channel] || 20);
  return { ...settings, [channel]: next || settings[channel], [on]: next > 0, muted: false };
}

export function gains(s) {
  return {
    music: s.musicOn ? .27 * (s.music / 70) ** 2 : 0,
    sfx: s.sfxOn ? (s.sfx / 80) ** 2 : 0,
    master: s.muted ? 0 : .86,
  };
}

const scenes = {
  title: { hz: 620, gain: .52, seconds: 2.4 },
  battle: { hz: 18000, gain: 1, seconds: 1.4 },
  pause: { hz: 420, gain: .35, seconds: .18 },
  ult: { hz: 1400, gain: .6, seconds: .12 },
  clear: { hz: 900, gain: .3, seconds: .4 },
  defeat: { hz: 240, gain: .22, seconds: .45 },
  hidden: null,
};

export function sceneParams(name, from) {
  return name === "battle" && from === "ult" ? { ...scenes.battle, seconds: .3 } : scenes[name];
}
