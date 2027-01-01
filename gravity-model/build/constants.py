"""Works out the numbers checks.py compares against. Run from gravity-model/ after any change to the data.
Written separately from the lesson answers, one neighborhood at a time, so that the two test each other."""
import csv, gzip, math, re
from collections import defaultdict
SP = dict(hh_under_30k=3843, hh_30_60k=4952, hh_60_100k=5820, hh_100_150k=7169, hh_150k_plus=9336)
H = list(csv.DictReader(open("data/neighborhoods.csv"))); S = list(csv.DictReader(open("data/stores.csv")))
T, R = {}, {}
for r in csv.DictReader(gzip.open("data/drive_times.csv.gz", "rt")):
    T[r["geoid"], r["dest_id"]], R[r["geoid"], r["dest_id"]] = float(r["minutes"]), float(r["miles"])
W = [sum(int(h[k]) * v for k, v in SP.items()) for h in H]; A = [int(s["building_sqft"]) * float(s["grocery_share"]) for s in S]
ids = [s["store_id"] for s in S]
def gc(h, s):       # spherical law of cosines, not haversine
    a, b, d = math.radians(float(h["lat"])), math.radians(float(s["lat"])), math.radians(float(s["lon"]) - float(h["lon"]))
    return 3958.8 * math.acos(min(1, math.sin(a) * math.sin(b) + math.cos(a) * math.cos(b) * math.cos(d)))
D = [[gc(h, s) for s in S] for h in H]; M = [[T[h["geoid"], i] for i in ids] for h in H]
def run(cost, beta, floor, size=A):
    sales, rows = [0.0] * len(size), []
    for w, c in zip(W, cost):
        p = [a / max(x, floor) ** beta for a, x in zip(size, c)]; t = sum(p); rows.append([x / t for x in p])
        for j, x in enumerate(p): sales[j] += w * x / t
    return sales, rows
def trip(beta):
    _, P = run(M, beta, 2); return sum(w * p * R[h["geoid"], i] for w, h, q in zip(W, H, P) for p, i in zip(q, ids)) / sum(W)
mi, Pm = run(D, 2, .5); mn, _ = run(M, 2, 2)
near = [min(range(len(S)), key=d.__getitem__) for d in D]
mv = max(range(len(S)), key=lambda j: abs(mn[j] - mi[j]))
bs = [1 + .25 * k for k in range(21)]; tr = [trip(b) for b in bs]; B6 = bs[min(range(21), key=lambda k: abs(tr[k] - 3.8))]
def add(site, beta):
    b, _ = run(M, beta, 2); a, _ = run([m + [T[h["geoid"], site]] for h, m in zip(H, M)], beta, 2, A + [60000])
    return a[-1], sum(x - y for x, y, s in zip(b, a, S) if s["banner"] == "Fry's") / a[-1]
avg = lambda m: sum(map(sum, m)) / len(m) / len(m[0])
out = dict(TOTAL=sum(W), W0=W[0], D2B=round(avg(D), 6), N2C=(round(sum(map(min, D)) / len(H), 6), sum(S[j]["banner"] == "Fry's" for j in near)), T3C=round(max(Pm[0]), 6), S4A=round(max(mi)),
           F4B=round(sum(x for x, s in zip(mi, S) if s["banner"] == "Fry's") / sum(W), 6),
           M5A=(round(avg(M), 5), M[0][0], M[300][50], M[709][108], round(avg([[R[h["geoid"], i] for i in ids] for h in H]), 5)),
           S5B=(round(max(mn)), ids[mv]), A6=(round(tr[4], 5), round(tr[12], 5)), B6=B6, T6=round(tr[bs.index(B6)], 4),
           R7={k: tuple(round(v, 4) for v in add(k, B6)) for k in "ABC"}, R7C={b: {k: round(add(k, b)[0]) for k in "ABC"} for b in (2, 3, 4, 5, 6)})
head = re.split(r"\n# Expected numbers", open("checks.py").read())[0].rstrip()
open("checks.py", "w").write(head + "\n\n\n# Expected numbers, written by build/constants.py\n" + "".join(f"{k} = {v!r}\n" for k, v in out.items()))
print(out)
