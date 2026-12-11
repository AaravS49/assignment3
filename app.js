"use strict";

const { dates, metros } = rentData;
const last = dates.length - 1;
const state = { start: 0, end: last, month: last, mode: "percent", metro: null };
const monthFormat = new Intl.DateTimeFormat("en-US", {
  month: "short", year: "numeric", timeZone: "UTC",
});
const currency = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0,
});
const $ = (id) => document.getElementById(id);
const monthName = (index) => monthFormat.format(new Date(dates[index]));
const money = (value) => currency.format(value);
const percent = (value) => `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
const valueLabel = (value) => value === null ? "—" :
  state.mode === "dollars" ? money(value) : percent(value);
const selectedMetro = () => metros.find(({ rank }) => rank === state.metro);
const color = (metro) => metro.rank === state.metro ? "#0859ab" : "#426f9e";

function metric(metro, index, start = state.start, mode = state.mode) {
  const rent = metro.rents[index];
  const baseline = metro.rents[start];
  if (rent === null) return null;
  if (mode === "dollars") return rent;
  return baseline > 0 ? (rent / baseline - 1) * 100 : null;
}

function ranked(index = state.end, start = state.start, mode = state.mode) {
  return metros.map((metro) => ({ metro, value: metric(metro, index, start, mode) }))
    .filter(({ value }) => value !== null)
    .sort((a, b) => b.value - a.value);
}

const full = ranked(last, 0, "percent")[0];
const recent = ranked(last, last - 12, "percent")[0];
$("full-insight").textContent = `Rent more than doubled in ${full.metro.name} (${percent(full.value)}).`;
$("recent-insight").textContent = `Rent rose fastest in ${recent.metro.name} (${percent(recent.value)}).`;

const monthsByYear = new Map();
const monthOnly = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
dates.forEach((date, index) => {
  const year = date.slice(0, 4);
  if (!monthsByYear.has(year)) monthsByYear.set(year, []);
  monthsByYear.get(year).push(index);
});

function bindDateControl(id, onChange) {
  const year = $(id + "-year");
  const month = $(id + "-month");
  let shownYear, shownMin, shownMax;
  let min, max;
  for (const label of monthsByYear.keys()) year.add(new Option(label, label));

  year.addEventListener("change", () => {
    const previousMonth = dates[+month.value].slice(5, 7);
    const available = monthsByYear.get(year.value).filter((index) => index >= min && index <= max);
    const closest = available.find((index) => dates[index].slice(5, 7) >= previousMonth);
    onChange(closest ?? available.at(-1));
  });
  month.addEventListener("change", () => onChange(+month.value));

  return (index, first, last) => {
    min = first;
    max = last;
    const selectedYear = dates[index].slice(0, 4);
    if (first !== shownMin || last !== shownMax) {
      for (const option of year.options) {
        const indices = monthsByYear.get(option.value);
        option.disabled = indices.at(-1) < first || indices[0] > last;
      }
    }
    if (selectedYear !== shownYear || first !== shownMin || last !== shownMax) {
      month.replaceChildren(...monthsByYear.get(selectedYear).map((monthIndex) => {
        const option = new Option(monthOnly.format(new Date(dates[monthIndex])), monthIndex);
        option.disabled = monthIndex < first || monthIndex > last;
        return option;
      }));
      shownYear = selectedYear;
      shownMin = first;
      shownMax = last;
    }
    year.value = selectedYear;
    month.value = index;
  };
}

const syncStart = bindDateControl("start", (start) => setRange(start, Math.max(state.end, start + 1)));
const syncEnd = bindDateControl("end", (end) => setRange(Math.min(state.start, end - 1), end));
const metroSelect = $("metro");
metroSelect.add(new Option("All metros", ""));
for (const metro of [...metros].sort((a, b) => a.name.localeCompare(b.name))) {
  metroSelect.add(new Option(metro.name, metro.rank));
}
metroSelect.addEventListener("change", () => {
  state.metro = Number(metroSelect.value) || null;
  render();
});

function render() {
  syncStart(state.start, 0, last - 1);
  syncEnd(state.end, 1, last);
  metroSelect.value = state.metro ?? "";
  document.querySelector(`input[value="${state.mode}"]`).checked = true;
  const range = `${monthName(state.start)} to ${monthName(state.end)}`;
  $("trend-description").textContent = state.mode === "percent"
    ? `Change from ${monthName(state.start)} for each metro`
    : "Typical monthly asking rent in U.S. dollars";
  $("ranking-description").textContent = state.mode === "percent"
    ? `Ranked by percentage change · ${range}`
    : `Ranked by asking rent · ${monthName(state.end)}`;
  const story = state.end === last && state.mode === "percent"
    ? state.start === 0 ? "full" : state.start === last - 12 ? "recent" : ""
    : "";
  document.querySelectorAll("[data-story]").forEach((button) => {
    button.setAttribute("aria-pressed", button.dataset.story === story);
  });
  renderRanking();
  renderChart();
  renderMap();
}

function renderRanking() {
  const activeRank = document.activeElement.dataset.rank;
  const rows = ranked();
  const low = Math.min(0, ...rows.map(({ value }) => value));
  const high = Math.max(0, ...rows.map(({ value }) => value));
  const position = (value) => 100 * (value - low) / (high - low || 1);
  const zero = position(0);
  $("ranking").replaceChildren(...rows.map(({ metro, value }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "rank-row";
    button.dataset.rank = metro.rank;
    button.style.color = metro.rank === state.metro ? color(metro) : "var(--ink)";
    button.setAttribute("aria-pressed", metro.rank === state.metro);
    button.innerHTML = `<span></span><span class="track" aria-hidden="true"><span class="bar"></span></span><span class="value"></span>`;
    button.firstElementChild.textContent = metro.name;
    button.lastElementChild.textContent = valueLabel(value);
    const track = button.querySelector(".track");
    track.style.setProperty("--zero", `${zero}%`);
    const bar = track.firstElementChild;
    bar.style.color = color(metro);
    bar.style.left = `${Math.min(zero, position(value))}%`;
    bar.style.width = `${Math.abs(position(value) - zero)}%`;
    return button;
  }));
  if (activeRank) $("ranking").querySelector(`[data-rank="${activeRank}"]`)?.focus({ preventScroll: true });
}

const svg = $("trend");
const ns = "http://www.w3.org/2000/svg";
let chart;

function mark(tag, attributes, parent, label) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (label !== undefined) node.textContent = label;
  parent.append(node);
  return node;
}

const trend = d3.select(svg);
const trendTitle = trend.append("title").attr("id", "svg-title");
const trendDescription = trend.append("desc").attr("id", "svg-description");
const trendAxes = trend.append("g").node();
const trendLines = trend.append("g");
const trendGuide = trend.append("g").node();

function renderChart() {
  const width = Math.max(260, svg.clientWidth);
  const height = width < 550 ? 300 : 390;
  const left = 56, right = width - 14, top = 12, bottom = height - 31;
  const span = state.end - state.start;
  const metro = selectedMetro();
  const plottedMetros = metro ? [metro] : metros;
  const series = plottedMetros.map((metro) => ({
    metro,
    points: d3.range(state.start, state.end + 1)
      .map((index) => ({ index, value: metric(metro, index) })),
  }));
  const values = series.flatMap(({ points }) =>
    points.map(({ value }) => value).filter((value) => value !== null));
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const roughStep = (max - min || 10) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const step = ([1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= roughStep)) * magnitude;
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(max / step) * step || step;
  const x = d3.scaleLinear().domain([state.start, state.end]).range([left, right]).clamp(true);
  const y = d3.scaleLinear().domain([low, high]).range([bottom, top]);

  trend.attr("viewBox", `0 0 ${width} ${height}`);
  trendTitle.text(metro ? `Rent trends for ${metro.name}` : "Rent trends for 15 metro areas");
  trendDescription.text(`${$("trend-description").textContent}. Hover over the chart for exact values.`);
  trendAxes.replaceChildren();
  for (let tick = low; tick < high + step / 2; tick += step) {
    mark("line", { x1: left, x2: right, y1: y(tick), y2: y(tick), stroke: tick === 0 ? "#8da8c4" : "#dfe9f3" }, trendAxes);
    mark("text", { x: left - 7, y: y(tick) + 4, "text-anchor": "end" }, trendAxes,
      state.mode === "dollars" ? money(tick) : `${Math.round(tick)}%`);
  }
  const tickCount = Math.min(span, width < 550 ? 2 : 5);
  for (let tick = 0; tick <= tickCount; tick++) {
    const index = state.start + Math.round(tick * span / tickCount);
    mark("text", {
      x: x(index), y: bottom + 22,
      "text-anchor": tick === 0 ? "start" : tick === tickCount ? "end" : "middle",
    }, trendAxes, monthName(index));
  }

  const line = d3.line()
    .defined(({ value }) => value !== null)
    .x(({ index }) => x(index))
    .y(({ value }) => y(value))
    .digits(2);
  trendLines.selectAll("path")
    .data(series, ({ metro }) => metro.rank)
    .join("path")
    .attr("d", ({ points }) => line(points))
    .attr("fill", "none")
    .attr("stroke", ({ metro }) => color(metro))
    .attr("stroke-width", state.metro ? 2.9 : 1.3)
    .attr("opacity", state.metro ? 1 : 0.74);

  chart = { width, top, bottom, x, y, guide: trendGuide };
  inspectMonth();
}

function inspectMonth() {
  const { x, y, top, bottom, guide } = chart;
  const index = state.month;
  const rows = state.metro
    ? ranked(index).filter(({ metro }) => metro.rank === state.metro)
    : ranked(index).slice(0, 3);
  guide.replaceChildren();
  mark("line", {
    x1: x(index), x2: x(index), y1: top, y2: bottom,
    stroke: "#234f7c", "stroke-dasharray": "4 4",
  }, guide);
  $("chart-month").textContent = monthName(index);
  $("readout").replaceChildren();
  if (!state.metro) {
    const label = document.createElement("strong");
    label.textContent = "Top three";
    $("readout").append(label);
  }
  for (const { metro, value } of rows) {
    mark("circle", {
      cx: x(index), cy: y(value), r: 4, fill: color(metro), stroke: "white", "stroke-width": 1,
    }, guide);
    const item = document.createElement("span");
    item.style.color = state.metro ? color(metro) : "var(--ink)";
    item.textContent = `${metro.name} ${valueLabel(value)}`;
    $("readout").append(item);
  }
}

function setRange(start, end) {
  state.start = start;
  state.end = end;
  state.month = end;
  render();
}

$("mode").addEventListener("change", (event) => {
  state.mode = event.target.value;
  render();
});
function toggleMetro(rank) {
  state.metro = state.metro === rank ? null : rank;
  render();
}

$("ranking").addEventListener("click", (event) => {
  const button = event.target.closest("[data-rank]");
  if (button) toggleMetro(+button.dataset.rank);
});
document.querySelector(".stories").addEventListener("click", (event) => {
  const button = event.target.closest("[data-story]");
  if (!button) return;
  const story = button.dataset.story;
  state.mode = "percent";
  const leader = story === "recent" ? recent : full;
  state.metro = leader.metro.rank;
  setRange(story === "recent" ? last - 12 : 0, last);
});
trend.on("pointermove", (event) => {
  const bounds = svg.getBoundingClientRect();
  const position = (event.clientX - bounds.left) * chart.width / bounds.width;
  const month = Math.round(chart.x.invert(position));
  if (month === state.month) return;
  state.month = month;
  inspectMonth();
});

const metroMap = $("metro-map");
metroMap.setAttribute("viewBox", mapData.viewBox);
const statesLayer = mark("g", { class: "map-states", "aria-hidden": "true" }, metroMap);
d3.select(statesLayer).selectAll("path")
  .data(mapData.states)
  .join("path")
  .attr("d", (path) => path);

// Coordinates use the map's SVG viewBox. Small states have an extra pair
// of coordinates for the end of the leader line inside the state.
const stateLabels = {
  AL: [506, 332], AZ: [163, 279], AR: [429, 302], CA: [57, 229],
  CO: [252, 225], CT: [705, 165, 663, 152], DE: [685, 216, 644, 205],
  FL: [591, 397], GA: [558, 335], ID: [151, 131], IL: [462, 216],
  IN: [503, 210], IA: [410, 180], KS: [348, 239], KY: [522, 247],
  LA: [425, 363], ME: [692, 82], MD: [674, 234, 636, 214],
  MA: [639, 119, 662, 139], MI: [515, 145], MN: [398, 114],
  MS: [467, 339], MO: [420, 241], MT: [223, 82], NE: [334, 188],
  NV: [111, 193], NH: [662, 63, 674, 116], NJ: [695, 196, 650, 186],
  NM: [237, 301], NY: [622, 146], NC: [604, 269], ND: [327, 85],
  OH: [545, 198], OK: [359, 292], OR: [81, 111], PA: [601, 180],
  RI: [713, 148, 681, 149], SC: [582, 302], SD: [326, 139],
  TN: [510, 278], TX: [332, 361], UT: [176, 209], VT: [635, 78, 657, 109],
  VA: [606, 235], WA: [105, 59], WV: [578, 224], WI: [451, 134],
  WY: [235, 154],
};
const labels = mark("g", { class: "state-labels", "aria-hidden": "true" }, metroMap);
for (const [code, [x, y, anchorX, anchorY]] of Object.entries(stateLabels)) {
  if (anchorX !== undefined) {
    mark("line", { x1: anchorX, y1: anchorY, x2: x < anchorX ? x + 6 : x - 10, y2: y }, labels);
  }
  mark("text", { x, y }, labels, code);
}

const markerOffsets = {
  "Los Angeles, CA": [-10, 5],
  "Riverside, CA": [12, -4],
  "Philadelphia, PA": [-9, 5],
  "New York, NY": [9, -3],
};
const connectors = mark("g", { class: "map-connectors", "aria-hidden": "true" }, metroMap);
const markerLayer = mark("g", {}, metroMap);
let activeMetro = null;
let mapStatsMetro = null;

function showMapMetro(metro) {
  mapStatsMetro = metro;
  state.metro = metro.rank;
  render();
}

function renderMapStats() {
  if (!mapStatsMetro) return;
  const { name, rents } = mapStatsMetro;
  const start = rents[state.start];
  const end = rents[state.end];
  const change = start === null || end === null ? null : end - start;
  const changePercent = metric(mapStatsMetro, state.end, state.start, "percent");
  $("stats-metro").textContent = name;
  $("stats-start-label").textContent = `${monthName(state.start)} rent`;
  $("stats-end-label").textContent = `${monthName(state.end)} rent`;
  $("stats-start").textContent = start === null ? "—" : money(start);
  $("stats-end").textContent = end === null ? "—" : money(end);
  $("stats-dollar-change").textContent = change === null ? "—" : `${change > 0 ? "+" : ""}${money(change)}`;
  $("stats-percent-change").textContent = changePercent === null ? "—" : percent(changePercent);
  $("metro-stats").hidden = false;
}

function updateMapReadout() {
  const metro = activeMetro ?? selectedMetro();
  $("map-readout").textContent = metro
    ? `${metro.name} · ${valueLabel(metric(metro, state.end))}`
    : "Choose a metro to compare its trend.";
}

const mapMarkers = metros.map((metro) => {
  const [x, y] = mapData.cities[metro.name];
  const [dx, dy] = markerOffsets[metro.name] ?? [0, 0];
  if (dx || dy) mark("line", { x1: x, y1: y, x2: x + dx, y2: y + dy }, connectors);
  const button = mark("g", {
    class: "map-marker", role: "button", tabindex: 0, transform: `translate(${x + dx}, ${y + dy})`,
  }, markerLayer);
  const title = mark("title", {}, button);
  mark("circle", { class: "map-hit", r: 15 }, button);
  const bubble = mark("circle", { class: "map-bubble" }, button);
  const ring = mark("circle", { class: "map-ring" }, button);
  function show() {
    activeMetro = metro;
    updateMapReadout();
  }
  function hide() {
    activeMetro = null;
    updateMapReadout();
  }
  button.addEventListener("pointerenter", show);
  button.addEventListener("pointerleave", () => {
    if (document.activeElement !== button) hide();
  });
  button.addEventListener("focus", show);
  button.addEventListener("blur", hide);
  button.addEventListener("click", () => showMapMetro(metro));
  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      showMapMetro(metro);
    }
  });
  return { metro, button, title, bubble, ring };
});

function renderMap() {
  $("map-period").textContent = state.mode === "percent"
    ? `Percentage change · ${monthName(state.start)} to ${monthName(state.end)}`
    : `Typical monthly asking rent · ${monthName(state.end)}`;
  const values = mapMarkers.map(({ metro }) => metric(metro, state.end));
  const max = Math.max(1, ...values.map(Math.abs));
  for (const [index, { metro, button, title, bubble, ring }] of mapMarkers.entries()) {
    const value = values[index];
    const radius = Math.sqrt(16 + 105 * Math.abs(value) / max);
    const selected = metro.rank === state.metro;
    const label = `${metro.name} · ${valueLabel(value)}`;
    title.textContent = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", selected);
    button.style.setProperty("--marker-color", color(metro));
    bubble.setAttribute("r", radius);
    bubble.setAttribute("fill", value < 0 ? "#8bd8ff" : value === 0 ? "#426f9e" : "#0859ab");
    bubble.style.stroke = value < 0 ? "#164c80" : "white";
    ring.setAttribute("r", radius + 3);
  }
  updateMapReadout();
  renderMapStats();
}

render();
new ResizeObserver(() => {
  if (Math.max(260, svg.clientWidth) !== chart.width) renderChart();
}).observe(svg);
