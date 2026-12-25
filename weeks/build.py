#!/usr/bin/env python3
"""Build the Four Thousand Weeks 2027 calendar page (index.html) from entries.txt.
Usage: python3 build.py   (run from this folder). Dates and weekdays come from Python's calendar module."""
import calendar, datetime, html, json, pathlib
HERE = pathlib.Path(__file__).parent
YEAR = 2027
KIND = {'i': 'Idea', 'p': 'Practice', '?': 'Question', 'q': 'Quote'}
months, cur = [], None
for line in (HERE / 'entries.txt').read_text(encoding='utf8').splitlines():
    if not line.strip():
        continue
    f = [x.strip() for x in line.split('|')]
    if line.startswith('#'):
        cur = {'name': f[0][1:].strip(), 'theme': f[1], 'blurb': f[2], 'days': []}
        months.append(cur)
    else:
        f = [x.replace("'", '\u2019') for x in f]
        cur['days'].append({'k': f[0], 't': f[1], 'x': f[2], 's': f[3] if len(f) > 3 else '', 'tr': f[4] if len(f) > 4 else ''})
assert len(months) == 12
for i, m in enumerate(months, 1):
    assert len(m['days']) == calendar.monthrange(YEAR, i)[1], m['name']
assert sum(len(m['days']) for m in months) == 365
e = html.escape
WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
cal = calendar.Calendar(firstweekday=6)
out, doy = [], 0
nav = ''.join(f'<a href="#{m["name"][:3].lower()}"><b>{m["name"][:3]}</b><span>{e(m["theme"])}</span></a>' for m in months)
for mi, m in enumerate(months, 1):
    weeks = cal.monthdayscalendar(YEAR, mi)
    first = doy + 1
    cells = []
    for w in weeks:
        for col, d in enumerate(w):
            if d == 0:
                cells.append('<div class="day blank" aria-hidden="true"></div>')
                continue
            doy += 1
            en = m['days'][d - 1]
            assert datetime.date(YEAR, mi, d).strftime('%a') == WD[col]
            body = ''
            if en['k'] == 'q':
                body += f'<blockquote>{e(en["x"])}</blockquote><p class="src">{e(en["s"])}</p>'
                if en['tr']:
                    body += f'<p class="tr">{e(en["tr"])}</p>'
            else:
                body += f'<h3>{e(en["t"])}</h3><p>{e(en["x"])}</p>'
            cells.append(f'<article class="day k-{ {"i":"i","p":"p","?":"u","q":"q"}[en["k"]] }" id="d-{mi:02d}-{d:02d}" data-doy="{doy}" data-date="{WD[col]}, {m["name"]} {d}">'
                         f'<header><span class="num">{d}</span><span class="wd">{WD[col]}</span><span class="kind">{KIND[en["k"]]}</span></header>{body}</article>')
    out.append(f'''<section class="month rows{len(weeks)}" id="{m["name"][:3].lower()}">
<div class="mhead"><h2>{m["name"]} <span class="yr">{YEAR}</span></h2><p class="theme"><b>{e(m["theme"])}.</b> {e(m["blurb"])}</p><p class="span">Days {first}–{doy} of 365</p></div>
<div class="wdrow" aria-hidden="true">{''.join(f'<span>{w}</span>' for w in WD)}</div>
<div class="grid">{''.join(cells)}</div>
<p class="pfoot">Four thousand weeks, 2027 · Inspired by Oliver Burkeman’s <i>Four Thousand Weeks</i> (2021) · Ideas are paraphrased, quotes are credited</p>
</section>''')
assert doy == 365
page = (HERE / 'template.html').read_text(encoding='utf8').replace('<!--NAV-->', nav).replace('<!--MONTHS-->', '\n'.join(out))
(HERE / 'index.html').write_text(page, encoding='utf8')
print('built', len(page), 'bytes')
