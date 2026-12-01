"""Deterministic instruction export and downstream evidence status. No network or writes to plugins."""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIRECTORY = Path("integrations/leslie-travel-agent")
# Explicit allowlist prevents private memory/trip data from entering the distribution.
SOURCES = (
    "rules/travel-operating-rules.md", "Travel_Spreadsheet_Operating_Rules.md",
    "rules/website-operating-rules.md", "website/STYLE-GUIDE.md", "AGENTS.md",
    "website/AGENTS.md", "website/README.md", "docs/website-migration.md",
    "website/scripts/website-schema.cjs", "website/scripts/source-metadata.cjs",
    "website/scripts/export-policy.cjs",
    "docs/instruction-sync.md", "docs/plugin-creator-handover.md",
)
SNAPSHOT_SOURCES = SOURCES[:4]
PLUGIN_ID = "plugin_a8870798c5b88191a40c2f415e2ea2f3"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()


def products(root):
    catalog_bytes = (root / DIRECTORY / "sources.json").read_bytes()
    catalog = json.loads(catalog_bytes)
    expected = [{"path": p, "snapshot": p in SNAPSHOT_SOURCES} for p in SOURCES]
    if (catalog.get("formatVersion") != 1 or catalog.get("sources") != expected
            or catalog.get("repository") != "leslie1991-cpu/travel-agent"
            or catalog.get("branch") != "main" or catalog.get("pluginId") != PLUGIN_ID):
        raise ValueError("Unexpected instruction catalog; review the explicit source allowlist.")
    contents = {p: (root / p).read_bytes() for p in SOURCES}
    records = [{"path": p, "sha256": digest(contents[p])} for p in SOURCES]
    source_digest = digest(encode({"catalogSha256": digest(catalog_bytes), "sources": records}))
    header = f'''GENERATED — DO NOT EDIT. Run python3 scripts/sync_instructions.py build.
Canonical repository: https://github.com/leslie1991-cpu/travel-agent (main)
Plugin: {PLUGIN_ID}
Source digest (SHA-256): {source_digest}

This compatibility snapshot is generated from canonical GitHub sources, not an independent policy set.
At the start of a travel task, use an available authorized GitHub-reading app to resolve main to a commit SHA and read integrations/leslie-travel-agent/sources.lock.json and required sources at that SAME SHA. Verify hashes when tools support byte-exact hashing. Load shared rules and spreadsheet procedures; load website design, executable schema/export policy and release instructions for relevant tasks. A URL in this text does not itself fetch anything.
If retrieval is unavailable, use this explicitly versioned snapshot, disclose that latest rules could not be verified, and stop any action dependent on unavailable schema, current data or permissions. Never guess current trip data from this snapshot.
Profile/history memories remain in their existing files and automation; load them separately through authorized tools as needed. No personal memory or trip records are distributed here.
Report the loaded commit/digest and retrieval or snapshot mode on request. Follow docs/instruction-sync.md for LEARN! and downstream verification. Existing plugin capabilities and memory automation must be retained.
'''
    sections = [header]
    for p in SNAPSHOT_SOURCES:
        sections.append(f"\n===== CANONICAL SOURCE: {p} =====\n\n" + contents[p].decode())
    snapshot = ("\n".join(sections).rstrip() + "\n").encode()
    lock = {"formatVersion": 1, "pluginId": PLUGIN_ID, "sourceDigest": source_digest,
            "sources": records, "snapshotSha256": digest(snapshot)}
    return {Path("GPT_Instructions.txt"): snapshot, DIRECTORY / "sources.lock.json": encode(lock)}


def status(root, lock):
    record = json.loads((root / DIRECTORY / "verification.json").read_text())
    if record.get("pluginId") != PLUGIN_ID:
        raise ValueError("Verification is for a different plugin.")
    evidence = record.get("verification")
    if evidence is None:
        return "unverified — external installed instructions and behavior have not been inspected"
    required = ("sourceDigest", "snapshotSha256", "checkedAt", "verifiedBy", "evidence", "commit")
    if (not isinstance(evidence, dict) or any(not isinstance(evidence.get(k), str)
            or not evidence[k].strip() for k in required)
            or evidence.get("installedReadback") is not True
            or evidence.get("freshSessionCheck") is not True):
        raise ValueError("Incomplete downstream verification attestation.")
    import re
    from datetime import datetime
    if not re.fullmatch(r"[0-9a-f]{40}", evidence["commit"]):
        raise ValueError("Verification must identify an exact Git commit.")
    if datetime.fromisoformat(evidence["checkedAt"].replace("Z", "+00:00")).tzinfo is None:
        raise ValueError("Verification timestamp needs a timezone.")
    if (evidence["sourceDigest"] != lock["sourceDigest"]
            or evidence["snapshotSha256"] != lock["snapshotSha256"]):
        return "stale — downstream attestation does not match current canonical instructions"
    return "verified by operator attestation — review linked installed-readback and fresh-session evidence; not independently inspected by this script"


def run(mode, root=ROOT):
    expected = products(root)
    if mode == "build":
        for p, data in expected.items():
            (root / p).write_bytes(data)
        print("Generated compatibility snapshot and source lock; external sync unchanged.")
    else:
        drift = [str(p) for p, data in expected.items() if not (root / p).exists() or (root / p).read_bytes() != data]
        if drift:
            raise ValueError("Generated instruction drift: " + ", ".join(drift))
    lock = json.loads(expected[DIRECTORY / "sources.lock.json"])
    print("External plugin: " + status(root, lock))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("build", "check", "status"))
    try:
        run(parser.parse_args().mode)
    except (ValueError, OSError) as error:
        raise SystemExit(str(error))
