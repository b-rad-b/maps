# Four thousand weeks, 2027

A daily calendar for 2027: one idea, practice, question or quote per day, in twelve monthly themes that follow Oliver Burkeman's *Four Thousand Weeks: Time Management for Mortals* (2021). Personal and non-commercial. Ideas are paraphrased; quotes are credited on the day and translators on the notes section.

- `entries.txt`: the 365 entries, one line per day: `kind | title | text | source | translation` (i idea, p practice, ? question, q quote). `#` lines start a month.
- `template.html` + `build.py`: run `python3 build.py` to write `index.html`. The script takes dates and weekdays from Python's `calendar` module and asserts 365 entries and the right weekday in every cell.
- `four-thousand-weeks-2027-calendar.pdf`: 14 pages, US Letter landscape, made by printing `index.html` to PDF in Chromium.

The page is not indexed by search engines (`noindex`) and is not linked from the site's home page.
