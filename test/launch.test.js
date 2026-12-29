import test from "node:test";
import assert from "node:assert/strict";

test("the first free-look click uses the mouse mapping even over a heavy attack button", async () => {
  const arena = new EventTarget();
  const heavy = { dataset: { act: "heavy" }, classList: { add() {}, remove() {} } };
  global.window = new EventTarget();
  global.document = Object.assign(new EventTarget(), {
    querySelectorAll: () => [heavy],
    querySelector: s => s === "#arena" ? arena : null,
    body: { classList: { toggle() {} } },
    pointerLockElement: null,
  });
  global.matchMedia = () => ({ matches: true });
  arena.requestPointerLock = () => { document.pointerLockElement = arena; };
  const { bindInput, controls } = await import("../src/input.js");
  const look = bindInput(() => true, () => {});
  look(true, false);
  for (const type of ["keydown", "keyup"]) {
    window.dispatchEvent(Object.assign(new Event(type), { code: "Tab" }));
  }
  assert.equal(document.pointerLockElement, null);
  heavy.onpointerdown({ pointerType: "mouse", button: 0, preventDefault() {} });
  const input = controls();
  assert.equal(input.light, true);
  assert.equal(input.heavy, false);
  assert.equal(document.pointerLockElement, arena);
});
