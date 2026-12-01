import os
import re
from pathlib import Path

FILES = {
    "history": Path("Travel_History_and_Experience_Memory.md"),
    "profile": Path("Leslie_Emily_Travel_Profile.md"),
    "rules": Path("rules/travel-operating-rules.md"),
}

def clean(value):
    return " ".join((value or "").replace("\r", " ").replace("\n", " ").split()).strip()

def norm(value):
    return re.sub(r"\s+", " ", clean(value).casefold()).strip()

target = clean(os.environ.get("TARGET", "")).lower()
section = clean(os.environ.get("SECTION", ""))
lesson = clean(os.environ.get("LESSON", ""))
source = clean(os.environ.get("SOURCE", ""))
trip = clean(os.environ.get("TRIP", ""))
reason = clean(os.environ.get("REASON", ""))

if target not in FILES:
    raise SystemExit("Invalid target: use history, profile or rules.")
if not section or section.startswith("#"):
    raise SystemExit("Section must be an H2 name without # characters.")
if not lesson:
    raise SystemExit("Lesson is required.")

path = FILES[target]
if not path.exists():
    raise SystemExit(f"Memory file not found: {path}")

text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
lines = text.splitlines()
heading = f"## {section}"

existing = {
    norm(line.strip()[2:])
    for line in lines
    if line.strip().startswith("- ")
}

changed = norm(lesson) not in existing

if changed:
    bullet = f"- {lesson}"
    heading_index = next(
        (i for i, line in enumerate(lines) if norm(line) == norm(heading)),
        None,
    )

    if heading_index is None:
        updated = text.rstrip()
        if updated:
            updated += "\n\n"
        updated += f"{heading}\n{bullet}\n"
    else:
        insert_at = len(lines)
        for i in range(heading_index + 1, len(lines)):
            if lines[i].startswith("## "):
                insert_at = i
                break
        while insert_at > heading_index + 1 and not lines[insert_at - 1].strip():
            insert_at -= 1
        lines.insert(insert_at, bullet)
        updated = "\n".join(lines).rstrip() + "\n"

    path.write_text(updated, encoding="utf-8")
    print(f"Updated: {path}")
    print(f"Source: {source}")
    print(f"Trip: {trip}")
    print(f"Reason: {reason}")
else:
    print("Equivalent durable lesson already exists; no memory change.")

with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
    out.write(f"changed={'true' if changed else 'false'}\n")
    out.write(f"target={target}\n")
    out.write(f"path={path.as_posix()}\n")
    out.write(f"section={section}\n")
