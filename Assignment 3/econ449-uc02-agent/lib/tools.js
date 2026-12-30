// Phase 3 agent tools. Every number the agent gives comes from one of these functions.
// They read lib/agent_data.json (built from the phase 2 CSV and model results) and reuse the
// phase 2 dashboard logic: model elasticity, what-if formula, phase 1 flag rules, K-means segments.
"use strict";
const DATA = require("./agent_data.json");

const W = DATA.weeks.length;
const L = DATA.lines;
const M = DATA.model;
const LATEST = DATA.latest_week;
const DATASET = "arcelik_uc02_weekly_sku_prices.csv (phase 2 dataset: 439 SKU-country lines, weekly, " +
  DATA.weeks[0] + " to " + LATEST + ")";
const MODEL_NAME = "phase 2 demand model (log-log Ridge regression; own price, gap to closest rival, promo week, season)";
const GROUP = ["Arçelik", "Beko", "Grundig"];
const TIERNAME = { 1: "Premium", 2: "Upper-mainstream", 3: "Mainstream", 4: "Value" };
const DEF_TH = { f1: 2, f2: 5, f3d: 10, f3l: 10, f4u: -10, f4i: 3 };
const RULES = { F1: "Ladder inversion", F2: "Regular-price index drift", F3: "Weak promo response", F4: "Volume loss after price rise" };

const uniq = a => [...new Set(a)];
const VALUES = {
  country: uniq(L.map(l => l.c)), category: uniq(L.map(l => l.k)), brand: uniq(L.map(l => l.b)),
  price_segment: ["Entry", "Mid", "Premium"], brand_group: ["Arçelik Group", "Competitor"],
  pricing_role: M.segments.slice().sort((a, b) => a.id - b.id).map(s => s.name),
};
const SEG = id => M.segments.find(s => s.id === id);

/* ---------- helpers ---------- */
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
const median = a => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r = (v, dp = 1) => (v == null || !isFinite(v)) ? null : +(+v).toFixed(dp);
const recent = (arr, n = 4) => mean(arr.slice(W - n));
const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").trim();
const predAt = (l, p, p0, u0) => u0 * Math.pow(p / p0, l.e);   // phase 2 what-if: rival price held fixed

function agg(l, a, b) {
  let u = 0, rev = 0, piu = 0, pu = 0;
  for (let i = Math.max(0, a); i < b; i++) { const x = l.u[i]; u += x; rev += x * l.np[i]; piu += x * l.pi[i]; if (l.d[i] > 0) pu += x; }
  return { u, rev, pu, idx: u ? piu / u : NaN };
}
function arcElast(l, m = 52) {   // phase 1 promo-vs-regular arc elasticity
  let pc = 0, pu = 0, pp = 0, pd = 0, rc = 0, ru = 0, rp = 0;
  for (let i = W - m; i < W; i++) { if (l.d[i] > 0) { pc++; pu += l.u[i]; pp += l.np[i]; pd += l.d[i]; } else { rc++; ru += l.u[i]; rp += l.np[i]; } }
  const o = { pc, rc, U1: pu / pc, U0: ru / rc, P1: pp / pc, P0: rp / rc, depth: pd / pc, e: null, lift: null };
  if (pc < 2 || rc < 2) return o;
  o.lift = (o.U1 / o.U0 - 1) * 100;
  if (o.U1 > 0 && o.U0 > 0 && o.P1 !== o.P0) o.e = Math.log(o.U1 / o.U0) / Math.log(o.P1 / o.P0);
  return o;
}

/* ---------- value matching: unknown values are reported, never guessed ---------- */
const SYN = {
  country: { turkey: "Türkiye", turkiye: "Türkiye", tr: "Türkiye", de: "Germany", deutschland: "Germany", almanya: "Germany",
    "united kingdom": "UK", britain: "UK", england: "UK", ingiltere: "UK", gb: "UK", polonya: "Poland", romanya: "Romania" },
  category: { fridge: "Refrigerator", fridges: "Refrigerator", refrigerators: "Refrigerator", buzdolabi: "Refrigerator",
    washer: "Washing Machine", washers: "Washing Machine", "washing machines": "Washing Machine", "camasir makinesi": "Washing Machine",
    dishwashers: "Dishwasher", "dish washer": "Dishwasher", "bulasik makinesi": "Dishwasher",
    oven: "Built-in Oven", ovens: "Built-in Oven", "built-in ovens": "Built-in Oven", firin: "Built-in Oven",
    dryer: "Tumble Dryer", dryers: "Tumble Dryer", "tumble dryers": "Tumble Dryer", "kurutma makinesi": "Tumble Dryer" },
  brand: { arcelik: "Arçelik" },
  brand_group: { ours: "Arçelik Group", our: "Arçelik Group", "arcelik group": "Arçelik Group", own: "Arçelik Group", group: "Arçelik Group",
    competitors: "Competitor", competitor: "Competitor", rivals: "Competitor" },
  price_segment: {},
  pricing_role: {},
};
function matchValue(field, v) {
  if (v == null || v === "" || fold(v) === "all") return { ok: true, value: null };
  const f = fold(v), vals = VALUES[field];
  const hit = vals.find(x => fold(x) === f) || vals.find(x => fold(x) + "s" === f) || (SYN[field][f] && SYN[field][f]);
  if (hit) return { ok: true, value: hit };
  return { ok: false, error: `'${v}' is not a ${field.replace("_", " ")} in the data`, valid_values: vals };
}
function buildFilter(a) {
  const keys = ["country", "category", "brand", "brand_group", "price_segment", "pricing_role"];
  const f = {}, bad = [];
  for (const k of keys) {
    const vs = Array.isArray(a[k]) ? a[k] : (a[k] == null ? [] : [a[k]]);
    const got = [];
    for (const v of vs) { const m = matchValue(k, v); if (!m.ok) bad.push(m); else if (m.value) got.push(m.value); }
    if (got.length) f[k] = got;
  }
  if (bad.length) return { error: bad };
  const test = l => (!f.country || f.country.includes(l.c)) && (!f.category || f.category.includes(l.k)) &&
    (!f.brand || f.brand.includes(l.b)) && (!f.brand_group || f.brand_group.includes(l.bg)) &&
    (!f.price_segment || f.price_segment.includes(l.g)) && (!f.pricing_role || f.pricing_role.includes(l.sgn));
  return { test, applied: f };
}
function findLine(sku_id, country) {
  const s = fold(sku_id);
  const cand = L.filter(l => fold(l.s) === s);
  if (!cand.length) {
    const near = L.filter(l => fold(l.s).includes(s) || s.includes(fold(l.s).slice(0, 6))).slice(0, 8).map(l => l.s);
    return { error: `SKU '${sku_id}' is not in the data`, similar_sku_ids: uniq(near) };
  }
  if (!country) {
    if (cand.length === 1) return { line: cand[0] };
    return { error: `SKU ${cand[0].s} is sold in ${cand.length} countries; say which one`, countries: cand.map(l => l.c) };
  }
  const m = matchValue("country", country);
  if (!m.ok) return { error: m.error, valid_values: m.valid_values };
  const l = cand.find(x => x.c === m.value);
  if (!l) return { error: `SKU ${cand[0].s} is not sold in ${m.value}`, countries: cand.map(x => x.c) };
  return { line: l };
}
const ident = l => ({ sku_id: l.s, country: l.c, product: l.n, brand: l.b, brand_group: l.bg, category: l.k, price_segment: l.g, tier: l.tn });
const weekRange = (a, b) => `weeks of ${DATA.weeks[a]} to ${DATA.weeks[b - 1]}`;

/* ---------- phase 1 flags + phase 2 model view (same rules as the dashboard) ---------- */
let FLAGS = null;
function modelView(f) {
  const l = f.line, p = recent(l.np), u = recent(l.pu), e = l.e;
  if (f.rule === "F1") { const pt = recent(f.other.np) * 0.99; if (!(pt < p)) return null;
    const u1 = predAt(l, pt, p, u); return { text: `pricing ${l.b} 1% below ${f.other.b} (EUR ${pt.toFixed(1)}) changes units by ${(u1 - u).toFixed(0)}/wk and revenue by EUR ${(pt * u1 - p * u).toFixed(0)}/wk`, revenue_effect_eur_wk: r(pt * u1 - p * u, 0) }; }
  if (f.rule === "F2") { const q = f.to / f.from, k = Math.pow(q, e) - 1, u0 = u / (1 + k), dr = p * u - (p / q) * u0;
    return { text: `this index ${f.value > 0 ? "rise" : "cut"} moved units ${(k * 100).toFixed(1)}%, revenue EUR ${dr.toFixed(0)}/wk`, revenue_effect_eur_wk: r(dr, 0) }; }
  if (f.rule === "F3") { const k = Math.pow(0.9, e) - 1, dr = p * u * (0.9 * Math.pow(0.9, e) - 1);
    return { text: `elasticity ${e.toFixed(2)}: a 10% promo adds only ${(k * 100).toFixed(0)}% units and changes revenue by EUR ${dr.toFixed(0)} per promo week`, revenue_effect_eur_wk: r(dr, 0) }; }
  if (f.rule === "F4") { const c = agg(l, W - 13, W), y = agg(l, W - 65, W - 52), q = (c.rev / c.u) / (y.rev / y.u), k = Math.pow(q, e) - 1, u0 = u / (1 + k), dr = p * u - (p / q) * u0;
    return { text: `the ${((q - 1) * 100).toFixed(1)}% price change alone should move units ${(k * 100).toFixed(1)}% (actual ${f.value.toFixed(1)}%)`, revenue_effect_eur_wk: r(dr, 0) }; }
  return null;
}
function computeFlags() {
  if (FLAGS) return FLAGS;
  const th = DEF_TH, out = [], groups = new Map();
  for (const l of L) { const k = l.c + "|" + l.k + "|" + l.g; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); }
  for (const g of groups.values()) {
    const a4 = new Map(g.map(l => [l, recent(l.np)]));
    for (const a of g) for (const b of g) if (a.t > b.t) {
      const gap = (a4.get(a) / a4.get(b) - 1) * 100;
      if (gap > th.f1) out.push({ rule: "F1", line: a, other: b, value: gap, score: gap / th.f1,
        text: `${a.b} priced ${gap.toFixed(1)}% above ${b.b} (${TIERNAME[a.t]} vs ${TIERNAME[b.t]}), latest 4 weeks` });
    }
  }
  for (const l of L) {
    const reg = (a, b) => { const v = []; for (let i = a; i < b; i++) if (!(l.d[i] > 0)) v.push(l.pi[i]); return mean(v); };
    const r4 = reg(W - 4, W), r52 = reg(W - 56, W - 4), dlt = r4 - r52;
    if (isFinite(dlt) && Math.abs(dlt) > th.f2) out.push({ rule: "F2", line: l, value: dlt, score: Math.abs(dlt) / th.f2, from: r52, to: r4,
      text: `regular-price index ${dlt > 0 ? "up" : "down"} ${Math.abs(dlt).toFixed(1)} pts (${r52.toFixed(1)} to ${r4.toFixed(1)})` });
    const e = arcElast(l, 52);
    if (e.pc >= 2 && e.rc >= 2 && e.depth >= th.f3d && e.lift < th.f3l) out.push({ rule: "F3", line: l, value: e.lift,
      score: 1 + (th.f3l - e.lift) / th.f3l, forceHigh: e.lift <= 0,
      text: `promos avg ${e.depth.toFixed(1)}% off but units only ${e.lift.toFixed(1)}% vs regular weeks (last 52 weeks)` });
    const c = agg(l, W - 13, W), y = agg(l, W - 65, W - 52), du = y.u ? (c.u / y.u - 1) * 100 : NaN, di = c.idx - y.idx;
    if (isFinite(du) && isFinite(di) && du < th.f4u && di > th.f4i) out.push({ rule: "F4", line: l, value: du,
      score: Math.min(du / th.f4u, di / th.f4i), text: `units ${du.toFixed(1)}% YoY while price index +${di.toFixed(1)} pts (latest 13 weeks)` });
  }
  out.forEach(f => { f.severity = (f.forceHigh || f.score >= 2) ? "High" : "Medium"; f.model = modelView(f); });
  FLAGS = out.sort((a, b) => b.score - a.score);
  return FLAGS;
}
const flagOut = f => ({ rule: f.rule, rule_name: RULES[f.rule], severity: f.severity, score: r(f.score, 2), ...ident(f.line),
  other_brand: f.other ? f.other.b : undefined, finding: f.text, model_view: f.model ? f.model.text : null,
  model_revenue_effect_eur_per_week: f.model ? f.model.revenue_effect_eur_wk : null });

/* ---------- tool definitions (JSON schema shared by both API providers) ---------- */
const FILTER_PROPS = {
  country: { type: "string", description: "Türkiye, Germany, UK, Poland or Romania" },
  category: { type: "string", description: "Refrigerator, Washing Machine, Dishwasher, Built-in Oven or Tumble Dryer" },
  brand: { type: "string", description: "Arçelik, Beko, Grundig, Bosch, Samsung, LG, Haier or Vestel" },
  brand_group: { type: "string", description: "'Arçelik Group' (our brands: Arçelik, Beko, Grundig) or 'Competitor'" },
  price_segment: { type: "string", description: "Entry, Mid or Premium (the product's price segment within its category)" },
  pricing_role: { type: "string", description: "phase 2 segment name, e.g. 'Volume drivers'" },
};
const TOOLS = [
  { name: "dataset_info", description: "What the data covers: brands, countries, categories, price segments, pricing roles, date range, columns, and what is NOT in the data. Call this when unsure whether a question can be answered from the data.",
    input_schema: { type: "object", properties: { topic: { type: "string", description: "optional: what the question is about" } } } },
  { name: "rank_skus", description: "Ranked list of SKU-country lines, filtered and sorted by one metric (the dashboard's SKU explorer). A 'SKU' here is one product in one country. For 'most elastic' or 'most price-sensitive' use metric price_sensitivity with order highest.",
    input_schema: { type: "object", properties: { ...FILTER_PROPS,
      metric: { type: "string", enum: ["price_sensitivity", "revenue", "units", "avg_net_price", "price_index", "rival_gap_pct", "promo_share", "units_yoy_pct"],
        description: "price_sensitivity = absolute model elasticity; revenue/units/avg_net_price/price_index/promo_share over the chosen weeks; rival_gap_pct = own vs closest rival net price; units_yoy_pct = units vs same weeks last year" },
      order: { type: "string", enum: ["highest", "lowest"] },
      n: { type: "integer", description: "how many rows (default 10, max 50)" },
      weeks: { type: "integer", description: "window ending at the latest week (default 13)" } }, required: ["metric"] } },
  { name: "get_sku", description: "Everything about one SKU in one country: prices, closest rival and price gap, units and revenue, model elasticity, pricing role, phase 1 flags with the model's view, and model accuracy for this line.",
    input_schema: { type: "object", properties: { sku_id: { type: "string" }, country: { type: "string" } }, required: ["sku_id"] } },
  { name: "what_if_price", description: "Run the phase 2 demand model for a price change: predicted weekly units and revenue for one or more SKU-country lines, starting from the latest week, with the closest rival's price held fixed. Give items, or filters to apply the change to every matching line.",
    input_schema: { type: "object", properties: {
      items: { type: "array", items: { type: "object", properties: { sku_id: { type: "string" }, country: { type: "string" } }, required: ["sku_id", "country"] } },
      ...FILTER_PROPS,
      change_pct: { type: "number", description: "price change in percent, e.g. -5 for a 5% cut" },
      new_price_eur: { type: "number", description: "new net price in EUR (only for a single item)" } } } },
  { name: "rival_gap", description: "Price gap to the closest rival brand (same country, category and price segment): own net price vs the rival's net price, per line and summarised. Period: latest_week, last_4_weeks, or a calendar month (YYYY-MM). 'This month' means the latest month in the data.",
    input_schema: { type: "object", properties: { ...FILTER_PROPS,
      period: { type: "string", description: "'latest_month' (default), 'latest_week', 'last_4_weeks' or a month like '2026-10'" } } } },
  { name: "explain_segment", description: "Pricing roles from the phase 2 K-means segmentation. With sku_id + country: that line's role and why (its four clustering features vs its segment and the other segments). With segment name, or nothing: the segment profiles, sizes, value and recommended action.",
    input_schema: { type: "object", properties: { sku_id: { type: "string" }, country: { type: "string" }, segment: { type: "string" } } } },
  { name: "flags", description: "The ranked list of phase 1 rule flags (F1 ladder inversion, F2 regular-price index drift, F3 weak promo response, F4 volume loss after price rise), each with the model's view and revenue at stake, sorted by severity score.",
    input_schema: { type: "object", properties: { ...FILTER_PROPS, rule: { type: "string", enum: ["F1", "F2", "F3", "F4"] },
      n: { type: "integer", description: "how many flags to list (default 10, max 40)" } } } },
  { name: "model_performance", description: "How good the phase 2 demand model is on held-out data: WAPE vs the two baselines, test window, main drivers, where it gets things wrong (by category, price segment, week type or brand) and the worst lines.",
    input_schema: { type: "object", properties: { breakdown: { type: "string", enum: ["category", "segment", "week_type", "brand"] } } } },
];

/* ---------- implementations ---------- */
function dataset_info() {
  return {
    result: {
      description: "Dummy weekly data built for Arçelik use case 02 (price elasticity & brand ladder). One row = one SKU in one country in one week.",
      first_week: DATA.weeks[0], latest_week: LATEST, n_weeks: W, n_lines: L.length, n_skus: uniq(L.map(l => l.s)).length,
      countries: VALUES.country, categories: VALUES.category, price_segments: VALUES.price_segment,
      brands: VALUES.brand.map(b => ({ brand: b, group: GROUP.includes(b) ? "Arçelik Group" : "Competitor", tier: TIERNAME[L.find(l => l.b === b).t] })),
      pricing_roles: VALUES.pricing_role,
      columns: ["list price", "net price", "promo week and depth", "units", "revenue", "closest rival and its net price", "category average price", "price index",
        "model prediction", "model elasticity", "pricing role (segment)"],
      not_in_data: ["costs, margins or profit", "stock, distribution or retailer-level data", "brands, countries or categories other than those listed",
        "anything after the week of " + LATEST + " (no actual data for later weeks)", "marketing spend, ratings or reviews", "consumer demographics"],
      models: { demand: MODEL_NAME + "; trained on weeks " + M.train_start + " to before " + M.test_start + ", tested on " + M.test_start + " to " + M.test_end,
        segments: "K-means, k=5, on price index, model elasticity, log volume and promo share over the latest 52 weeks" },
    },
    source: { data: DATASET, detail: "dataset description and model metadata" },
  };
}

function lineMetrics(l, weeks) {
  const c = agg(l, W - weeks, W), y = agg(l, W - weeks - 52, W - 52);
  const own = recent(l.np, weeks), riv = recent(l.rp, weeks);
  return { revenue: c.rev, units: c.u, avg_net_price: c.u ? c.rev / c.u : NaN, price_index: c.idx,
    rival_gap_pct: (own / riv - 1) * 100, promo_share: c.u ? c.pu / c.u * 100 : NaN,
    units_yoy_pct: weeks <= 52 && y.u ? (c.u / y.u - 1) * 100 : NaN, price_sensitivity: Math.abs(l.e) };
}
function rank_skus(a) {
  const F = buildFilter(a); if (F.error) return { result: { error: "unknown filter value", details: F.error } };
  const weeks = Math.max(1, Math.min(104, a.weeks || 13)), n = Math.max(1, Math.min(50, a.n || 10));
  const metric = a.metric || "revenue", ord = a.order === "lowest" ? 1 : -1;
  const rows = L.filter(F.test).map(l => ({ l, m: lineMetrics(l, weeks) })).filter(x => isFinite(x.m[metric]));
  rows.sort((x, y) => (x.m[metric] - y.m[metric]) * ord);
  const out = rows.slice(0, n).map((x, i) => ({ rank: i + 1, ...ident(x.l), model_elasticity: x.l.e, pricing_role: x.l.sgn,
    [metric]: r(x.m[metric], metric === "price_sensitivity" ? 3 : 1),
    latest_net_price_eur: x.l.np[W - 1], revenue_eur: r(x.m.revenue, 0), units: x.m.units }));
  return {
    result: { metric, order: a.order || "highest", window: metric === "price_sensitivity" ? "model elasticity (whole training period)" : weekRange(W - weeks, W),
      filters: F.applied, lines_matching: rows.length, rows: out,
      note: "price_sensitivity = |model elasticity|; elasticity -2 means a 1% price rise cuts units by about 2%" },
    source: { data: DATASET, columns: ["net_price_eur", "units", "price_index", "rival_net_price_eur", "promo_flag", "model_elasticity", "segment_name"],
      period: metric === "price_sensitivity" ? "model elasticity (estimated on training weeks " + M.train_start + " to before " + M.test_start + ")" : weekRange(W - weeks, W), model: metric === "price_sensitivity" ? MODEL_NAME : undefined, rows_used: rows.length },
  };
}

function get_sku(a) {
  const f = findLine(a.sku_id, a.country); if (f.error) return { result: f };
  const l = f.line, c = agg(l, W - 13, W), y = agg(l, W - 65, W - 52), ae = arcElast(l, 52), seg = SEG(l.sg);
  const fl = computeFlags().filter(x => x.line === l || x.other === l).map(flagOut);
  const ts = DATA.weeks.indexOf(M.test_start);
  let ad = 0, a_ = 0, bias = 0; for (let i = ts; i < W; i++) { ad += Math.abs(l.u[i] - l.pu[i]); a_ += l.u[i]; bias += l.pu[i] - l.u[i]; }
  return {
    result: { ...ident(l), latest_week: LATEST,
      latest_week_prices: { list_price_eur: l.lp[W - 1], net_price_eur: l.np[W - 1], promo_depth_pct: l.d[W - 1], promo_week: l.d[W - 1] > 0 },
      last_4_weeks: { avg_net_price_eur: r(recent(l.np)), closest_rival: l.rv, rival_avg_net_price_eur: r(recent(l.rp)),
        gap_to_rival_pct: r((recent(l.np) / recent(l.rp) - 1) * 100), price_index: r(recent(l.pi)) },
      last_13_weeks: { units: c.u, units_per_week: r(c.u / 13, 0), revenue_eur: r(c.rev, 0), units_vs_last_year_pct: r((c.u / y.u - 1) * 100) },
      model_elasticity: l.e, model_elasticity_meaning: `a 1% price rise changes units by about ${l.e.toFixed(2)}%`,
      phase1_arc_elasticity_52w: r(ae.e, 2), promo_lift_pct_52w: r(ae.lift),
      pricing_role: l.sgn, pricing_role_action: seg ? seg.action : null,
      flags: fl,
      model_latest_week: { predicted_units: l.pu[W - 1], actual_units: l.u[W - 1] },
      model_accuracy_on_test_weeks: { wape_pct: r(ad / a_ * 100), bias_pct: r(bias / a_ * 100), test_window: M.test_start + " to " + M.test_end } },
    source: { data: DATASET, line: `${l.s} in ${l.c}`, columns: ["list_price_eur", "net_price_eur", "promo_depth_pct", "units", "closest_rival", "rival_net_price_eur", "price_index", "pred_units", "model_elasticity", "segment_name"],
      period: "latest week " + LATEST + "; last 4 and 13 weeks; test weeks " + M.test_start + " to " + M.test_end, model: MODEL_NAME },
  };
}

function what_if_price(a) {
  let lines = [], errs = [];
  if (Array.isArray(a.items) && a.items.length) {
    for (const it of a.items) { const f = findLine(it.sku_id, it.country); if (f.error) errs.push({ item: it, ...f }); else lines.push(f.line); }
  } else {
    const F = buildFilter(a); if (F.error) return { result: { error: "unknown filter value", details: F.error } };
    if (!Object.keys(F.applied).length) return { result: { error: "give items or at least one filter" } };
    lines = L.filter(F.test);
  }
  if (errs.length && !lines.length) return { result: { error: "no valid items", details: errs } };
  if (lines.length > 80) return { result: { error: `${lines.length} lines match; narrow the filters (max 80)` } };
  if (a.new_price_eur != null && lines.length !== 1) return { result: { error: "new_price_eur works for a single item; use change_pct for several" } };
  if (a.change_pct == null && a.new_price_eur == null) return { result: { error: "give change_pct or new_price_eur" } };
  let T = { u0: 0, u1: 0, r0: 0, r1: 0 };
  const rows = lines.map(l => {
    const p0 = l.np[W - 1], u0 = l.pu[W - 1];
    const p1 = a.new_price_eur != null ? a.new_price_eur : p0 * (1 + a.change_pct / 100);
    const pct = (p1 / p0 - 1) * 100, u1 = predAt(l, p1, p0, u0);
    T.u0 += u0; T.u1 += u1; T.r0 += p0 * u0; T.r1 += p1 * u1;
    return { ...ident(l), model_elasticity: l.e, start_net_price_eur: p0, start_was_promo_week: l.d[W - 1] > 0, new_net_price_eur: r(p1, 2), price_change_pct: r(pct, 2),
      predicted_units_per_week_now: u0, predicted_units_per_week_new: r(u1), units_change_pct: r((u1 / u0 - 1) * 100, 2),
      predicted_revenue_per_week_now_eur: r(p0 * u0, 0), predicted_revenue_per_week_new_eur: r(p1 * u1, 0),
      revenue_change_eur_per_week: r(p1 * u1 - p0 * u0, 0), revenue_change_pct: r((p1 * u1 / (p0 * u0) - 1) * 100, 2),
      warning: Math.abs(pct) > 25 ? "more than 25% from the current price: outside most prices the model has seen, rough estimate only" : undefined };
  });
  return {
    result: { start_week: LATEST, method: "units_new = units_now x (new price / current price)^elasticity; closest rival's price held fixed; units_now = model prediction for the latest week",
      rows, totals: lines.length > 1 ? { predicted_units_now: r(T.u0), predicted_units_new: r(T.u1), units_change_pct: r((T.u1 / T.u0 - 1) * 100, 2),
        revenue_now_eur: r(T.r0, 0), revenue_new_eur: r(T.r1, 0), revenue_change_eur: r(T.r1 - T.r0, 0), revenue_change_pct: r((T.r1 / T.r0 - 1) * 100, 2) } : undefined,
      skipped: errs.length ? errs : undefined },
    source: { data: DATASET, columns: ["net_price_eur", "pred_units", "model_elasticity"], period: "latest week " + LATEST, model: MODEL_NAME, rows_used: lines.length },
  };
}

function periodWeeks(p) {
  p = (p || "latest_month").trim();
  if (p === "latest_week") return { a: W - 1, b: W, label: "latest week (" + LATEST + ")" };
  if (p === "last_4_weeks") return { a: W - 4, b: W, label: weekRange(W - 4, W) };
  const month = p === "latest_month" || p === "this_month" ? LATEST.slice(0, 7) : p;
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: `unknown period '${p}'; use latest_month, latest_week, last_4_weeks or YYYY-MM` };
  const idx = DATA.weeks.map((w, i) => [w, i]).filter(([w]) => w.slice(0, 7) === month).map(x => x[1]);
  if (!idx.length) return { error: `no data for ${month}: the data runs from ${DATA.weeks[0]} to the week of ${LATEST}` };
  return { a: idx[0], b: idx[idx.length - 1] + 1, label: `${month} (${idx.length} weeks: ${weekRange(idx[0], idx[idx.length - 1] + 1)})`,
    note: p === "latest_month" || p === "this_month" ? `the latest month in the data is ${month}; data ends the week of ${LATEST}` : undefined };
}
function rival_gap(a) {
  const F = buildFilter(a); if (F.error) return { result: { error: "unknown filter value", details: F.error } };
  const P = periodWeeks(a.period); if (P.error) return { result: { error: P.error } };
  const lines = L.filter(F.test);
  if (!lines.length) return { result: { error: "no lines match these filters", filters: F.applied } };
  const rows = lines.map(l => {
    const own = mean(l.np.slice(P.a, P.b)), riv = mean(l.rp.slice(P.a, P.b)), units = l.u.slice(P.a, P.b).reduce((s, x) => s + x, 0);
    return { ...ident(l), closest_rival: l.rv, own_avg_net_price_eur: r(own), rival_avg_net_price_eur: r(riv), gap_pct: r((own / riv - 1) * 100), units, _g: (own / riv - 1) * 100 };
  }).sort((x, y) => y._g - x._g);
  const g = rows.map(x => x._g), U = rows.reduce((s, x) => s + x.units, 0);
  return {
    result: { period: P.label, note: P.note, filters: F.applied, n_lines: rows.length,
      summary: { mean_gap_pct: r(mean(g)), median_gap_pct: r(median(g)), unit_weighted_gap_pct: r(rows.reduce((s, x) => s + x._g * x.units, 0) / U),
        lines_above_rival: g.filter(x => x > 0).length, lines_below_rival: g.filter(x => x < 0).length },
      rows: rows.slice(0, 40).map(({ _g, ...x }) => x), rows_truncated: rows.length > 40 ? rows.length - 40 : undefined,
      definition: "gap_pct = own average net price / closest rival's average net price - 1; closest rival = other brand in the same country, category and price segment with the nearest list price" },
    source: { data: DATASET, columns: ["net_price_eur", "closest_rival", "rival_net_price_eur", "units"], period: P.label, rows_used: rows.length },
  };
}

function explain_segment(a) {
  const G = DATA.seg_geometry, feats = G.features;
  const prof = s => ({ id: s.id, name: s.name, n_lines: s.n, avg_price_index: r(s.price_index), avg_model_elasticity: r(s.elasticity, 2),
    avg_units_per_week: r(s.avg_units, 0), promo_share_pct: r(s.promo_dependence * 100), revenue_52w_eur: r(s.revenue, 0), action: s.action });
  const src = { data: DATASET, columns: ["price_index", "units", "promo_flag", "model_elasticity", "segment_name"], period: "latest 52 weeks",
    model: "phase 2 K-means segmentation (k=5, standardised features: price index, model elasticity, log volume, promo share)" };
  if (a.sku_id) {
    const f = findLine(a.sku_id, a.country); if (f.error) return { result: f };
    const l = f.line, x = feats.map(k => l.f[k]), z = x.map((v, i) => (v - G.mean[i]) / G.sd[i]);
    const dist = Object.entries(G.centroids_z).map(([id, c]) => ({ segment: SEG(+id).name, distance: r(Math.sqrt(c.reduce((s, v, i) => s + (z[i] - v) ** 2, 0)), 2) }))
      .sort((p, q) => p.distance - q.distance);
    const seg = SEG(l.sg), oth = M.segments.filter(s => s.id !== l.sg);
    const featTable = [
      { feature: "price index (100 = category average)", this_line: r(l.f.price_index), segment_avg: r(seg.price_index), all_lines_avg: r(G.mean[0]) },
      { feature: "model elasticity", this_line: r(l.f.elasticity, 2), segment_avg: r(seg.elasticity, 2), all_lines_avg: r(G.mean[1], 2) },
      { feature: "avg units per week", this_line: r(l.f.avg_units_52w, 0), segment_avg: r(seg.avg_units, 0), all_lines_avg: r(Math.exp(G.mean[2]), 0) + " (geometric mean)" },
      { feature: "promo share of units %", this_line: r(l.f.promo_dependence * 100), segment_avg: r(seg.promo_dependence * 100), all_lines_avg: r(G.mean[3] * 100) },
    ];
    const zs = feats.map((k, i) => ({ feature: k, z_score: r(z[i], 2) })).sort((p, q) => Math.abs(q.z_score) - Math.abs(p.z_score));
    return { result: { ...ident(l), pricing_role: seg.name, action: seg.action, features_vs_segment: featTable,
      most_distinctive_features: zs, distance_to_each_segment_centre: dist,
      reading: `assigned to the nearest segment centre (${dist[0].segment}); the next closest is ${dist[1].segment}`,
      other_segments: oth.map(s => s.name) }, source: { ...src, line: `${l.s} in ${l.c}` } };
  }
  if (a.segment) {
    const m = matchValue("pricing_role", a.segment); if (!m.ok) return { result: { error: m.error, valid_values: m.valid_values } };
    const s = M.segments.find(x => x.name === m.value);
    const top = L.filter(l => l.sg === s.id).sort((p, q) => q.f.revenue_52w - p.f.revenue_52w).slice(0, 8)
      .map(l => ({ ...ident(l), model_elasticity: l.e, revenue_52w_eur: r(l.f.revenue_52w, 0) }));
    const byBrand = {}; L.filter(l => l.sg === s.id).forEach(l => { byBrand[l.b] = (byBrand[l.b] || 0) + 1; });
    return { result: { ...prof(s), lines_by_brand: byBrand, largest_lines: top }, source: src };
  }
  return { result: { k: M.k, segments: M.segments.slice().sort((p, q) => p.id - q.id).map(prof),
    why_k5: "chosen from elbow and silhouette for k=2..8 plus business sense" }, source: src };
}

function flags(a) {
  const F = buildFilter(a); if (F.error) return { result: { error: "unknown filter value", details: F.error } };
  const n = Math.max(1, Math.min(40, a.n || 10));
  const all = computeFlags().filter(f => (!a.rule || f.rule === a.rule) && (F.test(f.line) || (f.other && F.test(f.other))));
  const byRule = {}; all.forEach(f => { byRule[f.rule] = (byRule[f.rule] || 0) + 1; });
  return {
    result: { as_of: "latest week " + LATEST, thresholds: "dashboard defaults (F1 gap > 2%, F2 index move > 5 pts, F3 depth >= 10% and lift < 10%, F4 units < -10% YoY with index > +3 pts)",
      filters: F.applied, total_flags: all.length, by_rule: byRule, flags: all.slice(0, n).map(flagOut) },
    source: { data: DATASET, columns: ["net_price_eur", "promo_depth_pct", "units", "price_index", "pred_units", "model_elasticity"],
      period: "rules as of " + LATEST, model: MODEL_NAME + " (model view)", rows_used: all.length },
  };
}

function model_performance(a) {
  const by = a.breakdown || "category";
  const pct = v => r(v * 100, 1);
  return {
    result: { test_window: M.test_start + " to " + M.test_end + " (most recent 26 weeks, set aside before training, never shuffled)",
      train_window: M.train_start + " to the week before " + M.test_start, metric: "WAPE = sum |actual - predicted| / sum actual units",
      wape_pct: { model: pct(M.wape.model), baseline_recent_8_week_average: pct(M.wape.baseline_recent_avg), baseline_same_week_last_year: pct(M.wape.baseline_last_year) },
      wape_promo_weeks_pct: Object.fromEntries(Object.entries(M.wape_promo).map(([k, v]) => [k, pct(v)])),
      drivers: M.drivers.map(d => ({ driver: d.driver, test_wape_without_it_pct: pct(d.wape_without), increase_pts: r(d.increase_pts, 1) })),
      errors_by: by, errors: (M.errors[by] || []).map(e => ({ group: e.group, wape_model_pct: pct(e.wape_model), wape_baseline_pct: pct(e.wape_baseline), bias_pct: r(e.bias_pct, 1), test_rows: e.n })), worst_lines: M.worst.slice(0, 5).map(w => ({ sku_id: w.sku_id, country: w.country, product: w.sku_name, wape_pct: pct(w.wape), bias_pct: r(w.bias_pct, 1) })),
      rival_gap_coefficient: r(M.gap_coef, 3), promo_lift_pct: pct(M.promo_lift),
      elasticity_recovery: { corr_with_true: r(M.recovery.corr, 3), mean_abs_error: r(M.recovery.mae, 3) } },
    source: { data: DATASET, period: "test weeks " + M.test_start + " to " + M.test_end, model: MODEL_NAME },
  };
}

const IMPL = { dataset_info, rank_skus, get_sku, what_if_price, rival_gap, explain_segment, flags, model_performance };
function runTool(name, args) {
  const fn = IMPL[name];
  if (!fn) return { result: { error: `unknown tool ${name}` }, source: null };
  try { return fn(args || {}); } catch (e) { return { result: { error: "tool failed: " + e.message }, source: null }; }
}
module.exports = { TOOLS, runTool, LATEST, DATASET, VALUES };
