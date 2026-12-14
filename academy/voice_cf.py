"""Record the Fast Track narration with Deepgram Aura-2 voices through our existing Cloudflare Workers AI account.

usage: python academy/voice_cf.py samples <unused>
       python academy/voice_cf.py full <speaker>
Uses CF_ACCOUNT_ID and CF_API_TOKEN (the same ones the news pipeline uses for pictures)."""
import json, os, re, sys, time
from pathlib import Path
import hashlib, subprocess
import httpx

HERE = Path(__file__).parent
OUT = HERE / 'audio'
SPEAKERS = ['draco', 'pandora', 'hyperion', 'theia', 'orion', 'arcas', 'zeus', 'athena']
SAMPLE = ("Criminals rarely pick one person and study them. They send the same scam to millions of people at once. "
          "If a caller says they are from your bank, hang up, and call the number on the back of your card.")

def speak(client, acct, token, text, speaker):
    url = f'https://api.cloudflare.com/client/v4/accounts/{acct}/ai/run/@cf/deepgram/aura-2-en'
    for attempt in range(4):
        r = client.post(url, headers={'Authorization': f'Bearer {token}'}, json={'text': text, 'speaker': speaker, 'encoding': 'mp3'}, timeout=120)
        ct = r.headers.get('content-type', '')
        if r.status_code == 200 and 'json' not in ct:
            return r.content
        if r.status_code == 200 and 'json' in ct:
            j = r.json()
            audio = (j.get('result') or {}).get('audio') if isinstance(j.get('result'), dict) else None
            if audio:
                import base64
                return base64.b64decode(audio)
        print('retry', attempt, r.status_code, r.text[:300], flush=True)
        time.sleep(15 * (attempt + 1))
    sys.exit('Cloudflare speech failed (daily free allowance may be used up)')

def main():
    mode, speaker = sys.argv[1], sys.argv[2]
    if mode not in ('samples', 'full', 'test') or not re.fullmatch(r'[a-z]{3,12}', speaker):
        sys.exit('bad input')
    acct, token = os.environ['CF_ACCOUNT_ID'].strip().strip('\'"'), os.environ['CF_API_TOKEN'].strip().strip('\'"')
    with httpx.Client() as c:
        if mode == 'test':
            d = OUT / 'samples-cf'; d.mkdir(parents=True, exist_ok=True)
            raw = pcm(speak(c, acct, token, (HERE / 'numbers_test.txt').read_text().strip(), speaker))
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', 'pipe:0', '-b:a', '48k', str(d / f'numbers-{speaker}.mp3')], input=raw, check=True)
            print('numbers test', speaker, flush=True)
            return
        if mode == 'samples':
            d = OUT / 'samples-cf'; d.mkdir(parents=True, exist_ok=True)
            for s in SPEAKERS:
                (d / f'{s}.mp3').write_bytes(speak(c, acct, token, SAMPLE, s))
                print('sample', s, flush=True)
            return
        full(c, acct, token, speaker)

SR = 24000
GAP = 0.35
CAST = {'maya': 'pandora', 'dev': 'draco', 'caller': 'zeus', 'bank': 'theia'}

PACE = float(os.environ.get('PACE', '0.93'))   # a little slower than the raw voice, pitch unchanged

def pcm(mp3):
    """decode an mp3 to 16-bit mono PCM at 24 kHz, at a calmer pace"""
    return subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', 'pipe:0', '-filter:a', f'atempo={PACE}', '-ac', '1', '-ar', str(SR), '-f', 's16le', 'pipe:1'],
                          input=mp3, capture_output=True, check=True).stdout

def build(c, acct, token, V, name, items):
    """items: [(cardkey, segkey, text, who)] -> audio/<name>.mp3 and {cardkey: [[segkey, t0, t1], ...]}"""
    out, man, t = [b'\0\0' * int(SR * .15)], {}, .15
    for ck, sk, text, who in items:
        a = pcm(speak(c, acct, token, text, V.get(who, V['narrator'])))
        d = len(a) / 2 / SR
        man.setdefault(ck, []).append([sk, round(t, 3), round(t + d, 3)])
        out += [a, b'\0\0' * int(SR * GAP)]
        t += d + GAP
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', 'pipe:0', '-b:a', '48k', str(OUT / f'{name}.mp3')],
                   input=b''.join(out), check=True)
    return man, round(t, 1)

def full(c, acct, token, narrator):
    """records lesson by lesson and saves progress after each one, so it can stop and carry on another day"""
    budget = int(os.environ.get('BUDGET', '200000'))
    S = json.loads((HERE / 'segments.json').read_text())
    V = dict(CAST, narrator=narrator)
    mp = OUT / 'manifest.json'
    M = json.loads(mp.read_text()) if mp.exists() else {}
    if M.get('voice') != narrator or M.get('engine') != 'aura-2':
        M = {'voice': narrator, 'engine': 'aura-2', 'voices': V, 'lessons': {}}
    used = 0
    if 'G' not in M:
        man, _ = build(c, acct, token, V, 'global', [('g', k, t, w) for k, t, w in S['G']])
        M['G'] = man['g']; used += sum(len(x[1]) for x in S['G'])
    jobs = list(S['lessons'].items()) + [('final', S['final'])]
    for lid, L in jobs:
        if lid in M['lessons'] or (lid == 'final' and 'final' in M):
            continue
        items = [(ck, sk, t, w) for ck, segs in L.items() for sk, t, w in segs]
        n = sum(len(i[2]) for i in items)
        if used + n > budget:
            print('budget reached before', lid, '- carry on next run', flush=True); break
        man, dur = build(c, acct, token, V, f'L{lid}', items)
        entry = {'f': f'audio/L{lid}.mp3', 'd': dur, 'c': man}
        if lid == 'final': M['final'] = entry
        else: M['lessons'][lid] = entry
        used += n
        mp.write_text(json.dumps(M))
        print(lid, dur, 's', used, 'characters so far', flush=True)
    mp.write_text(json.dumps(M))
    print('recorded', len(M['lessons']), 'of', len(S['lessons']), 'lessons;', 'final done' if 'final' in M else 'final pending')

if __name__ == '__main__':
    main()
