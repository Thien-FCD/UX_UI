"use strict";
// Ngưỡng do người dùng nhập; không có giá trị mặc định.
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } },
};
let limits = store.get("limits", {});   // { h2s: { warn, crit }, nh3: {...} }
let alerts = store.get("alerts", []);   // mới nhất đứng đầu
const streak = { h2s: { over: 0, under: 0 }, nh3: { over: 0, under: 0 } };
const LEVELS = { warn: "Cảnh báo", crit: "Nguy hiểm" };
const STATES = { new: "Mới", ack: "Đã xác nhận", done: "Đã xử lý" };

const saveAlerts = () => store.set("alerts", alerts.slice(0, 200));

function checkAlert(type, value) {
  const limit = limits[type];
  if (!limit) return;
  const level = value >= limit.crit ? "crit" : value >= limit.warn ? "warn" : null;
  const open = alerts.find((a) => a.type === type && !a.ended);
  const hold = limit.hold ?? 1;
  const count = streak[type];
  count.over = level ? count.over + 1 : 0;
  count.under = level ? 0 : count.under + 1;
  if (level && !open && count.over < hold) return;
  if (!level) {
    // Cần ít nhất 3 mẫu dưới ngưỡng mới đóng, tránh cảnh báo lặp khi số đo dao động.
    if (!open || count.under < Math.max(hold, 3)) return;
    open.ended = Date.now();
  } else if (!open) {
    alerts.unshift({ id: Date.now() + type, type, level, value, peak: value, start: Date.now(), ended: null, state: "new", history: [] });
    toast(`${LEVELS[level]}: ${SENSORS[type].name} ${value.toFixed(3)} ppm`);
    log(`${LEVELS[level]} ${SENSORS[type].name}`);
  } else {
    open.peak = Math.max(open.peak, value);
    if (level === "crit" && open.level === "warn") {
      open.level = "crit";
      open.state = "new";
      open.history.push({ t: Date.now(), text: "Tăng lên mức Nguy hiểm" });
      toast(`Nguy hiểm: ${SENSORS[type].name} ${value.toFixed(3)} ppm`);
    }
  }
  saveAlerts();
  renderAlerts();
}

function renderAlerts() {
  Object.keys(SENSORS).forEach(drawGauge);
  const filter = $("#alertFilter").value;
  const list = alerts.filter((a) => filter === "all" || (filter === "open" ? a.state !== "done" : a.state === filter));
  $("#alertRows").replaceChildren(...list.map((a) => {
    const row = document.createElement("li");
    row.className = "alert " + a.level;
    const title = document.createElement("strong");
    title.textContent = `${LEVELS[a.level]}: ${SENSORS[a.type].name}`;
    const info = document.createElement("span");
    info.textContent = `${new Date(a.start).toLocaleString("vi-VN")}, lúc phát sinh ${a.value.toFixed(3)} ppm, đỉnh ${a.peak.toFixed(3)} ppm, ${a.ended ? "đã về dưới ngưỡng lúc " + timeOf(a.ended) : "chưa về dưới ngưỡng"}`;
    const trail = document.createElement("span");
    trail.className = "muted small";
    trail.textContent = [STATES[a.state], ...a.history.map((h) => `${timeOf(h.t)} ${h.text}`)].join(", ");
    row.append(title, info, trail);
    for (const [state, label] of [["ack", "Xác nhận"], ["done", "Đã xử lý"]]) {
      if (a.state === "done" || a.state === state) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.textContent = label;
      button.addEventListener("click", () => {
        a.state = state;
        a.history.push({ t: Date.now(), text: STATES[state] });
        saveAlerts();
        renderAlerts();
      });
      row.append(button);
    }
    return row;
  }));
  $("#alertEmpty").hidden = list.length > 0;
  const fresh = alerts.filter((a) => a.state === "new").length;
  const top = alerts.filter((a) => a.state !== "done").sort((a, b) => (b.level === "crit") - (a.level === "crit")).slice(0, 3);
  $("#topAlerts").replaceChildren(...top.map((a) => {
    const item = document.createElement("li");
    item.className = "alert " + a.level;
    item.textContent = `${LEVELS[a.level]}: ${SENSORS[a.type].name}, đỉnh ${a.peak.toFixed(3)} ppm, ${new Date(a.start).toLocaleString("vi-VN")}`;
    return item;
  }));
  $("#topEmpty").hidden = top.length > 0;
  $("#topEmpty").textContent = Object.keys(limits).length ? "Không có cảnh báo cần xử lý." : "Chưa đặt ngưỡng nên chưa có cảnh báo.";
  $("#alertBadge").textContent = fresh;
  $("#alertBadge").hidden = !fresh;
}

$$("[data-limit]").forEach((form) => {
  const type = form.dataset.limit;
  const output = form.querySelector("output");
  const show = () => {
    const l = limits[type];
    output.textContent = l ? `Đang dùng: cảnh báo ≥ ${l.warn}, nguy hiểm ≥ ${l.crit} ppm` : "Chưa đặt, không phát cảnh báo";
    form.warn.value = l?.warn ?? "";
    form.crit.value = l?.crit ?? "";
    form.hold.value = l?.hold ?? 1;
    if (l) output.textContent += `, sau ${l.hold ?? 1} mẫu liên tiếp`;
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const warn = form.warn.valueAsNumber, crit = form.crit.valueAsNumber;
    if (!(warn > 0 && crit > warn && crit <= CONFIG.ppmMax)) return toast("Cần 0 < cảnh báo < nguy hiểm ≤ 20 ppm");
    const hold = form.hold.valueAsNumber;
    if (!(Number.isInteger(hold) && hold >= 1 && hold <= 20)) return toast("Số mẫu duy trì phải từ 1 đến 20");
    limits[type] = { warn, crit, hold };
    streak[type] = { over: 0, under: 0 };
    const saved = store.set("limits", limits);
    show();
    log(`Đặt ngưỡng ${SENSORS[type].name}: ${warn} / ${crit} ppm`);
    toast(saved ? "Đã lưu ngưỡng trên trình duyệt này" : "Chỉ áp dụng cho phiên này, trình duyệt không cho lưu");
    renderAlerts();
  });
  form.querySelector("[data-clear]").addEventListener("click", () => {
    delete limits[type];
    store.set("limits", limits);
    // Đóng cảnh báo đang mở vì không còn ngưỡng để theo dõi.
    alerts.filter((a) => a.type === type && !a.ended).forEach((a) => {
      a.ended = Date.now();
      a.history.push({ t: Date.now(), text: "Đã bỏ ngưỡng" });
    });
    saveAlerts();
    renderAlerts();
    show();
  });
  show();
});
$("#alertFilter").addEventListener("change", renderAlerts);
$("#clearAlerts").addEventListener("click", () => {
  if (!confirm("Xoá toàn bộ lịch sử cảnh báo trên trình duyệt này?")) return;
  alerts = [];
  saveAlerts();
  renderAlerts();
});
renderAlerts();
