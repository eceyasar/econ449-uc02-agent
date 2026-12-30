"""Expected answers for the 10 agent test questions, computed straight from the phase 2 CSV with pandas
(independently of the agent's JavaScript tools), so the test really checks the agent."""
import json, sys, numpy as np, pandas as pd
df = pd.read_csv(sys.argv[1]); out_path = sys.argv[2]
weeks = sorted(df.week_start.unique()); W = len(weeks); last = weeks[-1]
df["t"] = df.week_start.map({w: i for i, w in enumerate(weeks)})
ours = df.brand_group == "Arçelik Group"
lat = df[df.t == W - 1].set_index(["sku_id", "country"])
E = {}

# Q1: 5 most elastic Arçelik Group lines, -5% price
q = lat[lat.brand_group == "Arçelik Group"].sort_values("model_elasticity").head(5)
rows = []
for (s, c), r in q.iterrows():
    p0, u0, e = r.net_price_eur, r.pred_units, r.model_elasticity
    p1 = p0 * 0.95; u1 = u0 * (p1 / p0) ** e
    rows.append(dict(sku=s, country=c, e=e, rev0=p0 * u0, rev1=p1 * u1))
R0 = sum(x["rev0"] for x in rows); R1 = sum(x["rev1"] for x in rows)
E[1] = dict(lines=[(x["sku"], x["country"], round(x["e"], 2), round((x["rev1"] / x["rev0"] - 1) * 100, 1)) for x in rows],
            total_rev_change_eur=round(R1 - R0), total_rev_change_pct=round((R1 / R0 - 1) * 100, 1))

# Q2: dishwasher gap, latest month
mon = last[:7]; m = df[(df.week_start.str[:7] == mon) & ours & (df.category == "Dishwasher")]
g = m.groupby(["sku_id", "country"]).agg(own=("net_price_eur", "mean"), riv=("rival_net_price_eur", "mean"), rv=("closest_rival", "first"))
g["gap"] = (g.own / g.riv - 1) * 100
top = g.gap.idxmax()
E[2] = dict(month=mon, n_weeks=int(m.week_start.nunique()), n_lines=len(g), mean_gap=round(g.gap.mean(), 1), median_gap=round(g.gap.median(), 1),
            above=int((g.gap > 0).sum()), below=int((g.gap < 0).sum()), biggest=(top[0], top[1], g.loc[top, "rv"], round(g.loc[top, "gap"], 1)))

# Q3: pricing role of GRU-WM-M210 UK, with its clustering features (same definition as train_models.py)
l52 = df[df.t >= W - 52]
def feats(gr):
    return pd.Series(dict(pi=(gr.price_index * gr.units).sum() / gr.units.sum(), units=gr.units.mean(),
                          promo=gr.units[gr.promo_flag == 1].sum() / gr.units.sum() * 100, e=gr.model_elasticity.iloc[0], seg=gr.segment_name.iloc[0]))
F = l52.groupby(["sku_id", "country"]).apply(feats)
x = F.loc[("GRU-WM-M210", "UK")]; sm = F[F.seg == x.seg][["pi", "e", "units", "promo"]].astype(float).mean()
E[3] = dict(role=x.seg, price_index=round(x.pi, 1), elasticity=round(x.e, 2), units=round(x.units), promo_share=round(x.promo, 1),
            seg_avg=dict(pi=round(sm.pi, 1), e=round(sm.e, 2), promo=round(sm.promo, 1)))

# Q4: BEK-BO-E110 Germany to EUR 320
r = lat.loc[("BEK-BO-E110", "Germany")]; p0, u0, e = r.net_price_eur, r.pred_units, r.model_elasticity; u1 = u0 * (320 / p0) ** e
E[4] = dict(p0=p0, change_pct=round((320 / p0 - 1) * 100, 1), units0=u0, units1=round(u1, 1), units_change_pct=round((u1 / u0 - 1) * 100, 1),
            rev0=round(p0 * u0), rev1=round(320 * u1), rev_change=round(320 * u1 - p0 * u0))

# Q5: F1 ladder inversions (latest 4-week average net price, lower tier priced > 2% above higher tier in the same cell)
a4 = df[df.t >= W - 4].groupby(["country", "category", "segment", "sku_id", "brand", "tier_rank"]).net_price_eur.mean().reset_index()
f1 = []
for _, cell in a4.groupby(["country", "category", "segment"]):
    for _, a in cell.iterrows():
        for _, b in cell.iterrows():
            if a.tier_rank > b.tier_rank:
                gap = (a.net_price_eur / b.net_price_eur - 1) * 100
                if gap > 2: f1.append((gap, a.sku_id, a.country, a.brand, b.brand))
f1.sort(reverse=True)
E[5] = dict(count=len(f1), biggest=dict(sku=f1[0][1], country=f1[0][2], brand=f1[0][3], above=f1[0][4], gap=round(f1[0][0], 1)))

# Q6: held-out WAPE
te = df[df.split == "test"].copy()
ly = df.set_index(["sku_id", "country", "t"]).units
te["ly"] = [ly[(s, c, t - 52)] for s, c, t in zip(te.sku_id, te.country, te.t)]
w = lambda p: np.abs(te.units - p).sum() / te.units.sum() * 100
E[6] = dict(test_start=te.week_start.min(), test_end=te.week_start.max(), model=round(w(te.pred_units), 1),
            baseline_recent=round(w(te.baseline_units), 1), baseline_ly=round(w(te.ly), 1))

# Q7: top revenue Arçelik Group line in Germany, last 13 weeks
r13 = df[(df.t >= W - 13) & ours & (df.country == "Germany")].groupby(["sku_id", "sku_name"]).agg(rev=("revenue_eur", "sum"), e=("model_elasticity", "first"))
top = r13.rev.idxmax()
E[7] = dict(sku=top[0], name=top[1], revenue=round(r13.loc[top, "rev"]), elasticity=round(r13.loc[top, "e"], 2))

# Q8, Q9: out of scope
E[8] = dict(answer="not in the data: no costs or margins")
E[9] = dict(answer="not in the data: France is not one of the countries", countries=sorted(df.country.unique()))

# Q10: Grundig refrigerators in Türkiye +3%
s10 = lat[(lat.brand == "Grundig") & (lat.category == "Refrigerator") & (lat.index.get_level_values(1) == "Türkiye")]
u0 = s10.pred_units.sum(); u1 = (s10.pred_units * 1.03 ** s10.model_elasticity).sum()
r0 = (s10.net_price_eur * s10.pred_units).sum(); r1 = (s10.net_price_eur * 1.03 * s10.pred_units * 1.03 ** s10.model_elasticity).sum()
E[10] = dict(n_lines=len(s10), units0=round(u0, 1), units1=round(u1, 1), units_change_pct=round((u1 / u0 - 1) * 100, 1),
             rev0=round(r0), rev1=round(r1), rev_change=round(r1 - r0), rev_change_pct=round((r1 / r0 - 1) * 100, 1))

json.dump({str(k): v for k, v in E.items()}, open(out_path, "w"), ensure_ascii=False, indent=1, default=float)
for k, v in E.items(): print(k, v)
