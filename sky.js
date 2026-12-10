// Pure sky logic. Works in the browser and in Node (see test/sky.test.mjs).

// Major meteor showers. Peak dates shift by about a day from year to year;
// these are the commonly published peak nights (local evening of the first date).
export const SHOWERS = [
  { name: "Geminids", peak: "2026-12-13", zhr: 150, radiant: "Gemini · look east", tip: "Visible from about 10 pm, best around 2 am." },
  { name: "Ursids", peak: "2026-12-21", zhr: 10, radiant: "Ursa Minor · look north", tip: "A quiet shower, best just before dawn." },
  { name: "Quadrantids", peak: "2027-01-03", zhr: 110, radiant: "Boötes · look north-east", tip: "Short, sharp peak. Best before dawn." },
  { name: "Lyrids", peak: "2027-04-22", zhr: 18, radiant: "Lyra · look north-east", tip: "Best after midnight." },
  { name: "Eta Aquariids", peak: "2027-05-05", zhr: 50, radiant: "Aquarius · look east", tip: "Great from India. Best in the hour before dawn." },
  { name: "Perseids", peak: "2027-08-12", zhr: 100, radiant: "Perseus · look north-east", tip: "Monsoon clouds are the enemy. Best after midnight." },
  { name: "Orionids", peak: "2027-10-21", zhr: 20, radiant: "Orion · look east", tip: "Best after midnight." },
  { name: "Leonids", peak: "2027-11-17", zhr: 15, radiant: "Leo · look east", tip: "Best before dawn." },
  { name: "Geminids", peak: "2027-12-13", zhr: 150, radiant: "Gemini · look east", tip: "Visible from about 10 pm, best around 2 am." },
];

const DAY = 864e5;
const ymd = (d) => d.toISOString().slice(0, 10);

/** Showers whose peak night is today or later, soonest first. */
export function upcomingShowers(now = new Date(), count = 5) {
  const today = ymd(new Date(now.getTime() - 12 * 3600e3)); // keep tonight's shower listed until noon
  return SHOWERS.filter((s) => s.peak >= today).slice(0, count);
}

/** The shower whose peak night is tonight (or within `slack` nights), if any. */
export function showerTonight(now = new Date(), slack = 1) {
  const t = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return SHOWERS.find((s) => Math.abs(Date.parse(s.peak) - t) <= slack * DAY) || null;
}

/** Whole days from `now` until a shower's peak night. */
export function daysUntil(peak, now = new Date()) {
  const t = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.parse(peak) - t) / DAY);
}

/** Moon phase from the mean synodic month. Accurate to within about a day. */
export function moonPhase(date = new Date()) {
  const SYN = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14); // a known new moon
  let age = ((date.getTime() - ref) / DAY) % SYN;
  if (age < 0) age += SYN;
  const illum = (1 - Math.cos((2 * Math.PI * age) / SYN)) / 2;
  const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
  const icons = ["🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"];
  const i = Math.floor(((age / SYN) * 8 + 0.5)) % 8;
  return { age, illum, name: names[i], icon: icons[i] };
}

/**
 * Turn an Open-Meteo hourly response into hour objects with real instants.
 * Open-Meteo returns location-local times ("2026-12-13T22:00") plus utc_offset_seconds.
 */
export function toHours(api) {
  const h = api.hourly, off = (api.utc_offset_seconds || 0) * 1000;
  return h.time.map((t, i) => {
    const [d, hm] = t.split("T"), [Y, M, D] = d.split("-").map(Number), [hh, mm] = hm.split(":").map(Number);
    return {
      label: hm,
      at: new Date(Date.UTC(Y, M - 1, D, hh, mm) - off),
      localHour: hh,
      cloud: h.cloud_cover?.[i] ?? null,
      vis: h.visibility?.[i] ?? null,
      rain: h.precipitation_probability?.[i] ?? null,
    };
  });
}

/** Hours inside tonight's viewing window, e.g. 22:00 → 05:00 local. */
export function tonightWindow(hours, now = new Date(), startH = 22, endH = 5) {
  const future = hours.filter((h) => h.at.getTime() >= now.getTime() - 3600e3);
  const out = [];
  for (const h of future) {
    const inWin = startH > endH ? h.localHour >= startH || h.localHour <= endH : h.localHour >= startH && h.localHour <= endH;
    if (inWin) out.push(h);
    else if (out.length) break; // window over
  }
  return out;
}

/** Is this hour good for sky watching? */
export function isClear(h, maxCloud = 30) {
  return h.cloud != null && h.cloud <= maxCloud && (h.rain == null || h.rain <= 20) && (h.vis == null || h.vis >= 8000);
}

/**
 * Decide tonight's verdict. On a meteor night, prefer hours after midnight.
 * Returns { go, best, clearHours, reason }.
 */
export function verdict(win, { maxCloud = 30, meteor = false } = {}) {
  if (!win.length) return { go: false, best: null, clearHours: 0, reason: "No forecast for tonight yet." };
  const clear = win.filter((h) => isClear(h, maxCloud));
  if (!clear.length) {
    const min = Math.min(...win.map((h) => h.cloud ?? 100));
    return { go: false, best: null, clearHours: 0, reason: `Cloudy all night (lowest ${min}% cloud). Sleep in.` };
  }
  const score = (h) => h.cloud + (meteor && h.localHour >= 22 ? 8 : 0) - (meteor && h.localHour <= 4 ? 5 : 0);
  const best = clear.reduce((a, b) => (score(b) < score(a) ? b : a));
  return { go: true, best, clearHours: clear.length, reason: `${best.cloud}% cloud at ${best.label}.` };
}

/** A calendar event with an alarm, as an .ics string (works in Google, Apple and Outlook calendars). */
export function makeICS({ title, start, minutes = 45, description = "", uid = "csa-" + start.getTime() }) {
  const f = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const end = new Date(start.getTime() + minutes * 60e3);
  const esc = (s) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clear Sky Alarm//EN", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT", `UID:${uid}@clear-sky-alarm`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(start)}`, `DTEND:${f(end)}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(description)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, "TRIGGER:PT0M", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
}
