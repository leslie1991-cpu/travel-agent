"""Synthetic regressions; no Sheet access or real travel records."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.dont_write_bytecode = True
import sync_instructions as sync


class InstructionSyncTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        for name in (*sync.SOURCES, str(sync.DIRECTORY / "sources.json"),
                     str(sync.DIRECTORY / "verification.json")):
            source = sync.ROOT / name
            target = self.root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
        # Regression fixtures never inherit a real external verification claim.
        (self.root / sync.DIRECTORY / "verification.json").write_text(json.dumps({
            "pluginId": sync.PLUGIN_ID, "verification": None}))
        for path, data in sync.products(self.root).items():
            (self.root / path).write_bytes(data)

    def lock(self):
        return json.loads(sync.products(self.root)[sync.DIRECTORY / "sources.lock.json"])

    def attest(self, **changes):
        lock = self.lock()
        evidence = {"sourceDigest": lock["sourceDigest"],
                    "snapshotSha256": lock["snapshotSha256"],
                    "commit": "a" * 40, "checkedAt": "2026-12-01T12:00:00+08:00",
                    "verifiedBy": "Synthetic operator", "installedReadback": True,
                    "freshSessionCheck": True, "evidence": "synthetic fixture, not real verification"}
        evidence.update(changes)
        (self.root / sync.DIRECTORY / "verification.json").write_text(json.dumps({
            "pluginId": sync.PLUGIN_ID, "verification": evidence}))

    def test_build_is_deterministic_and_does_not_verify_plugin(self):
        before = sync.products(self.root)
        self.assertEqual(before, sync.products(self.root))
        self.assertTrue(sync.status(self.root, self.lock()).startswith("unverified"))
        snapshot = before[Path("GPT_Instructions.txt")].decode()
        self.assertIn("sole source for expenditure reporting", snapshot)
        self.assertIn("BOOKED! WORKFLOW", snapshot)
        self.assertIn("LAST CHANCE! WORKFLOW", snapshot)
        self.assertIn("u shuld go ahead and change sheets if deem fit", snapshot)

    def test_source_and_generated_edits_fail_check(self):
        path = self.root / "rules/travel-operating-rules.md"
        path.write_text(path.read_text() + "\nSynthetic rule.\n")
        with self.assertRaisesRegex(ValueError, "drift"):
            sync.run("check", self.root)
        for p, data in sync.products(self.root).items():
            (self.root / p).write_bytes(data)
        sync.run("check", self.root)
        p = self.root / "GPT_Instructions.txt"
        p.write_text(p.read_text().replace("BOOKED!", "ALTERED!"))
        with self.assertRaisesRegex(ValueError, "drift"):
            sync.run("check", self.root)

    def test_specialized_schema_change_invalidates_attestation(self):
        self.attest()
        self.assertTrue(sync.status(self.root, self.lock()).startswith("verified by operator"))
        p = self.root / "website/scripts/website-schema.cjs"
        p.write_text(p.read_text() + "\n// Synthetic schema revision\n")
        self.assertTrue(sync.status(self.root, self.lock()).startswith("stale"))

    def test_partial_or_wrong_plugin_attestation_rejected(self):
        self.attest(freshSessionCheck=False)
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            sync.status(self.root, self.lock())
        self.attest(commit="main")
        with self.assertRaisesRegex(ValueError, "exact Git commit"):
            sync.status(self.root, self.lock())
        path = self.root / sync.DIRECTORY / "verification.json"
        path.write_text(json.dumps({"pluginId": "other", "verification": None}))
        with self.assertRaisesRegex(ValueError, "different plugin"):
            sync.status(self.root, self.lock())

    def test_private_data_not_read_and_catalog_injection_rejected(self):
        for name in ("Leslie_Emily_Travel_Profile.md", "website/.private/raw.json"):
            p = self.root / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text("SYNTHETIC_PRIVATE_SENTINEL")
        for content in sync.products(self.root).values():
            self.assertNotIn(b"SYNTHETIC_PRIVATE_SENTINEL", content)
        path = self.root / sync.DIRECTORY / "sources.json"
        config = json.loads(path.read_text())
        config["sources"].append({"path": "website/.private/raw.json", "snapshot": True})
        path.write_text(json.dumps(config))
        with self.assertRaisesRegex(ValueError, "allowlist"):
            sync.products(self.root)

    def learn(self, target, lesson):
        output = self.root / "outputs.txt"
        result = subprocess.run([sys.executable, str(sync.ROOT / "scripts/learn_memory.py")],
            cwd=self.root, env={**os.environ, "TARGET": target, "SECTION": "Synthetic learning",
            "LESSON": lesson, "SOURCE": "synthetic", "TRIP": "", "REASON": "regression",
            "GITHUB_OUTPUT": str(output)}, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        return output.read_text()

    def test_rules_learning_updates_snapshot_and_is_deduplicated(self):
        original = self.lock()["sourceDigest"]
        self.assertIn("changed=true", self.learn("rules", "Synthetic durable rule."))
        self.assertNotEqual(original, self.lock()["sourceDigest"])
        path = self.root / "rules/travel-operating-rules.md"
        before = path.read_bytes()
        self.assertIn("changed=false", self.learn("rules", "synthetic   DURABLE rule."))
        self.assertEqual(before, path.read_bytes())
        self.assertIn(b"Synthetic durable rule.", sync.products(self.root)[Path("GPT_Instructions.txt")])

    def test_original_memory_targets_remain_separate_from_rules(self):
        original = self.lock()["sourceDigest"]
        for target, name in (("history", "Travel_History_and_Experience_Memory.md"),
                             ("profile", "Leslie_Emily_Travel_Profile.md")):
            path = self.root / name
            path.write_text("# Synthetic memory\n\n## Synthetic learning\n- Existing fact.\n\n## Other\n- Keep this.\n")
            self.learn(target, "Synthetic new memory.")
            text = path.read_text()
            self.assertLess(text.index("Synthetic new memory."), text.index("## Other"))
            self.assertIn("Existing fact.", text)
            self.assertIn("Keep this.", text)
            self.learn(target, "Synthetic new memory.")
            self.assertEqual(text, path.read_text())
        self.assertEqual(original, self.lock()["sourceDigest"])


if __name__ == "__main__":
    unittest.main()
