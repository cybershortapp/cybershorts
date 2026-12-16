"""Step 2 of the free voice samples: Chatterbox (MIT licence, open source) reads a lively PSF sample in each male voice.
Every voice says its number first. EXAG sets how expressive it is, CFG the pacing."""
import os, subprocess, re
from pathlib import Path
import torch, torchaudio as ta
from chatterbox.tts import ChatterboxTTS
OUT = Path(__file__).parent / 'audio' / 'samples-oss'
SAMPLE = ("Three messages just landed on your phone. One of them is a trap. Can you tell which one? "
          "By the end of this lesson, you will. Here's the secret: every scam has three parts. The bait. The pressure. And the ask. "
          "Spot all three, and the trap stops working. Even when it's only one pound ninety-nine.")
VOICES = ['builtin', 'am_michael', 'am_fenrir', 'am_puck', 'am_liam', 'bm_george', 'bm_lewis', 'bm_daniel']
NUM = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
EX, CFG = float(os.environ.get('EXAG', '0.7')), float(os.environ.get('CFG', '0.4'))
torch.manual_seed(7)
m = ChatterboxTTS.from_pretrained(device='cpu')
parts = re.findall(r'[^.?!]+[.?!]', SAMPLE)
chunks = [' '.join(parts[i:i + 3]).strip() for i in range(0, len(parts), 3)]   # short pieces keep Chatterbox steady
silence = lambda s: torch.zeros(1, int(m.sr * s))
allw = [silence(.3)]
for i, v in enumerate(VOICES):
    ref = None if v == 'builtin' else str(OUT / f'ref-{v}.wav')
    if ref:   # the built-in voice comes first, so it is used before any reference replaces it
        m.prepare_conditionals(ref, exaggeration=EX)
    gen = lambda t: m.generate(t, exaggeration=EX, cfg_weight=CFG)
    one = [gen(f'Voice {NUM[i]}.'), silence(.5)]
    for c in chunks:
        one += [gen(c), silence(.25)]
    one.append(silence(1.0))
    w = torch.cat(one, dim=1)
    ta.save(str(OUT / f'{i + 1:02d}-{v}.wav'), w, m.sr)
    allw.append(w)
    print('voice', i + 1, v, round(w.shape[1] / m.sr, 1), 's', flush=True)
ta.save(str(OUT / 'all.wav'), torch.cat(allw, dim=1), m.sr)
for f in sorted(OUT.glob('*.wav')):
    if f.name.startswith('ref-'):
        continue
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(f), '-b:a', '64k', str(f.with_suffix('.mp3'))], check=True)
    f.unlink()
(OUT / 'list.txt').write_text('\n'.join(f'{i + 1}: {v}' for i, v in enumerate(VOICES)) + f'\nexaggeration {EX}, cfg {CFG}\n')
