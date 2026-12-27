import test from "node:test";
import assert from "node:assert/strict";

test("free look, Tab, Escape, and refused capture keep clicks and menus separate", async () => {
  const arena = new EventTarget();
  global.window = new EventTarget();
  global.document = Object.assign(new EventTarget(), {
    querySelectorAll: () => [],
    querySelector: s => s === "#arena" ? arena : null,
    body: { classList: { toggle() {} } },
    exitPointerLock() { lock(null); },
  });
  global.matchMedia = () => ({ matches: true });
  function lock(el) {
    document.pointerLockElement = el;
    document.dispatchEvent(new Event("pointerlockchange"));
  }
  arena.requestPointerLock = () => lock(arena);
  let active = true;
  const { bindInput, camera, controls } = await import("../src/input.js");
  const look = bindInput(() => active, () => { active = false; look(false); });
  const send = (el, type, data) => el.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data));
  const move = () => send(window, "mousemove", { movementX: 10, movementY: 5, buttons: 0 });
  look(true);
  assert.equal(document.pointerLockElement, arena);
  move();
  assert.equal(camera.yaw, -.06);
  assert.equal(camera.pitch, .53);
  assert.equal(send(window, "keydown", { code: "Tab" }), false);
  assert.equal(document.pointerLockElement, null);
  move();
  send(arena, "mousedown", { button: 2 });
  assert.equal(camera.yaw, -.06);
  assert.equal(controls().heavy, false);
  send(window, "keyup", { code: "Tab" });
  assert.equal(document.pointerLockElement, arena);
  send(arena, "mousedown", { button: 2 });
  assert.equal(controls().heavy, true);
  assert.equal(controls().heavy, false);
  lock(null);
  assert.equal(active, false);
  arena.requestPointerLock = () => Promise.reject(new Error("denied"));
  active = true;
  look(true);
  await Promise.resolve();
  move();
  assert.equal(camera.yaw, -.12);
  assert.equal(controls().light, false);
  send(arena, "mousedown", { button: 0 });
  assert.equal(controls().light, true);

  // How long the button was down decides, not whether a frame happened to run in between.
  const clock = performance.now;
  try {
    for (const [held, aimed] of [[150, false], [162, true]]) {
      performance.now = () => 5000;
      send(window, "keydown", { code: "KeyE" });
      performance.now = () => 5000 + held;
      const yaw = camera.yaw;
      send(window, "keyup", { code: "KeyE" });
      camera.yaw += 1;
      const input = controls();
      assert.equal(input.shot, true);
      assert.equal(input.shotAim, aimed ? yaw + Math.PI : null, `${held} ms`);
    }
  } finally { performance.now = clock; }
  look(false);
  assert.equal(send(window, "keydown", { code: "Tab" }), true);
  lock(arena);
  assert.equal(document.pointerLockElement, null);
});
