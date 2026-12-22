"use strict";

// Khớp ESP32_Xe_2.ino. Trang HTTPS bắt buộc dùng WSS (cổng 8084).
const MQTT_URL = location.protocol === "https:"
  ? "wss://broker.emqx.io:8084/mqtt"
  : "ws://broker.emqx.io:8083/mqtt";
const TOPIC = { control: "esp32/control", speed: "esp32/speed", h2s: "esp32/sensor/mq136", nh3: "esp32/sensor/mq137" };
const NAMES = { F: "Tiến", B: "Lùi", L: "Trái", R: "Phải", S: "Dừng" };
const KEYS = { w: "F", arrowup: "F", s: "B", arrowdown: "B", a: "L", arrowleft: "L", d: "R", arrowright: "R" };
const PPM_MAX = 20, HISTORY = 60, STALE_MS = 15000;

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

let client = null;
let holder = null;        // nguồn đang giữ lệnh chạy: "p<pointerId>" hoặc "k<phím>"
let stopPending = false;  // STOP chưa gửi được, gửi lại khi có mạng
let lastSpeed = null;
let toastTimer;
const sensors = { h2s: { data: [], at: 0 }, nh3: { data: [], at: 0 } };

/* ---------- UI ---------- */
const clock = () => new Date().toLocaleTimeString("vi-VN");

function toast(message) {
  const box = $("#toast");
  box.textContent = message;
  box.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("show"), 2400);
}

function log(message) {
  const li = document.createElement("li");
  const time = document.createElement("time");
  time.textContent = clock();
  li.append(time, message);
  $("#log").prepend(li);
  while ($("#log").children.length > 30) $("#log").lastChild.remove();
}

function setStatus(state, text) {
  if ($("#statusText").textContent === text) return;
  $("#status").dataset.state = state;
  $("#statusText").textContent = text;
  log(text);
}

function showMotion(command) {
  $("#motionState").textContent = NAMES[command];
  $$("[data-cmd]").forEach((b) => b.classList.toggle("pressed", b.dataset.cmd === command));
}

/* ---------- Lệnh điều khiển ---------- */
function publish(topic, value) {
  if (!client?.connected) return false;
  client.publish(topic, String(value), { qos: 0, retain: false });
  return true;
}

function drive(command, source) {
  if (holder) return;
  if (!publish(TOPIC.control, command)) return toast("MQTT chưa kết nối, không gửi được lệnh");
  holder = source;
  showMotion(command);
  log("Gửi lệnh: " + NAMES[command]);
}

function stop(notify = false) {
  const wasMoving = holder !== null;
  holder = null;
  showMotion("S");
  const sent = publish(TOPIC.control, "S");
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

$("#stopBtn").addEventListener("click", () => stop(true));

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "escape") return stop(true);
  if (e.target.matches("input")) return;
  const focused = e.target.closest("button, a");
  const command = KEYS[key]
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
  if (!publish(TOPIC.speed, speed)) return toast("MQTT chưa kết nối, chưa gửi được tốc độ");
  lastSpeed = speed;
  log("Gửi tốc độ: " + speed);
}

$("#speed").addEventListener("input", (e) => showSpeed(Number(e.target.value)));
$("#speed").addEventListener("change", (e) => sendSpeed(Number(e.target.value)));
$$("[data-speed]").forEach((b) => b.addEventListener("click", () => {
  showSpeed(Number(b.dataset.speed));
  sendSpeed(Number(b.dataset.speed));
}));

/* ---------- Cảm biến ---------- */
function setTag(type, cls, text) {
  const tag = $(`[data-sensor="${type}"] .tag`);
  tag.className = "tag " + cls;
  tag.textContent = text;
}

function updateSensor(type, raw) {
  const text = raw.trim();
  const value = Number(text);
  if (!text || !Number.isFinite(value)) return console.warn("Dữ liệu không hợp lệ:", type, raw);

  const sensor = sensors[type];
  sensor.at = Date.now();
  sensor.data.push(value);
  if (sensor.data.length > HISTORY) sensor.data.shift();

  $$(`[data-value="${type}"]`).forEach((n) => (n.textContent = value.toFixed(3)));
  const points = sensor.data.map((v, i) => {
    const x = (i / (HISTORY - 1)) * 300;
    const y = 76 - (Math.max(0, Math.min(PPM_MAX, v)) / PPM_MAX) * 72;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  $(`[data-sensor="${type}"] path`).setAttribute("d", "M" + points.join(" L"));
  setTag(type, "live", "Đang cập nhật");
  $("#lastUpdate").textContent = "Cập nhật lúc " + clock();
}

setInterval(() => {
  for (const [type, s] of Object.entries(sensors)) {
    if (s.at && Date.now() - s.at > STALE_MS) setTag(type, "stale", "Dữ liệu cũ");
  }
}, 1000);

/* ---------- MQTT ---------- */
function connectMQTT() {
  if (typeof mqtt === "undefined") {
    setStatus("off", "Thiếu MQTT.js");
    return toast("Không tải được MQTT.js, hãy kiểm tra Internet");
  }
  client = mqtt.connect(MQTT_URL, {
    clientId: "LIVESTOCK_WEB_" + Math.random().toString(16).slice(2, 10),
    clean: true, connectTimeout: 10000, reconnectPeriod: 3000, keepalive: 30,
  });
  client.on("connect", () => {
    setStatus("on", "Đã kết nối");
    if (stopPending) { publish(TOPIC.control, "S"); stopPending = false; log("Đã gửi bù lệnh Dừng"); }
    client.subscribe([TOPIC.h2s, TOPIC.nh3], (err) => err && log("Không subscribe được cảm biến"));
    sendSpeed(Number($("#speed").value), true);
  });
  client.on("reconnect", () => setStatus("wait", "Đang kết nối lại"));
  client.on("close", () => { if (holder) stop(); setStatus("off", "Mất kết nối"); });
  client.on("error", (err) => { console.error(err); setStatus("off", "Lỗi MQTT"); });
  client.on("message", (topic, payload) => {
    if (topic === TOPIC.h2s) updateSensor("h2s", payload.toString());
    if (topic === TOPIC.nh3) updateSensor("nh3", payload.toString());
  });
}

/* ---------- Theme & điều hướng ---------- */
const root = document.documentElement;
if (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches) root.dataset.theme = "dark";
$("#themeToggle").addEventListener("click", () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("theme", root.dataset.theme); } catch { /* bỏ qua */ }
});

const observer = new IntersectionObserver((entries) => {
  entries.filter((e) => e.isIntersecting).forEach((e) =>
    $$(".nav a").forEach((a) => a.setAttribute("aria-current", a.hash === "#" + e.target.id)));
}, { rootMargin: "-30% 0px -60% 0px" });
$$("main section").forEach((s) => observer.observe(s));

$("#brokerUrl").textContent = MQTT_URL;
connectMQTT();
