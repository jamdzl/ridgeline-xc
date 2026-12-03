"""Build the other two copies of the game from public/ (index.html + css/ + js/).
   python3 tools/variants.py single   -> dist/ridgeline-xc.html  (one file, works from disk / offline)
   python3 tools/variants.py claude   -> dist/claude-artifact.html (CDN three.js + Google Fonts, for the Claude-hosted copy)"""
import sys, os, re, base64
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(root, 'public/index.html'), encoding='utf-8').read()
head_local = '<link rel="stylesheet" href="fonts/fonts.css">'
hosted_meta = re.compile(r'\n<link rel="manifest"[^\n]*\n<meta name="theme-color"[^\n]*\n<link rel="icon"[^\n]*\n<link rel="apple-touch-icon"[^\n]*\n<meta name="apple-mobile-web-app-capable"[^\n]*')
out = sys.argv[1] if len(sys.argv) > 1 else 'single'
s = hosted_meta.sub('', src)
# re-join the modular site into one page: stylesheet and the ordered game scripts
s = s.replace('<link rel="stylesheet" href="css/game.css">', '<style>\n' + open(os.path.join(root, 'public/css/game.css'), encoding='utf-8').read() + '</style>')
# (fail loudly if index.html's tags were reformatted and the stylesheet wasn't inlined: the page would load unstyled)
assert 'href="css/game.css"' not in s and head_local in s, 'variants.py: index.html link tags changed; stylesheet not inlined'
js = sorted(f for f in os.listdir(os.path.join(root, 'public/js')) if f.endswith('.js'))
for f in js: s = s.replace('<script src="js/%s"></script>' % f, '<script>\n' + open(os.path.join(root, 'public/js', f), encoding='utf-8').read().replace('</script', '<\\/script') + '</script>')
if out == 'single':
    three = open(os.path.join(root, 'public/three.min.js'), encoding='utf-8').read().replace('</script', '<\\/script')
    s = s.replace('<script src="three.min.js"></script>', '<script>/* three.js r158, MIT License */\n' + three + '\n</script>')
    css = open(os.path.join(root, 'public/fonts/fonts.css'), encoding='utf-8').read()
    css = re.sub(r'url\(([^)]+\.woff2)\)', lambda m: 'url(data:font/woff2;base64,' + base64.b64encode(open(os.path.join(root, 'public/fonts', m.group(1)), 'rb').read()).decode() + ')', css)
    s = s.replace(head_local, '<style>' + css + '</style>')
    name = 'ridgeline-xc.html'
else:
    s = s.replace('<script src="three.min.js"></script>', '<script src="https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.min.js"></script>')
    s = s.replace(head_local, '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link href="https://fonts.googleapis.com/css2?family=Alfa+Slab+One&family=Barlow:wght@400;600;700&family=Barlow+Condensed:wght@600;700&display=swap" rel="stylesheet">')
    name = 'claude-artifact.html'
import subprocess, json, datetime
try:
    git = lambda *a: subprocess.check_output(['git', '-C', root] + list(a), text=True).strip()
    stamp = {'build': int(git('rev-list', '--count', 'HEAD')), 'sha': git('rev-parse', '--short', 'HEAD'), 'date': git('log', '-1', '--format=%cs'),
             'where': 'offline file' if name == 'ridgeline-xc.html' else 'Claude'}
    s = s.replace('const BUILD_EMBED=null;', 'const BUILD_EMBED=' + json.dumps(stamp) + ';')
except Exception as e:
    print('no build stamp:', e)
os.makedirs(os.path.join(root, 'dist'), exist_ok=True)
open(os.path.join(root, 'dist', name), 'w', encoding='utf-8').write(s)
print('wrote dist/' + name, len(s), 'bytes')
