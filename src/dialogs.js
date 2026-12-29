import { cue } from "./audio.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
export function openDialog(dialog) {
  if (dialog.open) return;
  dialog.showModal();
  cue("miniIn", 0, .5);
}

export function closeDialog(dialog, after) {
  if (!dialog.open || dialog.classList.contains("closing")) return;
  dialog.inert = true;
  dialog.classList.add("closing");
  cue("miniOut", 0, .4);
  setTimeout(() => {
    dialog.close();
    dialog.inert = false;
    dialog.classList.remove("closing");
    after?.();
  }, reduced.matches ? 120 : dialog.id === "result" ? 180 : 200);
}

for (const dialog of document.querySelectorAll("dialog")) {
  const h2 = dialog.querySelector("h2");
  h2.id = dialog.id + "Title";
  dialog.setAttribute("aria-labelledby", h2.id);
  dialog.insertAdjacentHTML("afterbegin", '<div class="corners" aria-hidden="true">' +
    '<svg><use href="/ornament.svg#corner"/></svg>'.repeat(4) + '</div>');
  dialog.oncancel = e => {
    e.preventDefault();
    if (dialog.id !== "result") closeDialog(dialog);
  };
  for (const node of dialog.querySelectorAll("[data-close],.close")) node.onclick = () => closeDialog(dialog);
}

for (const node of document.querySelectorAll("[data-help]")) {
  node.onclick = () => openDialog(document.querySelector("#info"));
}
for (const group of document.querySelectorAll('[role="tablist"]')) {
  const tabs = [...group.children];
  for (const tab of tabs) {
    if (tab.hasAttribute("aria-controls")) tab.onclick = () => {
      for (const button of tabs) {
        const active = button === tab;
        button.tabIndex = active ? 0 : -1;
        button.setAttribute("aria-selected", String(active));
        document.getElementById(button.getAttribute("aria-controls")).hidden = !active;
      }
    };
    tab.onkeydown = e => {
      const n = tabs.indexOf(tab);
      const index = { ArrowRight: n + 1, ArrowLeft: n - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (index === undefined) return;
      e.preventDefault();
      const next = tabs[(index + tabs.length) % tabs.length];
      next.focus();
      next.click();
    };
  }
}
