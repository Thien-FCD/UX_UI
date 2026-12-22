"use strict";
// Mọi giá trị ở đây khớp ESP32_Xe_2.ino. Không đưa mật khẩu Wi-Fi vào web.
const CONFIG = {
  // Trang HTTPS bắt buộc dùng WSS.
  url: location.protocol === "https:" ? "wss://broker.emqx.io:8084/mqtt" : "ws://broker.emqx.io:8083/mqtt",
  topic: { control: "esp32/control", speed: "esp32/speed", h2s: "esp32/sensor/mq136", nh3: "esp32/sensor/mq137" },
  sensorIntervalMs: 3000,  // SENSOR_INTERVAL
  staleMs: 15000,          // lỡ khoảng 5 chu kỳ
  ppmMin: 0.001,           // PPM_MIN
  ppmMax: 20,              // PPM_MAX
  history: 600,            // khoảng 30 phút trong phiên
};
const NAMES = { F: "Tiến", B: "Lùi", L: "Trái", R: "Phải", S: "Dừng" };
