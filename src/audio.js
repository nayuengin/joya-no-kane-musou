const music = new Audio("/fight.mp3");
music.loop = true;
music.volume = .27;
music.preload = "none";
let ac, master, bell, rush, lastDrop = -1;
let enabled = true;
let bellPromise = null;

function fetchBell() {
  bellPromise ??= fetch("/bell.mp3").then(r => r.arrayBuffer()).catch(() => null);
  return bellPromise;
}

export function preloadAudio() {
  fetchBell();
  music.preload = "auto";
}

export function enable(value) {
  enabled = value;
  if (master) master.gain.value = value ? .75 : 0;
  music.muted = !value;
}

export function unlockAudio() {
  try {
    if (!ac) {
      ac = new AudioContext();
      master = ac.createGain();
      master.connect(ac.destination);
      enable(enabled);
      rush = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate);
      const noise = rush.getChannelData(0);
      for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
      fetchBell().then(data => data && ac.decodeAudioData(data)).then(buffer => {
        bell = buffer;
        if (buffer && !music.paused) cue("gong");
      }).catch(e => console.warn("Bell audio", e.name));
    }
    ac.resume().catch(e => console.warn("Audio context", e.name));
  } catch (e) { console.warn("Audio unavailable", e.name); }
}

export function play(active) {
  if (!active) { music.pause(); return; }
  try {
    unlockAudio();
    music.play().catch(e => console.warn("Music", e.name));
  } catch (e) { console.warn("Audio unavailable", e.name); }
}

function playTone(freq0, freq1, dur, vol, type = "sine", delay = 0) {
  const now = ac.currentTime + delay;
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq0, now);
  if (freq1 !== freq0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq1), now + dur);
  g.gain.setValueAtTime(vol, now);
  g.gain.exponentialRampToValueAtTime(.0001, now + dur);
  osc.connect(g).connect(master);
  osc.start(now);
  osc.stop(now + dur + .02);
}

// Per-hero timbre profiles: sword steel, heavy iron club, wind twin-daggers, sacred staff bells.
const heroAudio = {
  kitsune: { swingHi: 3200, swingLo: 370, swingDur: .18, hitRate: 1.05, punchHi: 182, punchLo: 42 },
  oni:     { swingHi: 1250, swingLo: 140, swingDur: .25, hitRate: .76,  punchHi: 118, punchLo: 28 },
  tengu:   { swingHi: 5200, swingLo: 920, swingDur: .13, hitRate: 1.28, punchHi: 255, punchLo: 76 },
  miko:    { swingHi: 2700, swingLo: 640, swingDur: .18, hitRate: 1.16, punchHi: 210, punchLo: 64 },
};

export function cue(kind, step = 0, heroId = "kitsune") {
  if (!ac || !master || !enabled) return;
  const now = ac.currentTime;
  const profile = heroAudio[heroId] ?? heroAudio.kitsune;

  if (kind === "armor") {
    // Metallic dull thud when Oni's super-armor shrugs off a bell strike.
    playTone(140, 52, .14, .34, "triangle");
    playTone(540, 290, .1, .16, "square");
    return;
  }
  if (kind === "art") {
    // Crisp resonant harmonic chord when a combo ascends into an ultimate art.
    const base = heroId === "oni" ? 392 : heroId === "tengu" ? 659 : heroId === "miko" ? 587 : 523;
    playTone(base, base * 1.01, .28, .22, "triangle");
    playTone(base * 1.5, base * 1.51, .34, .18, "sine", .03);
    return;
  }

  const low = kind === "hurt" || kind === "ult";
  const drop = kind === "land" || kind === "chip";
  if (drop) {
    if (now - lastDrop < .09) return;
    lastDrop = now;
  }
  const heavy = kind === "heavy" || kind === "wide";
  const gong = kind === "gong" || kind === "hit" || kind === "ult" || drop || heavy;
  const duration = drop ? .32 : gong ? (kind === "hit" || heavy ? .48 : 3.1) : low ? .32 : profile.swingDur;
  const env = ac.createGain();
  env.connect(master);
  env.gain.setValueAtTime(drop ? .14 : gong ? (heavy ? .64 : .56) : .20, now);
  env.gain.exponentialRampToValueAtTime(.0001, now + duration);

  const source = ac.createBufferSource();
  source.buffer = gong && bell ? bell : rush;
  if (gong && bell) {
    let rate = .85;
    if (kind === "chip") rate = 3.4;
    else if (kind === "land") rate = 1.56;
    else if (low) rate = heroId === "oni" ? .52 : heroId === "tengu" ? .72 : .61;
    else if (kind === "hit" || heavy) rate = profile.hitRate + step * .085 - (heavy ? .12 : 0);
    source.playbackRate.value = Math.max(.35, rate);
    source.connect(env);
  } else {
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = heroId === "tengu" ? 2.1 : heroId === "oni" ? .9 : 1.3;
    filter.frequency.setValueAtTime(low ? 310 : profile.swingHi, now);
    filter.frequency.exponentialRampToValueAtTime(low ? 62 : profile.swingLo, now + Math.max(.08, duration - .02));
    source.connect(filter).connect(env);
  }
  source.start(now);
  source.stop(now + duration);

  if (kind === "hit" || heavy || low) {
    const hi = low ? 113 : heavy ? profile.punchHi * .82 : profile.punchHi;
    const lo = low ? 42 : profile.punchLo;
    playTone(hi, lo, heavy ? .20 : .15, heavy ? .46 : .36, heroId === "oni" ? "triangle" : "sine");
  }

  // Hero-specific signature sound layer so every character sounds unmistakably distinct.
  if (heroId === "miko" && (kind === "swing" || kind === "hit" || heavy || kind === "shot")) {
    // Shakujo golden ring chimes.
    playTone(1760 + step * 160, 1740 + step * 160, .14, .085, "sine");
    playTone(2637 + step * 180, 2600 + step * 180, .11, .06, "sine", .015);
  } else if (heroId === "oni" && (heavy || kind === "wide")) {
    // Sub-bass earth-shaker rumble.
    playTone(86, 26, .26, .42, "triangle");
  } else if (heroId === "tengu" && (kind === "swing" || kind === "hit" || heavy)) {
    // High-pitched twin-blade air slice.
    playTone(1320 + step * 210, 420, .09, .09, "sawtooth");
  }
}
