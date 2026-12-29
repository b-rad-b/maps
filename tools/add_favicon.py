#!/usr/bin/env python3
"""Add the Pensador browser icon links to every page that has none.

Run from the repo root after adding a new page:  python3 tools/add_favicon.py
Pages that already declare their own icon (the installable apps: trail, calm, ritmo, daymoon)
are left alone. Icon files live at the repo root: favicon.ico (16/32/48) and favicon.svg
(the logo as is, navy; the SVG turns off-white in a dark colour scheme),
apple-touch-icon.png (180 px, full logo).
"""
import os, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
done = skipped = 0
for d, dirs, files in os.walk(root):
    dirs[:] = [x for x in dirs if x != '.git']
    for f in files:
        if not f.endswith('.html'):
            continue
        p = os.path.join(d, f)
        s = open(p, encoding='utf-8').read()
        if re.search(r'rel=["\'](?:shortcut )?icon["\']|apple-touch-icon', s):
            skipped += 1
            continue
        up = os.path.relpath(root, d).replace(os.sep, '/')
        up = '' if up == '.' else up + '/'
        tags = (f'<link rel="icon" href="{up}favicon.ico" sizes="48x48">\n'
                f'<link rel="icon" href="{up}favicon.svg" type="image/svg+xml">\n'
                f'<link rel="apple-touch-icon" href="{up}apple-touch-icon.png">\n')
        m = re.search(r'</title>[ \t]*\n?', s, re.I) or re.search(r'<head[^>]*>[ \t]*\n?', s, re.I)
        if not m:
            print('no <head> or <title>:', os.path.relpath(p, root), file=sys.stderr)
            continue
        ins = tags if s[m.start():m.end()].endswith('\n') else '\n' + tags
        open(p, 'w', encoding='utf-8').write(s[:m.end()] + ins + s[m.end():])
        done += 1
print(f'added to {done} pages, left {skipped} with their own icon')
