"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
let toastTimer;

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
  document.body.dataset.conn = state;
  $("#statusText").textContent = text;
  log(text);
}

function showMotion(command) {
  $("#motionState").textContent = NAMES[command];
  $$("[data-cmd]").forEach((b) => b.classList.toggle("pressed", b.dataset.cmd === command));
}
