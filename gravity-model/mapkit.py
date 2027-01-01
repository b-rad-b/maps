"""Map furniture for lesson 8: scale bar, north arrow, Arizona locator and source credits. Written by Claude.
Expects a map projected to UTM zone 12 North (EPSG:32612), in meters."""
import geopandas as gpd
import matplotlib.patheffects as pe
import numpy as np
from matplotlib.patches import Rectangle

MILE = 1609.344
CREDIT = ("Households: US Census Bureau, ACS 2020–24. Spending: BLS Consumer Expenditure Survey 2024. Stores: USDA SNAP retailers (Dec. 2026),\n"
          "Overture Maps places and buildings (Oct. 2026). Drive times: Valhalla on Overture roads, no traffic. Site: Pima County parcels (Oct. 2026).\n"
          "Travel benchmark: USDA FoodAPS 2012–13. Freeways and boundaries: US Census Bureau. Projection: UTM zone 12N, WGS 84.")
_halo = [pe.withStroke(linewidth=3, foreground="white")]


def scale_bar(ax, miles=5, at=(0.68, 0.045)):
    """A bar of the given length. `at` is its left end, as a fraction of the map's width and height."""
    (x0, x1), (y0, y1) = ax.get_xlim(), ax.get_ylim()
    x, y, h = x0 + at[0] * (x1 - x0), y0 + at[1] * (y1 - y0), 0.006 * (y1 - y0)
    k = 0.9996 * (1 + ((x0 + x1) / 2 - 500_000) ** 2 / (2 * 6_378_137 ** 2))     # UTM scale at the middle of the map
    half = miles * MILE * k / 2
    for i, c in enumerate(("black", "white")):
        ax.add_patch(Rectangle((x + i * half, y), half, h, facecolor=c, edgecolor="black", linewidth=0.8, zorder=10))
    for v, t in ((0, "0"), (half, f"{miles / 2:g}"), (2 * half, f"{miles:g} miles")):
        ax.text(x + v, y + 1.8 * h, t, ha="center", va="bottom", fontsize=9, zorder=10, path_effects=_halo)


def north_arrow(ax, at=(0.94, 0.11)):
    """Points to true north, which UTM grid north differs from by well under a degree here."""
    ax.annotate("", xy=(at[0], at[1] + 0.05), xytext=at, xycoords="axes fraction", zorder=10,
                arrowprops=dict(facecolor="black", edgecolor="white", width=4, headwidth=13, headlength=13))
    ax.text(at[0], at[1] + 0.055, "N", transform=ax.transAxes, ha="center", va="bottom", fontsize=13, fontweight="bold", zorder=10, path_effects=_halo)


def locator(fig, ax, size=0.13):
    """Arizona, with the map's area boxed, in the top right corner of the map."""
    fig.canvas.draw()
    b = ax.get_position()
    a = fig.add_axes([b.x1 - size - 0.005, b.y1 - size - 0.005, size, size])
    gpd.read_file("data/arizona.geojson").to_crs(32612).plot(ax=a, color="#e6e6e6", edgecolor="#555555", linewidth=0.8)
    (x0, x1), (y0, y1) = ax.get_xlim(), ax.get_ylim()
    a.add_patch(Rectangle((x0, y0), x1 - x0, y1 - y0, facecolor="#d95f02", edgecolor="#d95f02", alpha=0.6))
    a.text(0.42, 0.66, "Arizona", transform=a.transAxes, ha="center", fontsize=8)
    a.set_xticks([]); a.set_yticks([]); a.patch.set_alpha(0.95)
    return a
