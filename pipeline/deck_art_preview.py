"""
Deck art preview: makes one sample picture per new deck art style with the same free Cloudflare picture
service the news pictures use, and prints each one into the run log (base64 JPEG) so a design mock-up can
use them. Run by hand from Actions (deck-art-preview). Saves nothing and changes nothing.
"""
import base64
import io
import sys

from PIL import Image

from covers import CoverMaker

STYLES = {
    "cubist": "Cubist painting in the style of early 20th century analytical cubism, fragmented geometric planes, "
              "a person scanning a QR code sticker on a parking meter with a smartphone, ochre, blue and grey palette, "
              "oil on canvas texture",
    "popart": "Pop art comic illustration, bold black outlines, halftone dots, bright primary colours, a shocked office "
              "worker on a phone call while a robotic voice waveform looms behind him",
    "woodblock": "Japanese ukiyo-e woodblock print, flat colours, a great wave made of paper documents and envelopes "
                 "crashing over a small city, stylised clouds",
    "blueprint": "Technical blueprint drawing, fine white line art on deep blue paper with a grid, a web browser window, "
                 "a shield and gears with a patch being fitted, engineering style",
    "bauhaus": "Bauhaus poster, simple geometric shapes, circles and rectangles in red, yellow, black and cream, "
               "abstract scales of justice and a padlock, flat",
    "pixel": "Retro 8-bit pixel art, a cosy pixel room at night with a laptop showing a padlock and a shield, "
             "a newspaper on the desk, limited palette, crisp pixels",
}
NO_TEXT = ", no text, no letters, no words, no logos, no watermark"


def main():
    maker = CoverMaker(None)
    if not (maker.cf_account and maker.cf_token):
        print("::error::CF_ACCOUNT_ID and CF_API_TOKEN are needed")
        sys.exit(1)
    for name, prompt in STYLES.items():
        try:
            raw = maker._cloudflare(prompt + NO_TEXT, 7)
        except Exception as ex:
            print(f"::warning::{name}: {str(ex)[:120]}")
            continue
        im = Image.open(io.BytesIO(raw)).convert("RGB")
        im.thumbnail((640, 640))
        out = io.BytesIO()
        im.save(out, "JPEG", quality=74, optimize=True)
        b = base64.b64encode(out.getvalue()).decode()
        print(f"===IMG {name} {len(b)}===")
        for i in range(0, len(b), 3000):
            print("IMGDATA " + b[i:i + 3000])
        print(f"===END {name}===")


if __name__ == "__main__":
    main()
