"""Phase 3: build the data file the agent's tools read (lib/agent_data.json).

Inputs: the phase 2 CSV (with the model columns) and the phase 2 dashboard HTML (for the model results object).
Everything the tools return comes from here; nothing is typed in by hand.
"""
import json, re, sys, os
import numpy as np, pandas as pd

csv_path = sys.argv[1]
html_path = sys.argv[2]
out_path = sys.argv[3]

df = pd.read_csv(csv_path).sort_values(["country", "sku_id", "week_start"])
weeks = sorted(df.week_start.unique())
W = len(weeks)
df["t"] = df.week_start.map({w: i for i, w in enumerate(weeks)})

html = open(html_path, encoding="utf-8").read()
blob = re.search(r'<script type="application/json" id="data">(.*?)</script>', html, re.S).group(1)
model = json.loads(blob)["model"]

def r1(v, dp=1):
    v = round(float(v), dp)
    return int(v) if v == int(v) else v

lines = []
for (country, sku), g in df.groupby(["country", "sku_id"], sort=True):
    assert len(g) == W
    f = g.iloc[0]
    last52 = g[g.t >= W - 52]
    feat = {
        "price_index": float((last52.price_index * last52.units).sum() / last52.units.sum()),
        "elasticity": float(f.model_elasticity),
        "volume": float(np.log(last52.units.mean())),
        "promo_dependence": float(last52.units[last52.promo_flag == 1].sum() / last52.units.sum()),
        "avg_units_52w": float(last52.units.mean()),
        "revenue_52w": float(last52.revenue_eur.sum()),
    }
    lines.append({
        "s": sku, "c": country, "n": f.sku_name, "b": f.brand, "bg": f.brand_group, "k": f.category, "g": f.segment,
        "t": int(f.tier_rank), "tn": f.tier, "rv": f.closest_rival, "e": round(float(f.model_elasticity), 3),
        "sg": int(f.segment_id), "sgn": f.segment_name,
        "np": [r1(v, 2) for v in g.net_price_eur], "lp": [r1(v, 2) for v in g.list_price_eur],
        "d": [r1(v) for v in g.promo_depth_pct], "u": [int(v) for v in g.units],
        "pu": [r1(v) for v in g.pred_units], "pi": [r1(v) for v in g.price_index],
        "rp": [r1(v, 2) for v in g.rival_net_price_eur], "ca": [r1(v, 2) for v in g.cat_avg_price_eur],
        "f": {k: round(v, 4) for k, v in feat.items()},
    })

# segment geometry: same standardisation as train_models.py (StandardScaler, ddof=0)
cols = ["price_index", "elasticity", "volume", "promo_dependence"]
X = np.array([[l["f"][c] for c in cols] for l in lines])
mu, sd = X.mean(0), X.std(0)
Z = (X - mu) / sd
seg = np.array([l["sg"] for l in lines])
cent = {int(s): Z[seg == s].mean(0) for s in sorted(set(seg))}
nearest = np.array([min(cent, key=lambda s: np.sum((z - cent[s]) ** 2)) for z in Z])
agree = float((nearest == seg).mean())
print(f"nearest-centroid agrees with K-means label for {agree:.1%} of lines")

out = {
    "weeks": weeks, "latest_week": weeks[-1], "lines": lines,
    "seg_geometry": {"features": cols, "mean": mu.round(5).tolist(), "sd": sd.round(5).tolist(),
                     "centroids_z": {str(k): v.round(4).tolist() for k, v in cent.items()}},
    "model": {k: model[k] for k in ["alpha", "test_start", "test_end", "train_start", "n_train_rows", "n_test_rows",
                                    "wape", "wape_promo", "mae", "drivers", "errors", "worst", "gap_coef", "promo_lift",
                                    "recovery", "segments", "k", "elbow"]},
}
out["model"]["recovery"] = {k: v for k, v in out["model"]["recovery"].items() if k != "points"}
os.makedirs(os.path.dirname(out_path), exist_ok=True)
json.dump(out, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(f"{len(lines)} lines x {W} weeks -> {out_path} ({os.path.getsize(out_path)/1e6:.2f} MB)")
