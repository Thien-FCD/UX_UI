"use strict";
/* ---------- Theme & điều hướng ---------- */
const root = document.documentElement;
if (!root.dataset.theme) root.dataset.theme = "dark";
$("#themeToggle").addEventListener("click", () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("theme", root.dataset.theme); } catch { /* bỏ qua */ }
});

function route() {
  const id = $(`[data-view="${location.hash.slice(1)}"]`) ? location.hash.slice(1) : "overview";
  if (id !== "control" && holder) stop();   // rời trang điều khiển thì dừng
  $$("[data-view]").forEach((v) => (v.hidden = v.dataset.view !== id));
  $$(".nav a").forEach((a) => a.setAttribute("aria-current", a.hash === "#" + id ? "page" : "false"));
  scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
route();
$("#brokerUrl").textContent = CONFIG.url;
connectMQTT();
