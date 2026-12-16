"""Record the Fast Track narration with Deepgram Aura-2 voices through our existing Cloudflare Workers AI account.

usage: python academy/voice_cf.py <mode> <narrator voice>
  samples  the 8 narrator samples (old)
  test     the numbers test (academy/numbers_test.txt) in one voice
  cast     story character auditions: every Aura-2 voice reads real story lines
  lesson   only the lessons in LESSONS, for example "1.1.1" (the feedback phrases come too)
  full     the whole course, lesson by lesson, until BUDGET runs out

Safety:
  * every line is saved in audio/clips the first time it is recorded, so the same line in the same voice is never paid for twice
  * BUDGET is the most characters sent to Cloudflare in one run (Aura-2 is $0.03 per 1,000 characters); the run stops before going over
Uses CF_ACCOUNT_ID and CF_API_TOKEN (the same ones the news pipeline uses for pictures)."""
import base64, hashlib, json, os, re, subprocess, sys, time
from pathlib import Path
import httpx

HERE = Path(__file__).parent
OUT = HERE / 'audio'
CLIPS = OUT / 'clips'
SR = 24000
GAP = 0.35
PACE = float(os.environ.get('PACE', '0.93'))     # narrator: a little calmer than the raw voice, pitch unchanged
CPACE = float(os.environ.get('CPACE', '0.97'))   # story characters: close to natural speed
BUDGET = int(os.environ.get('BUDGET', '10000'))
SPENT = [0]

SPEAKERS = ['draco', 'pandora', 'hyperion', 'theia', 'orion', 'arcas', 'zeus', 'athena']
SAMPLE = ("Three messages just landed on your phone. One of them is a trap. Can you tell which one? "
          "By the end of this lesson, you will. Here's the secret: every scam has three parts. The bait. The pressure. And the ask. "
          "Spot all three, and the trap stops working. Even when it's only one pound ninety-nine.")
WOMEN = ['amalthea', 'andromeda', 'asteria', 'athena', 'aurora', 'callista', 'cora', 'cordelia', 'delia', 'electra', 'harmonia', 'helena',
         'hera', 'iris', 'juno', 'luna', 'minerva', 'ophelia', 'pandora', 'phoebe', 'thalia', 'theia', 'vesta']
MEN = ['apollo', 'arcas', 'aries', 'atlas', 'draco', 'hermes', 'hyperion', 'janus', 'jupiter', 'mars', 'neptune', 'odysseus', 'orion',
       'orpheus', 'pluto', 'saturn', 'zeus']
ALL = set(WOMEN + MEN)
NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
        'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three']


class OverBudget(Exception):
    pass


MODEL = '@cf/deepgram/aura-2-en'
MEN1 = ['angus', 'arcas', 'orion', 'orpheus', 'perseus', 'helios', 'zeus']   # Aura-1 male voices


def speak(client, text, speaker):
    acct, token = os.environ['CF_ACCOUNT_ID'].strip().strip('\'"'), os.environ['CF_API_TOKEN'].strip().strip('\'"')
    url = f'https://api.cloudflare.com/client/v4/accounts/{acct}/ai/run/{MODEL}'
    for attempt in range(4):
        r = client.post(url, headers={'Authorization': f'Bearer {token}'}, json={'text': text, 'speaker': speaker, 'encoding': 'mp3'}, timeout=120)
        ct = r.headers.get('content-type', '')
        if r.status_code == 200 and 'json' not in ct:
            return r.content
        if r.status_code == 200 and 'json' in ct:
            j = r.json()
            audio = (j.get('result') or {}).get('audio') if isinstance(j.get('result'), dict) else None
            if audio:
                return base64.b64decode(audio)
        print('retry', attempt, r.status_code, r.text[:300], flush=True)
        time.sleep(15 * (attempt + 1))
    sys.exit('Cloudflare speech failed')


def clip(client, text, speaker):
    """the recorded mp3 for one line, from the saved clips when we already have it"""
    if speaker not in ALL and speaker not in MEN1:
        sys.exit(f'unknown voice {speaker}')
    f = CLIPS / f"{'a1-' if MODEL.endswith('aura-1') else ''}{speaker}-{hashlib.sha1(text.encode()).hexdigest()[:16]}.mp3"
    if f.exists():
        return f.read_bytes()
    if SPENT[0] + len(text) > BUDGET:
        raise OverBudget
    b = speak(client, text, speaker)
    CLIPS.mkdir(parents=True, exist_ok=True)
    f.write_bytes(b)
    SPENT[0] += len(text)
    return b


def cost_of(lines):
    """characters we would still have to pay for: lines not yet saved"""
    return sum(len(t) for t, s in lines if not (CLIPS / f"{s}-{hashlib.sha1(t.encode()).hexdigest()[:16]}.mp3").exists())


def pcm(mp3, pace):
    """decode an mp3 to 16-bit mono PCM at 24 kHz, at the given pace"""
    return subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', 'pipe:0', '-filter:a', f'atempo={pace}', '-ac', '1', '-ar', str(SR), '-f', 's16le', 'pipe:1'],
                          input=mp3, capture_output=True, check=True).stdout


def silence(sec):
    return b'\0\0' * int(SR * sec)


def to_mp3(raw, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', 'pipe:0', '-b:a', '48k', str(path)], input=raw, check=True)


def cast_voices():
    V = {'maya': 'pandora', 'dev': 'draco', 'caller': 'zeus', 'bank': 'theia'}
    for part in filter(None, os.environ.get('CAST', '').replace(' ', '').split(',')):
        who, _, v = part.partition('=')
        if who not in V or v not in ALL:
            sys.exit(f'bad CAST entry {part}')
        V[who] = v
    return V


def auditions(client):
    """every voice reads two real story lines; one long file for women's voices and one for men's, each voice announced by number"""
    S = json.loads((HERE / 'segments.json').read_text())
    pick = lambda lid, ck, sk: next(x for x in S['lessons'][lid][ck] if x[0] == sk)[1]
    lines = {'women': [pick('1.1.1', 'c0', 's3.0'), pick('2.3.1', 'c0', 's8.0')],   # Maya, then the bank
             'men': [pick('2.3.1', 'c0', 's6.0'), pick('2.3.1', 'c0', 's2.0')]}      # Dev, then the scam caller
    groups = {'women': WOMEN, 'men': MEN}
    todo = [(t, v) for g, vs in groups.items() for v in vs for t in lines[g]] + [(f'Number {NUMW[i + 1]}. {v.capitalize()}.', 'athena') for vs in groups.values() for i, v in enumerate(vs)]
    need = cost_of(todo)
    print('auditions need', need, 'new characters, budget', BUDGET, flush=True)
    if need > BUDGET:
        sys.exit('budget too small for the auditions; nothing recorded')
    listing = []
    for g, vs in groups.items():
        out = [silence(.3)]
        for i, v in enumerate(vs):
            out += [pcm(clip(client, f'Number {NUMW[i + 1]}. {v.capitalize()}.', 'athena'), PACE), silence(.45)]
            for t in lines[g]:
                out += [pcm(clip(client, t, v), CPACE), silence(.7)]
            out.append(silence(.8))
            listing.append(f'{g} {i + 1}: {v}')
            print(g, i + 1, v, flush=True)
        to_mp3(b''.join(out), OUT / 'auditions' / f'{g}.mp3')
    (OUT / 'auditions' / 'list.txt').write_text('\n'.join(listing) + '\n')


def build(client, V, name, items):
    """items: [(fingerprint, text, who)] -> audio/<name>.mp3 and {fingerprint: [t0, t1]}"""
    out, keys, t = [silence(.15)], {}, .15
    for f, text, who in items:
        v = V.get(who, V['narrator'])
        a = pcm(clip(client, text, v), PACE if who == 'narrator' else CPACE)
        d = len(a) / 2 / SR
        keys.setdefault(f, [round(t, 3), round(t + d, 3)])
        out += [a, silence(GAP)]
        t += d + GAP
    to_mp3(b''.join(out), OUT / f'{name}.mp3')
    return keys, round(t, 1)


def record(client, narrator, only):
    """records the chosen lessons (or all), skipping ones already recorded with the same voices and words"""
    S = json.loads((HERE / 'segments.json').read_text())
    V = dict(cast_voices(), narrator=narrator)
    mp = OUT / 'manifest.json'
    M = json.loads(mp.read_text()) if mp.exists() else {}
    if M.get('engine') != 'aura-2' or 'lessons' not in M or 'G' in M:
        M = {'engine': 'aura-2', 'lessons': {}}
    jobs = [('G', {'g': S['G']})] + list(S['lessons'].items()) + [('final', S['final'])]
    if only:
        jobs = [j for j in jobs if j[0] == 'G' or j[0] in only]
        missing = set(only) - {j[0] for j in jobs}
        if missing:
            sys.exit(f'no such lesson: {", ".join(sorted(missing))}')
    for lid, L in jobs:
        items = [(f, t, w) for segs in L.values() for _, t, w, f in segs]
        sig = hashlib.sha1(json.dumps([items, {w: V.get(w, narrator) for _, _, w in items}, PACE, CPACE]).encode()).hexdigest()[:12]
        if M['lessons'].get(lid, {}).get('sig') == sig:
            continue
        need = cost_of([(t, V.get(w, narrator)) for _, t, w in items])
        if SPENT[0] + need > BUDGET:
            print('budget reached before', lid, '- carry on next run', flush=True)
            break
        keys, dur = build(client, V, f'L{lid}', items)
        M['lessons'][lid] = {'f': f'audio/L{lid}.mp3', 'd': dur, 'sig': sig, 'v': {w: V.get(w, narrator) for _, _, w in items}, 'k': keys}
        mp.write_text(json.dumps(M))
        print(lid, dur, 's;', SPENT[0], 'characters paid for so far', flush=True)
    mp.write_text(json.dumps(M))
    done = [k for k in S['lessons'] if k in M['lessons']]
    print('recorded', len(done), 'of', len(S['lessons']), 'lessons;', 'final done' if 'final' in M['lessons'] else 'final pending')


def main():
    mode, narrator = sys.argv[1], sys.argv[2]
    global MODEL, MEN
    if mode not in ('samples', 'test', 'cast', 'lesson', 'full') or (narrator not in ALL and not (mode == 'samples' and narrator == 'aura1')):
        sys.exit('bad input')
    if narrator == 'aura1':   # older Aura-1 male voices, same account and billing
        MODEL, MEN = '@cf/deepgram/aura-1', MEN1
    with httpx.Client() as c:
        if mode == 'test':
            d = OUT / 'samples-cf'
            to_mp3(pcm(clip(c, (HERE / 'numbers_test.txt').read_text().strip(), narrator), PACE), d / f'numbers-{narrator}.mp3')
            print('numbers test', narrator, flush=True)
        elif mode == 'samples':
            # narrator auditions: every male voice says its number and name, then reads the same lively sample at natural speed
            pace = float(os.environ.get('SPACE', '1.0'))
            need = cost_of([(SAMPLE, v) for v in MEN] + [(f'Voice {NUMW[i + 1]}. {v.capitalize()}.', v) for i, v in enumerate(MEN)])
            print('samples need', need, 'new characters, budget', BUDGET, flush=True)
            if need > BUDGET:
                sys.exit('budget too small for the samples; nothing recorded')
            out, listing = [silence(.3)], []
            for i, v in enumerate(MEN):
                one = [pcm(clip(c, f'Voice {NUMW[i + 1]}. {v.capitalize()}.', v), pace), silence(.5), pcm(clip(c, SAMPLE, v), pace), silence(1.2)]
                to_mp3(b''.join(one), OUT / ('samples-men-aura1' if MODEL.endswith('aura-1') else 'samples-men') / f'{i + 1:02d}-{v}.mp3')
                out += one
                listing.append(f'{i + 1}: {v}')
                print('sample', i + 1, v, flush=True)
            sub = 'samples-men-aura1' if MODEL.endswith('aura-1') else 'samples-men'
            to_mp3(b''.join(out), OUT / sub / 'all-men-narrators.mp3')
            (OUT / sub / 'list.txt').write_text('\n'.join(listing) + '\n')
        elif mode == 'cast':
            auditions(c)
        else:
            only = None
            if mode == 'lesson':
                only = [x for x in os.environ.get('LESSONS', '').replace(' ', '').split(',') if x]
                if not only or not all(re.fullmatch(r'\d\.\d\.\d|final', x) for x in only):
                    sys.exit('LESSONS must look like 1.1.1,1.1.2')
            try:
                record(c, narrator, only)
            except OverBudget:
                sys.exit('stopped: budget reached')
    print('characters paid for in this run:', SPENT[0], f'(about ${SPENT[0] * 0.03 / 1000:.2f})', flush=True)


if __name__ == '__main__':
    main()
