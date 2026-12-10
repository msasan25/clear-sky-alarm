import { toHours, tonightWindow, verdict, isClear, upcomingShowers, showerTonight, daysUntil, moonPhase, makeICS } from "./sky.js";

const $ = (id) => document.getElementById(id);
const DEMO = new URLSearchParams(location.search).has("demo");
const store = {
  get(k, d) { try { const v = localStorage.getItem("csa." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("csa." + k, JSON.stringify(v)); } catch {} },
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtTime = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

let place = store.get("place", null);
let state = { hours: [], win: [], v: null };
let alarm = { timer: null, recheck: null, at: null };

// ---------- settings ----------
const settings = () => ({
  maxCloud: +$("cloudIn").value,
  startH: +$("startIn").value.split(":")[0],
  endH: +$("endIn").value.split(":")[0],
  meteorOnly: $("meteorOnly").checked,
});
function loadSettings() {
  const s = store.get("settings", null);
  if (!s) return;
  $("cloudIn").value = s.maxCloud; $("startIn").value = s.start; $("endIn").value = s.end; $("meteorOnly").checked = s.meteorOnly;
}
function saveSettings() {
  store.set("settings", { maxCloud: +$("cloudIn").value, start: $("startIn").value, end: $("endIn").value, meteorOnly: $("meteorOnly").checked });
}

// ---------- data ----------
async function fetchForecast(p) {
  if (DEMO) return demoForecast();
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&hourly=cloud_cover,visibility,precipitation_probability&forecast_days=3&timezone=auto`;
  const r = await fetch(url);
  if (!r.ok) throw new Error("Forecast unavailable (" + r.status + ")");
  return r.json();
}
async function searchPlaces(q) {
  if (DEMO) return [{ name: "Nandi Hills", admin1: "Karnataka", country: "India", latitude: 13.37, longitude: 77.68 }];
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en`);
  if (!r.ok) throw new Error("Search failed");
  return (await r.json()).results || [];
}
function demoForecast() {
  // A believable night: cloudy evening that clears after midnight.
  const now = new Date(), base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const time = [], cloud = [], vis = [], rain = [];
  for (let i = 0; i < 72; i++) {
    const d = new Date(base.getTime() + i * 3600e3), h = d.getHours();
    const pad = (n) => String(n).padStart(2, "0");
    time.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(h)}:00`);
    const c = h >= 18 && h <= 23 ? 85 - (h - 18) * 12 : h <= 5 ? [12, 6, 4, 3, 8, 15][h] : 45;
    cloud.push(Math.max(0, Math.round(c))); vis.push(24000); rain.push(c > 60 ? 30 : 5);
  }
  return { utc_offset_seconds: -now.getTimezoneOffset() * 60, hourly: { time, cloud_cover: cloud, visibility: vis, precipitation_probability: rain } };
}

// ---------- render ----------
function renderVerdict() {
  const el = $("verdict"), s = settings(), sh = showerTonight(new Date());
  const v = state.v;
  $("vChips").innerHTML = "";
  if (!place) { el.className = "verdict idle"; $("vBig").textContent = "—"; $("vSub").textContent = "Pick a location to check tonight's sky."; return; }
  if (!v) { el.className = "verdict idle"; $("vBig").textContent = "…"; $("vSub").textContent = "Checking the sky over " + place.name + "…"; return; }
  const skipForMeteor = s.meteorOnly && !sh;
  const go = v.go && !skipForMeteor;
  el.className = "verdict " + (go ? "go" : "no");
  $("vPre").textContent = sh ? `Tonight · ${sh.name} peak 🌠` : "Tonight";
  $("vBig").innerHTML = go ? "GO<br>LOOK UP" : "SLEEP<br>IN 😴";
  $("vSub").textContent = go ? `Best at ${fmtTime(v.best.at)} · only ${v.best.cloud}% cloud` : skipForMeteor ? "No meteor shower tonight, and you asked to be woken only for those." : v.reason;
  const m = moonPhase(new Date());
  const chips = [`${m.icon} ${Math.round(m.illum * 100)}% moon`];
  if (v.go) chips.push(`✨ ${v.clearHours} clear hour${v.clearHours > 1 ? "s" : ""}`);
  if (sh && m.illum > 0.7) chips.push("Bright moon will hide faint meteors");
  $("vChips").innerHTML = chips.map((c) => `<span class="chip">${esc(c)}</span>`).join("");
  $("armBtn").disabled = !go; $("icsBtn").disabled = !go;
}
function renderChart() {
  const s = settings(), w = state.win, best = state.v?.best;
  $("winLabel").textContent = w.length ? `${w[0].label} – ${w[w.length - 1].label}` : "";
  if (!w.length) { $("chart").innerHTML = `<p class="muted small">${place ? "No forecast hours in your window yet." : "Waiting for a location."}</p>`; return; }
  $("chart").innerHTML = w.map((h) => {
    const cls = best && h.at.getTime() === best.at.getTime() ? "best" : isClear(h, s.maxCloud) ? "ok" : "";
    return `<div class="b" title="${esc(h.label)} · ${h.cloud}% cloud"><div class="bar ${cls}" style="height:${Math.max(4, h.cloud)}%"></div><small>${esc(h.label.slice(0, 2))}</small></div>`;
  }).join("");
}
function renderEvents() {
  const now = new Date();
  $("events").innerHTML = upcomingShowers(now, 5).map((s) => {
    const d = daysUntil(s.peak, now), hot = d <= 10;
    const when = d <= 0 ? "Tonight" : d === 1 ? "Tomorrow" : `in ${d} days`;
    const date = new Date(s.peak + "T12:00:00").toLocaleDateString([], { day: "numeric", month: "short" });
    return `<li class="${hot ? "hot" : ""}"><span class="ic">🌠</span><span><b>${esc(s.name)} · ${date}</b><span class="muted small">Up to ${s.zhr}/hr · ${esc(s.radiant)}. ${esc(s.tip)}</span></span><span class="when">${when}</span></li>`;
  }).join("");
  const m = moonPhase(now);
  $("moonLine").textContent = `Moon tonight: ${m.icon} ${m.name}, ${Math.round(m.illum * 100)}% lit. A darker moon means more meteors.`;
}
function renderPlace() { $("locName").textContent = place ? place.name : "No location yet"; }

async function refresh() {
  renderPlace(); renderEvents();
  if (!place) { state = { hours: [], win: [], v: null }; renderVerdict(); renderChart(); return; }
  state.v = null; renderVerdict();
  try {
    const s = settings();
    state.hours = toHours(await fetchForecast(place));
    state.win = tonightWindow(state.hours, new Date(), s.startH, s.endH);
    state.v = verdict(state.win, { maxCloud: s.maxCloud, meteor: !!showerTonight(new Date()) });
  } catch (e) {
    state.v = { go: false, best: null, clearHours: 0, reason: e.message + ". Check your connection and try again." };
  }
  renderVerdict(); renderChart();
}

// ---------- alarm ----------
let audioCtx = null, beepTimer = null;
function startSound() {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  audioCtx.resume?.();
  const beep = () => {
    [0, 0.25, 0.5].forEach((t, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), at = audioCtx.currentTime + t;
      o.frequency.value = [880, 1175, 1568][i]; o.type = "sine";
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.4, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      o.connect(g).connect(audioCtx.destination); o.start(at); o.stop(at + 0.24);
    });
    navigator.vibrate?.([200, 100, 200]);
  };
  beep(); beepTimer = setInterval(beep, 1500);
}
function stopSound() { clearInterval(beepTimer); beepTimer = null; }
function notify(title, body) {
  if ("Notification" in window && Notification.permission === "granted") {
    navigator.serviceWorker?.ready.then((r) => r.showNotification(title, { body, icon: "icon-192.png" })).catch(() => new Notification(title, { body }));
  }
}
let wakeLock = null;
async function keepAwake() { try { wakeLock = await navigator.wakeLock?.request("screen"); } catch {} }

async function armAlarm() {
  const best = state.v?.best;
  if (!best) return;
  if ("Notification" in window && Notification.permission === "default") { try { await Notification.requestPermission(); } catch {} }
  // Unlock audio with this tap so the alarm can play later.
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.();
  clearTimeout(alarm.timer); clearTimeout(alarm.recheck);
  alarm.at = best.at;
  const ms = best.at.getTime() - Date.now();
  // 20 minutes before, check the forecast again. Cancel if the sky clouded over.
  alarm.recheck = setTimeout(async () => {
    await refresh();
    const h = state.hours.find((x) => x.at.getTime() === alarm.at.getTime());
    if (h && !isClear(h, settings().maxCloud)) {
      clearTimeout(alarm.timer); alarm.at = null;
      $("alarmNote").textContent = "The sky clouded over, so the alarm was cancelled. Sleep in 😴";
      notify("Clear Sky Alarm", "Clouds rolled in. Alarm cancelled. Sleep in 😴");
      $("armBtn").textContent = "⏰ Arm tonight's alarm";
    }
  }, Math.max(0, ms - 20 * 60e3));
  alarm.timer = setTimeout(ring, Math.max(0, ms));
  keepAwake();
  $("armBtn").textContent = `✅ Armed for ${fmtTime(best.at)}`;
  $("alarmNote").textContent = `Armed for ${fmtTime(best.at)}. Keep this page open with your phone plugged in. It re-checks the clouds 20 minutes before ringing.`;
  store.set("armedAt", best.at.toISOString());
}
function ring() {
  const sh = showerTonight(new Date());
  $("ringText").textContent = sh ? `${sh.name} are active and the sky is clear. ${sh.radiant}.` : "The sky is clear right now. Go look up!";
  $("ring").hidden = false; startSound();
  notify("🌠 Clear sky. Go look up!", $("ringText").textContent);
  $("armBtn").textContent = "⏰ Arm tonight's alarm";
}
function downloadICS() {
  const best = state.v?.best; if (!best) return;
  const sh = showerTonight(new Date());
  const ics = makeICS({ title: sh ? `🌠 ${sh.name}: clear sky, go look up!` : "✨ Clear sky: go look up!", start: best.at, description: `Forecast: ${best.cloud}% cloud at ${place.name}. From Clear Sky Alarm.` });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "clear-sky-alarm.ics"; document.body.appendChild(a); a.click(); a.remove();
}

// ---------- location ----------
function setPlace(p) { place = p; store.set("place", p); $("results").hidden = true; refresh(); }
$("geoBtn").addEventListener("click", () => {
  if (DEMO) return setPlace({ name: "Nandi Hills", lat: 13.37, lon: 77.68 });
  if (!navigator.geolocation) return alertNote("Location isn't available on this device. Search for a place instead.");
  $("geoBtn").textContent = "📍 Locating…";
  navigator.geolocation.getCurrentPosition(
    (pos) => { $("geoBtn").textContent = "📍 Use my location"; setPlace({ name: "My location", lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3) }); },
    () => { $("geoBtn").textContent = "📍 Use my location"; alertNote("Couldn't get your location. Search for a place instead."); },
    { timeout: 10000 }
  );
});
function alertNote(t) { $("results").hidden = false; $("results").innerHTML = `<li class="muted small">${esc(t)}</li>`; }
$("searchForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("searchIn").value.trim(); if (!q) return;
  try {
    const res = await searchPlaces(q);
    $("results").hidden = false;
    $("results").innerHTML = res.length ? res.map((r, i) => `<li><button type="button" data-i="${i}">${esc(r.name)}<span class="muted small"> · ${esc([r.admin1, r.country].filter(Boolean).join(", "))}</span></button></li>`).join("") : `<li class="muted small">No places found.</li>`;
    $("results").onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; const r = res[+b.dataset.i]; setPlace({ name: r.name, lat: r.latitude, lon: r.longitude }); };
  } catch (err) { alertNote(err.message); }
});

// ---------- wire up ----------
loadSettings();
$("cloudOut").textContent = $("cloudIn").value + "%";
$("cloudIn").addEventListener("input", () => { $("cloudOut").textContent = $("cloudIn").value + "%"; });
for (const id of ["cloudIn", "startIn", "endIn", "meteorOnly"]) $(id).addEventListener("change", () => { saveSettings(); refresh(); });
$("armBtn").addEventListener("click", armAlarm);
$("icsBtn").addEventListener("click", downloadICS);
$("testBtn").addEventListener("click", () => { startSound(); setTimeout(stopSound, 2000); });
$("stopBtn").addEventListener("click", () => { stopSound(); $("ring").hidden = true; wakeLock?.release?.(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && alarm.at) keepAwake(); });
if (DEMO && !place) place = { name: "Nandi Hills (demo)", lat: 13.37, lon: 77.68 };
refresh();
setInterval(() => { if (!alarm.at) refresh(); }, 30 * 60e3);
if ("serviceWorker" in navigator && !DEMO) navigator.serviceWorker.register("sw.js").catch(() => {});

// ---------- twinkling background ----------
(() => {
  const c = $("stars"), x = c.getContext("2d");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let S = [];
  const size = () => { c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio; S = Array.from({ length: 120 }, () => [Math.random() * c.width, Math.random() * c.height, Math.random() * 1.6 + 0.4, Math.random() * 6]); };
  size(); addEventListener("resize", size);
  const draw = (t) => { x.clearRect(0, 0, c.width, c.height); for (const s of S) { x.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t / 900 + s[3])); x.fillStyle = "#fff"; x.beginPath(); x.arc(s[0], s[1], s[2] * devicePixelRatio, 0, 7); x.fill(); } requestAnimationFrame(draw); };
  requestAnimationFrame(draw);
})();
