"""Offline tests using local tracked files. No GitHub requests or model calls."""
import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import runner


class RunnerTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.sha = runner.git("rev-parse", "HEAD").strip()
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(self.root)
        env = patch.dict(os.environ, {
            "TASK": "Review the current page", "GITHUB_RUN_ID": "123",
            "GITHUB_STEP_SUMMARY": str(self.root / "summary"),
            "GITHUB_OUTPUT": str(self.root / "outputs"),
        })
        env.start()
        self.addCleanup(env.stop)
        runner.prepare()
        self.assertTrue(Path("src/app/page.tsx").is_file())
        for private in (".git", ".github", ".env.local", "scripts", "node_modules"):
            self.assertFalse(Path(private).exists())

    def result(self, status):
        Path("gemini-artifacts").mkdir(exist_ok=True)
        Path("gemini-artifacts/stdout.log").write_text(json.dumps({"response": status}))
        runner.package(self.root, self.sha)

    def test_no_changes_and_incomplete_response(self):
        self.result("NO_CHANGE")
        self.assertIn("changed=false", Path("outputs").read_text())
        self.assertFalse(Path("candidate.json").exists())
        with self.assertRaises(ValueError):
            self.result("BLOCKED")

    def test_reject_authorization_key(self):
        value = "AQ." + "a" * 48
        with patch.dict(os.environ, {"TASK": value}), self.assertRaisesRegex(ValueError, "sensitive task"):
            runner.prepare()
        with self.assertRaisesRegex(ValueError, "credential"):
            runner.validate({"src/new.ts": value})

    def test_out_of_scope(self):
        for name in ["../x.ts", "src/../x.ts", "src/a/.env.ts", "src/x.js", "src/node_modules/a.ts",
                     "src/credentials.ts", ".github/workflows/x.yml", "package.json", "vercel.json"]:
            with self.assertRaises(ValueError, msg=name):
                runner.validate({name: "reject"})
        with self.assertRaises(ValueError):
            runner.validate({"src/new.ts": "// @ts-nocheck"})
        Path("src/alias.ts").symlink_to("app/page.tsx")
        with self.assertRaises(ValueError):
            self.result("READY")
        Path("src/alias.ts").unlink()
        Path("src/app/page.tsx").unlink()
        with self.assertRaises(ValueError):
            self.result("READY")

    def test_transfer_and_integrity(self):
        page = Path("src/app/page.tsx")
        page.write_text(page.read_text() + "\n")
        self.result("READY")
        Path("incoming").mkdir()
        candidate = Path("candidate.json").rename("incoming/candidate.json")
        os.environ["DIGEST"] = hashlib.sha256(candidate.read_bytes()).hexdigest()
        files = runner.candidate(self.root, self.sha)
        self.assertEqual(list(files), [page.as_posix()])
        runner.assemble(self.root, files)
        self.assertEqual((Path("app") / page).read_bytes(), page.read_bytes())
        self.assertFalse(Path("app/.git").exists())
        self.assertFalse(Path("app/.github").exists())
        with self.assertRaises(ValueError):
            runner.candidate(self.root, "wrong-base")
        candidate.write_bytes(candidate.read_bytes() + b" ")
        with self.assertRaises(ValueError):
            runner.candidate(self.root, self.sha)

    def test_publication_policy(self):
        with patch.object(runner, "api", return_value={"object": {"sha": "moved"}}) as api:
            with self.assertRaisesRegex(ValueError, "advanced"):
                runner.publish({}, self.sha)
            api.assert_called_once_with("/git/ref/heads/main")
        replies = [{"object": {"sha": self.sha}}, {"sha": "tree"}, {"sha": "commit"},
                   {}, {"html_url": "offline-only"}]
        with patch.object(runner, "api", side_effect=replies) as api:
            runner.publish({"src/entry.ts": "example"}, self.sha)
            self.assertEqual([c.args[0] for c in api.call_args_list],
                             ["/git/ref/heads/main", "/git/trees", "/git/commits", "/git/refs", "/pulls"])
            ref = api.call_args_list[-2].args[1]["ref"]
            pr = api.call_args_list[-1].args[1]
            self.assertEqual(ref, "refs/heads/nexora-ai-123")
            self.assertEqual(pr["head"], "nexora-ai-123")
            self.assertEqual(pr["base"], "main")
            self.assertTrue(pr["draft"])


if __name__ == "__main__":
    unittest.main()
