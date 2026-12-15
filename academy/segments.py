"""Turn course.json into the narration script (segments.json) that the voice workflow records.
Keys match the player: per lesson, 'op' (intro) and 'c<card>' -> [[segkey, text, who], ...]; G = feedback phrases."""
import json, re
from num2words import num2words as nw
from pathlib import Path

HERE = Path(__file__).parent
D = ['oh', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

def dig(g):
    return ' '.join(D[int(c)] for c in g)

def norm(t):
    t = t.replace('**', '')
    t = re.sub(r'US\$([\d.,]+) ?(billion|million|bn)', lambda m: f"{m.group(1)} {'million' if m.group(2) == 'million' else 'billion'} US dollars", t)
    t = re.sub(r'HK\$([\d.,]+) million', r'\1 million Hong Kong dollars', t)
    t = re.sub(r'US\$([\d.,]+)', r'\1 US dollars', t)
    t = re.sub(r'[\w@-]+(?:\.[\w-]+)*\.(?:com|net|info|org|gov|uk|in|co|au|ca)(?:/[\w./-]*)?',
               lambda m: m.group(0).replace('@', ' at ').replace('.', ' dot ').replace('/', ' slash ').replace('-', ' '), t)
    def say_group(g):
        """one group of digits, said the way people in the UK say them: oh eight hundred, triple oh, double seven"""
        if g in ('0800', '0300', '0500'): return f'oh {nw(int(g[1]))} hundred'
        if len(set(g)) == 1 and len(g) == 3: return f'triple {D[int(g[0])]}'
        if len(set(g)) == 1 and len(g) == 4: return f'double {D[int(g[0])]}, double {D[int(g[0])]}'
        out, i = [], 0
        while i < len(g):
            if len(g) >= 3 and i + 1 < len(g) and g[i] == g[i + 1] and (i + 2 >= len(g) or g[i + 2] != g[i]):
                out.append(f'double {D[int(g[i])]}'); i += 2
            else:
                out.append(D[int(g[i])]); i += 1
        return ' '.join(out)
    def phone(m):
        g = [x for x in re.split(r'[ -]+', m.group(0).replace('+', 'plus ')) if x]
        if len(re.sub(r'\D', '', m.group(0))) < 7:
            return m.group(0)
        return ', '.join(x if x == 'plus' else say_group(re.sub(r'\D', '', x)) for x in g).replace('plus, ', 'plus ')
    t = re.sub(r'\+?\d[\d-]*(?: \d[\d-]*){1,4}', phone, t)
    t = re.sub(r'\b(call|dial|text|to|on|ring)( )(\d{3,4})\b', lambda m: f"{m.group(1)} {'triple zero' if m.group(3) == '000' else ', '.join(D[int(c)] for c in m.group(3))}", t, flags=re.I)
    t = t.replace('1-888-495-8501', 'one, eight eight eight, four nine five, eight five oh one')
    for a, b in [('Wi-Fi', 'wifi'), ('QR', 'Q R'), ('SMS', 'S M S'), ('2SV', 'two step verification')]:
        t = re.sub(rf'\b{re.escape(a)}\b', b, t)
    return words(t)

SPECIAL = {'P@ssw0rd!': 'password, written with an at sign and a zero', 'Tr0ub4dor!': 'troubadour, written with numbers in it',
           'Pa55word!': 'password, written with two fives', 'Liverpool1990': 'Liverpool nineteen ninety', 'Summer2026': 'Summer twenty twenty-six',
           'football1': 'football one', 'Alex_88': 'Alex eighty-eight', '"123456"': '"one two three four five six"', '123456': 'one two three four five six',
           'larkfie1d': 'larkfie, one, d', '2FA': 'two F A', 'WPA2': 'W P A two', 'WPA3': 'W P A three', 'under-18s': 'under eighteens'}
MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'

def words(t):
    """every number becomes words, the way a person would say it, so the voice never has to guess"""
    for a, b in SPECIAL.items():
        t = t.replace(a, b)
    t = re.sub(rf'\b(\d{{1,2}}) ({MONTHS})\b', lambda m: f'the {nw(int(m.group(1)), to="ordinal")} of {m.group(2)}', t)
    t = re.sub(r'\b(\d{1,2}):(\d\d)\b', lambda m: f'{nw(int(m.group(1)))} {"hundred" if m.group(2) == "00" else ("oh " + nw(int(m.group(2)))) if m.group(2)[0] == "0" else nw(int(m.group(2)))}', t)
    t = re.sub(r'\b(\d+)\.(\d\d)\b', lambda m: f'{nw(int(m.group(1)))} {nw(int(m.group(2)))}' if m.group(2) != '00' else nw(int(m.group(1))), t)
    t = re.sub(r'\b(\d+)\.(\d)\b', lambda m: f'{nw(int(m.group(1)))} point {nw(int(m.group(2)))}', t)
    t = re.sub(r'\b(\d+)%', lambda m: f'{nw(int(m.group(1)))} percent', t)
    t = re.sub(r'\b(1[89]\d\d|20\d\d)\b', lambda m: nw(int(m.group(1)), to='year'), t)
    t = re.sub(r'\b\d{1,3}(?:,\d{3})+\b', lambda m: nw(int(m.group(0).replace(',', ''))), t)
    t = re.sub(r'\b\d+\b', lambda m: nw(int(m.group(0))), t)
    return t.replace('two-step', 'two-step').strip()



def segs(c):
    s = []
    if c['type'] == 'story':
        for i, sh in enumerate(c['shots']):
            for j, ln in enumerate(sh['lines']):
                s.append([f's{i}.{j}', ln['t'], ln['who']])
        return s
    s.append(['h', 'Lesson complete. Remember.' if c['type'] == 'recap' else c['h'], 'narrator'])
    for i, b in enumerate(c['blocks']):
        if 'p' in b: s.append([f'b{i}', b['p'], 'narrator'])
        if 'def' in b: s.append([f'b{i}', b['def'], 'narrator'])
        if 'tip' in b: s.append([f'b{i}', 'Good to know. ' + b['tip'], 'narrator'])
        for k in ('ul', 'ol'):
            for j, x in enumerate(b.get(k, [])):
                s.append([f'b{i}.{j}', x, 'narrator'])
    for j, m in enumerate(c.get('msgs', [])):
        if m['kind'] == 'call': s.append([f'm{j}', m['body'].strip('"'), 'caller'])
        elif m['kind'] == 'email': s.append([f'm{j}', f"Email from {re.sub(r'\s*<.*>$', '', m['from'])}. Subject: {m['meta']}. {m['body']}".replace('\n', ' '), 'narrator'])
        elif m['kind'] == 'note': s.append([f'm{j}', f"{m['from']}. {m['body']}", 'narrator'])
        else: s.append([f'm{j}', f"A message from {m['from']}. {m['body']}", 'narrator'])
    for j, f in enumerate(c.get('flags', [])): s.append([f'f{j}', f['t'], 'narrator'])
    for j, o in enumerate(c.get('opts', [])): s.append([f'o{j}', o['t'], 'narrator'])
    if c.get('why'): s.append(['w', c['why'], 'narrator'])
    return s

G = {'ok': 'Correct.', 'no': 'Not quite.', 'spotok': 'Well spotted.', 'spotno': 'Not this one.', 'allok': 'Spot on. You found them all.',
     'part': 'Not quite. Here is the full picture.', 'done': 'Well done. That is one real step that protects you from today.',
     'later': 'No problem. You can come back to this card any time.'}

def fp(t):
    """fingerprint of the words as the player passes them to speak(); the same sum runs in narrate.js"""
    h = 0x811c9dc5
    for ch in ' '.join(t.split()):
        h = ((h ^ ord(ch)) * 0x01000193) & 0xffffffff
    return format(h, '08x')

SEEN = {}

def seg(k, t, w):
    """[part key, text for the voice, who speaks, fingerprint of the original text]"""
    f = fp(t)
    if SEEN.setdefault(f, ' '.join(t.split())) != ' '.join(t.split()):
        raise SystemExit(f'two different lines share fingerprint {f}: {t!r}')
    v = norm(t)
    return [k, v[:1].upper() + v[1:], w, f]

def main():
    C = json.loads((HERE / 'course.json').read_text())
    out = {'G': [seg(k, t, 'narrator') for k, t in G.items()], 'lessons': {}}
    for ci, ch in enumerate(C['chapters'], 1):
        for mi, m in enumerate(ch['modules'], 1):
            n = 0
            for s in m['sections']:
                for l in s['lessons']:
                    n += 1
                    L = {'op': [seg('o', f"Lesson {n}. {l['title']}.", 'narrator'), seg('k', ' '.join(l['hook']), 'narrator')]}
                    for i, c in enumerate(l['cards']):
                        L[f'c{i}'] = [seg(k, t, w) for k, t, w in segs(c)]
                    out['lessons'][f'{ci}.{mi}.{n}'] = L
    out['final'] = {f'c{i}': [seg(k, t, w) for k, t, w in segs(c)] for i, c in enumerate(C['final']['cards'])}
    (HERE / 'segments.json').write_text(json.dumps(out, ensure_ascii=False, indent=0))
    chars = sum(len(x[1]) for L in out['lessons'].values() for v in L.values() for x in v) + sum(len(x[1]) for v in out['final'].values() for x in v)
    print('characters', chars)

if __name__ == '__main__':
    main()
