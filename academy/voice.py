"""Record the CyberSid Fast Track narration with Azure neural voices (runs in GitHub Actions).

usage: python academy/voice.py samples|full <narrator-voice>
Reads academy/segments.json, writes academy/audio/*.mp3 and academy/audio/manifest.json.
Each lesson is one SSML request with a bookmark before every part, so the app knows exactly
when each line starts and can light up words in time with the voice."""
import json, os, re, sys, time
from pathlib import Path
from xml.sax.saxutils import escape
import azure.cognitiveservices.speech as speechsdk

HERE = Path(__file__).parent
OUT = HERE / 'audio'
OUT.mkdir(exist_ok=True)
VOICE_RX = re.compile(r'^[a-z]{2}-[A-Z]{2}-[A-Za-z]+Neural$')
# the voices people hear in Microsoft Edge's read-aloud
SAMPLES = ['en-GB-RyanNeural', 'en-GB-ThomasNeural', 'en-GB-SoniaNeural', 'en-GB-LibbyNeural', 'en-US-AndrewNeural',
           'en-US-GuyNeural', 'en-US-ChristopherNeural', 'en-US-AriaNeural', 'en-AU-WilliamNeural', 'en-AU-NatashaNeural',
           'en-IN-PrabhatNeural', 'en-IN-NeerjaNeural']
SAMPLE_TEXT = ("Criminals rarely pick one person and study them. They send the same scam to millions of people at once, "
               "using automated tools. If a caller says they are from your bank, hang up, and call the number on the back "
               "of your card, for example oh eight oh oh, one two three, four five six seven.")

def synth(key, region, ssml, path):
    cfg = speechsdk.SpeechConfig(subscription=key, region=region)
    cfg.set_speech_synthesis_output_format(speechsdk.SpeechSynthesisOutputFormat.Audio24Khz48KBitRateMonoMp3)
    cfg.set_property(speechsdk.PropertyId.SpeechServiceResponse_RequestWordBoundary, 'true')
    syn = speechsdk.SpeechSynthesizer(speech_config=cfg, audio_config=speechsdk.audio.AudioOutputConfig(filename=str(path)))
    marks, words = [], []
    syn.bookmark_reached.connect(lambda e: marks.append((e.text, e.audio_offset / 1e7)))
    syn.synthesis_word_boundary.connect(lambda e: words.append((e.audio_offset / 1e7, e.duration.total_seconds(), e.text)) if e.boundary_type == speechsdk.SpeechSynthesisBoundaryType.Word else None)
    for attempt in range(6):
        r = syn.speak_ssml_async(ssml).get()
        if r.reason == speechsdk.ResultReason.SynthesizingAudioCompleted:
            return marks, words, r.audio_duration.total_seconds()
        d = r.cancellation_details
        print('retry', attempt, d.reason, (d.error_details or '')[:200], flush=True)
        marks.clear(); words.clear(); time.sleep(20 * (attempt + 1))
    sys.exit('synthesis failed')

def voices(narrator):
    """story characters get their own voices, never the narrator's"""
    pool = {'maya': ['en-GB-LibbyNeural', 'en-GB-SoniaNeural'], 'dev': ['en-GB-ThomasNeural', 'en-GB-RyanNeural'],
            'caller': ['en-US-GuyNeural', 'en-US-ChristopherNeural'], 'bank': ['en-GB-SoniaNeural', 'en-GB-LibbyNeural']}
    v = {'narrator': narrator}
    for who, opts in pool.items():
        v[who] = next(o for o in opts if o != narrator)
    return v

def ssml_for(groups, V):
    """groups: list of (cardkey, [[segkey, text, who], ...]). Consecutive parts in the same voice share one
    <voice> element (Azure allows at most 50 per request); a bookmark marks the start of every part."""
    out, cur = [], None
    for ck, segs in groups:
        for sk, text, who in segs:
            v = V.get(who, V['narrator'])
            if v != cur:
                if cur: out.append('</voice>')
                out.append(f'<voice name="{v}">'); cur = v
            out.append(f'<bookmark mark="{ck}|{sk}"/>{escape(text)}<break time="350ms"/>')
    if cur: out.append('</voice>')
    return '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-GB">' + ''.join(out) + '</speak>'

def timings(groups, marks, words, dur):
    """bookmark and word offsets -> {cardkey: [[segkey, start, end, [word starts]], ...]}"""
    order = [f'{ck}|{sk}' for ck, segs in groups for sk, _, _ in segs]
    at = dict(marks)
    starts, prev = [], 0.0
    for m in order:
        prev = at.get(m, prev); starts.append(prev)
    out = {}
    for i, m in enumerate(order):
        t0 = starts[i]; nxt = starts[i + 1] if i + 1 < len(order) else dur
        ws = [w for w in words if t0 - .01 <= w[0] < nxt - .02]
        t1 = (ws[-1][0] + ws[-1][1]) if ws else max(t0, nxt - .35)
        ck, sk = m.split('|')
        out.setdefault(ck, []).append([sk, round(t0, 2), round(min(nxt, t1 + .1), 2), [round(w[0], 2) for w in ws]])
    return out

def main():
    mode, narrator = sys.argv[1], sys.argv[2]
    if mode not in ('samples', 'full') or not VOICE_RX.match(narrator):
        sys.exit('bad input')
    key, region = os.environ['AZURE_SPEECH_KEY'], os.environ['AZURE_SPEECH_REGION']
    if mode == 'samples':
        (OUT / 'samples').mkdir(exist_ok=True)
        for v in SAMPLES:
            ssml = f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-GB"><voice name="{v}">{escape(SAMPLE_TEXT)}</voice></speak>'
            synth(key, region, ssml, OUT / 'samples' / f'{v}.mp3')
            print('sample', v, flush=True)
            time.sleep(3)
        return
    S = json.loads((HERE / 'segments.json').read_text())
    V = voices(narrator)
    man = {'voice': narrator, 'voices': V, 'lessons': {}}
    g = [('g', S['G'])]
    marks, words, dur = synth(key, region, ssml_for(g, V), OUT / 'global.mp3')
    man['G'] = timings(g, marks, words, dur)['g']
    jobs = [(lid, L) for lid, L in S['lessons'].items()] + [('final', S['final'])]
    for lid, L in jobs:
        groups = list(L.items())
        f = OUT / f'L{lid}.mp3'
        marks, words, dur = synth(key, region, ssml_for(groups, V), f)
        entry = {'f': f'audio/L{lid}.mp3', 'd': round(dur, 1), 'c': timings(groups, marks, words, dur)}
        if lid == 'final':
            man['final'] = entry
        else:
            man['lessons'][lid] = entry
        print(lid, round(dur), 's', flush=True)
        (OUT / 'manifest.json').write_text(json.dumps(man))
        time.sleep(2)
    print('done')

if __name__ == '__main__':
    main()
