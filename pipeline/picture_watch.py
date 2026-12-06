"""
Picture watch: every 6 hours, checks the pictures on the newest stories the way a phone loads them.

For the stories added in the last 24 hours (at least the newest 20), it checks that each one has a picture,
and that the picture opens: answers 200, is an image, and is not empty. If any are missing or broken it
emails the owner (ALERT_EMAIL, the same as the health watch) with the stories and what is wrong.
Read only: it changes nothing. Run: python picture_watch.py   (--dry prints without emailing)
"""
import html
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import httpx

from mailer import Mailer

PHONE = "CyberSid/1.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) okhttp/4.12"
MIN_BYTES = 2000


def probe(url):
    """'' when the picture opens fine, else a short reason."""
    try:
        with httpx.stream("GET", url, headers={"User-Agent": PHONE}, timeout=20, follow_redirects=True) as r:
            size = 0
            for chunk in r.iter_bytes():
                size += len(chunk)
                if size > MIN_BYTES:
                    break
            kind = r.headers.get("content-type", "")
            if r.status_code != 200:
                return f"answers {r.status_code}"
            if not kind.startswith("image/"):
                return f"not a picture ({kind or 'no type'})"
            if size <= MIN_BYTES:
                return "empty or tiny file"
            return ""
    except httpx.HTTPError as ex:
        return f"does not open ({type(ex).__name__})"


def check(db, now):
    since = (now - timedelta(hours=24)).isoformat()
    rows = (db.table("stories").select("id,headline,image_url,created_at,source")
            .gte("created_at", since).order("created_at", desc=True).limit(150).execute().data)
    if len(rows) < 20:
        rows = (db.table("stories").select("id,headline,image_url,created_at,source")
                .order("created_at", desc=True).limit(20).execute().data)
    missing = [r for r in rows if not r.get("image_url")]
    with_pic = [r for r in rows if r.get("image_url")]
    with ThreadPoolExecutor(8) as pool:
        reasons = list(pool.map(lambda r: probe(r["image_url"]), with_pic))
    broken = [(r, why) for r, why in zip(with_pic, reasons) if why]
    return rows, missing, broken


def main():
    from supabase import create_client
    now = datetime.now(timezone.utc)
    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
    rows, missing, broken = check(db, now)
    ok = len(rows) - len(missing) - len(broken)
    summary = f"{ok} of {len(rows)} newest stories have a working picture; {len(missing)} missing, {len(broken)} broken."
    print(summary)
    with open(os.getenv("GITHUB_STEP_SUMMARY", os.devnull), "a") as f:
        f.write(f"### Picture watch\n\n{summary}\n")
    if not missing and not broken:
        return
    lines = [f"No picture: {r['headline'][:90]} ({r['created_at'][5:16]})" for r in missing]
    lines += [f"Picture {why}: {r['headline'][:90]} ({r['created_at'][5:16]})" for r, why in broken]
    for l in lines:
        print("PROBLEM: " + l)
    if "--dry" in sys.argv:
        return
    mailer = Mailer()
    if not mailer.ready:
        print("::error title=Picture watch::No SMTP settings, can't email.")
        sys.exit(1)
    to = os.getenv("ALERT_EMAIL", "").strip() or mailer.user
    host = ""
    if broken:
        host = broken[0][0]["image_url"].split("/")[2]
    tip = (f"Broken pictures usually mean the picture address ({host}) is down: check Cloudflare R2 and the custom "
           "domain. " if broken else "") + ("Missing pictures usually mean the AI picture services were busy; "
                                             "the next news runs try again." if missing else "")
    text = f"CyberSid picture watch: {summary}\n\n- " + "\n- ".join(lines[:30]) + f"\n\n{tip}\nRuns: https://github.com/cybershortapp/cybershorts/actions"
    body = (f"<p><b>CyberSid picture watch</b>: {html.escape(summary)}</p><ul>"
            + "".join(f"<li>{html.escape(l)}</li>" for l in lines[:30])
            + f"</ul><p>{html.escape(tip)}</p><p><a href='https://github.com/cybershortapp/cybershorts/actions'>Open GitHub Actions</a></p>")
    try:
        mailer.send(to, f"CyberSid: {len(missing) + len(broken)} story pictures not showing", text, body)
        mailer.close()
        print(f"Emailed {to}")
    except Exception as ex:
        print(f"::error title=Picture watch could not send its email::{str(ex)[:200]}")
        sys.exit(1)


if __name__ == "__main__":
    main()
