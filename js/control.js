"use strict";
let client = null;
let holder = null;        // nguồn đang giữ lệnh chạy: "p<pointerId>" hoặc "k<phím>"
let stopPending = false;  // STOP chưa gửi được, gửi lại khi có mạng
let lastSpeed = null;
const KEYS = { w: "F", arrowup: "F", s: "B", arrowdown: "B", a: "L", arrowleft: "L", d: "R", arrowright: "R" };

/* ---------- Lệnh điều khiển ---------- */
function publish(topic, value) {
  if (!client?.connected) return false;
  client.publish(topic, String(value), { qos: 0, retain: false });
  return true;
}

function drive(command, source) {
  if (holder || document.body.classList.contains("pad-edit")) return;
  if (!publish(CONFIG.topic.control, command)) return toast("MQTT chưa kết nối, không gửi được lệnh");
  holder = source;
  showMotion(command);
  log("Gửi lệnh: " + NAMES[command]);
}

function stop(notify = false) {
  const wasMoving = holder !== null;
  holder = null;
  showMotion("S");
  const sent = publish(CONFIG.topic.control, "S");
  if (!sent && wasMoving) stopPending = true;
  if (wasMoving) log(sent ? "Gửi lệnh: Dừng" : "Chưa gửi được lệnh Dừng");
  if (notify) toast(sent ? "Đã gửi lệnh DỪNG" : "Mất kết nối, CHƯA gửi được lệnh DỪNG");
}

const release = (source) => { if (holder === source) stop(); };

$$("[data-cmd]").forEach((button) => {
  button.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try { button.setPointerCapture(e.pointerId); } catch { /* không hỗ trợ */ }
    drive(button.dataset.cmd, "p" + e.pointerId);
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) =>
    button.addEventListener(type, (e) => release("p" + e.pointerId)));
  button.addEventListener("contextmenu", (e) => e.preventDefault());
});

$$("[data-stop]").forEach((b) => b.addEventListener("click", () => {
  if (!(b.dataset.pad && document.body.classList.contains("pad-edit"))) stop(true);
}));

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "escape") return stop(true);
  if (e.target.matches("input")) return;
  const focused = e.target.closest("button, a");
  const onControl = location.hash === "#control" || !$("#pad").hidden;
  const command = (onControl && KEYS[key])
    || ((key === " " || key === "enter") && focused?.dataset.cmd);
  if (command) {
    e.preventDefault();
    if (!e.repeat) drive(command, "k" + key);
  } else if (key === " " && !focused) {
    e.preventDefault();
    stop(true);
  }
});
document.addEventListener("keyup", (e) => release("k" + e.key.toLowerCase()));

// Failsafe phía web; không thay thế watchdog trên ESP32.
window.addEventListener("blur", () => stop());
window.addEventListener("pagehide", () => stop());
document.addEventListener("visibilitychange", () => document.hidden && stop());

/* ---------- Tốc độ ---------- */
function showSpeed(speed) {
  $("#speedNumber").textContent = $("#speedKpi").textContent = speed;
  $("#speed").value = speed;
  $$("[data-speed]").forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.speed) === speed));
}

function sendSpeed(speed, force = false) {
  if (!force && speed === lastSpeed) return;
  if (!publish(CONFIG.topic.speed, speed)) return toast("MQTT chưa kết nối, chưa gửi được tốc độ");
  lastSpeed = speed;
  log("Gửi tốc độ: " + speed);
}

$("#speed").addEventListener("input", (e) => showSpeed(Number(e.target.value)));
$("#speed").addEventListener("change", (e) => sendSpeed(Number(e.target.value)));
$$("[data-speed]").forEach((b) => b.addEventListener("click", () => {
  showSpeed(Number(b.dataset.speed));
  sendSpeed(Number(b.dataset.speed));
}));
