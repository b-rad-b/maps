# Tucson grocery gravity model

A Huff gravity model in Python: how grocery spending in 710 metro Tucson neighborhoods splits among 109 stores, and what a new store would take from the others at three candidate sites.

**Status: in progress.** `gravity_model.ipynb` is a set of eight lessons with blanks. Brad Bohall writes the model, the analysis and the map.

[Open in Google Colab](https://colab.research.google.com/github/b-rad-b/maps/blob/main/gravity-model/gravity_model.ipynb), or run it locally with Python 3.11+ and `pandas numpy matplotlib geopandas jinja2 jupyter`.

| File | What it is | Who made it |
|---|---|---|
| `gravity_model.ipynb` | The model, lesson by lesson | Lessons: Claude. Model code and conclusions: Brad |
| `checks.py`, `mapkit.py` | Answer checks and hints; scale bar, north arrow, locator, credits | Claude |
| `data/` | Cleaned public data ([notes and limits](data/README.md)) | Claude |
| `build/` | Scripts that made the data and the check numbers | Claude |

This is a screening model built on public data, not a sales forecast. It is not affiliated with any retailer named in it.
