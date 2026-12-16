"""Step 1 of the free voice samples: make short reference clips from Kokoro's synthetic male voices (Apache 2.0),
so Chatterbox can borrow their tone without copying any real person's voice."""
from pathlib import Path
import numpy as np, soundfile as sf
from kokoro import KPipeline
OUT = Path(__file__).parent / 'audio' / 'samples-oss'
OUT.mkdir(parents=True, exist_ok=True)
REF = ("Hello there. Let me read a short passage for you, clearly and at a natural pace. "
       "It is a bright morning, the kettle is on, and the news is already busy. Here is what you need to know today.")
MEN = ['am_michael', 'am_fenrir', 'am_puck', 'am_liam', 'bm_george', 'bm_lewis', 'bm_daniel']
pipes = {'a': KPipeline(lang_code='a'), 'b': KPipeline(lang_code='b')}
for v in MEN:
    chunks = [np.asarray(a) for _, _, a in pipes[v[0]](REF, voice=v, speed=1.0)]
    sf.write(OUT / f'ref-{v}.wav', np.concatenate(chunks), 24000)
    print('reference', v, flush=True)
