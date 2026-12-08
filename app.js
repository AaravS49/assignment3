"use strict";

const { dates, metros } = rentData;
const last = dates.length - 1;
const state = { start: 0, end: last, month: last, mode: "percent", selected: [] };
const palette = ["#08695c", "#a23a27", "#54479e"];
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
const color = (metro) => palette[state.selected.indexOf(metro.rank)] ?? "#647b74";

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
$("full-insight").textContent = `${full.metro.name} led with ${percent(full.value)}.`;
$("recent-insight").textContent = `${recent.metro.name} rose the most, at ${percent(recent.value)}.`;

for (const id of ["start", "end", "inspect"]) {
  dates.forEach((_, index) => $(id).add(new Option(monthName(index), index)));
}

function render() {
  for (const [id, value] of [["start", state.start], ["end", state.end], ["inspect", state.month]]) {
    $(id).value = value;
  }
  for (const option of $("inspect").options) {
    option.disabled = +option.value < state.start || +option.value > state.end;
  }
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
    button.style.color = state.selected.includes(metro.rank) ? color(metro) : "var(--ink)";
    button.setAttribute("aria-pressed", state.selected.includes(metro.rank));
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
  $("selection-status").textContent = `${state.selected.length} of 3 metro highlights selected`;
  $("clear").disabled = state.selected.length === 0;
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

function renderChart() {
  const width = Math.max(260, svg.clientWidth);
  const height = width < 550 ? 300 : 390;
  const left = 56, right = width - 14, top = 12, bottom = height - 31;
  const span = state.end - state.start;
  const visible = dates.slice(state.start, state.end + 1);
  const values = metros.flatMap((metro) =>
    visible.map((_, offset) => metric(metro, state.start + offset)).filter((value) => value !== null));
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const roughStep = (max - min || 10) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const step = ([1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= roughStep)) * magnitude;
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(max / step) * step || step;
  const x = (index) => left + (index - state.start) * (right - left) / span;
  const y = (value) => bottom - (value - low) * (bottom - top) / (high - low);

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.replaceChildren();
  mark("title", { id: "svg-title" }, svg, "Rent trends for 15 metro areas");
  mark("desc", { id: "svg-description" }, svg,
    `${$("trend-description").textContent}. Use the Inspect month control for exact values.`);
  for (let tick = low; tick < high + step / 2; tick += step) {
    mark("line", { x1: left, x2: right, y1: y(tick), y2: y(tick), stroke: tick === 0 ? "#91a79f" : "#e3eae5" }, svg);
    mark("text", { x: left - 7, y: y(tick) + 4, "text-anchor": "end" }, svg,
      state.mode === "dollars" ? money(tick) : `${Math.round(tick)}%`);
  }
  const tickCount = Math.min(span, width < 550 ? 2 : 5);
  for (let tick = 0; tick <= tickCount; tick++) {
    const index = state.start + Math.round(tick * span / tickCount);
    mark("text", {
      x: x(index), y: bottom + 22,
      "text-anchor": tick === 0 ? "start" : tick === tickCount ? "end" : "middle",
    }, svg, monthName(index));
  }

  const ordered = [...metros].sort((a, b) =>
    Number(state.selected.includes(a.rank)) - Number(state.selected.includes(b.rank)));
  for (const metro of ordered) {
    const selected = state.selected.includes(metro.rank);
    let path = "";
    let started = false;
    for (let index = state.start; index <= state.end; index++) {
      const value = metric(metro, index);
      if (value === null) {
        started = false;
        continue;
      }
      path += `${started ? "L" : "M"}${x(index).toFixed(2)},${y(value).toFixed(2)}`;
      started = true;
    }
    mark("path", {
      d: path, fill: "none", stroke: color(metro), "stroke-width": selected ? 2.9 : 1.3,
      opacity: selected ? 1 : state.selected.length ? 0.26 : 0.74,
    }, svg);
  }

  chart = { width, left, right, top, bottom, span, x, y, guide: mark("g", {}, svg) };
  inspectMonth();
}

function inspectMonth() {
  const { x, y, top, bottom, guide } = chart;
  const index = state.month;
  const selectedRows = ranked(index).filter(({ metro }) => state.selected.includes(metro.rank));
  const rows = state.selected.length ? selectedRows : ranked(index).slice(0, 3);
  guide.replaceChildren();
  mark("line", {
    x1: x(index), x2: x(index), y1: top, y2: bottom,
    stroke: "#3d6359", "stroke-dasharray": "4 4",
  }, guide);
  const label = document.createElement("strong");
  label.textContent = monthName(index) + (state.selected.length ? "" : " · Top three");
  $("readout").replaceChildren(label);
  for (const { metro, value } of rows) {
    mark("circle", {
      cx: x(index), cy: y(value), r: 4, fill: color(metro), stroke: "white", "stroke-width": 1,
    }, guide);
    const item = document.createElement("span");
    item.style.color = state.selected.length ? color(metro) : "var(--ink)";
    item.textContent = `${metro.name} ${valueLabel(value)}`;
    $("readout").append(item);
  }
  $("inspect").value = index;
}

function setRange(start, end) {
  state.start = start;
  state.end = end;
  state.month = end;
  render();
}

$("start").addEventListener("change", (event) => {
  const start = Math.min(+event.target.value, last - 1);
  setRange(start, Math.max(state.end, start + 1));
});
$("end").addEventListener("change", (event) => {
  const end = Math.max(+event.target.value, 1);
  setRange(Math.min(state.start, end - 1), end);
});
$("inspect").addEventListener("change", (event) => {
  state.month = +event.target.value;
  inspectMonth();
});
$("mode").addEventListener("change", (event) => {
  state.mode = event.target.value;
  render();
});
function toggleMetro(rank) {
  if (state.selected.includes(rank)) {
    state.selected = state.selected.filter((id) => id !== rank);
  } else if (state.selected.length < palette.length) {
    state.selected.push(rank);
  } else {
    const message = "Three metros highlighted. Deselect one to add another.";
    $("selection-status").textContent = message;
    $("map-readout").textContent = message;
    return;
  }
  render();
}

$("ranking").addEventListener("click", (event) => {
  const button = event.target.closest("[data-rank]");
  if (button) toggleMetro(+button.dataset.rank);
});
$("clear").addEventListener("click", () => {
  state.selected = [];
  render();
  $("ranking").firstElementChild?.focus({ preventScroll: true });
});
document.querySelector(".stories").addEventListener("click", (event) => {
  const button = event.target.closest("[data-story]");
  if (!button) return;
  const story = button.dataset.story;
  state.mode = "percent";
  const leader = story === "recent" ? recent : full;
  state.selected = [leader.metro.rank];
  setRange(story === "recent" ? last - 12 : 0, last);
});
svg.addEventListener("pointermove", (event) => {
  const bounds = svg.getBoundingClientRect();
  const position = (event.clientX - bounds.left) * chart.width / bounds.width;
  const fraction = Math.max(0, Math.min(1, (position - chart.left) / (chart.right - chart.left)));
  const month = state.start + Math.round(fraction * chart.span);
  if (month === state.month) return;
  state.month = month;
  inspectMonth();
});

const metroMap = $("metro-map");
metroMap.setAttribute("viewBox", mapData.viewBox);
const statesLayer = mark("g", { class: "map-states", "aria-hidden": "true" }, metroMap);
for (const path of mapData.states) mark("path", { d: path }, statesLayer);

const markerOffsets = {
  "Los Angeles, CA": [-10, 5],
  "Riverside, CA": [12, -4],
  "Philadelphia, PA": [-9, 5],
  "New York, NY": [9, -3],
};
const connectors = mark("g", { class: "map-connectors", "aria-hidden": "true" }, metroMap);
const markerLayer = mark("g", {}, metroMap);
let activeMetro = null;

function updateMapReadout() {
  const metro = activeMetro ?? metros.find(({ rank }) => state.selected[0] === rank);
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
  button.addEventListener("click", () => toggleMetro(metro.rank));
  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleMetro(metro.rank);
    }
  });
  return { metro, button, title, bubble, ring };
});

function renderMap() {
  $("map-period").textContent = state.mode === "percent"
    ? `Percentage change · ${monthName(state.start)} to ${monthName(state.end)}`
    : `Typical monthly asking rent · ${monthName(state.end)}`;
  $("map-scale").textContent = state.mode === "percent"
    ? "Larger circles show bigger changes. Green indicates an increase and orange a decrease."
    : "Larger circles show higher monthly asking rents.";
  const values = mapMarkers.map(({ metro }) => metric(metro, state.end));
  const max = Math.max(1, ...values.map(Math.abs));
  for (const [index, { metro, button, title, bubble, ring }] of mapMarkers.entries()) {
    const value = values[index];
    const radius = Math.sqrt(16 + 105 * Math.abs(value) / max);
    const selected = state.selected.includes(metro.rank);
    const label = `${metro.name} · ${valueLabel(value)}`;
    title.textContent = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", selected);
    button.style.setProperty("--marker-color", color(metro));
    bubble.setAttribute("r", radius);
    bubble.setAttribute("fill", value < 0 ? "#a04427" : value === 0 ? "#647b74" : "#08695c");
    ring.setAttribute("r", radius + 3);
  }
  updateMapReadout();
}

state.selected = [full.metro.rank];
render();
new ResizeObserver(() => {
  if (Math.max(260, svg.clientWidth) !== chart.width) renderChart();
}).observe(svg);
