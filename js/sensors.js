"use strict";
const SENSORS = {
  h2s: { name: "H₂S", model: "MQ-136", data: [] },
  nh3: { name: "NH₃", model: "MQ-137", data: [] },
};
const timeOf = (t) => new Date(t).toLocaleTimeString("vi-VN");

function setTag(type, cls, text) {
  $$(`[data-tag="${type}"]`).forEach((tag) => { tag.className = "tag " + cls; tag.textContent = text; });
}

// Trục giá trị tự co theo dữ liệu, tối đa bằng PPM_MAX.
const axisMax = (data) => Math.min(CONFIG.ppmMax, [1, 2, 5, 10, 20].find((n) => n >= Math.max(...data.map((p) => p.v))) ?? 20);

function drawChart(type) {
  const { data } = SENSORS[type];
  if (!data.length) return;
  const max = axisMax(data), t0 = data[0].t, span = Math.max(data.at(-1).t - t0, 1);
  const points = data.map((p) => `${(((p.t - t0) / span) * 600).toFixed(1)},${(200 - (p.v / max) * 200).toFixed(1)}`);
  $$(`[data-chart="${type}"]`).forEach((chart) => {
    chart.querySelector(".line").setAttribute("d", "M" + points.join(" L") + (points.length === 1 ? " h2" : ""));
    chart.querySelector(".ymax").textContent = max + " ppm";
    chart.querySelector(".ymid").textContent = max / 2;
    chart.querySelector(".xstart").textContent = timeOf(t0);
    chart.querySelector(".xend").textContent = timeOf(data.at(-1).t);
    chart.classList.remove("empty");
  });
}

function updateSensor(type, raw) {
  const text = raw.trim();
  const value = Number(text);
  if (!text || !Number.isFinite(value) || value < 0) return console.warn("Dữ liệu không hợp lệ:", type, raw);

  const { data } = SENSORS[type];
  data.push({ t: Date.now(), v: value });
  if (data.length > CONFIG.history) data.shift();

  const values = data.map((p) => p.v);
  const stats = {
    value, min: Math.min(...values), max: Math.max(...values),
    avg: values.reduce((a, b) => a + b, 0) / values.length,
  };
  for (const [key, v] of Object.entries(stats)) {
    $$(`[data-${key}="${type}"]`).forEach((n) => (n.textContent = v.toFixed(3)));
  }
  $$(`[data-time="${type}"]`).forEach((n) => (n.textContent = timeOf(Date.now())));

  // Firmware kẹp giá trị trong [PPM_MIN, PPM_MAX].
  if (value >= CONFIG.ppmMax) setTag(type, "stale", "Chạm trần đo");
  else if (value <= CONFIG.ppmMin) setTag(type, "stale", "Kiểm tra cảm biến");
  else setTag(type, "live", "Đang cập nhật");

  drawChart(type);
  checkAlert(type, value);
  if (location.hash === "#analytics") renderAnalytics();
  $("#lastUpdate").textContent = "Cập nhật lúc " + timeOf(Date.now());
}

setInterval(() => {
  for (const [type, s] of Object.entries(SENSORS)) {
    const last = s.data.at(-1);
    if (last && Date.now() - last.t > CONFIG.staleMs) setTag(type, "stale", "Dữ liệu cũ");
  }
}, 1000);

// Tooltip theo vị trí con trỏ.
$$("[data-chart]").forEach((chart) => {
  const tip = chart.querySelector(".tip");
  const plot = chart.querySelector("svg");
  plot.addEventListener("pointermove", (e) => {
    const { data } = SENSORS[chart.dataset.chart];
    if (!data.length) return;
    const box = plot.getBoundingClientRect();
    const t = data[0].t + ((e.clientX - box.left) / box.width) * (data.at(-1).t - data[0].t);
    const p = data.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    tip.textContent = `${timeOf(p.t)} · ${p.v.toFixed(3)} ppm`;
    tip.hidden = false;
  });
  plot.addEventListener("pointerleave", () => (tip.hidden = true));
});
