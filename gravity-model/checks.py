"""Checks and hints for gravity_model.ipynb. Written by Claude.
Each check compares your result with a known number, and when it is off, tries to say why."""
import numpy as np
import pandas as pd

HINTS = {
 "1a": 'pd.read_csv("data/neighborhoods.csv", dtype={"geoid": str}) reads geoid as text.',
 "1b": 'Start with homes["spend"] = 0. Then loop: for band, dollars in SPEND.items(): and add homes[band] * dollars each time with +=.',
 "1c": 'Columns multiply row by row: stores["building_sqft"] * stores["grocery_share"]. For the second, divide one .sum() by another.',
 "2a": "Convert all four inputs with np.radians first. Then build h in one line, and return 2 * 3958.8 * np.arcsin(np.sqrt(h)).",
 "2b": 'The first two inputs are upright: homes["lat"].to_numpy()[:, None]. The last two are flat: stores["lat"].to_numpy().',
 "2c": 'miles.argmin(axis=1) gives 710 column numbers. Put them in square brackets after stores["banner"].to_numpy() to look up the names.',
 "3a": "pull = size / distance ** 2. NumPy does all three at once. Then divide pull by pull.sum().",
 "3b": "Three lines: raise the distances to the floor with np.maximum, work out pull with ** beta, and return pull / pull.sum(axis=1, keepdims=True).",
 "3c": 'huff(stores["grocery_sqft"].to_numpy(), miles, beta=2, floor=0.5). For top5: stores[["banner", "address"]].assign(share=shares[0]), then .sort_values(...) and .head(5).',
 "4a": 'homes["spend"].to_numpy() @ shares',
 "4b": 'stores.groupby("banner").agg(stores=("store_id", "count"), sales=("sales_by_miles", "sum")), then add market_share, then sort.',
 "5a": 'drive.pivot(index="geoid", columns="dest_id", values="minutes") is minutes_table. Then .loc[homes["geoid"], stores["store_id"]].to_numpy() puts it in order.',
 "5b": 'For the mover: change = (new column - old column).abs(), then stores.loc[change.idxmax(), "store_id"].',
 "6a": 'Make spending upright, homes["spend"].to_numpy()[:, None], so it multiplies every column of shares. Use .sum() with no axis to add up the whole table.',
 "6b": 'A list inside a table: pd.DataFrame({"beta": betas, "trip_miles": [average_trip(b) for b in betas]}). The closest row is (sweep["trip_miles"] - 3.8).abs().idxmin().',
 "7a": "Run huff twice. For the second run, use np.append(size, sqft) and np.column_stack([minutes, site_minutes]). after[-1] is the new store and after[:-1] is everyone else.",
 "7b": "Loop over the site IDs, append a dictionary for each to a list, and turn the list into a DataFrame. lost[is_frys].sum() is what Fry's loses.",
 "7c": "Two loops: for each beta, and for each site, keep add_store(site, 60_000, beta)[0]. A dictionary of dictionaries turns straight into a table.",
 "8a": 'winner: results.loc[results["new_sales"].idxmax(), "site_id"]. Then rebuild the after table from add_store and take its last column, [:, -1].',
 "8b": "Start with just areas.plot(ax=ax, column=\"site_share\", cmap=\"YlGnBu\", legend=True) and get that working. Give each later layer a label=... so that ax.legend() can find it.",
}


def hint(task):
    print(HINTS.get(task, f"No task {task}. Try one of: {', '.join(HINTS)}"))


class _Off(Exception):
    pass


def _need(ok, message):
    if not ok:
        raise _Off(message)


def _blank(*values):
    _need(not any(v is ... or v is None for v in values), "There is still a ... to fill in.")


def _near(got, want, message, tol=1e-4):
    _need(np.isfinite(got) and abs(got - want) <= tol * max(1, abs(want)), message)


def _1a(homes, stores):
    _need(isinstance(homes, pd.DataFrame) and isinstance(stores, pd.DataFrame), "homes and stores should both be tables from pd.read_csv.")
    _need(len(homes) == 710 and len(stores) == 109, f"Expected 710 neighborhoods and 109 stores, but got {len(homes)} and {len(stores)}. Are the files swapped?")
    g = homes["geoid"].iloc[0]
    _need(isinstance(g, str), f"geoid was read as a number ({g}), so its leading zero is gone. Use dtype.")
    _need(homes["geoid"].str.len().eq(12).all(), "Every geoid should be 12 characters long.")
    return "710 neighborhoods and 109 stores, with the leading zeros intact."


def _1b(homes):
    _need("spend" in homes, 'homes has no "spend" column yet.'); _blank(homes["spend"].iloc[0])
    _near(homes["spend"].iloc[0], W0, f"The first neighborhood should spend ${W0:,}, but yours says {homes['spend'].iloc[0]:,.0f}. If you ran the cell twice, make sure spend goes back to 0 first.")
    _near(homes["spend"].sum(), TOTAL, f"The total should be ${TOTAL:,}, but yours is {homes['spend'].sum():,.0f}.")
    return "Metro Tucson spends about $2.7 billion a year on groceries."


def _1c(stores, per):
    _need("grocery_sqft" in stores, 'stores has no "grocery_sqft" column yet.'); _blank(per, stores["grocery_sqft"].iloc[0])
    _near(stores["grocery_sqft"].sum(), 5233400, f"Total grocery space should be 5,233,400 sq ft, but yours is {stores['grocery_sqft'].sum():,.0f}. Did you multiply by grocery_share?")
    _near(per, TOTAL / 5233400, f"Divide all the spending by all the grocery space. You got {per:,.2f}.")
    return "The two totals fit together."


def _2a(f):
    d = f(32.2226, -110.9747, 33.4484, -112.0740); _blank(d)
    _need(abs(d - 106.07) < .3 or not 60 < abs(d) < 15000, f"Tucson to Phoenix should be about 106 miles, but you got {d:,.1f}. Check cos(lat1) * cos(lat2), and the 2 in front of R.")
    _need(abs(d - 106.07) < .3, f"Tucson to Phoenix should be about 106 miles, but you got {d:,.1f}. Are all four inputs in radians?")
    _need(f(32, -111, 32, -111) == 0, "The distance from a place to itself should be 0.")
    try:
        ok = np.shape(f(np.zeros((3, 1)), np.zeros((3, 1)), np.ones(2), np.ones(2))) == (3, 2)
    except TypeError:
        ok = False
    _need(ok, "It works for one pair but not for arrays. Use the np. functions, not the math ones.")
    return "Right for one pair, and it works on arrays."


def _2b(miles):
    _blank(miles); s = np.shape(miles)
    _need(s != (109, 710), "The table is sideways. The neighborhoods need the [:, None].")
    _need(s == (710, 109), f"The table should be (710, 109), but yours is {s}.")
    _near(np.mean(miles), D2B, f"The shape is right, but the average distance should be {D2B:.2f} miles and yours is {np.mean(miles):.2f}. Are lat and lon in the right order?")
    return "77,390 distances in one call."


def _2c(homes):
    _need("nearest_miles" in homes and "nearest_banner" in homes, "Add both columns, nearest_miles and nearest_banner."); _blank(homes["nearest_miles"].iloc[0], homes["nearest_banner"].iloc[0])
    _near(homes["nearest_miles"].mean(), N2C[0], f"The average nearest store should be {N2C[0]:.2f} miles away, but yours is {homes['nearest_miles'].mean():.2f}. Did you use axis=1?")
    _need((homes["nearest_banner"] == "Fry's").sum() == N2C[1], "The distances are right, but the banners don't match them. Look them up with argmin, not min.")
    return f"The average neighborhood is {N2C[0]:.1f} straight-line miles from a grocery store."


def _3a(share):
    _blank(share)
    _need(np.shape(share) == (3,), "share should hold three numbers.")
    _need(not np.allclose(share, [.5, .333333, .166667], atol=1e-3), "Distance has dropped out. Divide size by distance ** 2.")
    _need(abs(np.sum(share) - 1) < 1e-9, f"The shares should add to 1, but yours add to {np.sum(share):,.2f}. Divide each pull by the sum of the pulls.")
    _need(np.allclose(share, [.4, .533333, .066667], atol=1e-4), "They add to 1, but the split is off. Square the distance first, then divide the size by it.")
    return "The small store a mile away beats the big one two miles away."


def _3b(f):
    size = np.array([60000., 20000., 40000.]); d = np.array([[2., 1., 4.], [1., 3., 0.0]])
    r = f(size, d.copy(), 2, .5); _blank(r)
    _need(np.shape(r) == (2, 3), f"Two neighborhoods and three stores should give a (2, 3) table, but yours is {np.shape(r)}.")
    _need(np.isfinite(r).all(), "A distance of 0 broke the math. Apply the floor before you divide.")
    _need(np.allclose(r.sum(axis=1), 1), "Each row should add to 1. Sum with axis=1 and keepdims=True.")
    _need(np.allclose(r[0], [.4, .533333, .066667], atol=1e-4), "The first row should match your answer in 3a. Is beta used as the power?")
    _need(np.allclose(r[1], [.27, .01, .72], atol=1e-3), "The floor isn't working as expected: a distance of 0 should count as 0.5.")
    _need(np.allclose(f(size, d.copy(), 1, .5)[0], [.5, .333333, .166667], atol=1e-3), "Changing beta should change the answer. Is the 2 typed in?")
    return "That is the whole model, in a few lines."


def _3c(shares, top5):
    _blank(shares, top5)
    _need(np.shape(shares) == (710, 109), f"shares should be (710, 109), but yours is {np.shape(shares)}.")
    _near(shares[0].max(), T3C, f"The top share for the first neighborhood should be {T3C:.3f}, but yours is {shares[0].max():.3f}. Use grocery_sqft, miles, beta=2 and floor=0.5.", 1e-3)
    _need(len(top5) == 5 and {"banner", "address", "share"} <= set(top5.columns), "top5 should have five rows and the columns banner, address and share.")
    _need(top5["share"].is_monotonic_decreasing and abs(top5["share"].iloc[0] - shares[0].max()) < 1e-9, "top5 should start with the biggest share and go down.")
    return f"The favorite store gets only {T3C:.0%}. The rest is spread out."


def _4a(stores):
    _need("sales_by_miles" in stores, 'stores has no "sales_by_miles" column yet.'); s = stores["sales_by_miles"]; _blank(s.iloc[0])
    _near(s.sum(), TOTAL, f"Dollars are leaking. The stores received {s.sum():,.0f} of {TOTAL:,}.")
    _near(s.max(), S4A, "The total is right, but the split between stores is not. Is beta back at 2 and the floor at 0.5? Rerun 3c, then this cell.", 1e-3)
    return "Every dollar spent lands in a store."


def _4b(t):
    _blank(t); _need({"stores", "sales", "market_share"} <= set(t.columns), "by_banner needs the columns stores, sales and market_share.")
    _need(len(t) == 19, f"There should be 19 banners, but you have {len(t)} rows.")
    _need(t["sales"].is_monotonic_decreasing, "Sort by sales, largest first.")
    _near(t["market_share"].sum(), 1, "The market shares should add to 1.")
    top = t.reset_index()["banner"].iloc[0]; _need(top == "Fry's" and abs(t["market_share"].iloc[0] - F4B) < 1e-3, f"Fry's should lead with {F4B:.1%}.")
    return f"By size and location alone, Fry's leads with {F4B:.0%} of sales."


def _5a(m, r):
    _blank(m, r); _need(np.shape(m) == (710, 109) and np.shape(r) == (710, 109), f"Both should be (710, 109). Yours are {np.shape(m)} and {np.shape(r)}. Did the new sites A, B and C stay in?")
    _need(np.isfinite(np.asarray(m, float)).all(), "There are blanks in the table. Was geoid read as text?")
    _near(np.mean(m), M5A[0], f"The average should be {M5A[0]:.2f} minutes, but yours is {np.mean(m):.2f}.", 1e-3)
    ok = [abs(m[0, 0] - M5A[1]) < .05, abs(m[300, 50] - M5A[2]) < .05, abs(m[709, 108] - M5A[3]) < .05]
    _need(all(ok), "The numbers are all there, but in the wrong order. Use .loc with homes[\"geoid\"] and stores[\"store_id\"].")
    _near(np.mean(r), M5A[4], "minutes is right, but road_miles is not. Did you pivot the miles column?", 1e-3)
    return "Right size, right order. This is the step that fails silently in real projects."


def _5b(stores, mover):
    _need("sales_by_minutes" in stores, 'stores has no "sales_by_minutes" column yet.'); _blank(stores["sales_by_minutes"].iloc[0], mover)
    _near(stores["sales_by_minutes"].sum(), TOTAL, "Dollars are leaking. The total should match the spending.")
    _near(stores["sales_by_minutes"].max(), S5B[0], "The total is right, but the split is not. Use minutes, beta=2 and floor=2.", 1e-3)
    _need(mover == S5B[1], f"The sales are right, but {mover} isn't the biggest mover. Did you count drops as well as gains? .abs() does that.")
    return "One line to rerun the whole city."


def _6a(f):
    a = f(2); _blank(a)
    _near(a, A6[0], f"With beta = 2 the average trip should be {A6[0]:.2f} road miles, but you got {a:,.2f}." + (" That is close to the average of every pair; weight by shares." if a > 14 else " Use road_miles, not miles or minutes, and divide by total spending."), 1e-3)
    _near(f(4), A6[1], "Right for beta = 2 but not for beta = 4. Is the 2 typed into the function?", 1e-3)
    return f"{A6[0]:.1f} miles with beta = 2."


def _6b(t, b):
    _blank(t, b); _need({"beta", "trip_miles"} <= set(t.columns) and len(t) == 21, "sweep needs 21 rows and the columns beta and trip_miles.")
    _need(t["trip_miles"].is_monotonic_decreasing, "Trips should get shorter as beta rises.")
    _need(abs(b - B6) < 1e-6, f"The sweep looks right, but {b} isn't the closest to 3.8 miles.")
    return f"Beta = {B6} fits best, with an average trip of {T6:.2f} miles."


def _7a(f):
    r = f("A", 60000, B6); _need(isinstance(r, tuple) and len(r) == 2, "Return two things: new_sales and lost."); n, l = r; _blank(n, l)
    _need(np.shape(l) == (109,), f"lost should have 109 numbers, one per existing store. Yours has the shape {np.shape(l)}.")
    _need(np.sum(l) > 0, "lost should be positive: before minus after.")
    _near(np.sum(l), n, "The new store's sales should equal what the others lose, because no new money appears.")
    _near(n, R7["A"][0], f"Site A should sell ${R7['A'][0]:,.0f}, but you got {n:,.0f}. Check the 2-minute floor and the order of the site's minutes.", 1e-3)
    _near(f("C", 60000, 2)[0], R7C[2]["C"], "Right for one beta, but not when beta changes. Use the beta passed in, in both runs.", 1e-3)
    return "What the new store gains, the others lose, to the dollar."


def _7b(t):
    _blank(t); _need({"site_id", "new_sales", "overlap"} <= set(t.columns) and len(t) == 3, "results needs three rows and the columns site_id, new_sales and overlap.")
    for k, r in t.set_index("site_id").iterrows():
        _near(r["new_sales"], R7[k][0], f"Site {k}'s sales are off. Did you use 60,000 sq ft and best_beta?", 1e-3)
        _near(r["overlap"], R7[k][1], f"Site {k}'s overlap should be {R7[k][1]:.0%}, but yours is {r['overlap']:.2f}. Divide what Fry's loses by the new store's sales.", 1e-3)
    return "The site with the most overlap is not the one with the most sales."


def _7c(t):
    _blank(t); t = t if set(t.columns) >= {"A", "B", "C"} else t.T
    _need(set(t.columns) >= {"A", "B", "C"} and sorted(float(i) for i in t.index) == [2, 3, 4, 5, 6], "stress needs the columns A, B and C, and one row for each beta from 2 to 6.")
    for b in R7C:
        for k in "ABC":
            _near(t.loc[b, k], R7C[b][k], f"Site {k} at beta = {b} should be ${R7C[b][k]:,.0f}.", 1e-3)
    return "The winner changes with beta. Your choice in lesson 6 decides the recommendation."


def _8a(w, homes):
    _blank(w); _need("site_share" in homes, 'homes has no "site_share" column yet.'); _blank(homes["site_share"].iloc[0])
    _need(w == max(R7, key=lambda k: R7[k][0]), f"{w} doesn't have the highest sales in results.")
    _need(homes["site_share"].between(0, 1).all(), "Shares should run from 0 to 1.")
    _near((homes["site_share"] * homes["spend"]).sum(), R7[w][0], "The shares don't add up to the site's sales in 7b.", 1e-3)
    return f"The site would win up to {homes['site_share'].max():.0%} of a neighborhood's grocery spending."


def _8b(fig, ax):
    words = " ".join(t.get_text() for a in fig.axes for t in a.texts + [a.title, a._left_title, a._right_title]) + " ".join(t.get_text() for t in fig.texts) + (fig._suptitle.get_text() if fig._suptitle else "")
    miss = [name for name, ok in [("the neighborhoods", ax.collections), ("a title", fig._suptitle or any(a.get_title(loc=k) for a in fig.axes for k in ("left", "center", "right"))),
                                  ("a legend for the symbols", any(a.get_legend() for a in fig.axes)), ("a color legend", len(fig.axes) > 1), ("the scale bar", "miles" in words),
                                  ("the north arrow", "N" in words.split()), ("the sources", "Census" in words)] if not ok]
    _need(not miss, "The map still needs " + ", ".join(miss) + ".")
    _need(ax.get_xlim()[1] > 1000, "The map is in degrees. Project every layer with .to_crs(32612).")
    return "All the parts are there. Now look at it as a stranger would: can you read every label, and does the title say what you found?"


def check(task, *args):
    try:
        print("✅", task, "-", globals()["_" + task](*args))
    except _Off as e:
        print("❌", task, "-", e, f'\n   Stuck? Run hint("{task}")')
    except Exception as e:
        print("❌", task, f"- your code stopped with {type(e).__name__}: {e}", f'\n   Stuck? Run hint("{task}")')


# Expected numbers, written by build/constants.py
TOTAL = 2699876248
W0 = 1639980
D2B = 12.126762
N2C = (1.556298, 124)
T3C = 0.106252
S4A = 45892709
F4B = 0.255241
M5A = (21.76818, 16.5, 16.4, 30.5, 16.16161)
S5B = (49006309, 'S056')
A6 = (8.84911, 4.39281)
B6 = 4.75
T6 = 3.8269
R7 = {'A': (11844310.0466, 0.6043), 'B': (32194719.5359, 0.3179), 'C': (20483760.9085, 0.2183)}
R7C = {2: {'A': 18194743, 'B': 15574792, 'C': 25542014}, 3: {'A': 13978806, 'B': 24046327, 'C': 24019676}, 4: {'A': 12163918, 'B': 30333886, 'C': 21979204}, 5: {'A': 11841716, 'B': 32506419, 'C': 20016647}, 6: {'A': 12078038, 'B': 33057976, 'C': 18344080}}
