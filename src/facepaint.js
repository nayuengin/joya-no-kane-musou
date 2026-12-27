import { TAU } from "./sculpt.js";

// Features are drawn once and mirrored. Units follow the face decal: 620 px per head height,
// x = 0 on the nose line, y = 0 at the chin, up is negative.
export function mirrored(c, draw) {
  for (const i of [-1, 1]) {
    c.save();
    c.translate(256, 500);
    c.scale(i, 1);
    draw(i);
    c.restore();
  }
}

export function path(c, points, close = true) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let k = 2; k < points.length; k += 6) c.bezierCurveTo(...points.slice(k, k + 6));
  if (close) c.closePath();
}
export function fill(c, color, points) { c.fillStyle = color; path(c, points); c.fill(); }
export function line(c, color, width, points) {
  c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = "round";
  path(c, points, false); c.stroke();
}

// x, y: centre; w, h: half extents of the opening; tilt lifts the outer corner.
export function eye(c, { x, y, w = 48, h = 34, tilt = 0, iris, ring = "#2a1024", lash = "#1b1424", lashWidth = 11, white = "#fffaf7", sheen = "#cfc6e4", size = 1, glow, lower = .8, brow }) {
  mirrored(c, i => {
    c.save();
    c.translate(x, y);
    c.rotate(-tilt);
    const opening = [-w, h * .22, -w * .72, -h * .78, -w * .1, -h * 1.12, w * .34, -h * .98, w * .72, -h * .86, w * .94, -h * .4, w, -h * .1,
      w * .86, h * .55, w * .42, h * lower * 1.05, 0, h * lower * 1.05, -w * .44, h * lower * 1.05, -w * .82, h * .6, -w, h * .22];
    path(c, opening);
    c.save();
    c.clip();
    c.fillStyle = white; c.fillRect(-w - 4, -h * 1.3, w * 2 + 8, h * 2.6);
    c.fillStyle = sheen; c.fillRect(-w - 4, -h * 1.3, w * 2 + 8, h * .78);
    const rx = 24 * size, ry = 32 * size, cx = -1, cy = -h * .04;
    const g = c.createLinearGradient(0, cy - ry, 0, cy + ry);
    iris.forEach((color, k) => g.addColorStop(k / (iris.length - 1), color));
    c.fillStyle = ring; c.beginPath(); c.ellipse(cx, cy, rx + 3.4, ry + 3.4, 0, 0, TAU); c.fill();
    c.fillStyle = g; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.fill();
    if (glow) { c.fillStyle = glow; c.beginPath(); c.ellipse(cx, cy + ry * .52, rx * .66, ry * .34, 0, 0, TAU); c.fill(); }
    c.fillStyle = ring; c.beginPath(); c.ellipse(cx, cy - ry * .04, rx * .4, ry * .46, 0, 0, TAU); c.fill();
    // Both catchlights come from the same lantern, so they are not mirrored.
    c.fillStyle = "#ffffff";
    c.beginPath(); c.ellipse(cx - i * rx * .38, cy - ry * .42, rx * .32, ry * .27, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(cx + i * rx * .42, cy + ry * .42, rx * .15, ry * .13, 0, 0, TAU); c.fill();
    c.fillStyle = "#1a0f2c55"; c.fillRect(-w - 4, -h * 1.3, w * 2 + 8, h * .5);
    c.restore();
    // Upper lash: a tapering stroke with a flick at the outer corner.
    const t = lashWidth;
    fill(c, lash, [-w - 1, h * .26, -w * .76, -h * .86, -w * .1, -h * 1.16 - t * .5, w * .36, -h * 1.02 - t * .62, w * .76, -h * .9 - t * .5, w * 1.02, -h * .5 - t * .2, w * 1.22, -h * .34 - t * .3,
      w * 1.12, -h * .1, w * 1.04, h * .02, w * .99, h * .08, w * .9, -h * .32, w * .7, -h * .72, w * .32, -h * .84, -w * .1, -h * .96, -w * .66, -h * .62, -w - 1, h * .26]);
    line(c, lash, 2.6, [-w * .5, h * lower * .98, -w * .1, h * lower * 1.16, w * .5, h * lower * 1.12, w * .86, h * .42]);
    line(c, "#8e4a5299", 2.6, [-w * .62, -h * 1.12, -w * .1, -h * 1.52, w * .6, -h * 1.36, w * .98, -h * .92]);
    c.restore();
    if (brow) fill(c, brow.color, brow.points);
  });
}

export function blush(c, x, y, r, color) {
  mirrored(c, () => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color + "66"); g.addColorStop(1, color + "00");
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  });
}

export function sakura(c, x, y, r, turn, color, heart = "#e0607f") {
  c.save(); c.translate(x, y); c.rotate(turn);
  for (let k = 0; k < 5; k++) {
    c.rotate(TAU / 5);
    c.fillStyle = color;
    c.beginPath(); c.moveTo(0, 0);
    c.bezierCurveTo(-r * .62, -r * .28, -r * .5, -r * .98, -r * .13, -r);
    c.lineTo(0, -r * .82); c.lineTo(r * .13, -r);
    c.bezierCurveTo(r * .5, -r * .98, r * .62, -r * .28, 0, 0);
    c.fill();
    c.strokeStyle = heart; c.lineWidth = Math.max(1, r * .035); c.beginPath(); c.moveTo(0, -r * .12); c.lineTo(0, -r * .42); c.stroke();
  }
  c.fillStyle = heart; c.beginPath(); c.arc(0, 0, r * .11, 0, TAU); c.fill();
  c.restore();
}
