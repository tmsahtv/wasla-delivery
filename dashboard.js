/* ================= Wasla Fleet Dashboard ================= */
const D = window.FLEET_DATA;

/* ---------- user ---------- */
const me = Auth.currentAdmin();
if (!me) throw new Error("not logged in");
document.getElementById("uName").textContent = me.name;
document.getElementById("uRole").textContent = me.role;
document.getElementById("uAvatar").textContent = (me.name || "?").trim()[0].toUpperCase();
document.getElementById("logout").onclick = () => Auth.adminLogout();
document.getElementById("menuToggle").onclick = () => document.getElementById("sidebar").classList.toggle("open");

/* ---------- lookups ---------- */
const by = (arr, key) => Object.fromEntries(arr.map(r => [r[key], r]));
const V = by(D.Dim_Vehicles, "Vehicle_ID"), DR = by(D.Dim_Drivers, "Driver_ID"), R = by(D.Dim_Routes, "Route_ID");
const C = by(D.Dim_Customers, "Customer_ID"), W = by(D.Dim_Warehouses, "Warehouse_ID");
const WT = by(D.Dim_Weather_Conditions, "Weather_ID"), TR = by(D.Dim_Traffic_Levels, "Traffic_Level_ID");
const MT = by(D.Dim_Maintenance_Types, "Maintenance_Type_ID"), FT = by(D.Dim_Fuel_Types, "Fuel_Type_ID");
const TRIP = by(D.Fact_Trips, "Trip_ID");

const AR = {
  Delivered: "تم التسليم", Late: "متأخر", Returned: "مرتجع", Failed: "فشل",
  Motorcycle: "موتوسيكل", Van: "فان", Pickup: "بيك أب", Truck: "تريلا", "Electric Van": "فان كهربائي",
  Clear: "صافي", Cloudy: "غائم", Rain: "مطر", Dusty: "تراب", Fog: "شبورة",
  Low: "خفيفة", Moderate: "متوسطة", High: "عالية", Severe: "شديدة",
};
const ar = k => AR[k] || k;
const MONTHS = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const STATUS = ["Delivered", "Late", "Returned", "Failed"];

/* ---------- helpers ---------- */
const sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x), 0);
const avg = (a, f) => a.length ? sum(a, f) / a.length : 0;
const group = (a, f) => a.reduce((m, x) => ((m[f(x)] ||= []).push(x), m), {});
const fmt = (n, d = 0) => Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const money = n => "$" + fmt(n, n < 1000 ? 2 : 0);
const pct = n => fmt(n, 1) + "%";
const monthOf = s => +s.slice(5, 7) - 1;

/* ---------- theme for charts ---------- */
const COL = { brand: "#ff5a36", amber: "#ffb03a", teal: "#3dd6c6", violet: "#7c6cff", ok: "#2ecc8f", bad: "#ff5470", blue: "#4ea8ff", pink: "#ff7ac6" };
const PALETTE = [COL.brand, COL.teal, COL.violet, COL.amber, COL.blue, COL.pink, COL.ok];
const STATUS_COL = { Delivered: COL.ok, Late: COL.amber, Returned: COL.violet, Failed: COL.bad };
Chart.defaults.color = "#97a0c3";
Chart.defaults.font.family = "Cairo";
Chart.defaults.borderColor = "rgba(255,255,255,.06)";
Chart.defaults.plugins.legend.labels.usePointStyle = true;
Chart.defaults.plugins.tooltip.rtl = true;
Chart.defaults.plugins.tooltip.padding = 10;
Chart.defaults.animation.duration = 900;
Chart.defaults.maintainAspectRatio = false;

const charts = {};
function draw(id, cfg) {
  cfg.type = cfg.type || "bar";
  if (charts[id]) { charts[id].data = cfg.data; charts[id].options = cfg.options || {}; charts[id].update(); return; }
  charts[id] = new Chart(document.getElementById(id), cfg);
}
function gradient(ctxId, c1, c2) {
  const ctx = document.getElementById(ctxId).getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 300); g.addColorStop(0, c1); g.addColorStop(1, c2); return g;
}

/* ---------- KPI cards with count-up ---------- */
function kpis(el, items) {
  const box = document.getElementById(el);
  box.innerHTML = items.map((k, i) => `
    <div class="kpi" style="--c:${k.c || COL.brand};animation-delay:${i * 70}ms">
      <div class="lbl">${k.ic} ${k.l}</div>
      <div class="val" data-v="${k.v}" data-f="${k.f || "n"}">0</div>
      ${k.h ? `<div class="hint">${k.h}</div>` : ""}
    </div>`).join("");
  box.querySelectorAll(".val").forEach(n => {
    const end = +n.dataset.v, f = n.dataset.f, t0 = performance.now();
    const show = v => n.textContent = f === "$" ? money(v) : f === "%" ? pct(v) : f === "d" ? fmt(v, 2) : fmt(v);
    (function step(t) { const p = Math.min((t - t0) / 1000, 1); show(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); })(t0);
  });
}

/* ---------- filters ---------- */
const fFrom = document.getElementById("fFrom"), fTo = document.getElementById("fTo");
const fHub = document.getElementById("fHub"), fVeh = document.getElementById("fVeh");
MONTHS.forEach((m, i) => { fFrom.add(new Option(m, i)); fTo.add(new Option(m, i)); });
fTo.value = 11;
D.Dim_Warehouses.forEach(w => fHub.add(new Option(w.Warehouse_Name, w.Warehouse_ID)));
[...new Set(D.Dim_Vehicles.map(v => v.Vehicle_Type))].forEach(t => fVeh.add(new Option(ar(t), t)));
[fFrom, fTo, fHub, fVeh].forEach(s => s.onchange = render);
document.getElementById("fReset").onclick = () => { fFrom.value = 0; fTo.value = 11; fHub.value = ""; fVeh.value = ""; render(); };

function filtered() {
  let a = +fFrom.value, b = +fTo.value; if (a > b) [a, b] = [b, a];
  const inM = d => { const m = monthOf(d); return m >= a && m <= b; };
  const vehOk = id => !fVeh.value || V[id].Vehicle_Type === fVeh.value;
  const trips = D.Fact_Trips.filter(t => inM(t.Trip_Date) && vehOk(t.Vehicle_ID) && (!fHub.value || t.Warehouse_ID === fHub.value));
  const tripSet = new Set(trips.map(t => t.Trip_ID));
  return {
    a, b, trips,
    fuel: D.Fact_Fuel_Logs.filter(f => inM(f.Refuel_Date) && vehOk(f.Vehicle_ID)),
    maint: D.Fact_Vehicle_Maintenance.filter(m => inM(m.Maintenance_Date) && vehOk(m.Vehicle_ID)),
    perf: D.Fact_Driver_Performance_Monthly.filter(p => inM(p.Month_Year)),
    fb: D.Fact_Customer_Feedback.filter(f => tripSet.has(f.Trip_ID)),
  };
}

/* ---------- pages ---------- */
const TITLES = { overview: "نظرة عامة", trips: "الرحلات والطرق", drivers: "السواقين", fleet: "الأسطول والصيانة", customers: "العملاء والتقييمات" };
let current = "overview";
document.querySelectorAll("#menu button").forEach(b => b.onclick = () => {
  document.querySelectorAll("#menu button").forEach(x => x.classList.toggle("active", x === b));
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  current = b.dataset.page;
  const pg = document.getElementById("page-" + current);
  pg.classList.add("active");
  pg.querySelectorAll(".panel,.kpi").forEach(el => { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; });
  document.getElementById("pageTitle").textContent = TITLES[current];
  document.getElementById("sidebar").classList.remove("open");
  render();
});

function render() {
  const F = filtered();
  ({ overview, trips: tripsPage, drivers, fleet, customers })[current](F);
}

/* ================= OVERVIEW ================= */
function overview(F) {
  const t = F.trips, n = t.length || 1;
  const del = t.filter(x => x.Delivery_Status === "Delivered").length;
  kpis("kpiOverview", [
    { ic: "📦", l: "إجمالي الرحلات", v: t.length },
    { ic: "✅", l: "نسبة التسليم", v: del / n * 100, f: "%", c: COL.ok, h: `${fmt(del)} رحلة تم تسليمها` },
    { ic: "🛣️", l: "المسافة المقطوعة (كم)", v: sum(t, x => x.Actual_Distance_KM), c: COL.teal },
    { ic: "⏱️", l: "متوسط زمن التوصيل (د)", v: avg(t, x => x.Delivery_Time_Min), c: COL.violet },
    { ic: "⛽", l: "تكلفة الوقود", v: sum(F.fuel, x => x.Total_Cost_USD), f: "$", c: COL.amber },
    { ic: "🔧", l: "تكلفة الصيانة", v: sum(F.maint, x => x.Cost_USD), f: "$", c: COL.bad },
  ]);

  const months = MONTHS.slice(F.a, F.b + 1), gm = group(t, x => monthOf(x.Trip_Date));
  draw("cMonthly", {
    data: { labels: months, datasets: [
      { type: "bar", label: "عدد الرحلات", data: months.map((_, i) => (gm[F.a + i] || []).length), backgroundColor: gradient("cMonthly", "rgba(255,90,54,.9)", "rgba(255,176,58,.3)"), borderRadius: 8, yAxisID: "y" },
      { type: "line", label: "نسبة التسليم %", data: months.map((_, i) => { const g = gm[F.a + i] || []; return g.length ? +(g.filter(x => x.Delivery_Status === "Delivered").length / g.length * 100).toFixed(1) : null; }), borderColor: COL.teal, backgroundColor: COL.teal, tension: .4, pointRadius: 4, yAxisID: "y1" },
    ]},
    options: { scales: { y: { beginAtZero: true }, y1: { position: "right", min: 50, max: 100, grid: { display: false } } } },
  });

  const gs = group(t, x => x.Delivery_Status);
  draw("cStatus", {
    type: "doughnut",
    data: { labels: STATUS.map(ar), datasets: [{ data: STATUS.map(s => (gs[s] || []).length), backgroundColor: STATUS.map(s => STATUS_COL[s]), borderWidth: 0, hoverOffset: 12 }] },
    options: { cutout: "68%", plugins: { legend: { position: "bottom" } } },
  });

  const hubs = D.Dim_Warehouses.map(w => w.Warehouse_ID);
  draw("cHub", {
    type: "bar",
    data: { labels: hubs.map(h => W[h].Warehouse_Name), datasets: STATUS.map(s => ({ label: ar(s), data: hubs.map(h => t.filter(x => x.Warehouse_ID === h && x.Delivery_Status === s).length), backgroundColor: STATUS_COL[s], borderRadius: 4 })) },
    options: { indexAxis: "y", scales: { x: { stacked: true }, y: { stacked: true } } },
  });

  const types = [...new Set(D.Dim_Vehicles.map(v => v.Vehicle_Type))], gv = group(t, x => V[x.Vehicle_ID].Vehicle_Type);
  draw("cVehType", {
    data: { labels: types.map(ar), datasets: [
      { type: "bar", label: "الرحلات", data: types.map(k => (gv[k] || []).length), backgroundColor: PALETTE, borderRadius: 8, yAxisID: "y" },
      { type: "line", label: "المسافة (كم)", data: types.map(k => Math.round(sum(gv[k] || [], x => x.Actual_Distance_KM))), borderColor: COL.amber, backgroundColor: COL.amber, tension: .35, yAxisID: "y1" },
    ]},
    options: { scales: { y: { beginAtZero: true }, y1: { position: "right", beginAtZero: true, grid: { display: false } } } },
  });
}

/* ================= TRIPS ================= */
function delayStats(groups, keys) {
  return {
    time: keys.map(k => +avg(groups[k] || [], x => x.Delivery_Time_Min).toFixed(1)),
    late: keys.map(k => { const g = groups[k] || []; return g.length ? +(g.filter(x => x.Delivery_Status !== "Delivered").length / g.length * 100).toFixed(1) : 0; }),
  };
}
function comboOpts() { return { scales: { y: { beginAtZero: true, title: { display: true, text: "دقيقة" } }, y1: { position: "right", beginAtZero: true, grid: { display: false }, title: { display: true, text: "% غير مُسلّم" } } } }; }

let tripSort = { k: "Trip_Date", dir: -1 };
function tripsPage(F) {
  const t = F.trips;
  const late = t.filter(x => x.Delivery_Status === "Late").length;
  kpis("kpiTrips", [
    { ic: "🛣️", l: "متوسط المسافة (كم)", v: avg(t, x => x.Actual_Distance_KM), f: "d", c: COL.teal },
    { ic: "⏱️", l: "إجمالي ساعات التوصيل", v: sum(t, x => x.Delivery_Time_Min) / 60, c: COL.violet },
    { ic: "🐢", l: "رحلات متأخرة", v: late, c: COL.amber, h: pct(late / (t.length || 1) * 100) + " من الرحلات" },
    { ic: "↩️", l: "مرتجع + فشل", v: t.filter(x => ["Returned", "Failed"].includes(x.Delivery_Status)).length, c: COL.bad },
  ]);

  const wk = D.Dim_Weather_Conditions.map(w => w.Weather_ID), ws = delayStats(group(t, x => x.Weather_ID), wk);
  draw("cWeather", { data: { labels: wk.map(k => ar(WT[k].Condition_Name)), datasets: [
    { type: "bar", label: "متوسط الزمن", data: ws.time, backgroundColor: COL.teal, borderRadius: 8, yAxisID: "y" },
    { type: "line", label: "% غير مُسلّم", data: ws.late, borderColor: COL.brand, backgroundColor: COL.brand, tension: .35, yAxisID: "y1" }] }, options: comboOpts() });

  const tk = D.Dim_Traffic_Levels.map(x => x.Traffic_Level_ID), ts = delayStats(group(t, x => x.Traffic_Level_ID), tk);
  draw("cTraffic", { data: { labels: tk.map(k => ar(TR[k].Traffic_Description)), datasets: [
    { type: "bar", label: "متوسط الزمن", data: ts.time, backgroundColor: COL.violet, borderRadius: 8, yAxisID: "y" },
    { type: "line", label: "% غير مُسلّم", data: ts.late, borderColor: COL.amber, backgroundColor: COL.amber, tension: .35, yAxisID: "y1" }] }, options: comboOpts() });

  const gr = group(t, x => x.Route_ID), rk = D.Dim_Routes.map(r => r.Route_ID).filter(k => gr[k]);
  draw("cRoutes", { type: "bar", data: { labels: rk.map(k => `${R[k].Origin} → ${R[k].Destination}`), datasets: [
    { label: "الزمن المتوقع (د)", data: rk.map(k => R[k].Estimated_Route_Time_Min), backgroundColor: "rgba(151,160,195,.35)", borderRadius: 6 },
    { label: "متوسط الزمن الفعلي (د)", data: rk.map(k => +avg(gr[k], x => x.Delivery_Time_Min).toFixed(1)), backgroundColor: COL.brand, borderRadius: 6 }] },
    options: { scales: { x: { ticks: { autoSkip: false, maxRotation: 60, minRotation: 40, font: { size: 10 } } } } } });

  renderTripTable(t);
}
function renderTripTable(t) {
  const q = document.getElementById("tripSearch").value.trim().toLowerCase();
  const cols = [
    ["Trip_ID", "الرحلة"], ["Trip_Date", "التاريخ"], ["driver", "السواق"], ["vehicle", "المركبة"], ["route", "الطريق"],
    ["hub", "المخزن"], ["Actual_Distance_KM", "كم"], ["Delivery_Time_Min", "دقيقة"], ["Delivery_Status", "الحالة"],
  ];
  let rows = t.map(x => ({ ...x, driver: DR[x.Driver_ID].Driver_Name, vehicle: `${ar(V[x.Vehicle_ID].Vehicle_Type)} (${x.Vehicle_ID})`,
    route: `${R[x.Route_ID].Origin} → ${R[x.Route_ID].Destination}`, hub: W[x.Warehouse_ID].Warehouse_Name }));
  if (q) rows = rows.filter(r => [r.Trip_ID, r.driver, r.route, r.hub, r.vehicle, ar(r.Delivery_Status)].join(" ").toLowerCase().includes(q));
  rows.sort((a, b) => (a[tripSort.k] > b[tripSort.k] ? 1 : -1) * tripSort.dir);
  document.getElementById("tripCount").textContent = `${fmt(rows.length)} رحلة` + (rows.length > 200 ? " – بيظهر أول 200" : "");
  const tbl = document.getElementById("tripTable");
  tbl.innerHTML = `<thead><tr>${cols.map(([k, l]) => `<th data-k="${k}">${l}${tripSort.k === k ? (tripSort.dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead>
    <tbody>${rows.slice(0, 200).map(r => `<tr>${cols.map(([k]) => `<td>${k === "Delivery_Status" ? `<span class="badge ${r[k]}">${ar(r[k])}</span>` : r[k]}</td>`).join("")}</tr>`).join("")}</tbody>`;
  tbl.querySelectorAll("th").forEach(th => th.onclick = () => {
    tripSort = { k: th.dataset.k, dir: tripSort.k === th.dataset.k ? -tripSort.dir : 1 }; renderTripTable(filtered().trips);
  });
}
document.getElementById("tripSearch").oninput = () => renderTripTable(filtered().trips);

/* ================= DRIVERS ================= */
let drvSort = { k: "delivered", dir: -1 };
function drivers(F) {
  const gt = group(F.trips, x => x.Driver_ID), gp = group(F.perf, x => x.Driver_ID);
  const fbByDriver = group(F.fb, f => TRIP[f.Trip_ID].Driver_ID);
  const rows = D.Dim_Drivers.map(d => {
    const t = gt[d.Driver_ID] || [], p = gp[d.Driver_ID] || [], fb = fbByDriver[d.Driver_ID] || [];
    return {
      id: d.Driver_ID, name: d.Driver_Name, lic: d.License_Type, safety: d.Safety_Rating,
      trips: t.length, delivered: t.filter(x => x.Delivery_Status === "Delivered").length,
      rate: t.length ? t.filter(x => x.Delivery_Status === "Delivered").length / t.length * 100 : 0,
      km: sum(t, x => x.Actual_Distance_KM),
      ontime: p.length ? avg(p, x => x.On_Time_Percentage) : 0,
      complaints: sum(p, x => x.Customer_Complaint_Count),
      rating: fb.length ? avg(fb, x => x.Rating_Score) : 0,
    };
  });
  kpis("kpiDrivers", [
    { ic: "🧑‍✈️", l: "عدد السواقين", v: rows.length },
    { ic: "🛡️", l: "متوسط تقييم الأمان", v: avg(rows, r => r.safety), f: "d", c: COL.ok },
    { ic: "⏰", l: "متوسط الالتزام بالمواعيد", v: avg(F.perf, x => x.On_Time_Percentage), f: "%", c: COL.teal },
    { ic: "📣", l: "إجمالي الشكاوى", v: sum(F.perf, x => x.Customer_Complaint_Count), c: COL.bad },
  ]);

  const top = [...rows].sort((a, b) => b.delivered - a.delivered);
  draw("cDrivers", { type: "bar", data: { labels: top.map(r => r.name), datasets: [
    { label: "تم التسليم", data: top.map(r => r.delivered), backgroundColor: COL.ok, borderRadius: 6 },
    { label: "غير مُسلّم", data: top.map(r => r.trips - r.delivered), backgroundColor: COL.bad, borderRadius: 6 }] },
    options: { indexAxis: "y", scales: { x: { stacked: true }, y: { stacked: true } } } });

  draw("cDrvScatter", { type: "bubble", data: { datasets: rows.map((r, i) => ({
    label: r.name, data: [{ x: +r.ontime.toFixed(1), y: r.complaints, r: 5 + r.safety * 2 }],
    backgroundColor: PALETTE[i % PALETTE.length] + "aa", borderColor: PALETTE[i % PALETTE.length] })) },
    options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${c.raw.x}% في المعاد · ${c.raw.y} شكوى` } } },
      scales: { x: { title: { display: true, text: "% الالتزام بالمواعيد" } }, y: { title: { display: true, text: "عدد الشكاوى" }, beginAtZero: true } } } });

  const tbl = document.getElementById("drvTable");
  const cols = [["name", "السواق"], ["lic", "الرخصة"], ["trips", "الرحلات"], ["delivered", "تم التسليم"], ["rate", "نسبة التسليم"], ["km", "كم"], ["ontime", "في المعاد"], ["complaints", "شكاوى"], ["safety", "الأمان"], ["rating", "تقييم العملاء"]];
  const maxD = Math.max(1, ...rows.map(r => r.delivered));
  const drawTbl = () => {
    const rs = [...rows].sort((a, b) => (a[drvSort.k] > b[drvSort.k] ? 1 : -1) * drvSort.dir);
    tbl.innerHTML = `<thead><tr>${cols.map(([k, l]) => `<th data-k="${k}">${l}${drvSort.k === k ? (drvSort.dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead><tbody>${rs.map(r => `<tr>
      <td><b>${r.name}</b></td><td>${r.lic}</td><td>${r.trips}</td>
      <td><div class="bar-cell"><div class="bar" style="width:${r.delivered / maxD * 80}px"></div>${r.delivered}</div></td>
      <td>${pct(r.rate)}</td><td>${fmt(r.km)}</td><td>${pct(r.ontime)}</td><td>${r.complaints}</td><td>🛡️ ${r.safety}</td><td>⭐ ${fmt(r.rating, 2)}</td></tr>`).join("")}</tbody>`;
    tbl.querySelectorAll("th").forEach(th => th.onclick = () => { drvSort = { k: th.dataset.k, dir: drvSort.k === th.dataset.k ? -drvSort.dir : -1 }; drawTbl(); });
  };
  drawTbl();
}

/* ================= FLEET ================= */
function fleet(F) {
  const fuelCost = sum(F.fuel, x => x.Total_Cost_USD), maintCost = sum(F.maint, x => x.Cost_USD);
  kpis("kpiFleet", [
    { ic: "🚚", l: "عدد المركبات", v: D.Dim_Vehicles.filter(v => !fVeh.value || v.Vehicle_Type === fVeh.value).length },
    { ic: "⛽", l: "تكلفة الوقود", v: fuelCost, f: "$", c: COL.amber, h: `${fmt(sum(F.fuel, x => x.Quantity_Liters_Or_KWh))} لتر / كيلووات` },
    { ic: "🔧", l: "تكلفة الصيانة", v: maintCost, f: "$", c: COL.bad, h: `${F.maint.length} عملية صيانة` },
    { ic: "⏸️", l: "ساعات التوقف", v: sum(F.maint, x => x.Downtime_Hours), c: COL.violet },
    { ic: "💵", l: "تكلفة التشغيل لكل كم", v: (fuelCost + maintCost) / (sum(F.trips, x => x.Actual_Distance_KM) || 1), f: "$", c: COL.teal },
  ]);

  const vids = D.Dim_Vehicles.filter(v => !fVeh.value || v.Vehicle_Type === fVeh.value).map(v => v.Vehicle_ID);
  const gf = group(F.fuel, x => x.Vehicle_ID), gm = group(F.maint, x => x.Vehicle_ID);
  const vLabel = id => `${id} · ${ar(V[id].Vehicle_Type)}`;
  draw("cVehCost", { type: "bar", data: { labels: vids.map(vLabel), datasets: [
    { label: "وقود", data: vids.map(v => +sum(gf[v] || [], x => x.Total_Cost_USD).toFixed(2)), backgroundColor: COL.amber, borderRadius: 4 },
    { label: "صيانة", data: vids.map(v => +sum(gm[v] || [], x => x.Cost_USD).toFixed(2)), backgroundColor: COL.brand, borderRadius: 4 }] },
    options: { indexAxis: "y", scales: { x: { stacked: true }, y: { stacked: true } } } });

  const mk = D.Dim_Maintenance_Types.map(m => m.Maintenance_Type_ID), gmt = group(F.maint, x => x.Maintenance_Type_ID);
  draw("cMaint", { data: { labels: mk.map(k => MT[k].Category), datasets: [
    { type: "bar", label: "التكلفة ($)", data: mk.map(k => +sum(gmt[k] || [], x => x.Cost_USD).toFixed(0)), backgroundColor: PALETTE, borderRadius: 8, yAxisID: "y" },
    { type: "line", label: "ساعات التوقف", data: mk.map(k => +sum(gmt[k] || [], x => x.Downtime_Hours).toFixed(1)), borderColor: "#fff", backgroundColor: "#fff", tension: .35, yAxisID: "y1" }] },
    options: { scales: { y: { beginAtZero: true }, y1: { position: "right", beginAtZero: true, grid: { display: false } } } } });

  const months = MONTHS.slice(F.a, F.b + 1), fk = D.Dim_Fuel_Types.map(f => f.Fuel_Type_ID);
  draw("cFuelMonthly", { type: "line", data: { labels: months, datasets: fk.map((k, i) => ({
    label: FT[k].Fuel_Name, fill: true, tension: .4, borderColor: PALETTE[i], backgroundColor: PALETTE[i] + "33", pointRadius: 2,
    data: months.map((_, mi) => +sum(F.fuel.filter(x => x.Fuel_Type_ID === k && monthOf(x.Refuel_Date) === F.a + mi), x => x.Total_Cost_USD).toFixed(2)) })) },
    options: { scales: { y: { stacked: true, beginAtZero: true } } } });

  const gtv = group(F.trips, x => x.Vehicle_ID);
  draw("cEff", { type: "bar", data: { labels: vids.map(vLabel), datasets: [
    { label: "المعدل الأساسي /100كم", data: vids.map(v => V[v].Efficiency_Per_100KM), backgroundColor: "rgba(151,160,195,.35)", borderRadius: 6 },
    { label: "الفعلي /100كم", data: vids.map(v => { const t = gtv[v] || []; const km = sum(t, x => x.Actual_Distance_KM); return km ? +(sum(t, x => x.Fuel_Consumed) / km * 100).toFixed(2) : 0; }), backgroundColor: COL.teal, borderRadius: 6 }] },
    options: { scales: { x: { ticks: { font: { size: 10 } } } } } });
}

/* ================= CUSTOMERS ================= */
function customers(F) {
  const fb = F.fb, t = F.trips;
  const active = new Set(t.map(x => x.Customer_ID));
  kpis("kpiCust", [
    { ic: "👥", l: "عملاء نشطين", v: active.size },
    { ic: "⭐", l: "متوسط التقييم", v: avg(fb, x => x.Rating_Score), f: "d", c: COL.amber },
    { ic: "😍", l: "تقييمات 5 نجوم", v: fb.length ? fb.filter(x => x.Rating_Score === 5).length / fb.length * 100 : 0, f: "%", c: COL.ok },
    { ic: "💬", l: "عدد التقييمات", v: fb.length, c: COL.teal },
  ]);

  const stars = [1, 2, 3, 4, 5];
  draw("cRatings", { type: "bar", data: { labels: stars.map(s => "⭐".repeat(s)), datasets: [{ label: "تقييمات", data: stars.map(s => fb.filter(x => x.Rating_Score === s).length),
    backgroundColor: [COL.bad, "#ff8a5c", COL.amber, COL.teal, COL.ok], borderRadius: 8 }] }, options: { plugins: { legend: { display: false } } } });

  const gc = group(fb, x => x.Feedback_Category), cats = Object.keys(gc).sort();
  draw("cFbCat", { type: "radar", data: { labels: cats, datasets: [{ label: "متوسط التقييم", data: cats.map(c => +avg(gc[c], x => x.Rating_Score).toFixed(2)),
    borderColor: COL.brand, backgroundColor: "rgba(255,90,54,.25)", pointBackgroundColor: COL.brand }] },
    options: { scales: { r: { min: 1, max: 5, ticks: { display: false }, grid: { color: "rgba(255,255,255,.08)" }, angleLines: { color: "rgba(255,255,255,.08)" } } }, plugins: { legend: { display: false } } } });

  const gs = group(t, x => C[x.Customer_ID].Customer_Segment), segs = Object.keys(gs).sort();
  draw("cSeg", { type: "polarArea", data: { labels: segs, datasets: [{ data: segs.map(s => gs[s].length), backgroundColor: [COL.brand + "bb", COL.teal + "bb", COL.violet + "bb"], borderWidth: 0 }] },
    options: { scales: { r: { ticks: { display: false }, grid: { color: "rgba(255,255,255,.08)" } } }, plugins: { legend: { position: "bottom" } } } });

  const gcity = group(t, x => C[x.Customer_ID].City), cities = Object.keys(gcity).sort((a, b) => gcity[b].length - gcity[a].length);
  draw("cCity", { type: "bar", data: { labels: cities, datasets: [{ label: "الرحلات", data: cities.map(c => gcity[c].length), backgroundColor: gradient("cCity", "rgba(61,214,198,.9)", "rgba(124,108,255,.4)"), borderRadius: 8 }] },
    options: { plugins: { legend: { display: false } } } });

  const gcu = group(t, x => x.Customer_ID), fbc = group(fb, x => x.Customer_ID);
  const top = Object.keys(gcu).sort((a, b) => gcu[b].length - gcu[a].length).slice(0, 10);
  document.getElementById("custTable").innerHTML = `<thead><tr><th>العميل</th><th>الشريحة</th><th>المدينة</th><th>الرحلات</th><th>التقييم</th></tr></thead><tbody>${top.map(c =>
    `<tr><td><b>${C[c].Customer_Name}</b></td><td>${C[c].Customer_Segment}</td><td>${C[c].City}</td><td>${gcu[c].length}</td><td>⭐ ${fbc[c] ? fmt(avg(fbc[c], x => x.Rating_Score), 2) : "—"}</td></tr>`).join("")}</tbody>`;
}

render();
