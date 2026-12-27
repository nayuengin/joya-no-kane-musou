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

export function cue(kind, step = 0) {
  if (!ac || !master || !enabled) return;
  const now = ac.currentTime;
  const low = kind === "hurt" || kind === "ult";
  const drop = kind === "land" || kind === "chip";
  if (drop) {
    if (now - lastDrop < .09) return;
    lastDrop = now;
  }
  const gong = kind === "gong" || kind === "hit" || kind === "ult" || drop;
  const duration = drop ? .32 : gong ? (kind === "hit" ? .46 : 3.1) : low ? .32 : .19;
  const env = ac.createGain();
  env.connect(master);
  env.gain.setValueAtTime(drop ? .14 : gong ? .56 : .18, now);
  env.gain.exponentialRampToValueAtTime(.0001, now + duration);
  const source = ac.createBufferSource();
  source.buffer = gong && bell ? bell : rush;
  if (gong && bell) {
    source.playbackRate.value = kind === "chip" ? 3.4 : kind === "land" ? 1.56 : low ? .61 : kind === "hit" ? 1.05 + step * .095 : .85;
    source.connect(env);
  } else {
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(low ? 310 : 3200, now);
    filter.frequency.exponentialRampToValueAtTime(low ? 62 : 370, now + .17);
    source.connect(filter).connect(env);
  }
  source.start(now);
  source.stop(now + duration);
  if (kind === "hit" || low) {
    const punch = ac.createOscillator(), gain = ac.createGain();
    punch.frequency.setValueAtTime(low ? 113 : 182, now);
    punch.frequency.exponentialRampToValueAtTime(42, now + .13);
    gain.gain.setValueAtTime(.38, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + .18);
    punch.connect(gain).connect(master);
    punch.start(); punch.stop(now + .19);
  }
}
