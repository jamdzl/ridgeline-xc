#!/usr/bin/env python3
"""Build the game's recorded sounds into public/js/5s-samples.js.

Each sound in sources.json has one or more takes (cut from the credited original into src/). Every take is peak-
normalised to -1 dBFS, encoded as MP3 (the format every browser decodes) and embedded as base64, so the single-file
builds carry them too. The game picks a take at random and varies its pitch and level (playSample in 5-effects).
Run after adding or changing a clip:   python3 tools/sounds/build.py
"""
import base64, json, os, subprocess, tempfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'js', '5s-samples.js')
src = json.load(open(os.path.join(HERE, 'sources.json')))


def encode(path, ch, rate):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', str(ch), '-ar', '44100', '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)
    x = x * (0.89 / max(1e-6, float(np.abs(x).max())))
    with tempfile.NamedTemporaryFile(suffix='.mp3') as t:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', str(ch), '-ar', '44100', '-i', '-',
                        '-b:a', rate, t.name], input=x.astype(np.float32).tobytes(), check=True)
        return base64.b64encode(open(t.name, 'rb').read()).decode()


lines, total = [], 0
for name, s in src.items():
    takes = [encode(os.path.join(HERE, f), s.get('channels', 1), s.get('bitrate', '96k')) for f in s['files']]
    total += sum(len(b) for b in takes)
    lines.append(f'  // {s["credit"]} ({s["license"]})\n  {name}: [\n' +
                 ''.join(f"    '{b}',\n" for b in takes) + '  ],')
    print(f'{name}: {len(takes)} take(s), {sum(len(b) for b in takes) // 1024} KB base64')
open(OUT, 'w').write(
    '// Ridgeline Cross-Country — recorded sounds (built by tools/sounds/build.py from tools/sounds/sources.json; do not\n'
    '// edit by hand). Each sound has one or more takes: base64 MP3s, decoded once when audio starts (playSample in\n'
    '// 5-effects). Credits: tools/sounds/sources.json, README and the game\'s credits line.\n'
    '// Scripts load in order (1-…8) and share one scope; see README.\n'
    'const SAMPLES = {\n' + '\n'.join(lines) + '\n};\n')
print(f'total {total // 1024} KB base64')
