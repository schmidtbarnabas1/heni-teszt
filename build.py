"""Build questions.js from the plain-text question files in src/.

Format of a src/*.txt file
--------------------------
@topic Topic name                  starts a topic (applies to following questions)
TF+ statement                      true/false question, answer TRUE
TF- statement                      true/false question, answer FALSE
SC question                        single choice; options follow:
* correct option                     (exactly one)
- wrong option
MC question                        multiple choice; options follow:
* correct option                     (one or more)
- wrong option
FILL text [right|wrong|wrong] ...  fill-in sentence; each [...] is a dropdown,
                                   the FIRST option inside the brackets is correct
> explanation                      optional note shown after answering the
                                   previous question
Lines starting with # are comments.

Question sources (the "Forrás" setting on the site):
  src/          -> "Kurzusanyagok" (the original slide decks, PDFs, question bank)
  src_teljes/   -> "Teljes tananyag PDF" (Sportpedagogia_teljes_tananyag.pdf)

Run:  python build.py
"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# (folder, label). Keep the order: question ids are assigned in this order,
# and saved progress in the browser is keyed by id.
SOURCES = [("src", "Kurzusanyagok"), ("src_teljes", "Teljes tananyag PDF")]
BLANK = re.compile(r"\[([^\[\]]+)\]")


def fail(path, lineno, msg):
    sys.exit(f"{os.path.basename(path)}:{lineno}: {msg}")


def parse(path):
    topic = None
    out = []
    cur = None
    for lineno, raw in enumerate(open(path, encoding="utf-8"), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("@topic "):
            topic = line[7:].strip()
            cur = None
            continue
        if topic is None:
            fail(path, lineno, "question before @topic")
        if line.startswith(("* ", "- ")):
            if not cur or cur["type"] not in ("single", "multi"):
                fail(path, lineno, "option without SC/MC question")
            cur["options"].append(line[2:].strip())
            if line[0] == "*":
                cur["correct"].append(len(cur["options"]) - 1)
            continue
        if line.startswith("> "):
            if not cur:
                fail(path, lineno, "note without question")
            cur["note"] = (cur.get("note", "") + " " + line[2:].strip()).strip()
            continue
        code, _, text = line.partition(" ")
        text = text.strip()
        if code in ("TF+", "TF-"):
            cur = {"type": "tf", "q": text, "answer": code == "TF+"}
        elif code == "SC":
            cur = {"type": "single", "q": text, "options": [], "correct": []}
        elif code == "MC":
            cur = {"type": "multi", "q": text, "options": [], "correct": []}
        elif code == "FILL":
            blanks = [[o.strip() for o in m.split("|")] for m in BLANK.findall(text)]
            if not blanks:
                fail(path, lineno, "FILL without [..] blanks")
            for b in blanks:
                if len(b) < 2 or len(set(b)) != len(b):
                    fail(path, lineno, f"blank needs 2+ distinct options: {b}")
            parts = BLANK.split(text)[0::2]
            cur = {"type": "fill", "parts": parts, "blanks": blanks}
        else:
            fail(path, lineno, f"unknown line: {line[:40]}")
        cur["topic"] = topic
        cur["_where"] = (path, lineno)
        out.append(cur)
    for q in out:
        path, lineno = q.pop("_where")
        if q["type"] == "single" and len(q["correct"]) != 1:
            fail(path, lineno, "SC needs exactly one * option")
        if q["type"] == "multi" and not q["correct"]:
            fail(path, lineno, "MC needs at least one * option")
        if q["type"] in ("single", "multi"):
            if len(q["options"]) < 2 or len(set(q["options"])) != len(q["options"]):
                fail(path, lineno, "options must be 2+ and distinct")
    return out


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    questions, topics, topic_source = [], [], []
    keys = []
    for si, (folder, _name) in enumerate(SOURCES):
        for path in sorted(glob.glob(os.path.join(HERE, folder, "*.txt"))):
            for q in parse(path):
                key = (si, q["topic"])
                if key not in keys:
                    keys.append(key)
                    topics.append(q["topic"])
                    topic_source.append(si)
                q["topic"] = keys.index(key)
                q["id"] = len(questions) + 1
                questions.append(q)
    data = {"sources": [n for _, n in SOURCES], "topics": topics,
            "topicSource": topic_source, "questions": questions}
    js = "// Generated by build.py from src/*.txt - edit those files, not this one.\n"
    js += "window.QUIZ_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
    open(os.path.join(HERE, "questions.js"), "w", encoding="utf-8").write(js)
    counts = {}
    for q in questions:
        counts[q["type"]] = counts.get(q["type"], 0) + 1
    print(f"{len(questions)} questions in {len(topics)} topics: {counts}")
    for i, t in enumerate(topics):
        print(f"  [{topic_source[i]}] {sum(1 for q in questions if q['topic'] == i):4d}  {t}")


if __name__ == "__main__":
    main()
