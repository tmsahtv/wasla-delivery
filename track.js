/* Shipment tracking – looks a trip up in the dataset (data.js) and renders a status card. */
const Track = (() => {
  const D = window.FLEET_DATA;
  const idx = (arr, k) => Object.fromEntries(arr.map(r => [r[k], r]));
  const TRIPS = idx(D.Fact_Trips, "Trip_ID"), V = idx(D.Dim_Vehicles, "Vehicle_ID"), DR = idx(D.Dim_Drivers, "Driver_ID");
  const R = idx(D.Dim_Routes, "Route_ID"), W = idx(D.Dim_Warehouses, "Warehouse_ID");
  const WT = idx(D.Dim_Weather_Conditions, "Weather_ID"), TL = idx(D.Dim_Traffic_Levels, "Traffic_Level_ID");
  const FB = idx(D.Fact_Customer_Feedback, "Trip_ID");
  const AR = { Motorcycle: "موتوسيكل", Van: "فان", Pickup: "بيك أب", Truck: "تريلا", "Electric Van": "فان كهربائي",
    Clear: "صافي", Cloudy: "غائم", Rain: "مطر", Dusty: "تراب", Fog: "شبورة", Low: "خفيفة", Moderate: "متوسطة", High: "عالية", Severe: "شديدة" };
  const ar = k => AR[k] || k;
  const STATUS = {
    Delivered: { t: "تم التسليم", c: "ok", last: "تم تسليم الشحنة للعميل" },
    Late: { t: "اتسلمت متأخر", c: "warn", last: "تم التسليم بعد المعاد المتوقع" },
    Returned: { t: "مرتجع", c: "violet", last: "الشحنة رجعت للمخزن" },
    Failed: { t: "فشل التوصيل", c: "bad", last: "محاولة التوصيل لم تنجح" },
  };
  const MONTHS = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  const date = s => { const [y, m, d] = s.split("-"); return `${+d} ${MONTHS[+m - 1]} ${y}`; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function normalize(q) {
    q = String(q).trim().toUpperCase().replace(/\s+/g, "");
    if (/^\d{1,5}$/.test(q)) q = "TR" + q.padStart(5, "0");
    return q;
  }
  function find(q) { return TRIPS[normalize(q)] || null; }
  const samples = () => ["TR00002", "TR00015", "TR00120", "TR00500"].filter(id => TRIPS[id]);

  function render(q) {
    const t = find(q);
    if (!t) return `<div class="track-empty">مفيش شحنة بالرقم <b dir="ltr">${esc(q)}</b>. اتأكد من الرقم، هيكون شكله زي <b dir="ltr">TR00015</b>.</div>`;
    const s = STATUS[t.Delivery_Status] || { t: t.Delivery_Status, c: "ok", last: "" };
    const r = R[t.Route_ID], v = V[t.Vehicle_ID], d = DR[t.Driver_ID], w = W[t.Warehouse_ID], fb = FB[t.Trip_ID];
    const extra = t.Delivery_Time_Min - r.Estimated_Route_Time_Min;
    const ok = t.Delivery_Status === "Delivered" || t.Delivery_Status === "Late";
    return `
      <div class="track-card">
        <div class="track-head">
          <div><small>رقم الشحنة</small><b dir="ltr">${t.Trip_ID}</b></div>
          <span class="status-pill ${s.c}">${s.t}</span>
        </div>
        <div class="track-route"><span>${r.Origin}</span><i></i><span>${r.Destination}</span></div>
        <ol class="timeline">
          <li class="done"><b>تم استلام الشحنة</b><small>${w.Warehouse_Name} · ${date(t.Trip_Date)}</small></li>
          <li class="done"><b>خرجت للتوصيل</b><small>${ar(v.Vehicle_Type)} مع ${d.Driver_Name}</small></li>
          <li class="${ok ? "done" : "fail"}"><b>${s.last}</b><small>بعد ${t.Delivery_Time_Min} دقيقة ${extra > 0 ? `(+${extra} عن المتوقع)` : "(في المعاد)"}</small></li>
        </ol>
        <div class="track-grid">
          <div><small>المسافة</small><b>${t.Actual_Distance_KM} كم</b></div>
          <div><small>الطقس</small><b>${ar(WT[t.Weather_ID].Condition_Name)}</b></div>
          <div><small>الزحمة</small><b>${ar(TL[t.Traffic_Level_ID].Traffic_Description)}</b></div>
          <div><small>تقييم العميل</small><b>${fb ? "⭐".repeat(fb.Rating_Score) : "—"}</b></div>
        </div>
      </div>`;
  }
  return { find, render, normalize, samples };
})();
