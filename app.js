"use strict";

const $ = (id) => document.getElementById(id);
const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const PAGE_SIZE = 7;
const remoteIndex = "https://raw.githubusercontent.com/juanjreyesmba-png/ontario-ltc-peer-analysis/main/inspection-demo/data/reports.json";
const dateFormat = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-CA", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const fmt = (date, format = dateFormat) => format.format(new Date(date + "T12:00:00Z"));
const classForType = { "Critical incident": "critical", "Complaint": "complaint", "Follow-up": "follow", "Proactive compliance": "proactive" };
const asText = (s) => String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’‘]/g, "'");
const homeById = new Map();
let records = [], checked = "", view = {}, filtered = [], years = [], typeNames = [], resultNames = [];
let toastTimer;

function externalLink(text, url) {
  const a = make("a", "", text);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
}

function cleanTopic(value) {
  const s = value.replace(/[’‘]/g, "'").replace(/[.\s]+$/, "");
  const special = {
    "policy to promote zero tolerancre": "Policy to promote zero tolerance",
    "falls preventions and management": "Falls prevention and management",
    "ipac standard 9.1 (b) related to hand hygiene": "IPAC Standard 9.1 (b) related to hand hygiene",
    "residents' bill of rights": "Residents’ Bill of Rights"
  };
  return special[s.toLowerCase()] || s.slice(0, 1).toUpperCase() + s.slice(1).toLowerCase();
}

function validateSnapshot(snapshot) {
  if (!snapshot || !/^\d{4}-\d{2}-\d{2}$/.test(snapshot.checked) || !Array.isArray(snapshot.reports)) throw Error("Invalid report index.");
  const seen = new Set();
  for (const r of snapshot.reports) {
    const u = new URL(r.url);
    const key = r.home + "/" + r.id;
    if (!homeById.has(r.home) || !r.id || seen.has(key) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
        u.origin !== "https://publicreports.mltc.gov.on.ca" || u.pathname.toLowerCase() !== "/reportdetails" ||
        u.searchParams.get("homeId") !== r.home || u.searchParams.get("detailId") !== r.id ||
        ![r.types, r.results, r.topics].every(a => Array.isArray(a) && a.every(s => typeof s === "string"))) throw Error("Invalid Ministry record.");
    seen.add(key);
  }
}

function readView() {
  const p = new URLSearchParams(location.search);
  const home = p.get("home"), year = p.get("year"), type = p.get("type"), result = p.get("result"), report = p.get("report");
  return { home: homeById.has(home) ? home : "", year: years.includes(year) ? year : "",
    type: typeNames.includes(type) ? type : "", result: resultNames.includes(result) ? result : "",
    q: p.get("q") || "", sort: p.get("sort") === "oldest" ? "oldest" : "",
    page: Math.max(1, Number.parseInt(p.get("page"), 10) || 1),
    report: records.some(r => r.id === report) ? report : "" };
}

function writeUrl(push = false) {
  const u = new URL(location.href);
  for (const key of ["home", "year", "type", "result", "q", "sort", "page", "report"]) {
    if (view[key] && !(key === "page" && view.page === 1)) u.searchParams.set(key, view[key]);
    else u.searchParams.delete(key);
  }
  if (u.href !== location.href) history[push ? "pushState" : "replaceState"](null, "", u);
}

function change(values, push = false) {
  const isFilter = ["home", "year", "type", "result", "q", "sort"].some(k => k in values);
  Object.assign(view, isFilter ? { page: 1, report: "" } : {}, values);
  writeUrl(push);
  draw();
}

function selectOptions(id, first, values) {
  const select = $(id);
  select.replaceChildren(new Option(first, ""));
  for (const v of values) select.add(new Option(v, v));
}

function setData(snapshot) {
  validateSnapshot(snapshot);
  checked = snapshot.checked;
  records = snapshot.reports.map(r => {
    const home = homeById.get(r.home);
    const topics = [...new Set(r.topics.map(cleanTopic))];
    const haystack = asText([home.name, home.city, home.id, r.number || "", r.date, ...r.types, ...r.results, ...topics].join(" "));
    return { ...r, topics, haystack };
  });
  years = [...new Set(records.map(r => r.date.slice(0, 4)))].sort();
  typeNames = [...new Set(records.flatMap(r => r.types))].sort();
  resultNames = [...new Set(records.flatMap(r => r.results))].sort();
  selectOptions("year", "All years", [...years].reverse());
  selectOptions("type", "All types", typeNames);
  selectOptions("result", "All results", resultNames);
  $("checked-stamp").textContent = "Ministry records checked " + fmt(checked);
  $("about-coverage").textContent = records.length + " posted reports from " + homeById.size + " homes. The source was checked " + fmt(checked, fullDate) + ". Earlier reports may have been removed from the public listing.";
  view = readView();
  makeHomeButtons();
  draw();
}

function makeHomeButtons() {
  const choices = [{ id: "", name: "All homes", city: "" }, ...homeById.values()];
  const nodes = choices.map(h => {
    const button = make("button", "home-choice");
    button.type = "button";
    button.dataset.home = h.id;
    const label = make("span");
    label.append(make("strong", "", h.name));
    if (h.city) label.append(make("small", "", h.city));
    const count = h.id ? records.filter(r => r.home === h.id).length : records.length;
    button.append(label, make("span", "home-count", String(count)));
    button.setAttribute("aria-label", h.name + ", " + count + " reports");
    button.addEventListener("click", () => change({ home: h.id }, true));
    return button;
  });
  $("homes").replaceChildren(...nodes);
}

function drawScope(scoped) {
  for (const b of $("homes").children) b.setAttribute("aria-pressed", String(b.dataset.home === view.home));
  const home = homeById.get(view.home);
  const context = $("home-context");
  context.classList.toggle("general", !home);
  context.replaceChildren(make("h3", "", home ? home.city : "Source directory"),
    make("p", "", home ? home.address : "Each home’s public listing is maintained by the Ontario Ministry of Long-Term Care."),
    externalLink(home ? "View the home’s Ministry listing" : "Open Ministry directory", home ? home.reportsUrl : "https://publicreports.mltc.gov.on.ca/"));
  $("chart-scope").textContent = home ? home.city : "All homes";
  const counts = years.map(y => scoped.filter(r => r.date.startsWith(y)).length);
  const max = Math.max(1, ...counts);
  const active = document.activeElement?.dataset.chartYear;
  $("year-chart").replaceChildren(...years.map((year, i) => {
    const button = make("button", "chart-col");
    button.type = "button";
    button.dataset.chartYear = year;
    button.setAttribute("aria-pressed", String(year === view.year));
    button.setAttribute("aria-label", year + ", " + counts[i] + " reports. Filter by this year.");
    const area = make("span", "bar-area"), bar = make("span", "bar");
    bar.style.height = (counts[i] / max * 72) + "%";
    area.append(make("span", "bar-value", String(counts[i])), bar);
    button.append(area, make("span", "bar-year", year));
    button.addEventListener("click", () => change({ year: view.year === year ? "" : year }, true));
    return button;
  }));
  if (active) [...$("year-chart").children].find(b => b.dataset.chartYear === active)?.focus({ preventScroll: true });
}

function typeTags(types) {
  const line = make("span", "chips");
  for (const type of types) line.append(make("span", "chip " + (classForType[type] || ""), type));
  return line;
}

function reportRow(r) {
  const home = homeById.get(r.home), button = make("button", "report-row");
  button.type = "button";
  button.setAttribute("aria-label", "View " + home.name + " report, " + fmt(r.date, fullDate) + ", " + (r.number || "inspection record"));
  button.setAttribute("aria-haspopup", "dialog");
  button.dataset.report = r.id;
  const date = make("span", "row-date"), file = make("span", "file-icon");
  file.setAttribute("aria-hidden", "true"); file.append(make("i"));
  const text = make("span");
  text.append(make("span", "date-text", fmt(r.date)), make("span", "report-number", r.number || "Number unavailable"));
  date.append(file, text);
  const location = make("span");
  location.append(make("span", "row-name", home.name), make("span", "row-place", home.city));
  button.append(date, location, typeTags(r.types));
  button.addEventListener("click", () => change({ report: r.id }, true));
  return button;
}

function reset() { change({ home: "", year: "", type: "", result: "", q: "", sort: "" }, true); }

function draw() {
  $("search").value = view.q;
  $("year").value = view.year; $("type").value = view.type; $("result").value = view.result;
  const words = asText(view.q).trim().split(/\s+/).filter(Boolean);
  const scoped = records.filter(r => !view.home || r.home === view.home);
  filtered = scoped.filter(r => (!view.year || r.date.startsWith(view.year)) && (!view.type || r.types.includes(view.type)) &&
    (!view.result || r.results.includes(view.result)) && words.every(w => r.haystack.includes(w)));
  filtered.sort((a, b) => (view.sort ? 1 : -1) * a.date.localeCompare(b.date) || a.number.localeCompare(b.number) || a.id.localeCompare(b.id));
  const n = filtered.length, pages = Math.max(1, Math.ceil(n / PAGE_SIZE));
  view.page = Math.min(pages, view.page); writeUrl();
  const start = (view.page - 1) * PAGE_SIZE;
  const filteredView = Boolean(view.home || view.year || view.type || view.result || view.q);
  $("result-count").textContent = n + (n === 1 ? " report" : " reports") + (filteredView ? " matched" : " across " + homeById.size + " homes");
  $("clear-filters").hidden = !(filteredView || view.sort);
  $("export-button").disabled = !n;
  $("sort-button").disabled = n < 2;
  $("sort-button").textContent = view.sort ? "Oldest first" : "Newest first";
  $("sort-button").setAttribute("aria-label", "Sort by date. Currently " + $("sort-button").textContent + ". Switch order.");
  drawScope(scoped);
  const list = $("report-list");
  if (n) list.replaceChildren(...filtered.slice(start, start + PAGE_SIZE).map(reportRow));
  else {
    const empty = make("div", "empty");
    empty.append(make("strong", "", "No matching reports"), make("p", "", "Try another search term or clear your filters."));
    const clear = make("button", "outline-button", "Show all reports"); clear.type = "button"; clear.addEventListener("click", reset);
    empty.append(clear); list.replaceChildren(empty);
  }
  $("pager").hidden = pages <= 1;
  $("page-info").textContent = (start + 1) + "–" + Math.min(n, start + PAGE_SIZE) + " of " + n;
  $("prev").disabled = view.page <= 1; $("next").disabled = view.page >= pages;
  drawRecord();
}

function block(title, content) {
  const section = make("section", "record-block");
  section.append(make("h3", "", title), content);
  return section;
}

function drawRecord() {
  const dialog = $("record-dialog"), r = records.find(x => x.id === view.report);
  if (!r) { if (dialog.open) dialog.close(); return; }
  const home = homeById.get(r.home);
  $("record-title").textContent = fmt(r.date, fullDate);
  $("record-home").textContent = home.name + " · " + home.city;
  const results = make("div");
  for (const label of r.results) results.append(make("span", "result-label", label));
  if (!r.results.length) results.append(document.createTextNode("See the Ministry report for the inspection result."));
  const sections = [block("Inspection number", make("span", "record-ref", r.number || "See Ministry report")),
    block("Inspection type", typeTags(r.types)), block("Recorded result", results)];
  if (r.topics.length) {
    const topics = make("ul"); for (const t of r.topics) topics.append(make("li", "", t));
    sections.push(block("Topics in finding headings", topics));
  }
  $("record-details").replaceChildren(...sections);
  $("original-report").href = r.url;
  if (!dialog.open) dialog.showModal();
}

function tell(message) {
  $("toast").textContent = message; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").textContent = ""; }, 2300);
}

async function share() {
  try { await navigator.clipboard.writeText(location.href); tell("Link copied"); }
  catch {
    $("share-url").value = location.href;
    $("share-dialog").showModal();
    $("share-url").focus(); $("share-url").select();
  }
}

function exportCSV() {
  const fields = ["home_id", "home", "municipality", "listed_date", "inspection_number", "inspection_types", "recorded_results", "topics", "official_report_url", "source_checked"];
  const rows = filtered.map(r => {
    const h = homeById.get(r.home);
    return [r.home, h.name, h.city, r.date, r.number, r.types.join(" | "), r.results.join(" | "), r.topics.join(" | "), r.url, checked];
  });
  const csv = [fields, ...rows].map(row => row.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv, "\r\n"], { type: "text/csv;charset=utf-8" }));
  const a = make("a"); a.href = url; a.download = "lambton-inspections-" + (view.home || "all-homes") + ".csv";
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function closeDialog(d) {
  if (d.id === "record-dialog") {
    const id = view.report; change({ report: "" });
    [...$("report-list").children].find(b => b.dataset.report === id)?.focus({ preventScroll: true });
  } else d.close();
}

function movePage(delta) {
  change({ page: view.page + delta }, true);
  $("reports").scrollIntoView({ block: "start" });
  $("reports").focus({ preventScroll: true });
}

$("filters").addEventListener("submit", e => e.preventDefault());
$("search").addEventListener("input", e => change({ q: e.target.value }));
for (const id of ["type", "year", "result"]) $(id).addEventListener("change", e => change({ [id]: e.target.value }, true));
$("clear-filters").addEventListener("click", reset);
$("sort-button").addEventListener("click", () => change({ sort: view.sort ? "" : "oldest" }, true));
$("prev").addEventListener("click", () => movePage(-1)); $("next").addEventListener("click", () => movePage(1));
$("export-button").addEventListener("click", exportCSV);
$("share-button").addEventListener("click", share); $("copy-report").addEventListener("click", share);
$("about-button").addEventListener("click", () => $("about-dialog").showModal());
for (const d of document.querySelectorAll("dialog")) {
  d.querySelector("[data-close]").addEventListener("click", () => closeDialog(d));
  d.addEventListener("cancel", e => { e.preventDefault(); closeDialog(d); });
  d.addEventListener("click", e => {
    if (e.target !== d) return;
    const rect = d.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) closeDialog(d);
  });
}
window.addEventListener("popstate", () => { if (checked) { view = readView(); draw(); } });

async function fetchJSON(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw Error("Data request failed.");
  return response.json();
}

(async function start() {
  try {
    const [homes, snapshot] = await Promise.all([fetchJSON("./data/homes.json"), fetchJSON("./data/reports.json")]);
    for (const h of homes) homeById.set(h.id, h);
    setData(snapshot);
  } catch {
    $("result-count").textContent = "The report index could not load.";
    const msg = make("div", "empty"); msg.append(externalLink("Open the official Ministry directory", "https://publicreports.mltc.gov.on.ca/"));
    $("report-list").replaceChildren(msg);
    return;
  }
  if (location.hostname.endsWith(".chatgpt.site")) {
    try {
      const latest = await fetchJSON(remoteIndex, { cache: "no-cache", signal: AbortSignal.timeout(6000) });
      if (latest.checked > checked) setData(latest);
    } catch { /* The verified bundled snapshot remains available offline from GitHub. */ }
  }
})();
