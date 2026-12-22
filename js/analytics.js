"use strict";
// Chỉ phân tích dữ liệu nhận được trong phiên hiện tại.
function selection() {
  const minutes = Number($("#range").value);
  const from = minutes ? Date.now() - minutes * 60000 : 0;
  return $$("[data-series]:checked").map((box) => ({
    type: box.dataset.series,
    data: SENSORS[box.dataset.series].data.filter((p) => p.t >= from),
  }));
}

function renderAnalytics() {
  const series = selection();
  const all = series.flatMap((s) => s.data);
  const chart = $("#compare");
  chart.classList.toggle("empty", !all.length);
  chart.querySelectorAll(".line").forEach((path) => path.setAttribute("d", ""));
  chart.querySelectorAll(".ymax,.ymid,.xstart,.xend").forEach((n) => (n.textContent = ""));
  if (all.length) {
    const t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t));
    const max = axisMax(all);
    for (const { type, data } of series) {
      if (!data.length) continue;
      const points = data.map((p) => `${(((p.t - t0) / Math.max(t1 - t0, 1)) * 600).toFixed(1)},${(200 - (p.v / max) * 200).toFixed(1)}`);
      chart.querySelector(`.${type}`).setAttribute("d", "M" + points.join(" L") + (points.length === 1 ? " h2" : ""));
    }
    chart.querySelector(".ymax").textContent = max + " ppm";
    chart.querySelector(".ymid").textContent = max / 2;
    chart.querySelector(".xstart").textContent = timeOf(t0);
    chart.querySelector(".xend").textContent = timeOf(t1);
  }
  $("#statRows").replaceChildren(...series.map(({ type, data }) => {
    const v = data.map((p) => p.v);
    const cells = [SENSORS[type].name, v.length,
      ...(v.length ? [Math.min(...v), v.reduce((a, b) => a + b, 0) / v.length, Math.max(...v)].map((n) => n.toFixed(3)) : ["—", "—", "—"])];
    const row = document.createElement("tr");
    row.append(...cells.map((c) => Object.assign(document.createElement("td"), { textContent: c })));
    return row;
  }));
}

function exportCsv() {
  const rows = selection().flatMap(({ type, data }) => data.map((p) => [p.t, SENSORS[type].name, p.v]));
  if (!rows.length) return toast("Chưa có dữ liệu để xuất");
  rows.sort((a, b) => a[0] - b[0]);
  const csv = "\ufeffthoi_gian,khi,ppm\n" + rows.map(([t, n, v]) => `${new Date(t).toISOString()},${n},${v}`).join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  link.download = "du-lieu-khi.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

$("#range").addEventListener("change", renderAnalytics);
$$("[data-series]").forEach((box) => box.addEventListener("change", renderAnalytics));
$("#export").addEventListener("click", exportCsv);
