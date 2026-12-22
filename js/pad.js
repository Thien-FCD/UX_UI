"use strict";
// Bộ nút nổi dùng được ở mọi trang. Vị trí lưu theo tỉ lệ màn hình.
const pad = $("#pad");
const padButtons = $$("#pad [data-pad]");
let padConfig = { size: 72, opacity: 90, labels: true, pos: null, ...store.get("pad", {}) };

const isEditing = () => document.body.classList.contains("pad-edit");
const clamp = (n) => Math.max(0, Math.min(1, n));

// Vị trí mặc định: cụm chữ thập ở góc dưới phải.
function defaultPos() {
  const gap = 8, s = padConfig.size;
  const freeX = Math.max(pad.clientWidth - s, 1), freeY = Math.max(pad.clientHeight - s, 1);
  const cell = { F: [1, 0], L: [0, 1], S: [1, 1], R: [2, 1], B: [1, 2] };
  return Object.fromEntries(Object.entries(cell).map(([key, [col, row]]) => [key, {
    x: clamp((freeX - 16 - (2 - col) * (s + gap)) / freeX),
    y: clamp((freeY - 16 - (2 - row) * (s + gap)) / freeY),
  }]));
}

function applyPad() {
  if (pad.hidden) return;
  pad.style.setProperty("--size", padConfig.size + "px");
  pad.style.setProperty("--fade", padConfig.opacity / 100);
  pad.classList.toggle("no-labels", !padConfig.labels);
  const pos = padConfig.pos || defaultPos();
  padButtons.forEach((b) => {
    b.style.setProperty("--x", pos[b.dataset.pad].x);
    b.style.setProperty("--y", pos[b.dataset.pad].y);
  });
}

const savePad = () => store.set("pad", padConfig);

function moveButton(button, x, y) {
  padConfig.pos ??= defaultPos();
  padConfig.pos[button.dataset.pad] = { x: clamp(x), y: clamp(y) };
  applyPad();
}

function setEditing(on) {
  if (on) stop();   // đang chỉnh bố cục thì robot phải đứng yên
  document.body.classList.toggle("pad-edit", on);
  $("#padTools").hidden = !on;
  $("#padEdit").hidden = on;
}

function setPadOpen(open) {
  if (!open) { setEditing(false); stop(); }
  pad.hidden = !open;
  $("#padBar").hidden = !open;
  $("#padToggle").setAttribute("aria-pressed", open);
  applyPad();
}

padButtons.forEach((button) => {
  let grab = null;
  button.addEventListener("pointerdown", (e) => {
    if (!isEditing()) return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    const box = button.getBoundingClientRect();
    grab = { dx: e.clientX - box.left, dy: e.clientY - box.top };
  });
  button.addEventListener("pointermove", (e) => {
    if (!grab || !isEditing()) return;
    const area = pad.getBoundingClientRect();
    moveButton(button,
      (e.clientX - grab.dx - area.left) / Math.max(area.width - padConfig.size, 1),
      (e.clientY - grab.dy - area.top) / Math.max(area.height - padConfig.size, 1));
  });
  ["pointerup", "pointercancel"].forEach((type) => button.addEventListener(type, () => {
    if (grab) savePad();
    grab = null;
  }));
  // Di chuyển bằng bàn phím khi đang chỉnh.
  button.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
    if (!isEditing() || !step) return;
    e.preventDefault();
    e.stopPropagation();
    const now = (padConfig.pos ?? defaultPos())[button.dataset.pad];
    moveButton(button, now.x + step[0], now.y + step[1]);
    savePad();
  });
});

$("#padToggle").addEventListener("click", () => setPadOpen(pad.hidden));
$("#padClose").addEventListener("click", () => setPadOpen(false));
$("#padEdit").addEventListener("click", () => setEditing(true));
$("#padDone").addEventListener("click", () => setEditing(false));
$("#padReset").addEventListener("click", () => {
  padConfig = { size: 72, opacity: 90, labels: true, pos: null };
  savePad();
  syncInputs();
  applyPad();
});

function syncInputs() {
  $("#padSize").value = padConfig.size;
  $("#padOpacity").value = padConfig.opacity;
  $("#padLabels").checked = padConfig.labels;
}
$("#padSize").addEventListener("input", (e) => { padConfig.size = Number(e.target.value); applyPad(); savePad(); });
$("#padOpacity").addEventListener("input", (e) => { padConfig.opacity = Number(e.target.value); applyPad(); savePad(); });
$("#padLabels").addEventListener("change", (e) => { padConfig.labels = e.target.checked; applyPad(); savePad(); });
window.addEventListener("resize", applyPad);
syncInputs();
