const D = window.FLEET_DATA;

// preloader
window.addEventListener("load", () => setTimeout(() => document.getElementById("preloader").classList.add("hide"), 500));

// navbar
const nav = document.getElementById("nav");
addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 30));
document.getElementById("burger").onclick = () => document.getElementById("navLinks").classList.toggle("open");
document.querySelectorAll(".nav-links a").forEach(a => a.onclick = () => document.getElementById("navLinks").classList.remove("open"));

// logged-in state
// admin already signed in → go straight to the dashboard
if (Auth.currentAdmin()) {
  const cta = document.getElementById("navCta");
  cta.textContent = "لوحة الإدارة"; cta.href = "admin/dashboard.html";
}

// shipment tracking (public, no login needed)
const tInput = document.getElementById("trackInput"), tOut = document.getElementById("trackResult");
function track(q) { tInput.value = Track.normalize(q); tOut.innerHTML = Track.render(q); }
document.getElementById("trackForm").onsubmit = e => { e.preventDefault(); if (tInput.value.trim()) track(tInput.value); };
Track.samples().forEach(id => {
  const b = document.createElement("button"); b.type = "button"; b.textContent = id; b.onclick = () => track(id);
  document.getElementById("samples").appendChild(b);
});

// typing effect
const words = ["أسرع", "بأمان", "في معادها", "لكل مصر"];
const typed = document.getElementById("typed");
let wi = 0, ci = 0, del = false;
(function type() {
  const w = words[wi];
  typed.textContent = w.slice(0, ci);
  if (!del && ci++ === w.length) { del = true; return setTimeout(type, 1400); }
  if (del && ci-- === 0) { del = false; wi = (wi + 1) % words.length; ci = 0; }
  setTimeout(type, del ? 45 : 95);
})();

// real numbers from the dataset
const trips = D.Fact_Trips;
const delivered = trips.filter(t => t.Delivery_Status === "Delivered").length;
const fb = D.Fact_Customer_Feedback;
document.getElementById("heroRate").textContent = (delivered / trips.length * 100).toFixed(1) + "%";
document.getElementById("heroRating").textContent = (fb.reduce((s, f) => s + f.Rating_Score, 0) / fb.length).toFixed(2);
const targets = {
  trips: trips.length,
  km: Math.round(trips.reduce((s, t) => s + t.Actual_Distance_KM, 0)),
  drivers: D.Dim_Drivers.length,
  customers: D.Dim_Customers.length,
};

// hubs
const tripsByHub = {};
trips.forEach(t => tripsByHub[t.Warehouse_ID] = (tripsByHub[t.Warehouse_ID] || 0) + 1);
document.getElementById("hubsGrid").innerHTML = D.Dim_Warehouses.map((w, i) => `
  <div class="hub reveal d${i % 3}"><div class="ic">🏢</div>
    <div><b>${w.Warehouse_Name}</b><small>المدير: ${w.Manager_Name} · ${tripsByHub[w.Warehouse_ID] || 0} رحلة</small></div>
  </div>`).join("");

// counters
function countUp(el) {
  const end = targets[el.dataset.count], dur = 1800, t0 = performance.now();
  (function step(now) {
    const p = Math.min((now - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(end * e).toLocaleString("ar-EG");
    if (p < 1) requestAnimationFrame(step);
  })(t0);
}

// scroll reveal
const io = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.add("in");
  e.target.querySelectorAll("[data-count]").forEach(countUp);
  if (e.target.dataset.count) countUp(e.target);
  io.unobserve(e.target);
}), { threshold: .15 });
document.querySelectorAll(".reveal").forEach(el => io.observe(el));

// spotlight on feature cards
document.querySelectorAll(".feature").forEach(card => card.addEventListener("mousemove", e => {
  const r = card.getBoundingClientRect();
  card.style.setProperty("--mx", e.clientX - r.left + "px");
  card.style.setProperty("--my", e.clientY - r.top + "px");
}));
