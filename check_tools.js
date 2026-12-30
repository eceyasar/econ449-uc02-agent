// Deterministic check: the agent's tools return the same numbers as the expected answers
// (tests/expected_values.json, computed separately with pandas from the CSV). Run: node tests/check_tools.js
const T = require("../lib/tools.js"), E = require("./expected_values.json");
const g = (n, a) => T.runTool(n, a).result; let fail = 0;
const eq = (name, a, b, tol = 0.051) => { const ok = typeof b === "string" ? a === b : Math.abs(a - b) <= tol; if (!ok) fail++; console.log(`${ok ? "ok  " : "FAIL"} ${name}: tool ${a} vs expected ${b}`); };
const top = g("rank_skus", { metric: "price_sensitivity", brand_group: "Arçelik Group", n: 5 }).rows;
top.forEach((r, i) => { eq(`Q1 #${i + 1} sku`, r.sku_id + " " + r.country, E[1].lines[i][0] + " " + E[1].lines[i][1]); eq(`Q1 #${i + 1} elasticity`, r.model_elasticity, E[1].lines[i][2], 0.006); });
const w1 = g("what_if_price", { items: top.map(r => ({ sku_id: r.sku_id, country: r.country })), change_pct: -5 });
eq("Q1 total revenue change", w1.totals.revenue_change_eur, E[1].total_rev_change_eur, 1);
const q2 = g("rival_gap", { brand_group: "Arçelik Group", category: "Dishwasher" });
eq("Q2 mean gap", q2.summary.mean_gap_pct, E[2].mean_gap); eq("Q2 median gap", q2.summary.median_gap_pct, E[2].median_gap);
eq("Q2 above", q2.summary.lines_above_rival, E[2].above, 0); eq("Q2 biggest", q2.rows[0].gap_pct, E[2].biggest[3]);
const q3 = g("explain_segment", { sku_id: "GRU-WM-M210", country: "UK" });
eq("Q3 role", q3.pricing_role, E[3].role); eq("Q3 price index", q3.features_vs_segment[0].this_line, E[3].price_index);
const q4 = g("what_if_price", { items: [{ sku_id: "BEK-BO-E110", country: "Germany" }], new_price_eur: 320 }).rows[0];
eq("Q4 units", q4.predicted_units_per_week_new, E[4].units1); eq("Q4 revenue change", q4.revenue_change_eur_per_week, E[4].rev_change, 1);
const q5 = g("flags", { rule: "F1", n: 1 });
eq("Q5 count", q5.total_flags, E[5].count, 0); eq("Q5 biggest sku", q5.flags[0].sku_id, E[5].biggest.sku);
const q6 = g("model_performance", {}).wape_pct;
eq("Q6 model", q6.model, E[6].model); eq("Q6 baseline", q6.baseline_recent_8_week_average, E[6].baseline_recent); eq("Q6 last year", q6.baseline_same_week_last_year, E[6].baseline_ly);
const q7 = g("rank_skus", { metric: "revenue", brand_group: "Arçelik Group", country: "Germany", n: 1 }).rows[0];
eq("Q7 sku", q7.sku_id, E[7].sku); eq("Q7 revenue", q7.revenue_eur, E[7].revenue, 1); eq("Q7 elasticity", q7.model_elasticity, E[7].elasticity, 0.006);
eq("Q9 France rejected", String(!!g("rival_gap", { country: "France" }).error), "true");
const q10 = g("what_if_price", { brand: "Grundig", category: "Refrigerator", country: "Türkiye", change_pct: 3 }).totals;
eq("Q10 units change", q10.units_change_pct, E[10].units_change_pct); eq("Q10 revenue change", q10.revenue_change_eur, E[10].rev_change, 1);
console.log(fail ? `${fail} FAILED` : "all tool outputs match the expected answers"); process.exit(fail ? 1 : 0);
