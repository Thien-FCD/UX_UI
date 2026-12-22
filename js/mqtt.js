"use strict";
/* ---------- MQTT ---------- */
function connectMQTT() {
  if (typeof mqtt === "undefined") {
    setStatus("off", "Thiếu MQTT.js");
    return toast("Không tải được MQTT.js, hãy kiểm tra Internet");
  }
  client = mqtt.connect(CONFIG.url, {
    clientId: "LIVESTOCK_WEB_" + Math.random().toString(16).slice(2, 10),
    clean: true, connectTimeout: 10000, reconnectPeriod: 3000, keepalive: 5,
    // Trang mất kết nối đột ngột thì broker tự gửi STOP thay cho web.
    will: { topic: CONFIG.topic.control, payload: "S", qos: 0, retain: false },
  });
  client.on("connect", () => {
    setStatus("on", "Đã kết nối");
    if (stopPending) { publish(CONFIG.topic.control, "S"); stopPending = false; log("Đã gửi bù lệnh Dừng"); }
    client.subscribe([CONFIG.topic.h2s, CONFIG.topic.nh3], (err) => err && log("Không subscribe được cảm biến"));
    sendSpeed(Number($("#speed").value), true);
  });
  client.on("reconnect", () => setStatus("wait", "Đang kết nối lại"));
  client.on("close", () => { if (holder) stop(); setStatus("off", "Mất kết nối"); });
  client.on("error", (err) => { console.error(err); setStatus("off", "Lỗi MQTT"); });
  client.on("message", (topic, payload) => {
    if (topic === CONFIG.topic.h2s) updateSensor("h2s", payload.toString());
    if (topic === CONFIG.topic.nh3) updateSensor("nh3", payload.toString());
  });
}
