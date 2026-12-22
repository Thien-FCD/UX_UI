"use strict";
/* Joystick số: chỉ phát F/B/L/R/S qua drive()/stop() của control.js. */
(() => {
  const page = $('[data-view="control"]'), grid = page.querySelector(".grid");
  const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; };

  grid.firstElementChild.classList.add("dpad-card");
  page.querySelector("h1").after(el(`<dl class="readout">
    <div><dt>Kết nối MQTT</dt><dd id="rConn"></dd></div>
    <div><dt>Lệnh web đang gửi</dt><dd id="rCmd"></dd></div>
    <div><dt>Phản hồi từ ESP32</dt><dd>Chưa hỗ trợ</dd></div></dl>`));
  grid.firstElementChild.after(el(`<article class="card joy-card"><header><h3>Joystick</h3><span class="muted">4 hướng</span></header>
    <div class="joy" aria-label="Joystick điều khiển. Bàn phím: dùng W A S D"><span class="f">Tiến</span><span class="b">Lùi</span><span class="l">Trái</span><span class="r">Phải</span><span class="zone"></span><span class="knob"></span></div>
    <p class="joy-out">Dừng</p></article>`));
  grid.after(el(`<div class="card settings">
    <label>Phương thức<select id="mode"><option value="both">Cả hai</option><option value="dpad">D-Pad</option><option value="joy">Joystick</option></select></label>
    <label>Cỡ joystick<input id="joySize" type="range" min="180" max="300" step="20"></label>
    <label>Vùng chết (%)<input id="dead" type="range" min="15" max="60" step="5"></label>
    <label>Giới hạn tốc độ<select id="limit"><option>80</option><option>150</option><option>200</option><option>255</option></select></label></div>`));
  const bigStop = el(`<button type="button" class="big-stop" data-stop>DỪNG KHẨN CẤP (phần mềm)</button>`);
  page.append(bigStop);
  bigStop.addEventListener("click", () => stop(true));
  // pointerdown: dừng ngay, kể cả khi ngón tay khác đang giữ joystick (khi đó "click" có thể không phát).
  $$("[data-stop]").forEach((b) => b.addEventListener("pointerdown", () => { stop(true); if (pointer !== null) abort(); }));

  /* ---------- Cài đặt ---------- */
  const mobile = matchMedia("(max-width: 720px)").matches;
  const cfg = { mode: mobile ? "joy" : "both", joySize: 220, dead: 30, limit: 255, ...store.get("control", {}) };
  const applyLimit = (send) => {
    const max = Number(cfg.limit), speed = $("#speed");
    const over = Number(speed.value) > max;
    speed.max = max;
    $$("[data-speed]").forEach((b) => (b.disabled = Number(b.dataset.speed) > max));
    if (over) { showSpeed(max); if (send) sendSpeed(max); }
  };
  const apply = () => {
    page.dataset.mode = cfg.mode;
    page.style.setProperty("--joy", cfg.joySize + "px");
    page.style.setProperty("--dead", cfg.dead + "%");
  };
  for (const key of Object.keys(cfg)) {
    const input = $("#" + key);
    input.value = cfg[key];
    input.addEventListener("change", () => {
      stop();
      cfg[key] = input.value;
      store.set("control", cfg);
      apply();
      if (key === "limit") applyLimit(true);
    });
  }
  apply();
  applyLimit(false);
  // Phím mũi tên trên ô chọn không được lái robot.
  $$("select").forEach((s) => s.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") e.stopPropagation();
  }));

  /* ---------- Joystick ---------- */
  const pad = page.querySelector(".joy"), knob = pad.querySelector(".knob"), out = page.querySelector(".joy-out");
  let pointer = null, command = "S", dead = false, last = 0, timer;
  const source = () => "j" + pointer;

  function reset() {
    clearTimeout(timer);
    command = "S";
    knob.style.translate = "";
    out.textContent = "Dừng";
  }
  // Bị dừng từ bên ngoài (nút DỪNG, mất mạng, mất focus): khoá cho đến khi thả tay.
  function abort() { dead = true; reset(); }

  function send(next) {
    clearTimeout(timer);
    if (dead || next === command) return;
    if (command !== "S") {
      if (holder !== source()) return abort();
      if (next === "S") { release(source()); reset(); return; }
    }
    if (next === "S") return;
    const wait = 120 - (Date.now() - last);   // tối đa khoảng 8 lần đổi hướng mỗi giây
    if (wait > 0) { timer = setTimeout(() => send(next), wait); return; }
    release(source());
    if (holder) return;                       // D-Pad hoặc bàn phím đang giữ lệnh
    drive(next, source());
    if (holder !== source()) return abort();  // chưa kết nối
    last = Date.now();
    command = next;
    out.textContent = NAMES[next];
  }

  function move(e) {
    if (e.pointerId !== pointer || dead) return;
    if (command !== "S" && holder !== source()) return abort();
    const box = pad.getBoundingClientRect(), radius = box.width / 2;
    let x = (e.clientX - box.left - radius) / radius, y = (e.clientY - box.top - radius) / radius;
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    knob.style.translate = `${x * radius * .65}px ${y * radius * .65}px`;
    if (length < cfg.dead / 100) return send("S");
    // Trễ 15% quanh đường chéo để hướng không nhảy liên tục.
    const vertical = command === "F" || command === "B" ? Math.abs(y) * 1.15 >= Math.abs(x) : Math.abs(y) >= Math.abs(x) * 1.15;
    send(vertical ? (y < 0 ? "F" : "B") : (x < 0 ? "L" : "R"));
  }

  function end(e) {
    if (e.pointerId !== pointer) return;
    release(source());
    pointer = null;
    reset();
  }

  pad.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || pointer !== null) return;
    e.preventDefault();
    pointer = e.pointerId;
    dead = false;
    try { pad.setPointerCapture(pointer); } catch { /* không hỗ trợ */ }
    move(e);
  });
  pad.addEventListener("pointermove", move);
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => pad.addEventListener(t, end));
  pad.addEventListener("contextmenu", (e) => e.preventDefault());
  ["blur", "pagehide", "hashchange"].forEach((t) => window.addEventListener(t, () => pointer !== null && abort()));
  document.addEventListener("visibilitychange", () => document.hidden && pointer !== null && abort());

  document.addEventListener("keydown", (e) => e.key === "Escape" && pointer !== null && abort());

  /* ---------- Bảng trạng thái ---------- */
  const sync = () => {
    $("#rConn").textContent = $("#statusText").textContent;
    $("#rCmd").textContent = $("#motionState").textContent;
    if (pointer !== null && (document.body.dataset.conn !== "on" || (command !== "S" && holder !== source()))) abort();
  };
  const watch = new MutationObserver(sync);
  [$("#statusText"), $("#motionState")].forEach((n) => watch.observe(n, { childList: true }));
  sync();
})();
