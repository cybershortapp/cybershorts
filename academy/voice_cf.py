"""Record the Fast Track narration with Deepgram Aura-2 voices through our existing Cloudflare Workers AI account.

usage: python academy/voice_cf.py samples <unused>
       python academy/voice_cf.py full <speaker>
Uses CF_ACCOUNT_ID and CF_API_TOKEN (the same ones the news pipeline uses for pictures)."""
import json, os, re, sys, time
from pathlib import Path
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
    if mode not in ('samples', 'full') or not re.fullmatch(r'[a-z]{3,12}', speaker):
        sys.exit('bad input')
    acct, token = os.environ['CF_ACCOUNT_ID'].strip().strip('\'"'), os.environ['CF_API_TOKEN'].strip().strip('\'"')
    with httpx.Client() as c:
        if mode == 'samples':
            d = OUT / 'samples-cf'; d.mkdir(parents=True, exist_ok=True)
            for s in SPEAKERS:
                (d / f'{s}.mp3').write_bytes(speak(c, acct, token, SAMPLE, s))
                print('sample', s, flush=True)
            return
        sys.exit('full recording is added after a voice is chosen')

if __name__ == '__main__':
    main()
