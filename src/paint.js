import { CHOP, WIDE } from "./heroes.js";

const tau = Math.PI * 2;
const { sin, cos } = Math;

function paint(size, draw) {
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 2, size / 2);
  draw(ctx);
  return canvas;
}

function wave(ink, light, angle = Math.PI, crest = false) {
  return paint(512, c => {
    const gradient = c.createRadialGradient(0, 0, .5, 0, 0, 1);
    for (const [t, col] of [[0, ink + "00"], [.66, ink + "6b"], [.79, light + "ed"], [.83, "#ffffff"],
      [.88, "#ffffef"], [.905, ink], [.93, ink + "b3"], [1, light + "00"]]) gradient.addColorStop(t, col);
    c.strokeStyle = gradient;
    c.lineWidth = .5;
    c.beginPath(); c.arc(0, 0, .75, Math.PI / 2 - angle, Math.PI / 2 + angle); c.stroke();
    for (let i = 0; i < 36; i++) {
      const a = Math.PI / 2 - angle + 2 * angle * i / 36;
      c.beginPath(); c.arc(0, 0, .735 + .028 * sin(i * 3), a, a + angle / 32);
      c.strokeStyle = i % 2 ? light : "#ffffff"; c.lineWidth = .009; c.stroke();
    }
    if (!crest) return;
    for (let i = 0; i < 6; i++) {
      c.rotate(tau / 6);
      c.beginPath(); c.moveTo(0, .49);
      c.bezierCurveTo(-.28, .87, -.04, .69, 0, .88);
      c.bezierCurveTo(.04, .69, .28, .87, 0, .49);
      c.fillStyle = ink + "33"; c.fill();
      c.lineWidth = .012; c.strokeStyle = "#fff9c3aa"; c.stroke();
      c.beginPath(); c.arc(0, .62, .025, 0, tau); c.fillStyle = light; c.fill();
    }
  });
}

function moon() {
  return paint(512, c => {
    for (let j = 0; j < 4; j++) {
      c.beginPath();
      for (let i = 0; i <= 96; i++) {
        const t = i / 96, a = t * 4.85 + j * .13, r = .96 - j * .047;
        c.lineTo(r * cos(a), r * sin(a));
      }
      for (let i = 96; i >= 0; i--) {
        const t = i / 96, a = t * 4.85 + j * .13, r = .96 - j * .047 - (j ? .009 : .25) * sin(Math.PI * t) ** .72;
        c.lineTo(r * cos(a), r * sin(a));
      }
      const g = c.createLinearGradient(-1, 0, 1, 0);
      g.addColorStop(0, "#fffde3"); g.addColorStop(.28, "#ffe780"); g.addColorStop(.74, "#ff9b2f"); g.addColorStop(1, "#fffed4");
      c.fillStyle = j ? "#ffffffbb" : g; c.fill();
      c.strokeStyle = "#fff5be"; c.lineWidth = .008; c.stroke();
    }
  });
}

// The wind turns by twice this while it shows; it starts early and is drawn narrower, so it never leaves the arc that hits.
export const DRIFT = .195;
function swordWind(name, arc) {
  const half = name === "three" ? 2.84 : Math.acos(arc) - DRIFT, side = name === "two" ? -1 : 1;
  return paint(512, c => {
    // Monochrome-bright base tinted via material.color per hero so all 4 heroes share 3 cached textures.
    for (const [outer, inner, ink] of [[0, .36, "#ffffff3c"], [0, .22, "#ffffff92"],
      [0, .12, "#ffffffd8"], [0, .019, "#888888cc"], [.019, .081, "#ffffff"], [.28, .291, "#ffffffce"]]) {
      c.beginPath();
      for (const edge of [outer, inner]) {
        for (let j = 0; j <= 96; j++) {
          const u = edge === outer ? j / 96 : 1 - j / 96;
          const a = side * (2 * u - 1) * half;
          const r = .998 - edge * Math.sin(Math.PI * u) ** .7 * (.54 + .92 * u);
          c.lineTo(r * sin(a), r * cos(a));
        }
      }
      c.fillStyle = ink;
      c.fill();
    }
  });
}

function cracks() {
  return paint(512, c => {
    c.lineJoin = "round";
    for (let j = 0; j < 13; j++) {
      c.rotate(tau / 13);
      c.beginPath(); c.moveTo(0, .08);
      for (let i = 1; i <= 7; i++) c.lineTo(.08 * sin(i * 3.8 + j), i * (.1 + .03 * sin(j * 4)));
      for (const [ink, w] of [["#181828", .035], ["#d8f6ff", .015], ["white", .006]]) {
        c.strokeStyle = ink; c.lineWidth = w; c.stroke();
      }
    }
  });
}

function sakuraWard() {
  return paint(384, c => {
    const grad = c.createRadialGradient(0, 0, .15, 0, 0, .98);
    grad.addColorStop(0, "#ff7eb800");
    grad.addColorStop(.55, "#ff7eb836");
    grad.addColorStop(.86, "#ffc7e2aa");
    grad.addColorStop(.93, "#fff6fbff");
    grad.addColorStop(1, "#ff7eb800");
    c.fillStyle = grad;
    c.beginPath(); c.arc(0, 0, .98, 0, tau); c.fill();
    c.strokeStyle = "#fff4d0dd";
    c.lineWidth = .022;
    c.beginPath(); c.arc(0, 0, .86, 0, tau); c.stroke();
    c.lineWidth = .012;
    c.beginPath(); c.arc(0, 0, .62, 0, tau); c.stroke();
    // 5-petal blossom sigil inside the ward.
    for (let i = 0; i < 5; i++) {
      c.rotate(tau / 5);
      c.beginPath();
      c.moveTo(0, .2);
      c.bezierCurveTo(-.34, .48, -.22, .85, 0, .74);
      c.bezierCurveTo(.22, .85, .34, .48, 0, .2);
      c.fillStyle = "#ff85bf44"; c.fill();
      c.strokeStyle = "#fff5e0cc"; c.lineWidth = .014; c.stroke();
    }
  });
}

function whirlwind() {
  return paint(384, c => {
    for (let arm = 0; arm < 5; arm++) {
      c.save();
      c.rotate(arm * tau / 5);
      c.beginPath();
      for (let i = 0; i <= 48; i++) {
        const t = i / 48, a = t * 2.9, r = .16 + t * .78;
        if (!i) c.moveTo(r * cos(a), r * sin(a));
        else c.lineTo(r * cos(a), r * sin(a));
      }
      c.strokeStyle = arm % 2 ? "#42f7cbcc" : "#d8ffffdd";
      c.lineWidth = .045;
      c.lineCap = "round";
      c.stroke();
      c.restore();
    }
  });
}

export function paintEffects() {
  const m = {};
  m.three = cracks();
  m.cleave = paint(384, c => {
    c.beginPath();
    c.moveTo(-.75, -.92);
    c.bezierCurveTo(.45, -.67, .83, .12, .55, .97);
    c.bezierCurveTo(.7, .05, .09, -.57, -.75, -.92);
    c.fillStyle = "#ffffff"; c.shadowBlur = 18; c.shadowColor = "#ffffff"; c.fill();
    c.strokeStyle = "#fff"; c.lineWidth = .016; c.stroke();
  });
  m.skill = moon();
  m.ward = sakuraWard();
  m.whirl = whirlwind();
  m.quake = wave("#8a1e09", "#ffba3a", Math.PI, true);
  m.bloom = wave("#02634d", "#41ffad", Math.PI, true);
  m.fan = wave("#982216", "#ff902f", Math.acos(.67));
  m.crest = wave("#df5417", "#ffdf65", Math.acos(.67));
  m.donut = wave("#8a1539", "#ffd08a");
  m.circle = wave("#9d3a25", "#ffd496");
  m.windone = swordWind("one", WIDE);
  m.windtwo = swordWind("two", WIDE);
  m.windchop = swordWind("chop", CHOP);
  m.windthree = swordWind("three", -1);
  m.mark = paint(192, c => {
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = tau * i / 16, r = i % 2 ? .105 : i % 4 ? .43 : .95;
      c.lineTo(cos(a) * r, sin(a) * r);
    }
    c.closePath(); c.strokeStyle = "#37204dbc"; c.lineWidth = .052; c.stroke();
    c.fillStyle = "white"; c.fill();
  });
  m.petal = paint(64, c => {
    c.beginPath(); c.moveTo(0, .89); c.bezierCurveTo(-.64, .12, -.78, -.93, -.14, -.89);
    c.lineTo(0, -.63); c.lineTo(.14, -.89); c.bezierCurveTo(.78, -.93, .64, .12, 0, .89);
    c.fillStyle = "white"; c.fill();
  });
  m.charm = paint(128, c => {
    c.fillStyle = "#fff3cd"; c.fillRect(-.48, -.92, .96, 1.84);
    c.strokeStyle = "#bd311c"; c.lineWidth = .065; c.strokeRect(-.4, -.82, .8, 1.64);
    c.fillStyle = "#bd311c"; c.font = "bold .7px serif"; c.textAlign = "center"; c.fillText("祓", 0, .26);
  });
  return m;
}
