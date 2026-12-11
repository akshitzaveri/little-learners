#!/usr/bin/env python3
"""Record every narration line in text.js as an mp3 in voice/, using Microsoft's
free neural voices (edge-tts). Run again after editing text.js; existing clips are reused.

    pip install edge-tts
    python3 make-voice.py            # all languages
    python3 make-voice.py gu         # just Gujarati
    python3 make-voice.py --game ../shadow-detective

To change a voice, edit "voice" in text.js (e.g. gu-IN-NiranjanNeural for a male Gujarati
voice, en-IN-NeerjaNeural for Indian English) and delete the voice/ folder first.
"""
import argparse, asyncio, json, os, re, tempfile

import edge_tts

HERE = os.path.dirname(os.path.abspath(__file__))
RATE = {"en": "-5%", "gu": "-8%"}


def load_text(game):
    with open(os.path.join(game, "text.js"), encoding="utf-8") as source:
        src = source.read()
    src = src[src.index("{"): src.rindex("}") + 1]
    return json.loads(src)


def clean_line(text):
    # must match cleanLine() in game.js
    out = []
    for ch in text:
        o = ord(ch)
        if o > 0xFFFF or 0x2190 <= o <= 0x2BFF or o in (0xFE0F, 0x200D):
            continue
        out.append(ch)
    return re.sub(r"\s+", " ", "".join(out)).strip()


def line_key(text):
    # must match lineKey() in game.js (djb2-xor over UTF-16 units, base 36)
    h = 5381
    for unit in clean_line(text).encode("utf-16-le").hex(" ", 2).split():
        c = int(unit[2:4] + unit[0:2], 16)
        h = ((h * 33) & 0xFFFFFFFF) ^ c
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    s = ""
    while True:
        h, r = divmod(h, 36)
        s = digits[r] + s
        if h == 0:
            return s


def card_line(title, text):
    return title + (" " if re.search(r"[.!?]$", title) else ". ") + text


def story_lines(t):
    # must match storyLines() in game.js
    out = []
    if t["ui"].get("explore"):
        out.extend(word.rstrip(".!?") for word in t["ui"]["explore"].split())
    if t["ui"].get("hint"):
        out.append(t["ui"]["hint"])
    out.append(card_line(t["ui"]["finaleTitle"], t["ui"]["finaleText"]))
    for st in t["stages"]:
        if st.get("text"):
            out.append(card_line(st["title"], st["text"]))
        for prompt in st.get("prompts", []):
            out.extend(word.rstrip(".!?") for word in prompt.split())
        out.extend(st.get("steps", []))
        if st.get("more"):
            out.append(card_line(st["title"], st["more"]))
        if st.get("done"):
            out.append(card_line(t["ui"]["great"], st["done"]))
    out.extend(t["labels"].values())
    out.extend(t.get("narration", {}).values())
    return out


async def main(game, langs):
    out = os.path.join(game, "voice")
    os.makedirs(out, exist_ok=True)
    data = load_text(game)
    for lg in langs or data:
        t = data[lg]
        lines = story_lines(t)
        made = 0
        for line in lines:
            path = os.path.join(out, line_key(line) + ".mp3")
            if os.path.exists(path):
                continue
            fd, partial = tempfile.mkstemp(prefix=".narration-", suffix=".mp3", dir=out)
            os.close(fd)
            try:
                await edge_tts.Communicate(clean_line(line), t["voice"], rate=RATE.get(lg, "+0%")).save(partial)
                os.replace(partial, path)
            finally:
                if os.path.exists(partial):
                    os.unlink(partial)
            made += 1
            print(f"[{lg}] {line_key(line)}  {clean_line(line)[:60]}")
        print(f"{lg}: {len(lines)} lines, {made} newly recorded")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game", default=HERE, help="Folder containing text.js (defaults to Sun, Moon & Earth)")
    parser.add_argument("languages", nargs="*", help="Language keys to record (defaults to all)")
    args = parser.parse_args()
    asyncio.run(main(args.game, args.languages))
