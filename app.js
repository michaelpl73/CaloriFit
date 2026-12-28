{
/* Seite und Programm müssen dieselbe Version haben. Bei jeder Änderung hier, in index.html (data-version, ?v=) und in sw.js erhöhen. */
const VERSION = "1.15";
if (document.documentElement.dataset.version !== VERSION && !window.claude) {
  // Der Browser hat noch eine alte Seite im Zwischenspeicher: frisch holen und einmal neu laden
  let n = 9; try { n = +sessionStorage.getItem("kalorien-neu") || 0; sessionStorage.setItem("kalorien-neu", n + 1); } catch {}
  const box = document.getElementById("status"); if (box) { box.hidden = false; box.textContent = n < 3 ? "CaloriFit wird aktualisiert …" : "Das Update ist noch nicht vollständig angekommen. Bitte öffne CaloriFit in ein paar Minuten neu. Deine Einträge bleiben erhalten."; }
  if (n < 3) fetch(location.pathname, { cache: "reload" }).catch(() => {}).then(() => setTimeout(() => location.reload(), 400));
  throw new Error("Version passt nicht zur Seite");
}
try { sessionStorage.removeItem("kalorien-neu"); } catch {}
const $ = i => document.getElementById(i);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const num = s => { const t = String(s ?? "").trim().replace(",", "."); return t === "" ? NaN : Number(t); };
const fmt = (n, d = 0) => Number(n || 0).toLocaleString("de-DE", { maximumFractionDigits: d });
const kg = n => Number(n).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " kg";
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const date = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const shift = (s, n) => { const d = date(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());
const short = s => date(s).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const MEALS = [["f", "Frühstück"], ["m", "Mittagessen"], ["a", "Abendessen"], ["s", "Snacks"]];
const icon = d => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const PICS = { // Tasse, Suppenschüssel, Speiseglocke, Apfel
  f: "M4 9h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM16 10h2a2.500 2.500 0 0 1 0 5h-2M8 3v3M12 3v3",
  m: "M3 12h18a9 9 0 0 1-5 8H8a9 9 0 0 1-5-8zM9 9c-1-2 1-3 0-5M14 9c-1-2 1-3 0-5",
  a: "M4 16a8 8 0 0 1 16 0zM2.500 19.500h19M12 8V6M10.500 5.500h3",
  s: "M12 8c-2-1.500-7-1.500-7 4 0 4 3 8 5 8 1 0 1-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8 0-5.500-5-5.500-7-4zM12 8c0-2 1-4 3-5" };
const mealNow = () => { const h = new Date().getHours(); return h < 11 ? "f" : h < 15 ? "m" : h < 17 ? "s" : h < 22 ? "a" : "s"; };

/* ---------- Speicher: privat pro Person in db, sonst nur in diesem Browser ---------- */
const S = { profile: null, entries: {}, weights: {}, foods: {} };
let db = null, base = "", ready = false, from = shift(today(), -90), offEntries = null;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch {} } };
let people = [{ id: "", name: "Person 1" }]; try { const l = JSON.parse(store.get("kalorien-personen")); if (Array.isArray(l) && l.length) people = l; } catch {}
const me = people.find(p => p.id === (store.get("kalorien-aktiv") || "")) || people[0];
const LS = "kalorien-v1" + (me.id ? "-" + me.id : "");
const status = t => { $("status").hidden = !t; $("status").textContent = t || ""; };
const path = (list, id) => list === "profile" ? `${base}/profile` : `${base}/lists/${list}/${id}`;
const queue = {};
async function put(list, id, val) { // val null = löschen
  if (!ready) { toast("Noch nicht geladen, bitte kurz warten."); return false; }
  const old = list === "profile" ? S.profile : S[list][id];
  const apply = v => { if (list === "profile") S.profile = v; else if (v) S[list][id] = v; else delete S[list][id]; render(); };
  apply(val);
  if (!db) { try { localStorage.setItem(LS, JSON.stringify(S)); return true; } catch { apply(old); toast("Speichern hat nicht geklappt."); return false; } }
  const p = path(list, id);
  const job = (queue[p] || Promise.resolve()).catch(() => {}).then(() => val ? db.doc(p).set(val) : db.doc(p).delete());
  queue[p] = job;
  try { await job; return true; } catch { apply(old || null); toast("Speichern hat nicht geklappt. Bitte noch einmal versuchen."); return false; }
}
function watchEntries() {
  offEntries?.();
  offEntries = db.collection(`${base}/lists/entries`).where("day", ">=", from).onSnapshot(s => { S.entries = {}; s.docs.forEach(d => S.entries[d.id] = d.data()); got("entries"); }, fail);
}
const need = new Set(["entries", "weights", "foods", "profile"]);
let timer;
function got(k) { need.delete(k); if (!need.size && !ready) { ready = true; clearTimeout(timer); status(""); fillProfile(); } render(); }
function fail() { clearTimeout(timer); status("Deine Daten konnten nicht geladen werden. Bitte die Seite neu öffnen."); }
function loadLocal() { try { Object.assign(S, { profile: null, entries: {}, weights: {}, foods: {} }, JSON.parse(store.get(LS) || "{}")); } catch {} }
addEventListener("storage", e => { if (ready && !db && e.key === LS) { loadLocal(); fillProfile(); render(); } });
async function boot() {
  timer = setTimeout(() => status("Das Laden dauert länger als sonst. Eintragen geht, sobald die Daten da sind."), 10000);
  let id = null;
  try {
    if (window.claude?.use) {
      const [d, u] = await Promise.all([claude.use("db"), claude.use("user")]);
      if (d && u) { id = await u.id(); if (id) db = d; }
    }
  } catch { return fail(); }
  if (!db) {
    loadLocal();
    ready = true; clearTimeout(timer); fillProfile(); render();
    status(""); $("daten").hidden = false; drawPeople(); return;
  }
  base = "data/users/" + id;
  watchEntries();
  for (const l of ["weights", "foods"]) db.collection(`${base}/lists/${l}`).onSnapshot(s => { S[l] = {}; s.docs.forEach(d => S[l][d.id] = d.data()); got(l); }, fail);
  db.doc(`${base}/profile`).onSnapshot(s => { if (!s.exists && s.metadata?.fromCache) return; S.profile = s.exists ? s.data() : null; got("profile"); }, fail);
}
let sample = null, aiImg = false, aiWeb = false;
async function bootAI() {
  if (window.claude) {
    try { sample = await window.claude.use?.("sample"); const l = sample && await sample.limits(); aiImg = !!l?.images; aiWeb = !!l?.webSearch; } catch { sample = null; }
  } else { sample = store.get(KI) ? eigeneKI : null; aiImg = !!sample; }
  drawAI();
}
function drawAI() {
  const on = !!(sample && aiImg), local = !window.claude;
  document.querySelectorAll("[data-ai]").forEach(e => e.hidden = !on);
  $("ki").hidden = !local; $("ki-go").hidden = !local || on; $("ki-off").hidden = on; $("ki-on").hidden = !on;
}
/* Fotos ohne Claude-Konto auswerten: eigener API-Schlüssel, nur in diesem Browser gespeichert */
const KI = "kalorien-ki", MODEL = "claude-opus-5-6";
const zahl = { type: "number" }, SCHEMA = { type: "object", additionalProperties: false, required: ["name", "kcal", "protein", "carbs", "fat", "portion", "parts"],
  properties: { name: { type: "string" }, kcal: { type: ["number", "null"] }, protein: zahl, carbs: zahl, fat: zahl, portion: zahl, parts: { type: "string", description: "Nur bei Mahlzeiten: erkannte Bestandteile mit Menge, sonst leer" } } };
let sdk = null;
function loadSDK() {
  return sdk ||= new Promise((ok, no) => { const s = document.createElement("script"); s.src = "anthropic.min.js?v=1.25.0"; s.onload = () => ok(globalThis.Anthropic); s.onerror = () => { s.remove(); sdk = null; no(Object.assign(new Error("SDK"), { code: "offline" })); }; document.head.append(s); });
}
// Aus dem Browser nimmt Anthropic den Schlüssel nur im Feld x-api-key an. Das SDK würde ihn sonst als Authorization schicken (401).
const client = async key => new (await loadSDK())({ apiKey: null, authToken: null, defaultHeaders: { "X-Api-Key": key }, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 90000 });
function kiCode(e) {
  if (e?.code) return e.code; const A = globalThis.Anthropic; if (!A) return "";
  if (/CORS requests are not allowed/i.test(e?.message || "")) return "cors";
  if (e?.status === 400 && /workspace/i.test(e.message)) return "workspace";
  if (e instanceof A.AuthenticationError || e instanceof A.PermissionDeniedError) return "key";
  if (e?.status === 402 || (A.EnforcedSpendLimitReachedError && e instanceof A.EnforcedSpendLimitReachedError) || e?.type === "billing_error" || /credit balance|spend limit|usage limit/i.test(e?.message || "")) return "money";
  if (e instanceof A.RateLimitError) return "rate_limited";
  if (e instanceof A.APIConnectionError) return "offline";
  return e?.status >= 500 ? "busy" : "";
}
const eigeneKI = {
  async json(prompt, { images }) {
    try {
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.onerror = no; r.readAsDataURL(images[0]); });
      const r = await (await client(store.get(KI))).beta.messages.create({
        model: MODEL, max_tokens: 8000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
        output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
        messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data } }, { type: "text", text: prompt }] }]
      });
      if (r.stop_reason !== "end_turn") throw new Error(r.stop_reason);
      return JSON.parse(r.content.filter(b => b.type === "text").map(b => b.text).join(""));
    } catch (e) { throw Object.assign(new Error("KI"), { code: kiCode(e) }); }
  }
};
const grund = e => `${e?.status || ""} ${e?.error?.error?.message || e?.message || ""}`.trim().slice(0, 200);
const kiMsg = t => { $("ki-msg").textContent = t; $("ki-msg").hidden = !t; };
// Holt den Schlüssel aus dem Eingefügten: ohne Leerzeichen, unsichtbare Zeichen, Anführungszeichen oder Text davor
const keyFrom = t => { const x = t.replace(/[^\x21-\x7e]/g, ""), i = x.indexOf("sk-ant-"); return i < 0 ? "" : x.slice(i).replace(/["'`,;]+.*$/, ""); };
$("ki-form").onsubmit = async e => {
  e.preventDefault(); const key = keyFrom($("ki-key").value), b = $("ki-save");
  // Welche Schlüsselarten gelten, entscheidet Anthropic. Hier nur offensichtlich Falsches abfangen.
  if (/^sk-ant-(admin|oat)/.test(key)) return kiMsg("Diese Schlüsselart kann keine Fotos auswerten. Erstelle auf platform.claude.com über „Woanders“ einen API-Schlüssel.");
  if (!key) return kiMsg("Im Feld steht kein Schlüssel, der mit „sk-ant-“ beginnt. Tippe auf „Schlüssel anzeigen“ und prüfe, was eingefügt wurde.");
  b.disabled = true; kiMsg("Schlüssel wird geprüft …");
  try {
    let note = "";
    try { await (await client(key)).models.retrieve(MODEL); } // kostenlos, prüft nur den Zugang
    catch (x) { if (![403, 404].includes(x?.status)) throw x; note = "Gespeichert. Vorab prüfen ließ sich der Schlüssel nicht, das zeigt erst das erste Foto."; }
    if (!store.set(KI, key)) return kiMsg("Der Schlüssel ließ sich in diesem Browser nicht speichern.");
    $("ki-key").value = ""; $("ki-show").checked = false; $("ki-key").type = "password"; kiMsg(note); await bootAI(); toast("Foto-Schätzung ist eingerichtet."); $("ki-h").focus();
  } catch (x) { kiMsg(({ key: `Anthropic lehnt diesen Schlüssel ab. Eingefügt sind ${key.length} Zeichen, am Ende „${key.slice(-4)}“. Stimmt das mit dem Original überein, ist er abgelaufen, deaktiviert oder gelöscht. Antwort von Anthropic: ${grund(x)}`, cors: aiText.cors, workspace: aiText.workspace, money: aiText.money, busy: aiText.busy, rate_limited: aiText.busy, offline: "Anthropic ist gerade nicht erreichbar. Prüfe deine Internetverbindung und versuch es noch einmal." })[kiCode(x)] || `Der Schlüssel konnte nicht geprüft werden. Versuch es in ein paar Minuten noch einmal. Antwort: ${grund(x)}`); }
  finally { b.disabled = false; }
};
/* Schlüssel per QR-Code auf ein anderes Gerät bringen: Gerät A zeigt ihn, Gerät B scannt ihn. Nichts davon geht über das Internet. */
let qrTimer = 0, kiStream = null;
function qrHide() { clearTimeout(qrTimer); $("ki-qr").hidden = true; $("ki-cv").width = 0; $("ki-share").textContent = "Auf anderes Gerät übertragen"; $("ki-share").setAttribute("aria-expanded", "false"); }
function qrStop() { kiStream?.getTracks().forEach(t => t.stop()); kiStream = null; $("ki-vid").srcObject = null; $("ki-cam").hidden = true; $("ki-scan").textContent = "QR-Code vom anderen Gerät scannen"; }
function kiEnd() { if (!$("ki-qr").hidden) qrHide(); if (kiStream) qrStop(); }
$("ki-share").onclick = async () => {
  if (!$("ki-qr").hidden) return qrHide(); kiMsg("");
  try {
    await loadZXing(); const Z = window.ZXing, q = Z.QRCodeEncoder.encode("CaloriFit:" + store.get(KI), Z.QRCodeDecoderErrorCorrectionLevel.M).getMatrix();
    const n = q.getWidth(), u = 8, cv = $("ki-cv"), g = cv.getContext("2d"); cv.width = cv.height = (n + 8) * u; g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = "#000";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.get(x, y)) g.fillRect((x + 4) * u, (y + 4) * u, u, u);
    $("ki-qr").hidden = false; $("ki-share").textContent = "QR-Code ausblenden"; $("ki-share").setAttribute("aria-expanded", "true"); $("ki-qr").scrollIntoView({ block: "nearest" });
    clearTimeout(qrTimer); qrTimer = setTimeout(qrHide, 120000);
  } catch { kiMsg("Der QR-Code konnte nicht erstellt werden. Prüfe deine Internetverbindung und versuch es noch einmal."); }
};
$("ki-scan").onclick = async () => {
  if (kiStream) { qrStop(); return kiMsg(""); } kiMsg("Kamera startet …"); $("ki-scan").disabled = true; let s, det = null;
  try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } }); }
  catch { return kiMsg("Die Kamera ist nicht verfügbar. Erlaube CaloriFit den Zugriff in den Einstellungen deines Handys oder füge den Schlüssel von Hand ein."); }
  finally { $("ki-scan").disabled = false; }
  if (tab !== "profil" || dlg.open) return s.getTracks().forEach(t => t.stop());
  kiStream = s; const v = $("ki-vid"); v.srcObject = s; $("ki-cam").hidden = false; $("ki-scan").textContent = "Kamera stoppen"; kiMsg("Halte den QR-Code vom anderen Gerät in den Rahmen."); $("ki-cam").scrollIntoView({ block: "center" });
  try { await v.play(); try { if ((await BarcodeDetector.getSupportedFormats()).includes("qr_code")) det = new BarcodeDetector({ formats: ["qr_code"] }); } catch {} if (!det) await loadZXing(); }
  catch { if (kiStream === s) { qrStop(); kiMsg("Der Scanner konnte nicht geladen werden. Füge den Schlüssel bitte von Hand ein."); } return; }
  const cv = document.createElement("canvas"), g = cv.getContext("2d", { willReadFrequently: true });
  while (kiStream === s) {
    if (dlg.open) return kiEnd();
    if (v.videoWidth) {
      cv.width = v.videoWidth; cv.height = v.videoHeight; g.drawImage(v, 0, 0); let t = "";
      if (det) try { t = (await det.detect(cv))[0]?.rawValue || ""; } catch { det = null; try { await loadZXing(); } catch { qrStop(); return kiMsg("Der Scanner konnte nicht geladen werden. Füge den Schlüssel bitte von Hand ein."); } }
      else try { const Z = window.ZXing; t = new Z.QRCodeReader().decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))).getText(); } catch {}
      if (kiStream !== s) return;
      if (t && keyFrom(t)) { qrStop(); $("ki-key").value = keyFrom(t); return $("ki-form").requestSubmit(); }
      if (t) kiMsg("Das ist nicht der richtige QR-Code. Öffne auf dem anderen Gerät in CaloriFit „Bedarf“ und dort „Auf anderes Gerät übertragen“.");
    }
    await new Promise(r => setTimeout(r, 160));
  }
};
$("ki-show").onchange = e => { $("ki-key").type = e.target.checked ? "text" : "password"; };
$("ki-del").onclick = () => { qrHide(); store.del(KI); kiMsg(""); bootAI(); toast("Schlüssel von diesem Gerät entfernt."); $("ki-h").focus(); };
$("ki-go").onclick = () => { dlg.close(); tab = "profil"; fillProfile(); render(); $("ki").scrollIntoView(); $("ki-h").focus({ preventScroll: true }); };
// Beiliegender Produktkatalog (Barcode;Name;kcal;Eiweiß;KH;Fett;Portion), falls vorhanden
let katalog = null;
async function loadCatalog() {
  if (katalog) return katalog;
  const m = new Map();
  try { const r = await fetch("produkte.csv" + (window.claude ? "" : "?v=" + VERSION)); if (r.ok) for (const z of (await r.text()).split("\n").slice(1)) { const [c, n, k, p, h, f, g] = z.split(";"); if (n) m.set(c, { id: "k" + c, code: c, n, k: +k, p: +p, c: +h, f: +f, g: +g || 100 }); } } catch {}
  return katalog = m;
}

/* ---------- Bedarf ---------- */
const lastWeight = () => { const k = Object.keys(S.weights).sort(); return k.length ? S.weights[k.at(-1)].kg : null; };
function calc(p, w) {
  const bmr = 10 * w + 6.25 * p.cm - 5 * p.age + (p.sex === "m" ? 5 : -161), tdee = bmr * p.act;
  const bmi = w / (p.cm / 100) ** 2, notes = []; let rate = p.rate;
  if (p.age < 18 && rate < 0) { rate = 0; notes.push("Unter 18 rechnet die App kein Abnehmziel. Besprich das bitte mit einer Kinderärztin oder einem Kinderarzt."); }
  if (bmi < 18.5 && rate < 0) { rate = 0; notes.push("Dein Gewicht liegt schon unter dem Normalbereich. Deshalb zeigt die App den Bedarf zum Halten."); }
  if (rate < 0 && p.goal && w <= p.goal) { rate = 0; notes.push("Zielgewicht erreicht: Ab jetzt gilt der Bedarf zum Halten."); }
  if (rate > 0 && p.goal && w >= p.goal) { rate = 0; notes.push("Zielgewicht erreicht: Ab jetzt gilt der Bedarf zum Halten."); }
  let goal = tdee + rate * 1100; const min = p.sex === "m" ? 1500 : 1200;
  if (rate < 0 && goal < min) { goal = Math.min(min, tdee); notes.push(`Weniger als ${fmt(min)} kcal schlägt die App nicht vor. Das Abnehmen geht dadurch etwas langsamer.`); }
  if (p.own) goal = p.own;
  goal = Math.round(goal / 10) * 10;
  const prot = Math.min(1.6 * Math.min(w, 25 * (p.cm / 100) ** 2), goal * .3 / 4), fat = goal * .3 / 9;
  return { bmr, tdee, bmi, goal, rate, notes, p: prot, f: fat, c: (goal - prot * 4 - fat * 9) / 4 };
}
const plan = () => S.profile ? calc(S.profile, lastWeight() ?? S.profile.kg) : null;

/* ---------- Anzeige ---------- */
let tab = "heute", picked = null; // picked null = heute
const day = () => picked || today();
let byDay = null; // Einträge nach Tag, wird bei jedem Zeichnen neu aufgebaut
const ofDay = d => {
  if (!byDay) { byDay = new Map(); for (const x of Object.entries(S.entries)) { const l = byDay.get(x[1].day); l ? l.push(x) : byDay.set(x[1].day, [x]); } for (const l of byDay.values()) l.sort((a, b) => a[1].at - b[1].at); }
  return byDay.get(d) || [];
};
const total = l => l.reduce((t, [, e]) => { for (const x of "kpcf") t[x] += e[x] || 0; return t; }, { k: 0, p: 0, c: 0, f: 0 });
function render() {
  if (tab !== "profil") kiEnd();
  byDay = null;
  document.querySelectorAll("[data-tab]").forEach(b => b.dataset.tab === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  for (const t of ["heute", "verlauf", "profil"]) $(t).hidden = t !== tab;
  if (tab === "heute") { drawDay(); drawRemind(); } if (tab === "verlauf") drawWeight(); if (tab === "profil") { drawResult(); if (!$("daten").hidden) drawPeople(); }
}
function drawDay() {
  const d = day(), t = today(), pl = plan(), list = ofDay(d), s = total(list);
  $("dayname").textContent = d === t ? "Heute" : d === shift(t, -1) ? "Gestern" : date(d).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "long" });
  $("next").disabled = shift(d, 7 - (date(d).getDay() + 6) % 7) > t;
  const left = pl ? pl.goal - Math.round(s.k) : 0, over = pl && left < 0;
  const head = pl ? fmt(Math.abs(left)) : fmt(s.k), sub = pl ? (over ? "kcal über dem Ziel" : "kcal übrig") : "kcal gegessen";
  $("ring").setAttribute("aria-label", `${head} ${sub}`); $("r-num").textContent = head; $("r-sub").textContent = sub;
  // Jede Mahlzeit belegt ihren Anteil am Tagesziel; ohne Ziel oder darüber teilt sich der volle Ring auf
  const full = Math.max(pl && !over ? pl.goal : s.k, 1); let pos = 0;
  for (const [m] of MEALS) {
    const part = total(list.filter(([, e]) => e.meal === m)).k / full * 100, c = $("r-" + m);
    c.style.opacity = part > 0 ? 1 : 0; c.style.strokeDasharray = `${Math.max(.01, part - 3.4)} 200`; c.style.strokeDashoffset = -(pos + Math.min(1.7, part / 2)); pos += part;
  }
  const mon = shift(d, -((date(d).getDay() + 6) % 7));
  $("days").innerHTML = [0, 1, 2, 3, 4, 5, 6].map(n => { const x = shift(mon, n), k = total(ofDay(x)).k, p = Math.min(100, k / (pl?.goal || k || 1) * 100), dt = date(x);
    return `<button data-day="${x}" ${x > t ? "disabled" : ""} ${x === d ? 'aria-current="date"' : ""} aria-label="${dt.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}, ${fmt(k)} kcal">${dt.toLocaleDateString("de-DE", { weekday: "short" })}<span><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" stroke="#ffffff30"/>${k > 0 ? `<circle cx="18" cy="18" r="16" stroke="#fff" pathLength="100" stroke-dasharray="${p.toFixed(1)} 200" transform="rotate(-90 18 18)"/>` : ""}</svg>${dt.getDate()}</span></button>`; }).join("");
  $("sum").innerHTML = pl ? `<span><b>${fmt(s.k)}</b>kcal gegessen</span><span><b>${fmt(pl.goal)}</b>kcal Tagesziel</span>` : "";
  $("macros").innerHTML = [["Eiweiß", "p"], ["Kohlenhydrate", "c"], ["Fett", "f"]].map(([n, x]) => `<div><div class="row sp"><span>${n}</span><b>${fmt(s[x])}${pl ? " / " + fmt(pl[x]) : ""} g</b></div><div class="bar"><i style="width:${pl ? Math.min(100, s[x] / pl[x] * 100) : 0}%"></i></div></div>`).join("");
  $("start").hidden = !!pl || !ready; $("hero").classList.toggle("first", ready && !pl && !list.length); $("macros").hidden = !pl && !list.length;
  $("ios").hidden = !!db || !!window.claude || !/iPhone|iPad/.test(navigator.userAgent) || !!navigator.standalone;
  $("meals").innerHTML = MEALS.map(([m, n]) => { const l = list.filter(([, e]) => e.meal === m); return `<section><div class="meal${l.length ? "" : " none"}"><span class="pic" style="--c:var(--${m})">${icon(PICS[m])}</span><h2>${n}</h2><b>${fmt(total(l).k)} kcal</b><button data-add="${m}" aria-label="Zu ${n} hinzufügen">${icon("M12 5v14M5 12h14")}</button></div>${l.map(([id, e]) => `<button class="item" data-edit="${esc(id)}"><span>${esc(e.n)}<small>${e.unit === "g" ? fmt(e.amt, 1) + " g" : fmt(e.amt, 2) + " Portion" + (e.amt === 1 ? "" : "en")}</small></span><b>${fmt(e.k)} kcal</b></button>`).join("")}${l.length > 1 ? `<button class="txt merge" data-merge="${m}" aria-label="${n}: Einträge zusammenfassen">Zusammenfassen</button>` : ""}</section>`; }).join("");
}
function drawWeight() {
  const ks = Object.keys(S.weights).sort(), w = lastWeight(), p = S.profile;
  $("wnow").textContent = w ? kg(w) : "–";
  if (document.activeElement !== $("w-day") && !$("w-day").value) $("w-day").value = today();
  $("w-day").max = today();
  let say = "Trag dein Gewicht ein, am besten morgens vor dem Frühstück.";
  if (w) {
    const first = S.weights[ks[0]].kg, d = w - first; say = ks.length > 1 ? `${d > 0 ? "+" : d < 0 ? "−" : "±"}${kg(Math.abs(d))} seit ${short(ks[0])}` : "Erster Wert gespeichert.";
    if (p?.goal) { const r = Math.abs(w - p.goal); say += r < .05 ? ". Zielgewicht erreicht." : `, noch ${kg(r)} bis zum Ziel`; }
  }
  $("wsay").textContent = say; drawTrend();
  $("wlist").innerHTML = ks.length ? ks.slice(-12).reverse().map(k => `<div class="item"><span>${date(k).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "long" })}</span><span class="row"><b>${kg(S.weights[k].kg)}</b><button class="txt" data-delw="${esc(k)}" aria-label="Gewicht vom ${short(k)} löschen">Löschen</button></span></div>`).join("") : `<p class="soft">Noch keine Gewichte gespeichert.</p>`;
  drawChart();
  const pl = plan(), days = [6, 5, 4, 3, 2, 1, 0].map(n => { const d = shift(today(), -n); return [d, total(ofDay(d)).k, MEALS.map(([m]) => [m, total(ofDay(d).filter(([, e]) => e.meal === m)).k])]; }), used = days.filter(x => x[1] > 0), mx = Math.max(pl?.goal || 0, ...days.map(x => x[1]), 1);
  $("weeksay").textContent = used.length ? `Im Schnitt ${fmt(used.reduce((a, x) => a + x[1], 0) / used.length)} kcal an ${used.length} ${used.length === 1 ? "Tag" : "Tagen"} mit Einträgen${pl ? `. Gestrichelt: dein Ziel, ${fmt(pl.goal)} kcal` : ""}` : "In den letzten 7 Tagen ist nichts eingetragen.";
  $("week").innerHTML = (pl ? `<hr style="--y:${(23.5 + pl.goal / mx * 144).toFixed(1)}px">` : "") + days.map(([d, k, ms]) => `<div>${k ? `<span>${fmt(k)}</span>` : ""}<i style="height:${k / mx * 72}%">${ms.map(([m, v]) => v ? `<u style="flex-grow:${v / k};background:var(--${m})"></u>` : "").join("")}</i>${date(d).toLocaleDateString("de-DE", { weekday: "short" })}</div>`).join("");
}
// Ausgleichsgerade über die letzten 28 Tage: kg pro Woche, samt Unsicherheit durch die täglichen Schwankungen
function trend() {
  const ks = Object.keys(S.weights).sort().filter(k => k > shift(today(), -28)), n = ks.length; if (n < 4) return null;
  const x = ks.map(k => Math.round((date(k) - date(ks[0])) / 864e5)), y = ks.map(k => S.weights[k].kg), mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n;
  if (x[n - 1] < 13) return null;
  const sxx = x.reduce((a, b) => a + (b - mx) ** 2, 0), b = x.reduce((a, v, i) => a + (v - mx) * (y[i] - my), 0) / sxx;
  const rest = y.reduce((a, v, i) => a + (v - my - b * (x[i] - mx)) ** 2, 0);
  return { rate: b * 7, se: Math.sqrt(rest / (n - 2) / sxx) * 7, now: my + b * (x[n - 1] - mx), last: ks[n - 1] };
}
function drawTrend() {
  const t = trend(), p = S.profile, pl = plan(), say = (h, l = []) => { $("trend-h").textContent = h; $("trend-t").textContent = l.join(" "); };
  $("trend").hidden = !Object.keys(S.weights).length;
  if (!t) return say("Trend kommt noch", ["Dafür braucht die App mindestens 4 Werte, verteilt über zwei Wochen innerhalb der letzten 28 Tage."]);
  const a = Math.abs(t.rate), sure = a > 2 * t.se, want = pl?.rate || 0, fast = t.rate < -Math.max(1, t.now * .01), l = [];
  if (a < .1 && t.se < .15) { say("Trend: Gewicht stabil", [want ? `Dein Plan ist ${fmt(Math.abs(want), 2)} kg pro Woche ${want < 0 ? "abnehmen" : "zunehmen"}. Bleibt es zwei weitere Wochen so, prüfe, ob alles eingetragen ist, auch Getränke, Öl und Snacks.` : pl ? "Das passt zu deinem Ziel, das Gewicht zu halten." : ""]); return; }
  if (!sure || a < .1) return say("Trend: noch nicht eindeutig", ["Die täglichen Schwankungen sind größer als die Veränderung. Mit weiteren Werten wird es klarer."]);
  if (fast) l.push("Das ist sehr schnell. In den ersten Wochen ist das oft Wasser. Hält es an, iss etwas mehr, und nimmst du ungewollt ab, sprich mit deiner Ärztin oder deinem Arzt.");
  else if (want) {
    const same = Math.sign(want) === Math.sign(t.rate), diff = a - Math.abs(want), tol = Math.max(.15, 1.5 * t.se), plan_ = `${`${fmt(Math.abs(want), 2)} kg`} pro Woche`;
    l.push(!same ? `Geplant war ${want < 0 ? "abnehmen" : "zunehmen"}, ${plan_}.` : Math.abs(diff) <= tol ? `Das passt zu deinem Plan von ${plan_}.` : `Das ist ${diff > 0 ? "schneller" : "langsamer"} als dein Plan von ${plan_}.`);
  } else if (pl) l.push("Dein Tagesziel ist darauf ausgelegt, das Gewicht zu halten.");
  // Prognose nur Richtung Ziel, nur für Erwachsene und nicht ins Untergewicht
  const left = p?.goal ? p.goal - t.now : 0, wk = left / t.rate;
  if (want && !fast && p.age >= 18 && Math.sign(want) === Math.sign(t.rate) && wk > .5 && wk <= 104 && (want > 0 || p.goal / (p.cm / 100) ** 2 >= 18.5))
    l.push(`Geht es so weiter, erreichst du ${kg(p.goal)} ${wk < 8 ? `in ungefähr ${Math.round(wk) < 2 ? "einer Woche" : Math.round(wk) + " Wochen"}` : `ungefähr im ${date(shift(t.last, Math.round(wk * 7))).toLocaleDateString("de-DE", { month: "long", year: "numeric" })}`}.`);
  say(`Trend: ${kg(a)} ${t.rate < 0 ? "weniger" : "mehr"} pro Woche`, l);
}
function drawChart() {
  const svg = $("chart"), W = svg.clientWidth, H = 270; if (!W) return;
  const ks = Object.keys(S.weights).sort().filter(k => k >= shift(today(), -180)), goal = S.profile?.goal;
  $("chartnote").textContent = "";
  if (!ks.length) { svg.innerHTML = `<path d="M10 ${H - 30}H${W - 10}" stroke="var(--line)" stroke-width="2"/><text x="${W / 2}" y="${H / 2}" text-anchor="middle">Hier erscheint deine Kurve.</text>`; return; }
  const v = ks.map(k => S.weights[k].kg), t = ks.map(k => date(k).getTime()), all = goal ? [...v, goal] : v;
  let lo = Math.floor(Math.min(...all) - 1), hi = Math.ceil(Math.max(...all) + 1); const step = Math.max(1, Math.ceil((hi - lo) / 5));
  const X = x => t.length < 2 ? W / 2 : 44 + (x - t[0]) / (t.at(-1) - t[0]) * (W - 62), Y = y => 14 + (hi - y) / (hi - lo) * (H - 50);
  const avg = t.map((x, i) => { const l = v.filter((_, j) => t[j] <= x && t[j] > x - 7 * 864e5); return l.reduce((a, b) => a + b, 0) / l.length; });
  let o = ""; for (let y = lo; y <= hi; y += step) o += `<path d="M40 ${Y(y)}H${W - 8}" stroke="var(--line)"/><text x="32" y="${Y(y) + 4}" text-anchor="end">${y}</text>`;
  if (goal) o += `<path d="M40 ${Y(goal)}H${W - 8}" stroke="var(--ink)" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/><text x="${W - 8}" y="${Y(goal) - 7}" text-anchor="end" style="fill:var(--ink)">Ziel ${esc(fmt(goal, 1))}</text>`;
  if (t.length > 1) o += `<path d="M${X(t[0])} ${H - 36}${t.map((x, i) => `L${X(x)} ${Y(avg[i])}`).join("")}L${X(t.at(-1))} ${H - 36}Z" fill="var(--mint)" opacity=".18"/><polyline points="${t.map((x, i) => X(x) + "," + Y(avg[i])).join(" ")}" fill="none" stroke="var(--btn)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  o += t.map((x, i) => `<circle cx="${X(x)}" cy="${Y(v[i])}" r="3" fill="var(--soft)"><title>${short(ks[i])}: ${kg(v[i])}</title></circle>`).join("");
  o += t.length < 2 ? `<text x="${W / 2}" y="${H - 8}" text-anchor="middle">${short(ks[0])}</text>` : `<text x="44" y="${H - 8}">${short(ks[0])}</text><text x="${W - 8}" y="${H - 8}" text-anchor="end">${short(ks.at(-1))}</text>`;
  svg.innerHTML = o; if (t.length > 1) $("chartnote").textContent = "Punkte: gewogen. Linie: Schnitt über 7 Tage, der die täglichen Schwankungen glättet.";
}
const chartRO = new ResizeObserver(() => tab === "verlauf" && drawChart()); chartRO.observe($("chart"));

/* ---------- Fehler direkt am Feld ---------- */
function clearErr(el) { el.removeAttribute("aria-invalid"); el.removeAttribute("aria-describedby"); $(el.id + "-msg")?.remove(); }
function fieldErr([id, text]) {
  const el = $(id); el.closest("form").querySelectorAll("[aria-invalid]").forEach(clearErr);
  const m = document.createElement("span"); m.id = id + "-msg"; m.className = "ferr"; m.setAttribute("role", "alert"); m.textContent = text;
  el.after(m); el.setAttribute("aria-invalid", "true"); el.setAttribute("aria-describedby", m.id); el.focus();
}
document.addEventListener("input", e => { if (e.target.getAttribute("aria-invalid")) clearErr(e.target); });

/* ---------- Profil ---------- */
let dirty = false;
const P = ["age", "cm", "kg", "goal", "own"];
function fillProfile() { const p = S.profile; if (!p || dirty) return; for (const k of P) $("p-" + k).value = p[k] ? String(p[k]).replace(".", ",") : ""; const w = lastWeight(); if (w) $("p-kg").value = String(w).replace(".", ","); for (const k of ["sex", "act", "rate"]) $("p-" + k).value = String(p[k]); }
function readProfile() {
  const p = { sex: $("p-sex").value, act: +$("p-act").value, rate: +$("p-rate").value }; for (const k of P) p[k] = num($("p-" + k).value);
  if (!(p.age >= 14 && p.age <= 100)) return ["p-age", "Bitte ein Alter zwischen 14 und 100 eingeben."];
  if (!(p.cm >= 120 && p.cm <= 230)) return ["p-cm", "Bitte in cm eingeben, zum Beispiel 175."];
  if (!(p.kg >= 30 && p.kg <= 350)) return ["p-kg", "Bitte in kg eingeben, zum Beispiel 78,4."];
  if (isNaN(p.goal)) p.goal = null; if (isNaN(p.own)) p.own = null;
  if (p.goal !== null) {
    const min = 18.5 * (p.cm / 100) ** 2;
    if (!(p.goal >= 30 && p.goal <= 350)) return ["p-goal", "Bitte ein Zielgewicht in kg eingeben oder das Feld leer lassen."];
    if (p.rate <= 0 && p.goal < min) return ["p-goal", `Bei deiner Größe beginnt der Normalbereich bei ${kg(min)}. Bitte wähle kein niedrigeres Ziel.`];
    if (p.rate < 0 && p.goal > p.kg || p.rate > 0 && p.goal < p.kg) return ["p-goal", p.rate < 0 ? "Zum Abnehmen muss das Zielgewicht unter deinem Gewicht liegen." : "Zum Zunehmen muss das Zielgewicht über deinem Gewicht liegen."];
  }
  if (p.own !== null && !(p.own >= 1200 && p.own <= 6000)) return ["p-own", "Das eigene Tagesziel muss zwischen 1.200 und 6.000 kcal liegen."];
  return p;
}
function drawResult() {
  const p = readProfile(), r = $("result");
  if (Array.isArray(p)) { r.innerHTML = `<h2>Dein Tagesziel</h2><p>${["age", "cm", "kg"].some(k => !$("p-" + k).value.trim()) ? "Füll Alter, Größe und Gewicht aus, dann steht hier dein Bedarf." : esc(p[1])}</p>`; return; }
  const c = calc(p, p.kg);
  let eta = ""; if (p.goal && c.rate && !p.own) { const wk = Math.abs(p.kg - p.goal) / Math.abs((c.goal - c.tdee) / 1100); if (isFinite(wk) && wk > 0) eta = `<p>Bei diesem Tempo erreichst du ${kg(p.goal)} in etwa ${fmt(Math.ceil(wk))} Wochen.</p>`; }
  r.innerHTML = `<h2>Dein Tagesziel</h2><div><span class="big">${fmt(c.goal)}</span> kcal</div>${eta}<dl><dt>Grundumsatz in Ruhe</dt><dd>${fmt(c.bmr)} kcal</dd><dt>Verbrauch mit Bewegung</dt><dd>${fmt(c.tdee)} kcal</dd><dt>Eiweiß</dt><dd>${fmt(c.p)} g</dd><dt>Kohlenhydrate</dt><dd>${fmt(c.c)} g</dd><dt>Fett</dt><dd>${fmt(c.f)} g</dd><dt>BMI</dt><dd>${fmt(c.bmi, 1)}</dd></dl>${c.notes.map(n => `<p><b>${n}</b></p>`).join("")}<p style="font-size:14px">Schätzung nach der Mifflin-St.-Jeor-Formel. Mit jedem neuen Gewicht rechnet die App neu. In der Schwangerschaft, Stillzeit oder bei Krankheiten bitte ärztlich klären.</p>`;
}
$("pform").addEventListener("input", () => { dirty = true; drawResult(); });
$("pform").onsubmit = async e => {
  e.preventDefault(); const p = readProfile(); if (Array.isArray(p)) return fieldErr(p);
  if (!await put("profile", 0, p)) return; if (lastWeight() !== p.kg) await put("weights", today(), { kg: p.kg });
  dirty = false; tab = "heute"; render(); scrollTo(0, 0); toast("Tagesziel gespeichert.");
};
$("wform").onsubmit = async e => {
  e.preventDefault(); const w = num($("w-kg").value), d = $("w-day").value || today();
  if (!(w >= 30 && w <= 350)) return fieldErr(["w-kg", "Bitte ein Gewicht zwischen 30 und 350 kg eingeben."]);
  if (d > today()) return fieldErr(["w-day", "Das Datum darf nicht in der Zukunft liegen."]);
  const old = S.weights[d]; if (await put("weights", d, { kg: w })) { $("w-kg").value = ""; $("w-day").value = today(); fillProfile(); toast(`${kg(w)} gespeichert.`, () => put("weights", d, old || null)); }
};

/* ---------- Dialog ---------- */
const dlg = $("dlg"); let mode = "suche", food = null, editId = null, stream = null, scanId = 0;
$("weekkey").innerHTML = MEALS.map(([m, n]) => `<span><i style="--c:var(--${m})"></i>${n}</span>`).join("");
$("d-meal").innerHTML = MEALS.map(([v, n]) => `<option value="${v}">${n}</option>`).join("");
function show(m) {
  if (m !== "scan") stopCam(); mode = m;
  for (const x of ["suche", "scan", "eigen", "menge"]) $("m-" + x).hidden = x !== m;
  $("d-seg").hidden = m === "menge"; $("d-seg").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === m));
  if (m === "suche") hits();
}
function openAdd(meal, m = "suche") { if (!ready) return toast("Noch nicht geladen, bitte kurz warten."); editId = null; food = null; $("d-title").textContent = "Hinzufügen"; $("d-meal").value = meal || mealNow(); $("q").value = ""; msg(""); clearOwn(); show(m); if (!dlg.open) dlg.showModal(); }
const clearOwn = () => { $("m-eigen").reset(); $("e-note").textContent = ""; $("m-eigen").querySelectorAll("[aria-invalid]").forEach(clearErr); $("e-gl").hidden = false; };
dlg.addEventListener("close", () => { stopCam(); scanId++; setTimeout(() => { if (document.activeElement === document.body && tab === "heute") $("meals").querySelector(`[data-add="${$("d-meal").value}"]`)?.focus({ preventScroll: true }); }, 60); });
$("d-close").onclick = () => dlg.close();
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
$("d-seg").onclick = e => { const m = e.target.dataset.m; if (m) show(m); };
const own = () => Object.entries(S.foods).map(([id, f]) => ({ ...f, id, own: true }));
let shown = [], searchNo = 0;
const mealName = () => MEALS.find(([m]) => m === $("d-meal").value)[1];
// Einträge derselben Mahlzeit vom Tag davor, solange die Mahlzeit heute noch leer ist
const vortag = () => { const m = $("d-meal").value, of = d => ofDay(d).map(x => x[1]).filter(e => e.meal === m); return of(day()).length ? [] : of(shift(day(), -1)); };
async function nochmal(list, text) {
  const d = day(), meal = $("d-meal").value, at = Date.now(), ids = []; dlg.close();
  for (const [i, e] of list.entries()) { const id = uid(); if (!await put("entries", id, { ...e, day: d, meal, at: at + i })) break; ids.push(id); }
  if (ids.length === list.length) toast(text, async () => { for (const id of ids) await put("entries", id, null); });
}
async function hits() {
  const no = ++searchNo, norm = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), q = norm($("q").value.trim());
  let l;
  if (q) {
    const cat = q.length > 2 ? [...(await loadCatalog()).values()] : []; if (no !== searchNo) return;
    const ws = q.split(/\s+/); l = [...own(), ...BASIS, ...cat].filter(f => { const n = norm(f.n); return ws.every(w => n.includes(w)); });
    l.sort((a, b) => !!b.own - !!a.own || norm(b.n).startsWith(q) - norm(a.n).startsWith(q)); l = l.slice(0, 40);
  } else {
    // Zuletzt gegessen: erst was es zu dieser Mahlzeit gab, dann der Rest, jeweils das Neueste zuerst
    const seen = new Set(), m = $("d-meal").value; l = [];
    for (const e of Object.values(S.entries).sort((a, b) => (b.meal === m) - (a.meal === m) || b.at - a.at)) { if (seen.has(e.n)) continue; if (l.length > 7) break; seen.add(e.n); const u = e.unit === "g" ? 100 : 1, r = {}; for (const x of "kpcf") r[x] = e[x] / e.amt * u; l.push({ n: e.n, ...r, g: e.amt, unit: e.unit, last: e }); }
    for (const f of [...own().reverse(), ...BASIS]) if (l.length < 25 && !seen.has(f.n)) { seen.add(f.n); l.push(f); }
  }
  shown = l;
  const amtText = e => e.unit === "g" ? fmt(e.amt, 1) + " g" : fmt(e.amt, 2) + " Portion" + (e.amt === 1 ? "" : "en");
  const row = (f, i) => f.last ? `<div class="quick"><button class="item" data-hit="${i}"><span>${esc(f.n)}<small>${amtText(f.last)}</small></span><b>${fmt(f.last.k)} kcal</b></button><button data-quick="${i}" aria-label="${esc(f.n)}, ${amtText(f.last)}, sofort eintragen">${icon("M12 5v14M5 12h14")}</button></div>`
    : `<button class="item" data-hit="${i}"><span>${esc(f.n)}${f.own ? `<small>${f.aus ? esc(f.aus) : "Eigenes Lebensmittel"}</small>` : ""}</span><b>${fmt(f.k)} kcal <small>${f.unit === "x" ? "pro Portion" : "pro 100 g"}</small></b></button>`;
  const rows = l.map(row), nl = l.filter(f => f.last).length, y = q ? [] : vortag();
  $("hits").innerHTML = (y.length ? `<button data-copy class="copy"><span>${mealName()} ${day() === today() ? "von gestern" : "vom Vortag"} übernehmen<small>${esc(y.map(e => e.n).join(", "))}</small></span><b>${fmt(total(y.map(e => [0, e])).k)} kcal</b></button>` : "")
    + (nl ? `<h3>Zuletzt gegessen</h3>${rows.slice(0, nl).join("")}<h3>Weitere Lebensmittel</h3>` : "") + (rows.slice(nl).join("") || (q ? "<p>Nichts gefunden.</p>" : ""))
    + (q ? `<button data-new class="main" style="margin-top:10px">„${esc($("q").value.trim())}“ selbst eingeben</button>` : "");
}
$("q").oninput = hits; $("d-meal").onchange = () => { if (mode === "suche") hits(); };
$("hits").onclick = e => { const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.quick) { const e = shown[+b.dataset.quick].last; return nochmal([e], `${e.n}: ${fmt(e.k)} kcal eingetragen.`); }
  if ("copy" in b.dataset) { const l = vortag(); return nochmal(l, `${mealName()} übernommen: ${fmt(total(l.map(e => [0, e])).k)} kcal.`); }
  if ("new" in b.dataset) { const n = $("q").value.trim(); show("eigen"); $("e-name").value = n; $("e-k").focus(); } else amount(shown[+b.dataset.hit]); };
function amount(f, amt) {
  food = { ...f, unit: f.unit || "g" }; const g = food.unit === "g"; show("menge");
  $("g-name").textContent = f.n; $("g-per").textContent = `${fmt(f.k)} kcal pro ${g ? "100 g" : "Portion"}`; $("g-lab").textContent = g ? "Menge in g oder ml" : "Anzahl Portionen";
  $("g-amt").value = String(Math.round((amt ?? (g ? f.g || 100 : f.g || 1)) * 100) / 100).replace(".", ",");
  const po = f.g || 100; $("g-chips").innerHTML = (g ? [...new Set([po / 2, po, po * 2, 100])] : [.5, 1, 1.5, 2]).map(x => `<button type="button" data-g="${x}">${fmt(x, 1)}${g ? " g" : ""}</button>`).join("");
  $("g-save").textContent = editId ? "Änderung speichern" : "Eintragen"; $("g-del").hidden = !editId && !f.own; $("g-del").textContent = editId ? "Eintrag löschen" : "Eigenes Lebensmittel löschen"; $("g-back").hidden = !!editId; live();
}
const parts = a => { const q = a / (food.unit === "g" ? 100 : 1), r = {}; for (const x of "kpcf") r[x] = Math.round((food[x] || 0) * q * 10) / 10; return r; };
function live() { const a = num($("g-amt").value), ok = a > 0 && a <= 10000, r = ok ? parts(a) : {}; $("g-k").textContent = ok ? fmt(r.k) + " kcal" : "–"; $("g-m").textContent = ok ? `${fmt(r.p, 1)} g Eiweiß, ${fmt(r.c, 1)} g Kohlenhydrate, ${fmt(r.f, 1)} g Fett` : "Bitte eine Menge eingeben."; $("g-save").disabled = !ok; }
$("g-amt").oninput = live; $("g-chips").onclick = e => { if (e.target.dataset.g) { $("g-amt").value = e.target.dataset.g.replace(".", ","); live(); } };
$("g-back").onclick = () => show("suche");
$("g-del").onclick = () => { const id = editId || food.id, list = editId ? "entries" : "foods", old = S[list][id]; put(list, id, null); dlg.close(); toast(`${old?.n || "Eintrag"} gelöscht.`, () => put(list, id, old)); };
$("m-menge").onsubmit = async e => {
  e.preventDefault(); const amt = num($("g-amt").value); if (!(amt > 0 && amt <= 10000)) return;
  const old = editId && S.entries[editId], id = editId || uid(), v = { n: food.n, amt, unit: food.unit, ...parts(amt), meal: $("d-meal").value, day: old ? old.day : day(), at: old ? old.at : Date.now() };
  dlg.close(); if (await put("entries", id, v)) toast(old ? "Änderung gespeichert." : `${food.n}: ${fmt(v.k)} kcal eingetragen.`, () => put("entries", id, old || null));
};
$("e-mode").onchange = () => $("e-gl").hidden = $("e-mode").value === "1";
$("m-eigen").onsubmit = async e => {
  e.preventDefault(); const er = (id, t) => fieldErr(["e-" + id, t]);
  const v = {}; for (const x of "kpcf") { const s = $("e-" + x).value.trim(); v[x] = s ? num(s) : 0; if (!(v[x] >= 0)) return er(x, "Bitte eine Zahl eingeben."); }
  const g = $("e-mode").value === "100", po = num($("e-g").value), code = $("e-code").value.replace(/\D/g, "");
  if (!$("e-name").value.trim()) return er("name", "Bitte einen Namen eingeben.");
  if (g && v.k > 900) return er("k", "Mehr als 900 kcal pro 100 g gibt es nicht. Meinst du die ganze Portion?"); if (v.k > 10000) return er("k", "Das sind zu viele Kalorien.");
  if (g && v.p + v.c + v.f > 101) return er("p", "Eiweiß, Kohlenhydrate und Fett ergeben zusammen mehr als 100 g.");
  const f = { n: $("e-name").value.trim(), ...v, unit: g ? "g" : "x", g: g ? (po > 0 ? po : 100) : 1, ...(code ? { code } : {}) };
  const same = own().find(x => code && x.code === code), id = same?.id || uid();
  if (await put("foods", id, f)) amount({ ...f, id, own: true });
};

/* ---------- Scannen ---------- */
const msg = t => { $("scanmsg").hidden = !t; $("scanmsg").textContent = t; };
const valid = c => /^(\d{8}|\d{12,13})$/.test(c) && [...c].reverse().reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10 === 0;
const canon = c => c.length === 12 ? "0" + c : c;
let zx = null, native = null;
let zxLoad = null;
function loadZXing() { return zxLoad ||= new Promise((ok, no) => { const s = document.createElement("script"); s.src = "zxing.min.js" + (window.claude ? "" : "?v=0.21.3"); s.onload = () => ok(window.ZXing); s.onerror = () => { s.remove(); zxLoad = null; no(new Error("load")); }; document.head.append(s); }); }
async function decoder() {
  if (native === null) { native = false; try { if ("BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats()).includes("ean_13")) native = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a"] }); } catch {} }
  if (!native && !zx) { const Z = await loadZXing(), r = new Z.MultiFormatReader(); r.setHints(new Map([[Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A]], [Z.DecodeHintType.TRY_HARDER, true]])); zx = { Z, r }; }
}
async function readCode(cv) {
  if (native) { try { const r = (await native.detect(cv)).map(x => x.rawValue).find(valid); return r || null; } catch { native = false; await decoder(); } }
  try { const t = zx.r.decodeWithState(new zx.Z.BinaryBitmap(new zx.Z.HybridBinarizer(new zx.Z.HTMLCanvasElementLuminanceSource(cv)))).getText(); return valid(t) ? t : null; } catch { return null; }
}
function stopCam() { stream?.getTracks().forEach(t => t.stop()); stream = null; $("vid").srcObject = null; $("cam").hidden = true; $("camgo").textContent = "Barcode mit Kamera scannen"; }
$("camgo").onclick = async () => {
  if (stream) return stopCam(); const my = ++scanId; msg("Kamera startet …"); let s;
  try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } }); }
  catch { $("camgo").hidden = true; return msg("Die Live-Kamera ist hier nicht verfügbar. Fotografiere den Barcode oder tipp die Nummer ein."); }
  if (my !== scanId || !dlg.open || mode !== "scan") return s.getTracks().forEach(t => t.stop());
  stream = s; $("vid").srcObject = s; $("cam").hidden = false; $("camgo").textContent = "Kamera stoppen"; msg("Halte den Barcode in den Rahmen.");
  try { await $("vid").play(); await decoder(); } catch { stopCam(); return msg("Der Scanner konnte nicht geladen werden. Tipp die Nummer bitte ein."); }
  const cv = document.createElement("canvas");
  while (stream === s) { const v = $("vid"); if (v.videoWidth) { cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext("2d", { willReadFrequently: true }).drawImage(v, 0, 0); const c = await readCode(cv); if (stream !== s) return; if (c) { stopCam(); return lookup(c); } } await new Promise(r => setTimeout(r, 160)); }
};
async function picture(file, max) { const url = URL.createObjectURL(file); try { const im = new Image(); im.src = url; await im.decode(); const f = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement("canvas"); cv.width = im.naturalWidth * f; cv.height = im.naturalHeight * f; cv.getContext("2d", { willReadFrequently: true }).drawImage(im, 0, 0, cv.width, cv.height); return cv; } finally { URL.revokeObjectURL(url); } }
$("f-code").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return; stopCam(); const my = ++scanId; msg("Barcode wird gelesen …");
  try { await decoder(); let c = null; for (const m of [1000, 1800, 600]) { c = await readCode(await picture(f, m)); if (c) break; } if (my !== scanId) return; c ? lookup(c) : msg("Auf dem Foto ist kein Barcode zu erkennen. Geh näher heran oder tipp die Nummer ein."); } catch { if (my === scanId) msg("Das Foto konnte nicht gelesen werden. Tipp die Nummer bitte ein."); }
};
$("codeform").onsubmit = e => { e.preventDefault(); const c = $("code").value.replace(/\D/g, ""); valid(c) ? lookup(c) : msg("Diese Nummer stimmt nicht. Bitte alle 8 oder 13 Ziffern prüfen."); };
const clean = (r, cap) => { if (!r || typeof r !== "object" || !(+r.kcal >= 0) || r.kcal === null || +r.kcal > cap) return null; const n = x => Math.max(0, Math.round((+x || 0) * 10) / 10); return { n: String(r.name || "").slice(0, 80), k: n(r.kcal), p: n(r.protein), c: n(r.carbs), f: n(r.fat), g: n(r.portion), t: String(r.parts || "").slice(0, 300) }; };
function prefill(v, code, note, per100 = true) { show("eigen"); clearOwn(); $("e-mode").value = per100 ? "100" : "1"; $("e-gl").hidden = !per100; if (v) { $("e-name").value = v.n; for (const x of "kpcf") $("e-" + x).value = String(v[x]).replace(".", ","); if (v.g && per100) $("e-g").value = String(v.g).replace(".", ","); } $("e-code").value = code || ""; $("e-note").textContent = note; }
let pendingCode = "";
async function lookup(raw) {
  const my = ++scanId, code = canon(raw); $("code").value = raw; pendingCode = "";
  const mine = own().find(f => f.code && canon(f.code) === code); if (mine) return amount(mine);
  msg(`Suche Produkt ${raw} …`); const c = (await loadCatalog()).get(code); if (my !== scanId) return; if (c) return amount(c);
  if (sample && aiWeb) {
    msg(`Suche ${raw} im Internet. Das kann etwas dauern …`);
    try {
      const r = await sample.json(`Suche im Web (z. B. Open Food Facts) das Lebensmittel mit dem EAN-Barcode ${raw}. Antworte nur mit JSON: {"found":true|false,"name":"Marke und Produkt","kcal":Zahl,"protein":Zahl,"carbs":Zahl,"fat":Zahl,"portion":Zahl,"url":"Quelle"}. Werte pro 100 g oder 100 ml, portion = übliche Portion in g. found nur dann true, wenn eine Quelle genau diesen Barcode nennt. Rate nie; sonst {"found":false}.`, { webSearch: true });
      if (my !== scanId) return; const v = r?.found === true && clean(r, 900); let host = ""; try { host = new URL(r.url).hostname; } catch {}
      if (v && v.n && host) return prefill(v, code, `Im Internet gefunden (${host}). Bitte kurz mit der Packung vergleichen.`);
    } catch { if (my !== scanId) return; }
  }
  let offline = false;
  if (!window.claude) {
    msg(`Suche ${raw} bei Open Food Facts …`);
    try {
      const x = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_de,brands,nutriments,serving_quantity`, { signal: AbortSignal.timeout(12000) });
      if (!x.ok && x.status !== 404) throw 0; const p = x.ok ? (await x.json()).product : null; if (my !== scanId) return;
      const u = p?.nutriments || {}, k = u["energy-kcal_100g"] ?? (u["energy_100g"] != null ? u["energy_100g"] / 4.184 : null);
      const name = p?.product_name_de || p?.product_name || "", brand = String(p?.brands || "").split(",")[0].trim();
      const v = p && k != null && clean({ name: brand && !name.toLowerCase().includes(brand.toLowerCase()) ? brand + " " + name : name, kcal: k, protein: u.proteins_100g, carbs: u.carbohydrates_100g, fat: u.fat_100g, portion: p.serving_quantity }, 900);
      if (v) return prefill(v, code, "Gefunden bei Open Food Facts. Bitte kurz mit der Packung vergleichen.");
    } catch { if (my !== scanId) return; offline = true; }
  }
  if (offline) { $("e-code").value = code; return msg(`Open Food Facts ist gerade nicht erreichbar. Versuch es gleich noch einmal oder gib Produkt ${raw} unter „Eigenes“ ein.`); }
  pendingCode = code; msg(sample && aiImg ? `Produkt ${raw} ist noch nicht bekannt. Fotografiere die Nährwerttabelle auf der Packung. Danach erkennt die App den Barcode sofort.` : `Produkt ${raw} ist noch nicht bekannt. Gib die Werte einmal unter „Eigenes“ ein. Danach erkennt die App den Barcode sofort.`);
  if (!(sample && aiImg)) $("e-code").value = code;
}
async function ask(file, prompt) { const cv = await picture(file, 1400), b = await new Promise(r => cv.toBlob(r, "image/jpeg", .85)); return sample.json(prompt, { images: [b] }); }
const aiText = {
  cors: "Dein Anthropic-Konto erlaubt keine Anfragen aus dem Browser. Das lässt sich nur in den Einstellungen auf platform.claude.com ändern.",
  workspace: "Dieser Schlüssel gehört zu keinem festen Arbeitsbereich. Erstelle einen neuen und wähle dabei einen Arbeitsbereich aus.",
  rate_limited: "Gerade sind keine weiteren Fotos möglich. Versuch es später noch einmal oder gib die Werte selbst ein.",
  not_granted: "Ohne deine Erlaubnis kann die App Fotos nicht auswerten. Gib die Werte bitte selbst ein.",
  key: "Dein API-Schlüssel wird nicht mehr angenommen. Entferne ihn unter „Bedarf“ und trag einen neuen ein. Vielleicht ist er abgelaufen.",
  money: "Dein Guthaben oder Ausgabenlimit bei Anthropic ist aufgebraucht. Prüfe dein Konto auf platform.claude.com.",
  offline: "Für die Foto-Schätzung brauchst du Internet. Prüfe die Verbindung und versuch es noch einmal.",
  busy: "Die KI ist gerade überlastet. Versuch es in ein paar Minuten noch einmal."
};
const aiErr = e => aiText[e?.code] || "Das Foto konnte nicht ausgewertet werden. Versuch es noch einmal oder gib die Werte selbst ein.";
async function photo(e, text, prompt, cap, done) { const f = e.target.files[0]; e.target.value = ""; if (!f || !sample) return; stopCam(); const my = ++scanId; msg(text); try { const r = await ask(f, prompt); if (my !== scanId) return; const v = clean(r, cap); v ? done(v) : msg("Auf dem Foto ist nichts Passendes zu erkennen. Versuch es mit mehr Licht und näher dran."); } catch (x) { if (my === scanId) msg(aiErr(x)); } }
$("f-label").onchange = e => photo(e, "Nährwerttabelle wird gelesen …", `Lies die Nährwerttabelle auf dem Foto. Antworte nur mit JSON: {"name":"Produktname falls sichtbar, sonst leer","kcal":Zahl,"protein":Zahl,"carbs":Zahl,"fat":Zahl,"portion":Zahl oder 0}. Werte pro 100 g oder 100 ml, kcal statt kJ. Ist keine Tabelle lesbar: {"kcal":null}.`, 900, v => { const c = pendingCode; pendingCode = ""; prefill(v, c, "Vom Foto abgelesen. Bitte Werte prüfen und den Namen ergänzen."); });
$("f-meal").onchange = e => photo(e, "Mahlzeit wird geschätzt …", `Schätze die Nährwerte der gesamten Mahlzeit auf dem Foto. Antworte nur mit JSON: {"name":"kurzer deutscher Name","kcal":Zahl,"protein":Zahl,"carbs":Zahl,"fat":Zahl,"portion":0,"parts":"erkannte Bestandteile mit geschätzter Menge, z. B. Reis 180 g, Hähnchen 120 g"}. Werte für die ganze gezeigte Portion, passend zu den Mengen in parts. Ist kein Essen zu sehen: {"kcal":null}.`, 10000, v => prefill(v, "", (v.t ? `Erkannt: ${v.t}. ` : "") + "Grobe Schätzung vom Foto. Öl, Soßen und Portionsgröße sind schwer zu erkennen, bitte anpassen.", false));

/* ---------- Personen und Sicherung (nur ohne Claude-Konto) ---------- */
const inhalt = d => { const e = Object.keys(d?.entries || {}).length, w = Object.keys(d?.weights || {}).length; return `${e} ${e === 1 ? "Eintrag" : "Einträge"}, ${w} ${w === 1 ? "Gewicht" : "Gewichte"}`; };
const leer = d => !d?.profile && ![d?.entries, d?.weights, d?.foods].some(x => Object.keys(x || {}).length);
const vonPerson = p => { if (p.id === me.id) return S; try { return JSON.parse(store.get("kalorien-v1" + (p.id ? "-" + p.id : ""))); } catch { return null; } };
const VORHER = LS + "-vorher", LEER = "Hier ist noch nichts eingetragen, deshalb gibt es nichts zu sichern. Prüfe, ob oben die richtige Person gewählt ist.";
function drawPeople() { $("vorher").hidden = !store.get(VORHER); $("who").innerHTML = people.map(p => `<option value="${esc(p.id)}">${esc(p.name)} (${inhalt(vonPerson(p))})</option>`).join(""); $("who").value = me.id; $("who-name").textContent = people.length > 1 ? me.name : ""; drawSaved(); }
const SAVED = LS + "-gesichert";
const SPAETER = LS + "-spaeter", TAKT = LS + "-erinnern", takt = () => +(store.get(TAKT) ?? 7); // Tage, 0 = nie
const lang = d => date(d).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
function drawSaved() { const d = store.get(SAVED); $("saved").textContent = d ? `Letzte Sicherung: ${lang(d)}` : "Noch keine Sicherung gespeichert."; $("remind-every").value = String(takt()); drawRemind(); }
// Fällig, wenn seit der letzten Sicherung (oder dem ersten Eintrag) genug Tage vergangen sind und es seitdem Daten gibt
function drawRemind() {
  const box = $("remind"), n = takt(), last = store.get(SAVED); box.hidden = true;
  if (!ready || db || window.claude || !n || (store.get(SPAETER) || "") > today()) return;
  const days = [...Object.keys(S.weights), ...Object.values(S.entries).map(e => e.day)]; if (!days.length) return;
  const from = last || days.reduce((a, b) => a < b ? a : b); if (shift(from, n) > today() || (last && !days.some(d => d >= last))) return;
  if (ort && !autoTried) { autoTried = true; autoSave(); }
  $("remind-t").textContent = last ? `Deine letzte Sicherung ist vom ${lang(last)}.` : "Du hast deine Daten noch nie gesichert. Geht das Handy verloren, sind sie sonst weg."; box.hidden = false;
}
const savePeople = active => store.set("kalorien-personen", JSON.stringify(people)) && store.set("kalorien-aktiv", active);
$("who").onchange = e => { if (savePeople(e.target.value)) location.reload(); };
$("who-form").onsubmit = e => { e.preventDefault(); const n = $("who-new").value.trim(); if (!n) return; if (e.submitter?.id === "who-rename") { me.name = n; savePeople(me.id); $("who-new").value = ""; drawPeople(); return toast("Name geändert."); } const p = { id: uid(), name: n }; people.push(p); if (savePeople(p.id)) location.reload(); };
/* Fester Speicherort: eine Datei, die der Browser sich merkt (Chrome und Edge, auf Android ab Version 132) */
let saving = false, ort = null, ortAus = false, autoTried = false;
const kannOrt = !window.claude && "showSaveFilePicker" in window, stand = () => JSON.stringify({ app: "kalorientagebuch", ...S });
const merker = (art, tu) => new Promise((ok, no) => { const o = indexedDB.open("calorifit", 1); o.onupgradeneeded = () => o.result.createObjectStore("ort"); o.onerror = () => no(o.error); o.onsuccess = () => { const t = o.result.transaction("ort", art), q = tu(t.objectStore("ort")); t.oncomplete = () => { ok(q.result); o.result.close(); }; t.onerror = t.onabort = () => { no(t.error); o.result.close(); }; }; });
const gesichert = () => { store.set(SAVED, today()); store.del(SPAETER); drawSaved(); };
function drawOrt() { $("ort").hidden = !kannOrt; $("ort-t").textContent = ort ? `„Jetzt sichern“ schreibt immer in die Datei „${ort.name}“.` : "Lege einmal eine neue Datei an, zum Beispiel in OneDrive. „Jetzt sichern“ schreibt dann immer dorthin, ohne zu fragen. Wähle keine vorhandene Sicherung aus, sie würde dabei geleert."; $("ort-set").textContent = ort ? "Anderen Speicherort wählen" : "Speicherort festlegen"; $("ort-del").hidden = !ort; }
const menge = d => Object.keys(d?.entries || {}).length + Object.keys(d?.weights || {}).length;
// Schreibt und liest zur Kontrolle zurück. false = nicht gespeichert, weil die alte Sicherung deutlich voller ist
async function schreiben(h, fragen) {
  let alt = null; try { alt = JSON.parse(await (await h.getFile()).text()); } catch {}
  if (alt && menge(S) < menge(alt) / 2 && !(fragen && confirm(`In der bisherigen Sicherung stehen ${menge(alt)} Einträge, auf diesem Gerät nur ${menge(S)}. Trotzdem überschreiben?`))) return false;
  const json = stand(), w = await h.createWritable(); try { await w.write(json); await w.close(); } catch (e) { try { await w.abort(); } catch {} throw e; }
  if (await (await h.getFile()).text() !== json) throw new Error("Kontrolle"); return true;
}
async function autoSave() { // ohne Tippen, nur wenn der Browser den Zugriff dauerhaft erlaubt
  if (saving || leer(S)) return; saving = true;
  try { if (await ort.queryPermission({ mode: "readwrite" }) === "granted" && await schreiben(ort, false)) { gesichert(); toast("Automatisch gesichert."); } } catch {} finally { saving = false; }
}
$("ort-set").onclick = async () => {
  if (leer(S)) return toast(LEER); // vor der Auswahl: Der Browser leert eine vorhandene Datei schon beim Auswählen
  let h; try { h = await showSaveFilePicker({ id: "calorifit", suggestedName: `calorifit-${me.name.replace(/[^\p{L}\d]+/gu, "-")}-${today()}.json`, types: [{ description: "CaloriFit-Sicherung", accept: { "application/json": [".json"] } }] }); }
  catch (e) { return e?.name === "AbortError" ? undefined : toast("Der Speicherort ließ sich nicht öffnen."); }
  if (saving) return; saving = true;
  try { if (!await schreiben(h, true)) return; await merker("readwrite", o => o.put(h, LS)); ort = h; ortAus = false; gesichert(); toast("Speicherort gemerkt und gesichert."); }
  catch { toast("An diesem Ort kann der Browser nicht speichern. Wähle bitte einen anderen."); } finally { saving = false; drawOrt(); }
};
$("ort-del").onclick = async () => { ort = null; try { await merker("readwrite", o => o.delete(LS)); } catch {} drawOrt(); toast("Speicherort vergessen. Die Datei bleibt erhalten."); };
async function bootOrt() { if (!kannOrt) return drawOrt(); try { ort = await merker("readonly", o => o.get(LS)) || null; } catch {} drawOrt(); drawRemind(); }
async function backup() {
  if (leer(S)) return toast(LEER);
  if (saving) return; saving = true;
  if (ort && !ortAus) {
    try {
      if (await ort.queryPermission({ mode: "readwrite" }) !== "granted" && await ort.requestPermission({ mode: "readwrite" }) !== "granted") return toast("Nicht gesichert. Erlaube dem Browser bitte den Zugriff auf die Datei.");
      if (await schreiben(ort, true)) { gesichert(); toast(`Gesichert in „${ort.name}“.`); }
    } catch { ortAus = true; toast("Der feste Speicherort ist nicht erreichbar. Tippe noch einmal auf „Jetzt sichern“, um die Sicherung anders abzulegen."); }
    finally { saving = false; }
    return;
  }
  const json = stand(), name = `calorifit-${me.name.replace(/[^\p{L}\d]+/gu, "-")}-${today()}`;
  const done = gesichert;
  try {
    // Am Handy den Teilen-Dialog öffnen: iCloud, Google Drive, Dateien, Mail. Manche Browser erlauben dort nur .txt.
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare) for (const [end, type] of [["json", "application/json"], ["txt", "text/plain"]]) {
      const files = [new File([json], `${name}.${end}`, { type })]; if (!navigator.canShare({ files })) continue;
      try { await navigator.share({ files }); done(); return toast("Sicherung weitergegeben."); }
      catch (e) { if (e?.name === "AbortError") return toast("Nicht gesichert. Wähle einen Ort aus, damit die Sicherung zählt."); break; }
    }
    const a = document.createElement("a"), u = URL.createObjectURL(new Blob([json], { type: "application/json" })); a.href = u; a.download = name + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
    done(); toast("Sicherung heruntergeladen.");
  } finally { saving = false; }
}
$("save-file").onclick = $("remind-go").onclick = backup;
$("remind-later").onclick = () => { store.set(SPAETER, shift(today(), 1)); drawRemind(); toast("Erinnerung kommt morgen wieder."); };
$("remind-every").onchange = e => { store.set(TAKT, e.target.value); store.del(SPAETER); drawSaved(); };
$("load-file").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const d = JSON.parse(await f.text()); if (d.app !== "kalorientagebuch") throw 0;
    const nums = (o, ks) => Object.fromEntries(ks.map(k => [k, Math.max(0, +o[k] || 0)])), isDay = x => /^\d{4}-\d\d-\d\d$/.test(x), map = (o, fn) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, v && fn(v, k)]).filter(x => x[1])), unit = x => x === "x" ? "x" : "g", p = d.profile;
    const next = {
      profile: p ? { sex: p.sex === "m" ? "m" : "w", act: +p.act || 1.2, rate: +p.rate || 0, ...nums(p, ["age", "cm", "kg"]), goal: +p.goal || null, own: +p.own || null } : null,
      entries: map(d.entries, x => isDay(x.day) && +x.amt > 0 && { n: String(x.n), unit: unit(x.unit), meal: "fmas".includes(x.meal) ? x.meal : "s", day: x.day, ...nums(x, ["amt", "k", "p", "c", "f", "at"]) }),
      weights: map(d.weights, (x, k) => isDay(k) && +x.kg > 0 && { kg: +x.kg }),
      foods: map(d.foods, x => ({ n: String(x.n), unit: unit(x.unit), ...nums(x, ["k", "p", "c", "f", "g"]), ...(x.code ? { code: String(x.code).replace(/\D/g, "") } : {}), ...(x.aus ? { aus: String(x.aus) } : {}) })) };
    if (leer(next)) return toast("Diese Sicherung ist leer. Es wurde nichts geändert.");
    if (!leer(S) && !confirm(`Die Sicherung enthält ${inhalt(next)}. Sie ersetzt bei ${me.name}: ${inhalt(S)}. Laden?`)) return;
    const old = JSON.stringify(S), use = t => { if (!store.set(LS, t)) return toast("Speichern hat nicht geklappt."); loadLocal(); dirty = false; fillProfile(); render(); };
    if (!leer(S)) store.set(VORHER, old);
    use(JSON.stringify(next)); drawPeople(); toast(`Geladen: ${inhalt(next)}.`, () => { use(old); drawPeople(); });
  } catch { toast("Das ist keine gültige Sicherung aus dieser App."); }
};
$("vorher").onclick = () => { // tauscht den Stand vor dem letzten Laden mit dem jetzigen
  const alt = store.get(VORHER), jetzt = JSON.stringify(S); let d; try { d = JSON.parse(alt); } catch { return; }
  if (!confirm(`Stand vor dem Laden zurückholen? Er enthält ${inhalt(d)}.`)) return;
  if (!store.set(LS, alt)) return toast("Speichern hat nicht geklappt.");
  store.set(VORHER, jetzt); loadLocal(); dirty = false; fillProfile(); render(); drawPeople(); toast(`Zurückgeholt: ${inhalt(S)}.`);
};
if (!window.claude && "serviceWorker" in navigator) { navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {}); navigator.storage?.persist?.().catch(() => {}); }

/* ---------- Zusammenfassen: mehrere Einträge werden ein eigenes Lebensmittel, etwa Kaffee mit Milch ---------- */
const mdlg = $("mdlg"); let mList = [];
const mAmt = e => e.unit === "g" ? fmt(e.amt, 1) + " g" : fmt(e.amt, 2) + " Portion" + (e.amt === 1 ? "" : "en");
const mSel = () => [...$("m-list").querySelectorAll("input:checked")].map(i => mList[+i.value]);
function mSum() { const l = mSel(), s = total(l); $("m-sum").textContent = l.length > 1 ? `Zusammen ${fmt(s.k)} kcal, ${fmt(s.p, 1)} g Eiweiß, ${fmt(s.c, 1)} g Kohlenhydrate, ${fmt(s.f, 1)} g Fett` : "Wähle mindestens zwei Einträge."; $("m-save").disabled = l.length < 2; }
function openMerge(m) {
  mList = ofDay(day()).filter(([, e]) => e.meal === m); $("m-form").reset(); $("m-form").querySelectorAll("[aria-invalid]").forEach(clearErr);
  $("m-list").innerHTML = mList.map(([, e], i) => `<label class="pick"><input type="checkbox" value="${i}" ${mList.length === 2 ? "checked" : ""}><span>${esc(e.n)}<small>${mAmt(e)}</small></span><b>${fmt(e.k)} kcal</b></label>`).join("");
  mSum(); mdlg.showModal();
}
$("m-list").onchange = mSum; $("m-close").onclick = () => mdlg.close(); mdlg.onclick = e => { if (e.target === mdlg) mdlg.close(); };
$("m-form").onsubmit = async e => {
  e.preventDefault(); const l = mSel(), n = $("m-name").value.trim(); if (l.length < 2) return;
  if (!n) return fieldErr(["m-name", "Bitte einen Namen eingeben."]);
  if (own().some(f => f.n.toLowerCase() === n.toLowerCase())) return fieldErr(["m-name", "Diesen Namen gibt es schon. Wähle bitte einen anderen."]);
  const s = total(l), v = {}; for (const x of "kpcf") v[x] = Math.round(s[x] * 10) / 10;
  const fid = uid(), eid = uid(), a = l[0][1]; mdlg.close();
  if (!await put("foods", fid, { n, ...v, unit: "x", g: 1, aus: l.map(([, x]) => `${x.n} ${mAmt(x)}`).join(" + ") })) return;
  if (!await put("entries", eid, { n, amt: 1, unit: "x", ...v, meal: a.meal, day: a.day, at: Math.max(...l.map(x => x[1].at)) })) return;
  for (const [id] of l) if (!await put("entries", id, null)) return;
  toast(`„${n}“ gemerkt. Beim nächsten Mal reicht ein Tipp.`, async () => { for (const [id, x] of l) await put("entries", id, x); await put("entries", eid, null); await put("foods", fid, null); });
};

/* ---------- Bedienung ---------- */
let tt, undo;
function toast(t, u) { clearTimeout(tt); undo = u; $("t-text").textContent = t; $("t-undo").hidden = !u; $("toast").hidden = false; tt = setTimeout(() => $("toast").hidden = true, 6000); }
$("t-undo").onclick = () => { $("toast").hidden = true; undo?.(); };
document.querySelector("nav").onclick = e => { const b = e.target.closest("button"), t = b?.dataset.tab; if (b?.id === "scan") return openAdd(null, "scan"); if (t) { tab = t; if (t === "profil") fillProfile(); render(); scrollTo(0, 0); } };
$("setup").onclick = () => { tab = "profil"; render(); scrollTo(0, 0); };
function go(n) { goDay(shift(day(), n)); }
function goDay(d) { if (d > today()) d = today(); picked = d === today() ? null : d; if (db && d < from) { from = shift(d, -60); watchEntries(); } render(); }
$("prev").onclick = () => go(-7); $("next").onclick = () => go(7);
$("days").onclick = e => { const b = e.target.closest("[data-day]"); if (b) { goDay(b.dataset.day); $("days").querySelector("[aria-current]")?.focus({ preventScroll: true }); } };
$("meals").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.add) return openAdd(b.dataset.add); if (b.dataset.merge) return openMerge(b.dataset.merge); const id = b.dataset.edit, x = S.entries[id]; if (!x) return; openAdd(x.meal); editId = id; $("d-title").textContent = "Eintrag ändern"; const u = x.unit === "g" ? 100 : 1, r = {}; for (const y of "kpcf") r[y] = x[y] / x.amt * u; amount({ n: x.n, ...r, unit: x.unit, g: x.amt }, x.amt); };
$("wlist").onclick = e => { const k = e.target.dataset.delw; if (!k) return; const old = S.weights[k]; put("weights", k, null); toast("Gewicht gelöscht.", () => put("weights", k, old)); };
let lastDay = today(); setInterval(() => { if (today() !== lastDay) { lastDay = today(); render(); } }, 60000);

/* Offene Eingaben überstehen ein Neuladen, etwa nach der Kamera-Freigabe */
const fields = () => [...document.querySelectorAll("input[id]:not([type=file]):not(#ki-key),select[id]")];
const hot = window.claude?.hot;
hot?.snapshot(() => ({ tab, picked, dirty, open: dlg.open, mode, editId, food, pendingCode, v: Object.fromEntries(fields().map(e => [e.id, e.value])) }));
function restore(d) {
  if (d?.v) { tab = d.tab; picked = d.picked; dirty = d.dirty; const set = () => { for (const [i, x] of Object.entries(d.v)) if ($(i) && (dirty || !i.startsWith("p-"))) $(i).value = x; }; set();
    if (d.open) { pendingCode = d.pendingCode; editId = d.editId; dlg.showModal(); if (d.mode === "menge" && d.food) { amount(d.food); set(); live(); } else show(d.mode); if (editId) $("d-title").textContent = "Eintrag ändern"; $("e-gl").hidden = $("e-mode").value === "1"; } }
}
function start(d) {
  try { restore(d); } catch (e) { console.error(e); }
  render(); boot(); bootAI(); bootOrt();
}
document.querySelectorAll("[data-ai]").forEach(e => e.hidden = true);
if (hot?.ready) hot.ready(start); else start(hot?.data);
}
