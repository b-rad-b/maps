"""Brand recipes for the white-space scan. One dict per study.

own / comp: functions that take the Overture places frame (name, lname, tax, basic_category, lon, lat, h3)
and return a boolean mask (lname = lower-case name, lbrand = lower-case Overture brand). demand: weights over metrics (suffix _r = summed within the trade radius,
no suffix = in the hex itself). white: rule for the white-space class among hexes with no own store.
"""
import re

MI = 1609.344
JUNK = r"support office|closed|coming soon|floral|warehouse|careers|bakery|counter|headquarters|wine|mini bags|zeek bar"

RECOVERY_NAME = r"cryo|cold plunge|plunge|red light|infrared|sauna|float|recovery|recover\b|hyperbaric|iv drip|iv lounge|iv therapy|hydration|contrast therap|biohack|longevity"
RECOVERY_EXCLUDE = r"addict|detox|rehab|sober|treatment|behavioral|mental|trauma|eating|wound|towing|outpatient|chiropract|physical therapy|dental|pediatric|recovery (?:center|centers|services|village)"

GROCERS = (r"safeway|albertsons|smart & final|vons\\b|ralphs|stater bros|walmart|fry's (?:food|market)|sprouts farmers|food 4 less|save mart|smith's (?:food|market)|superior grocers|bashas|food city|"
           r"vallarta|winco|cardenas|grocery outlet|el super\\b|trader joe|whole foods|aldi\\b|raley|northgate|pavilions|natural grocers|lowe's market|gelson|99 ranch|lucky\\b|foodmaxx|"
           r"el rancho|ranch market|aj's fine|king soopers|city market")

SUBS = r"subway|jersey mike|jimmy john|firehouse subs|port of subs|potbelly|capriotti|cheba hut|which wich|baggin"

BRANDS = {
    "sprouts": dict(
        title="Where could the next Sprouts go?",
        short="Sprouts white space",
        brand="Sprouts Farmers Market", own_file="sprouts.json",
        concept="natural and specialty grocery",
        radius_mi=3,
        own=lambda p: (p.lbrand.str.contains("sprouts farmers market") | p.lname.str.match(r"sprouts farmers market")) & ~p.lname.str.contains(JUNK),
        comp=lambda p: (p.lbrand.str.match(r"whole foods market|trader joe's|natural grocers") | p.lname.str.match(r"whole foods market|trader joe's|natural grocers")) & ~p.lname.str.contains(JUNK),
        comp_label="Whole Foods, Trader Joe's and Natural Grocers", comp_dedupe_m=250,
        comp_short="natural grocers",
        demand={"hh100_r": 0.30, "inc_share": 0.20, "ba_share": 0.20, "pop_r": 0.15, "road_km": 0.15},
        demand_text="households earning $100K+ within 3 mi (30%), the share of households earning $100K+ (20%), the share of adults with a bachelor's degree (20%), people within 3 mi (15%), arterial road in the hex (15%)",
        w_comp=0.30, w_own=1.0,
        min_market=("pop_r", 40000), min_text="40,000+ people within 3 miles",
        white=lambda d: d.comp_r <= 1, white_text="no Sprouts and at most one other natural grocer within 3 miles",
        contested_text="no Sprouts, but two or more other natural grocers within 3 miles",
        counties=None, area_text="Arizona, Nevada, New Mexico and Southern California",
        fields=[("People within 3 mi", "pop_r", 100), ("Households $100K+ within 3 mi", "hh100_r", 100), ("Share of households $100K+", "inc_pct", 1), ("Adults with a bachelor's degree", "ba_pct", 1)],
        home=dict(longitude=-113.6, latitude=34.2, zoom=5.4), spacing_km=10,
    ),
    "the-joint": dict(
        # Rebuilt December 2026 against The Joint's own published criteria: thejoint.com/realestate (site criteria) and
        # thejointfranchise.com/research/makes-attractive-location/ (co-tenancy: grocery anchor, quick-service restaurants, nail salons).
        title="Where is there room for another walk-in chiropractic clinic?",
        short="The Joint white space",
        brand="The Joint Chiropractic", own_file="the-joint.json",
        concept="walk-in, membership chiropractic",
        # 3 miles: the published 75,000 people and 25,000 to 40,000 households describe the same trade area only at about this radius.
        # Checked on the 205 clinics in the study area: at 3 mi the middle clinic has 109,000 people and 37,400 households;
        # at 5 mi it has 261,800 people and 91,300 households, far above the published household range.
        radius_mi=3,
        own=lambda p: p.lbrand.eq("the joint chiropractic") | (p.lname.str.match(r"the joint( chiropractic|\s*\.\.\.|$)") & (p.tax.eq("chiropractic") | p.basic_category.eq("complementary_and_alternative_medicine"))),
        comp=lambda p: p.tax.eq("chiropractic") | (p.lname.str.contains("chiropract") & p.basic_category.isin(["complementary_and_alternative_medicine", "health_care"])),
        comp_label="independent and chain chiropractors",
        comp_short="other chiropractors",
        income_band=(50000, 100000), income_fade=(25000, 50000),     # full credit inside the band, fading to zero at $25K and at $150K
        cotenant=dict(
            anchor=GROCERS, anchor_not=r"pharmacy|fuel|gas station|pickup|bakery|deli\b|coffee|liquor|floral",
            named={"Starbucks": r"starbucks", "Chipotle": r"chipotle", "Orangetheory": r"orangetheory", "Massage Envy": r"massage envy",
                   "Target": r"^target\b", "HomeGoods": r"homegoods|home goods", "PetSmart": r"petsmart"},
            qsr_tax=["fast_food_restaurant", "sandwich_shop", "burger_restaurant", "taco_restaurant", "chicken_restaurant", "chicken_wings_restaurant", "coffee_shop"],
            weights=(0.40, 0.30, 0.15, 0.15)),                       # grocery anchor, named co-tenants (up to 3), quick-service (up to 3), nail salons (up to 2)
        demand={"pop_r": 0.30, "cot": 0.30, "inc_band": 0.20, "a2564_r": 0.10, "road_km": 0.10}, raw=["cot", "inc_band"],
        demand_text="people within 3 mi (30%); co-tenancy in the hex and the ones touching it (30%: chain grocery store, The Joint's named co-tenants, quick-service restaurants, nail salons); fit of the estimated median household income within 3 mi to $50,000–$100,000 (20%); adults aged 25 to 64 within 3 mi (10%); arterial road in the hex (10%)",
        w_comp=0.03, w_own=1.0,
        min_rule=lambda d: (d.pop_r >= 75000) & (d.hh_r >= 25000), min_text="75,000+ people and 25,000+ households within 3 miles (The Joint's published minimums)",
        white=lambda d: d.comp_r / (d.a2564_r / 10000) <= 2.0, white_text="no clinic of The Joint within 3 miles, and at most 2 other chiropractors per 10,000 working-age adults",
        contested_text="no clinic of The Joint within 3 miles, but more than 2 other chiropractors per 10,000 working-age adults",
        counties=None, area_text="Arizona, Nevada, New Mexico and Southern California",
        fields=[("People within 3 mi", "pop_r", 100), ("Households within 3 mi", "hh_r", 100), ("Median household income within 3 mi (est.)", "mhi_r", 1000), ("Co-tenancy score (0–100)", "cot_100", 1)],
        note="This is a <b>format sample</b>: it screens public data against The Joint's published site criteria (<a href=\"https://www.thejoint.com/realestate\">thejoint.com/realestate</a>) and the co-tenancy described on its franchise site (<a href=\"https://www.thejointfranchise.com/research/makes-attractive-location/\">thejointfranchise.com</a>). It uses no member or sales data.",
        src_note="The Joint Chiropractic locations: the brand's public store locator, read 24 November 2026. Other chiropractors, grocery stores, co-tenants, quick-service restaurants and nail salons: Overture Maps places (read 24 November and 4 December 2026), matched by category, name and brand, so some are missed or misplaced. Household income brackets: ACS 2020–2024 table B19001. Site criteria: thejoint.com/realestate and thejointfranchise.com, read 4 December 2026. Scoring rebuilt 4 December 2026.",
        home=dict(longitude=-113.6, latitude=34.2, zoom=5.4), spacing_km=10,
    ),
    "optimyze": dict(
        title="Where should the next recovery studio go in metro Phoenix?",
        short="Optimyze white space",
        brand="Optimyze",
        concept="recovery and longevity studio (sauna, cold plunge, red light, compression)",
        radius_mi=3,
        own=lambda p: p.lname.str.match(r"optimyze"),
        comp=lambda p: (p.tax.isin(["cryotherapy", "iv_hydration", "health_spa", "health_and_wellness_club", "sauna", "float_spa"])
                        | (p.lname.str.contains(RECOVERY_NAME) & p.basic_category.isin(["wellness_service", "health_care", "sports_and_recreation", "lifestyle_services"])))
                       & ~p.lname.str.contains(RECOVERY_EXCLUDE) & ~p.lname.str.match(r"optimyze"),
        comp_label="cryotherapy, sauna, float, IV and recovery studios",
        comp_short="recovery studios",
        demand={"ba_r": 0.25, "ba_share": 0.15, "hh150_r": 0.25, "a2564_r": 0.20, "road_km": 0.15},
        demand_text="adults with a bachelor's degree within 3 mi (25%) and their share of all adults (15%), households earning $150K+ within 3 mi (25%), adults aged 25 to 64 within 3 mi (20%), arterial road in the hex (15%)",
        w_comp=0.15, w_own=1.0,
        min_market=("a2564_r", 20000), min_text="20,000+ adults aged 25 to 64 within 3 miles",
        white=lambda d: d.comp_r <= 2, white_text="no Optimyze and at most two other recovery studios within 3 miles (about a 10-minute drive)",
        contested_text="no Optimyze, but three or more other recovery studios within 3 miles",
        counties=["04013", "04021"], area_text="Maricopa and Pinal counties, Arizona",
        fields=[("Adults 25–64 within 3 mi", "a2564_r", 100), ("Households $150K+ within 3 mi", "hh150_r", 100), ("Adults with a bachelor's degree", "ba_pct", 1)],
        home=dict(longitude=-111.95, latitude=33.47, zoom=9.2), spacing_km=6,
    ),
    "eegees": dict(
        title="Where is eegee's full, and where is there room to grow?",
        short="eegee's white space",
        brand="eegee's",
        concept="quick-service sandwich and frozen-drink drive-thru",
        radius_mi=2,
        places="qsr2places", own_file="eegees.json", health=True,
        own=lambda p: p.lname.str.match(r"eegee") & ~p.lname.str.contains(r"factory|office|commissary|catering"),
        comp=lambda p: (p.lname + " " + p.lbrand).str.contains(SUBS + r"|sonic drive|bahama buck|dutch bros") & ~p.lname.str.match(r"eegee"),
        comp_label="Sonic, Dutch Bros, Bahama Buck's, Subway, Jersey Mike's, Jimmy John's, Firehouse Subs and other sub chains", comp_dedupe_m=120,
        comp_short="rival quick-service stores",
        demand={"pop_r": 0.40, "a2564_r": 0.15, "places": 0.20, "road_km": 0.25},
        demand_text="people within 2 mi (40%), adults aged 25 to 64 within 2 mi (15%), shops and services in the hex (20%), arterial road in the hex (25%)",
        w_comp=0.05, w_own=1.0,
        min_market=("pop_r", 20000), min_text="20,000+ people within 2 miles",
        white=lambda d: d.comp_r / (d.pop_r / 10000) <= 2.0, white_text="no eegee's within 2 miles and at most 2 rival stores per 10,000 residents",
        contested_text="no eegee's within 2 miles, but more than 2 rival stores per 10,000 residents",
        counties=["04013", "04019", "04021"], area_text="Pima, Pinal and Maricopa counties, Arizona",
        fields=[("People within 2 mi", "pop_r", 100), ("Adults 25–64 within 2 mi", "a2564_r", 100), ("Places in hex", "places", 1)],
        home=dict(longitude=-111.55, latitude=32.95, zoom=7.9), spacing_km=6,
        metros=[["Tucson", -110.93, 32.25, 10.4], ["Phoenix", -112.0, 33.48, 9.7], ["East Valley", -111.75, 33.36, 10.6], ["West Valley", -112.3, 33.55, 10.6], ["Casa Grande", -111.75, 32.88, 11]],
    ),
}
