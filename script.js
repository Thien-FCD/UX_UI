// CẤU HÌNH MQTT KHỚP VỚI ESP32_Xe_2.ino
// ESP32 dùng MQTT TCP port 1883; trình duyệt dùng WebSocket port 8083.
const MQTT_URL = "ws://broker.emqx.io:8083/mqtt";

const TOPIC = {
  control: "esp32/control",
  speed: "esp32/speed",
  h2s: "esp32/sensor/mq136",
  nh3: "esp32/sensor/mq137"
};

let mqttClient = null;
let currentMotion = "S";
let lastSentSpeed = null;
let toastTimer = null;

const el = (id) => document.getElementById(id);

function toast(message) {
  const box = el("toast");
  box.textContent = message;
  box.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("show"), 2400);
}

function setMqttState(state, title, detail) {
  el("mqttDot").className = "dot " + state;
  el("mqttStatus").textContent = title;
  el("mqttDetail").textContent = detail;
}

function connected() {
  return mqttClient && mqttClient.connected;
}

function publish(topic, value) {
  if (!connected()) {
    toast("MQTT chưa kết nối. Không gửi được lệnh.");
    return false;
  }
  mqttClient.publish(topic, String(value), { qos: 0, retain: false });
  return true;
}

function sendMotion(command, force = false) {
  if (!["F", "B", "L", "R", "S"].includes(command)) return;
  if (!force && command === currentMotion) return;

  if (publish(TOPIC.control, command)) {
    currentMotion = command;
    const names = { F: "TIẾN", B: "LÙI", L: "TRÁI", R: "PHẢI", S: "STOP" };
    el("motionState").textContent = names[command];
    el("motionState").classList.toggle("moving", command !== "S");
  }
}

function stopRobot(showNotice = false) {
  // Gửi STOP kể cả khi trình duyệt nghĩ rằng xe đang dừng.
  if (connected()) {
    mqttClient.publish(TOPIC.control, "S", { qos: 0, retain: false });
  }
  currentMotion = "S";
  el("motionState").textContent = "STOP";
  el("motionState").classList.remove("moving");
  document.querySelectorAll(".drive-btn").forEach(btn => btn.classList.remove("pressed"));
  if (showNotice) toast("Đã gửi lệnh STOP");
}

function updateSensor(type, raw) {
  const value = Number(String(raw).trim());
  if (!Number.isFinite(value)) {
    console.warn("Dữ liệu cảm biến không hợp lệ:", type, raw);
    return;
  }

  const isH2S = type === "h2s";
  const valueId = isH2S ? "h2sValue" : "nh3Value";
  const meterId = isH2S ? "h2sMeter" : "nh3Meter";
  const timeId = isH2S ? "h2sTime" : "nh3Time";

  el(valueId).textContent = value.toFixed(3);
  // Thang hiển thị 0–20 PPM, khớp giới hạn PPM_MAX trong sketch.
  const percent = Math.max(0, Math.min(100, (value / 20) * 100));
  el(meterId).style.width = percent + "%";

  const now = new Date();
  const time = now.toLocaleTimeString("vi-VN");
  el(timeId).textContent = "Cập nhật lúc " + time;
  el("lastUpdate").textContent = "Nhận dữ liệu gần nhất: " + time;
}

function connectMQTT() {
  if (typeof mqtt === "undefined") {
    setMqttState("off", "THIẾU MQTT.JS", "Kiểm tra kết nối Internet");
    toast("Không tải được MQTT.js từ CDN.");
    return;
  }

  setMqttState("", "ĐANG KẾT NỐI", "broker.emqx.io · WebSocket 8083");

  mqttClient = mqtt.connect(MQTT_URL, {
    clientId: "LIVESTOCK_WEB_" + Math.random().toString(16).slice(2, 10),
    clean: true,
    connectTimeout: 10000,
    reconnectPeriod: 3000,
    keepalive: 30
  });

  mqttClient.on("connect", () => {
    setMqttState("on", "ĐÃ KẾT NỐI MQTT", "broker.emqx.io · WebSocket 8083");
    toast("Kết nối MQTT thành công");
    mqttClient.subscribe([TOPIC.h2s, TOPIC.nh3], { qos: 0 }, (err) => {
      if (err) console.error("Subscribe lỗi:", err);
    });
    // Đồng bộ tốc độ mặc định 200 với biến speedMotor trong ESP32_Xe_2.ino.
    sendSpeed(Number(el("speedSlider").value), true);
  });

  mqttClient.on("reconnect", () => {
    setMqttState("", "ĐANG KẾT NỐI LẠI", "Đang thử kết nối tới EMQX");
  });

  mqttClient.on("offline", () => {
    setMqttState("off", "MQTT OFFLINE", "Kiểm tra mạng hoặc broker");
    stopRobot(false);
  });

  mqttClient.on("close", () => {
    setMqttState("off", "MẤT KẾT NỐI MQTT", "Đang chờ kết nối lại");
  });

  mqttClient.on("error", (err) => {
    console.error("MQTT error:", err);
    setMqttState("off", "LỖI MQTT", "Xem Console để biết chi tiết");
  });

  mqttClient.on("message", (topic, payload) => {
    if (topic === TOPIC.h2s) updateSensor("h2s", payload.toString());
    if (topic === TOPIC.nh3) updateSensor("nh3", payload.toString());
  });
}

// Gửi tốc độ 0–255 theo cách ESP32 đọc message.toInt().
function sendSpeed(value, force = false) {
  const speed = Math.max(0, Math.min(255, Math.round(Number(value))));
  if (!Number.isFinite(speed)) return;
  if (!force && speed === lastSentSpeed) return;

  if (publish(TOPIC.speed, speed)) {
    lastSentSpeed = speed;
  }
}

// Nút điều hướng: nhấn giữ gửi F/B/L/R, thả nút gửi S.
document.querySelectorAll(".drive-btn").forEach((button) => {
  const command = button.dataset.command;
  let activePointer = null;

  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (activePointer !== null) return;
    activePointer = event.pointerId;
    try { button.setPointerCapture(event.pointerId); } catch (_) {}
    button.classList.add("pressed");
    sendMotion(command);
  });

  const release = (event) => {
    if (activePointer === null) return;
    if (event && event.pointerId !== undefined && event.pointerId !== activePointer) return;
    activePointer = null;
    button.classList.remove("pressed");
    sendMotion("S");
  };

  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("lostpointercapture", release);
});

el("stopBtn").addEventListener("click", () => stopRobot(true));

// Thanh tốc độ: cập nhật số ngay khi kéo, gửi MQTT khi thả.
el("speedSlider").addEventListener("input", (event) => {
  const speed = Number(event.target.value);
  el("speedNumber").textContent = speed;
  document.querySelectorAll(".speed-presets button").forEach(btn => {
    btn.classList.toggle("selected", Number(btn.dataset.speed) === speed);
  });
});
el("speedSlider").addEventListener("change", (event) => sendSpeed(event.target.value));

document.querySelectorAll(".speed-presets button").forEach((button) => {
  button.addEventListener("click", () => {
    const speed = Number(button.dataset.speed);
    el("speedSlider").value = speed;
    el("speedNumber").textContent = speed;
    document.querySelectorAll(".speed-presets button").forEach(btn => btn.classList.remove("selected"));
    button.classList.add("selected");
    sendSpeed(speed);
  });
});

// Cố gắng gửi STOP khi rời trang hoặc chuyển tab.
// Đây không thay thế watchdog/failsafe cần được lập trình trực tiếp trên ESP32.
window.addEventListener("blur", () => stopRobot(false));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopRobot(false);
});
window.addEventListener("pagehide", () => stopRobot(false));

connectMQTT();
