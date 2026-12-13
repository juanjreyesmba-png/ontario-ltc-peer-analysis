"use strict";
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const esc = text => String(text).replace(/[&<>"']/g, c => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
));
const measures = {
  falls: "Falls in the last 30 days",
  pain: "Experiencing pain",
  worse_pain: "Worsened pain",
  ulcer: "Worsened pressure ulcer",
  mood: "Worsened depressive mood",
  decline: "Worsened physical functioning",
  improve: "Improved physical functioning",
  restraint: "Restraint use",
  antipsychotics: "Potentially inappropriate antipsychotic use"
};
const codes = Object.keys(measures);
const benchmarks = {peer: "matched peer median", municipal: "municipal peer median", ontario: "Ontario rate"};
const shortNames = ["Meadowview Villa", "Gowland Manor", "North Lambton Lodge"];
const colours = ["#067c72", "#6053b3", "#c36b16"];
const icons = {
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  home: '<path d="M2 21h20M4 21V9l8-6 8 6v12m-10 0v-6h4v6m-6-10h.5m7 0h.5"/>',
  bars: '<path d="M3 20h18M6 16v-5m6 5V4m6 12V8"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>'
};
const icon = key => `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24">${icons[key]}</svg>`;
$$("[data-icon]").forEach(el => { el.innerHTML = icon(el.dataset.icon); });
let meta, records, index;
const state = {tab:"overview", home:0, measure:"falls", benchmark:"peer", year:"", mode:"gap",
  filterHome:"all", filterMetric:"all", sort:"home", descending:false};
const fy = y => y.slice(0, 5) + y.slice(-2);
const bench = () => benchmarks[state.benchmark];
const row = (home, year, measure) => index.get(`${home}|${year}|${measure}`);
const selected = () => row(state.home, state.year, state.measure);
const gap = r => r[state.benchmark + "_gap_pp"];
const display = r => state.mode === "change" ? r.annual_change_pp : gap(r);
const num = x => Math.abs(x).toLocaleString("en-CA", {minimumFractionDigits:1, maximumFractionDigits:2});
function signed(x) {
  return x === null ? "—" : (x < 0 ? "−" : x > 0 ? "+" : "") + num(x);
}
function rating(r, value) {
  if (value === null) return "unknown";
  if (value === 0) return "even";
  return (value > 0) === (r.preferred === "higher") ? "good" : "bad";
}
function reporting(r) {
  const b = state.benchmark;
  return b === "ontario" ? r.ontario_status : `${r[b + "_reporting"]} of ${r[b + "_total"]}`;
}
function opts(items, current) {
  return Object.entries(items).map(([id, label]) => `<option value="${esc(id)}" ${String(current) === id ? "selected" : ""}>${esc(label)}</option>`).join("");
}

function parse(text) {
  // The generated CSV only contains fixed project names, codes and numbers.
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const keys = head.split(",");
  return lines.map(line => {
    const fields = line.split(",");
    if (fields.length !== keys.length || line.includes('"')) throw Error("Unexpected CSV format");
    const item = Object.fromEntries(keys.map((key, i) => {
      let value = fields[i];
      if (/_pp$|_pct$|_reporting$|_total$/.test(key)) {
        value = value === "" ? null : Number(value);
        if (value !== null && !Number.isFinite(value)) throw Error("Invalid metric");
      }
      return [key, value];
    }));
    item.id = meta.homes.indexOf(item.home);
    return item;
  });
}
function syncURL() {
  const params = new URLSearchParams({
    view:state.tab, home:state.home, year:state.year.slice(0,4), measure:state.measure,
    benchmark:state.benchmark, mode:state.mode
  });
  if (state.tab === "table") {
    params.set("facility", state.filterHome);
    params.set("indicator", state.filterMetric);
  }
  history.replaceState(null, "", "?" + params);
}
function readURL() {
  const p = new URLSearchParams(location.search);
  state.year = meta.years.find(y => y.startsWith(p.get("year") || "-")) || meta.years.at(-1);
  const choices = {tab:["overview","table","groups"], measure:codes, benchmark:Object.keys(benchmarks),
    mode:["gap","change"], filterHome:["all","0","1","2"], filterMetric:["all",...codes]};
  for (const [key, values] of Object.entries(choices)) {
    const val = p.get(({tab:"view",filterHome:"facility",filterMetric:"indicator"})[key] || key);
    if (values.includes(val)) state[key] = val;
  }
  if (["0","1","2"].includes(p.get("home"))) state.home = Number(p.get("home"));
}

function renderHomes() {
  const container = $("#homes");
  if (!container.children.length) {
    container.innerHTML = meta.homes.map((name, i) => `
      <button class="home" style="--accent:${colours[i]}" data-home="${i}">
        <span class="homeText"><span class="homeName">${esc(name)}</span>
          <span class="homeLabel">At or better than benchmark</span>
        </span><span class="score"></span>
      </button>`).join("");
  }
  $$(".home").forEach((el,i) => {
    const entries = codes.map(code => row(i,state.year,code)).filter(r => gap(r) !== null);
    const count = entries.filter(r => rating(r, gap(r)) !== "bad").length;
    el.setAttribute("aria-pressed", i === state.home);
    el.querySelector(".score").innerHTML = `
      <svg viewBox="0 0 68 68" aria-hidden="true">
        <circle class="track" cx="34" cy="34" r="30"/>
        <circle pathLength="100" cx="34" cy="34" r="30" stroke-dasharray="${entries.length ? 100*count/entries.length : 0} 100"/>
      </svg><span>${entries.length ? count : "—"}<small>/${entries.length}</small></span>`;
  });
}

function renderDetails() {
  const changes = state.mode === "change";
  $("#detailTop").innerHTML = `<h2>${esc(meta.homes[state.home])}</h2>
    <p>Select an indicator to see the trend for all three homes.</p>`;
  $$("[data-mode]").forEach(el => el.setAttribute("aria-pressed",el.dataset.mode === state.mode));
  const list = codes.map(c => row(state.home, state.year, c));
  const scale = Math.max(1,...list.map(r => Math.abs(display(r))));
  const previous = $("#gaps :focus")?.dataset.pick;
  $("#gaps").innerHTML = list.map(r => {
    const v = display(r), code = r.indicator, kind = rating(r,v);
    const status = {good:"More favourable",bad:"Less favourable",even:"Equal",unknown:"Unavailable"}[kind];
    const title = `${measures[code]}. ${status}. ${r.preferred === "lower" ? "Lower" : "Higher"} rates are preferable.`;
    return `<button data-pick="${code}" class="gap ${kind}" aria-pressed="${code === state.measure}" title="${esc(title)}">
      <span>${measures[code]}</span>
      <span class="rail" aria-hidden="true"><span class="fill" style="width:${Math.abs(v)/scale*49}%;${v < 0 ? "right" : "left"}:50%"></span></span>
      <strong>${signed(v)}</strong><span class="sr">${status}</span>
    </button>`;
  }).join("");
  if (previous) $(`[data-pick="${previous}"]`).focus({preventScroll:true});
  $("#note").textContent = changes ?
    "Annual change is the home’s rate minus its rate one year earlier. A dash means no comparison is available. The home cards always show performance against the benchmark." :
    "Each gap is the home’s rate minus its benchmark. Negative values mean lower rates. Lower is preferable for every indicator except improved physical functioning.";
}

function series() {
  return meta.years.map(year => meta.homes.map((_, i) => row(i,year,state.measure)));
}
function symbol(id,x,y,r) {
  if (id === 1) return `<rect x="${x-r}" y="${y-r}" width="${2*r}" height="${2*r}" rx="1.5"/>`;
  if (id === 2) return `<path d="M${x} ${y-r*1.26}l${r*1.26} ${r*1.26} -${r*1.26} ${r*1.26} -${r*1.26} -${r*1.26}Z"/>`;
  return `<circle cx="${x}" cy="${y}" r="${r}"/>`;
}
const marker = id => `<svg viewBox="0 0 14 14" width="14" height="14" fill="${colours[id]}" aria-hidden="true">${symbol(id,7,7,5)}</svg>`;
function draw(el) {
  const w = Math.round(el.getBoundingClientRect().width);
  if (!w) return;
  const changes = state.mode === "change";
  const sets = series();
  const values = sets.flat().map(display).filter(x => x !== null);
  const ymin = Math.min(...values,0), ymax = Math.max(...values,0);
  const step = [0.25,0.5,1,2,2.5,4,5,10,15,20,25,50].find(n => (ymax-ymin)/n <= 5.7) || 50;
  const hi = Math.ceil(ymax / step)*step, lo = Math.floor(ymin / step)*step - (ymax === ymin ? step : 0);
  const h = el.clientHeight, top = 17, bottom = h-37, right = w-33, left = w<380?38:48;
  const active = meta.years.indexOf(state.year);
  const dx = (right-left)/(sets.length-1);
  const X = i => left+i*dx, Y = v => top+(hi-v)/(hi-lo)*(bottom-top);
  let chart = `<rect x="${X(active)-14}" y="3" width="28" height="${bottom-1}" fill="#eff4f7" rx="6"/>`;
  for (let v=lo; v<=hi; v+=step) {
    const y = Y(v);
    chart += `<path d="M${left-9} ${y}H${right+15}" fill="none" stroke="${v===0?"#7f93a5":"#e2e8ed"}" ${v===0?'stroke-dasharray="5 4"':""}/>
      <text x="${left-15}" y="${y+4}" text-anchor="end">${v > 0 ? "+" : ""}${v}</text>`;
  }
  for (const id of [0,1,2].sort((a,b)=>Number(a===state.home)-Number(b===state.home))) {
    let path = "", dots = "", open = false;
    sets.forEach((items, t) => {
      const v = display(items[id]);
      if (v === null) { open=false; return; }
      const x=X(t), y=Y(v);
      path += `${open?"L":"M"}${x} ${y} `;
      open = true;
      if (t===active) dots += `<circle cx="${x}" cy="${y}" r="10" fill="${colours[id]}" opacity=".13" stroke="none"/>`;
      dots += symbol(id,x,y,t===active ? 5.5 : 4.2);
    });
    chart += `<g stroke="${colours[id]}"><path d="${path}" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="${id===state.home ? 3.5 : 2.5}"/>
      <g fill="white" stroke-width="2.5">${dots}</g></g>`;
  }
  sets.forEach((_,i) => {
    const label = fy(meta.years[i]);
    chart += `<text x="${X(i)}" y="${h-9}" text-anchor="middle" class="${active===i?"current":""}">${dx<69 ? label.slice(2):label}</text>`;
  });
  el.innerHTML = `<svg role="img" aria-label="${measures[state.measure]} in percentage points over time" viewBox="0 0 ${w} ${h}">${chart}</svg>
    <div class="tooltip" hidden></div>`;
  const tip = el.querySelector(".tooltip");
  sets.forEach((items,i) => {
    const btn = document.createElement("button");
    btn.className = "hit";
    btn.style.left = (i===0 ? left-20 : X(i)-dx/2)+"px";
    btn.style.width = ((i===0 || i===sets.length-1) ? dx/2+20 : dx)+"px";
    btn.setAttribute("aria-label", `${meta.years[i]}. ${items.map(r=>r.home+" "+signed(display(r))).join(", ")} percentage points`);
    btn.setAttribute("aria-pressed", active===i);
    const show = () => {
      tip.innerHTML = `<b>${fy(meta.years[i])} · ${changes?"Change":"Gap"} (pp)</b>` +
        items.map(r=>`<span>${marker(r.id)} ${shortNames[r.id]}<b>${signed(display(r))}</b></span>`).join("");
      tip.hidden=false;
      tip.style.left = Math.max(0,Math.min(w-tip.offsetWidth, X(i)+(i>=sets.length/2 ? -tip.offsetWidth-10 : 10)))+"px";
    };
    btn.onfocus=btn.onpointerenter=show;
    btn.onblur=btn.onpointerleave=()=>{tip.hidden=true;};
    btn.onclick=()=>{
      const byKey=btn.matches(":focus-visible");
      const modalOpen=$("#modal").open;
      state.year = meta.years[i];
      update();
      if (modalOpen) {
        resize.observe(el);
        draw(el);
      } else draw($("#visual .plot"));
      if (byKey) $((modalOpen?"#dialogBody":"#visual")+" .hit[aria-pressed=true]")?.focus({preventScroll:true});
    };
    el.append(btn);
  });
}

const resize = new ResizeObserver(entries => {
  for (const {target} of entries) if (target.isConnected && target.clientWidth) draw(target);
});
function plotMarkup() {
  const title = state.mode === "gap" ? "Gap from " + bench() : "Change from prior year";
  return `<div class="plotTitle">${title} (percentage points)</div>
    <div class="plot"></div>
    <div class="legend">${shortNames.map((n,i)=>`<span>${marker(i)}${n}</span>`).join("")}</div>`;
}
function renderChart() {
  const el=$("#visual"), r=selected(), v=display(r), change=state.mode==="change";
  const base = change ? "the prior year" : "the "+bench();
  const direction = v>0 ? "above" : "below";
  const label = v === null ? "No comparison" : (v === 0 ? "Equal to " : direction+" ")+base;
  const detail = v === null ? (r.home_status !== "Reported" ? r.home_status : change ?
    "No prior-year rate is available." : "No benchmark is available.") : "";
  const second = change || state.benchmark==="ontario" ? "" :
    `<div class="coverage"><strong>${reporting(r)}</strong><span>peers reporting</span></div>`;
  $("#better").textContent = r.preferred === "higher" ? "Higher is better" : "Lower is better";
  $("#measure").value = state.measure;
  $("#measure").title = measures[state.measure];
  $("#measureText").textContent=measures[state.measure];
  resize.disconnect();
  el.innerHTML = plotMarkup()+`<div class="insight">
    <div><div class="selectedName">${marker(state.home)} ${esc(r.home)} <span>·</span> ${fy(r.fiscal_year)}</div>
      <div class="summary ${rating(r,v)}"><strong>${v===null ? "—" : num(v)+" pp"}</strong>
        <span>${detail || label}</span></div></div>${second}</div>`;
  resize.observe(el.querySelector(".plot"));
  draw(el.querySelector(".plot"));
}
function openDialog(heading, content, wide=false) {
  $("#dialogHeading").textContent=heading;
  $("#dialogBody").innerHTML=content;
  $("#modal").classList.toggle("expanded",wide);
  $("#modal").showModal();
  $("#modal").scrollTop=0;
}
function expand() {
  openDialog(measures[state.measure],plotMarkup()+`
    <div class="scroll"><table><thead><tr><th>Fiscal year</th>${meta.homes.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead>
    <tbody>${series().map(items=>`<tr><td>${fy(items[0].fiscal_year)}</td>${items.map(r=>`<td>${signed(display(r))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p>All values are in percentage points. A dash indicates an unavailable comparison.</p>`,true);
  resize.observe($("#dialogBody .plot"));
}
function about() {
  openDialog("About the data",`<article>
    <h3>What the numbers mean</h3>
    <p>Each home card counts indicators at least as favourable as the selected benchmark among comparable results. Each measure counts once. This count gives a quick overview and cannot establish overall care quality.</p>
    <p>The gap is the risk-adjusted home rate minus the benchmark in percentage points (pp). Annual change compares the home’s rate with the previous fiscal year. An increase is favourable only for improved physical functioning.</p>
    <h3>Who is in the comparison?</h3>
    <p>Each Lambton home has its own comparison group. We use the median of reporting peers, or the published Ontario rate when you select Ontario. See Peer groups for each list and how homes were matched.</p>
    <h3>Reading trends</h3>
    <p>Suppressed or missing rates are excluded. Each remaining peer counts equally. Reporting coverage can change between years. Zero is a valid result. A dash means a comparison could not be calculated.</p>
    <p>Differences are descriptive. Small gaps may reflect chance. Assessment methods and pandemic-era reporting can affect comparisons over time.</p>
    <h3>Source and timing</h3>
    <p>Canadian Institute for Health Information (CIHI), <a href="${esc(meta.source)}" target="_blank" rel="noopener">Indicator Library</a>. The long-term care measures were developed by interRAI. Retrieved ${accessDate()}. These independent calculations cover ${fy(meta.years[0])} through ${fy(meta.years.at(-1))}. They do not represent CIHI performance classifications.</p>
    <a href="https://www.cihi.ca/en/access-data-and-reports/indicator-library" target="_blank" rel="noopener">Indicator definitions and methodology</a></article>`);
}
function accessDate() {
  return new Date(meta.accessed + "T12:00:00Z").toLocaleDateString("en-CA",
    {month:"long",day:"numeric",year:"numeric",timeZone:"UTC"});
}

function filtered() {
  return records.filter(r=> r.fiscal_year===state.year &&
    (state.filterHome==="all" || r.id === Number(state.filterHome)) &&
    (state.filterMetric==="all" || r.indicator===state.filterMetric));
}
function renderTable() {
  $("#table").innerHTML = `<div class="tableControls">
    <label>Home<select id="facility"><option value="all">All homes</option>${opts({...meta.homes},state.filterHome)}</select></label>
    <label>Indicator<select id="metric"><option value="all">All indicators</option>${opts(measures,state.filterMetric)}</select></label>
    <button class="secondary" id="clear">Clear filters</button>
    <span id="count" role="status"></span></div>
    <div class="scroll" tabindex="0"><table><thead></thead><tbody></tbody></table></div>
    <p>Gaps and annual changes are in percentage points (pp). ${state.benchmark==="ontario"?"":"The share is the percentage of reporting peers the home matched or exceeded in the preferred direction. "}A dash means unavailable.</p>`;
  $("#facility").onchange=e=>{state.filterHome=e.target.value; populateTable();};
  $("#metric").onchange=e=>{state.filterMetric=e.target.value; populateTable();};
  $("#clear").onclick=()=>{
    state.filterHome=state.filterMetric="all";
    $("#facility").value=$("#metric").value="all";
    populateTable();
  };
  populateTable();
}
function populateTable() {
  const b=state.benchmark;
  const cols = {home:"Home",indicator:"Indicator",preferred:"Preferred rate",
    gap:"Gap (pp)",annual_change_pp:"Change (pp)",...b!=="ontario" ? {coverage:"Reporting",share:"Share matched or exceeded"} : {}};
  const key = Object.hasOwn(cols,state.sort) ? state.sort : "home";
  const val = r => {
    if (key==="indicator") return measures[r.indicator];
    if (key==="gap") return gap(r);
    if (key==="coverage") return r[b+"_reporting"];
    if (key==="share") return r[b+"_met_or_exceeded_pct"];
    return r[key];
  };
  const rows=filtered().sort((a,c)=>{
    const x=val(a),y=val(c);
    if (x===null || y===null) return Number(x===null)-Number(y===null);
    return (state.descending?-1:1)*(typeof x==="string"? x.localeCompare(y):x-y);
  });
  $("#count").textContent=`${rows.length} ${rows.length===1?"result":"results"}`;
  $("#table thead").innerHTML=`<tr>${Object.entries(cols).map(([k,l])=>
    `<th aria-sort="${key===k ? (state.descending?"descending":"ascending") : "none"}"><button data-sort="${k}">${l}${key===k?(state.descending?" ▾":" ▴"):""}</button></th>`).join("")}</tr>`;
  $("#table tbody").innerHTML=rows.map(r=>{
    const share = r[b+"_met_or_exceeded_pct"];
    return `<tr><td>${esc(r.home)}</td><td><button data-row="${r.id}" data-code="${r.indicator}">${measures[r.indicator]}</button></td>
      <td>${r.preferred==="higher"?"Higher":"Lower"}</td>
      <td class="${rating(r,gap(r))}">${signed(gap(r))}</td>
      <td class="${rating(r,r.annual_change_pp)}">${signed(r.annual_change_pp)}</td>
      ${b==="ontario"?"":`<td>${reporting(r)}</td><td>${share===null?"—":share+"%"}</td>`}</tr>`;
  }).join("");
  syncURL();
}
function renderGroups() {
  const scope=state.benchmark==="municipal"?"municipal":"peer";
  $("#groups").innerHTML=`<div class="panel explainer">
    <h2>How homes are matched</h2>
    <p>We compare each home with up to ten others of the same size, using ${fy(meta.profiles)} resident profiles. We match on urban or rural setting when at least ten peers qualify. The other Lambton homes are excluded.</p>
    <p>Homes are closest on five measures of resident mix, including age, sex, dementia and congestive heart failure. The groups stay fixed across years. Only peers with a reported result contribute to each median.</p>
    ${scope==="municipal" ? "<p>This group uses matched entries in the project’s municipal roster.</p>":""}</div>
    <div class="lists">${meta.homes.map((h,i)=>{
      const g=meta.groups[h][scope];
      return `<article class="panel" style="--accent:${colours[i]}">
        <h2>${marker(i)}${esc(h)}</h2><p>${g.peers.length} of ${g.eligible} eligible homes</p>
        <small>${g.relaxed?"Setting relaxed":"Same setting"} · ${g.characteristics} resident measures</small>
        <ol>${g.peers.map(n=>`<li>${esc(n)}</li>`).join("")}</ol>
        <button class="secondary" data-group="${i}">View comparisons</button></article>`;
    }).join("")}</div>`;
}
function exportData() {
  const rows=state.tab==="table"?filtered():records.filter(r=>r.fiscal_year===state.year);
  const b=state.benchmark;
  const csvRows=[["Home","Fiscal year","Indicator","Preferred rate","Benchmark","Gap (pp)","Annual change (pp)",
    "Home status","Benchmark coverage","Share of reporting peers matched or exceeded (%)","Source"],
    ...rows.map(r=>[r.home,r.fiscal_year,measures[r.indicator],r.preferred,bench(),gap(r),r.annual_change_pp,
      r.home_status,reporting(r),r[b+"_met_or_exceeded_pct"],"Calculated from CIHI Indicator Library"])];
  const csv=csvRows.map(row=>row.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob(["\ufeff",csv,"\r\n"],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url;
  link.download=`lambton-${b}-${state.year.replace("–","-")}.csv`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportMenu() {
  const n=(state.tab==="table"?filtered():records.filter(r=>r.fiscal_year===state.year)).length;
  openDialog("Export comparisons",`<article>
    <h3>${fy(state.year)} compared with the ${bench()}</h3>
    <p>${n} ${n===1?"row":"rows"} with benchmark gaps, annual changes and reporting coverage${state.tab==="table"?" for the current filters": " across all homes"}.</p>
    <button class="primary" id="currentCSV">${icon("download")} Download selected year</button>
    <h3>All fiscal years and benchmarks</h3><p>${records.length} rows with both peer groups and Ontario comparisons.</p>
    <a class="secondary" href="data/comparisons.csv" download="lambton-all-comparisons.csv">${icon("download")} Download all comparisons</a>
    <p>Both CSV files open in Excel. Rates and confidence intervals are kept in the separate internal report.</p>
  </article>`);
  $("#currentCSV").onclick=()=>{exportData();$("#modal").close();};
}

function update() {
  const {tab}=state;
  for (const el of $$("[data-tab]")) {
    const active=tab===el.dataset.tab;
    if (active) el.setAttribute("aria-current","page");
    else el.removeAttribute("aria-current");
    $("#"+el.dataset.tab).hidden=!active;
  }
  $("#yearLabel").hidden=tab==="groups";
  $("#benchmark option[value=ontario]").disabled=tab==="groups";
  if (tab==="groups" && state.benchmark==="ontario") state.benchmark="peer";
  $("#benchmark").value=state.benchmark;
  $("#year").value=state.year;
  $("h1").textContent=({overview:"Public quality indicators",table:"Data table",groups:"Peer groups"})[tab];
  $("#subtitle").textContent=({
    overview:"Select a County of Lambton home to explore its nine risk-adjusted indicators.",
    table:"Select an indicator in the table to explore its trend across all three homes.",
    groups:"Comparison homes in order of similarity to each Lambton home."
  })[tab];
  if (tab==="overview") {
    renderHomes();renderDetails();renderChart();
    $("#live").textContent=`${meta.homes[state.home]}, ${measures[state.measure]}, ${state.year}. ${state.mode==="gap"?"Gap":"Change"} ${signed(display(selected()))} percentage points.`;
  } else if (tab==="table") renderTable();
  else renderGroups();
  syncURL();
}
function bind() {
  $("#benchmark").onchange=e=>{state.benchmark=e.target.value;update();};
  $("#year").onchange=e=>{state.year=e.target.value;update();};
  $("#measure").onchange=e=>{state.measure=e.target.value;update();};
  $("#download").onclick=exportMenu;
  $("#expand").onclick=expand;
  $("#about").onclick=about;
  $("#close").onclick=()=>$("#modal").close();
  $("#modal").onclose=()=>{
    const plot=$("#dialogBody .plot");
    if(plot) resize.unobserve(plot);
    $("#dialogBody").replaceChildren();
  };
  $("#modal").onclick=e=>{
    if(e.target!==$("#modal")) return;
    const b=e.target.getBoundingClientRect();
    if(e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom) e.target.close();
  };
  document.addEventListener("click",e=>{
    const button=e.target.closest("button");
    if (!button) return;
    const d=button.dataset;
    if(d.tab) state.tab=d.tab;
    else if(d.home) state.home=Number(d.home);
    else if(d.mode) state.mode=d.mode;
    else if(d.pick) state.measure=d.pick;
    else if(d.sort) {
      state.descending=state.sort===d.sort && !state.descending;
      state.sort=d.sort;
      populateTable();
      $(`[data-sort="${d.sort}"]`).focus({preventScroll:true});
      return;
    } else if(d.group || d.row) {
      state.home=Number(d.group||d.row);
      if(d.code) {state.measure=d.code;state.mode="gap";}
      state.tab="overview";
    } else return;
    update();
    if(d.tab||d.group||d.row) window.scrollTo(0,0);
  });
}
async function init() {
  const [info,csv]=await Promise.all(["snapshot.json","comparisons.csv"].map(async path=>{
    const res=await fetch("data/"+path,{cache:"no-cache"});
    if(!res.ok) throw Error("Could not load "+path);
    return res;
  }));
  meta=await info.json();
  records=parse(await csv.text());
  index=new Map(records.map(r=>[`${r.id}|${r.fiscal_year}|${r.indicator}`,r]));
  if (records.length!==meta.comparisons || index.size!==records.length) throw Error("Check data coverage");
  for (const i of [0,1,2]) for (const year of meta.years) for (const code of codes) {
    if (!row(i,year,code)) throw Error("Missing comparison");
  }
  readURL();
  $("#year").innerHTML=opts(Object.fromEntries([...meta.years].reverse().map(y=>[y,fy(y)])), state.year);
  $("#measure").innerHTML=opts(measures,state.measure);
  $("#periods").textContent=`${fy(meta.years[0])} to ${fy(meta.years.at(-1))} · Retrieved ${accessDate()}`;
  $("#loading").hidden=true;
  $("#dashboard").hidden=false;
  $("#download").disabled=false;
  bind();
  update();
}
init().catch(err=>{
  console.error(err);
  $("#dashboard").hidden=true;
  $("#loading").hidden=false;
  $("#loading").textContent="The comparison data could not be loaded. Open the dashboard through the local web server or reload the hosted page.";
});
