# Point links to the home page at "/" instead of "index.html", so Google sees one
# address per homepage (the index.html copies showed up as duplicates in Search Console).
# Only rewrites a link that really means this site's home page: "index.html" from a
# top-level page, "../index.html" from a page one folder down (blog/), or "index.html"
# from a blog page whose <base href> points at the site root. Fragments are kept.
import glob, os, re

def fix_home_links(root):
    changed = 0
    for depth, pattern in ((0, '*.html'), (1, 'blog/*.html')):
        rx = re.compile(r'href="' + re.escape('../' * depth) + r'index\.html(#[^"]*)?"')
        for f in glob.glob(os.path.join(root, pattern)):
            s = open(f, encoding='utf-8').read()
            r = rx
            if depth and re.search(r'<base href="(\.\./|/)"', s):
                r = re.compile(r'href="index\.html(#[^"]*)?"')
            n = r.sub(lambda m: 'href="/' + (m.group(1) or '') + '"', s)
            if n != s:
                open(f, 'w', encoding='utf-8').write(n); changed += 1
    return changed
