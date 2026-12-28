"""Only run this trusted copy, with Python isolated from the editable tree."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

BASE = Path(__file__).resolve().parents[2]
REPO = "sahill911/cricket-poll"
SOURCE = re.compile(r"src/(?:[A-Za-z0-9_@()\[\]-]+/)*[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:tsx?|css)")
SENSITIVE = re.compile(r"credential|secret|private[-_]key|(?:^|[/.])env(?:[/.]|$)", re.I)
KEY = re.compile(r"-----BEGIN [^-]*PRIVATE KEY|AIza[\w-]{35}|AQ\.[\w-]{30,}|github_pat_|gh[pousr]_\w{30,}")
LIMIT = 512 * 1024


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def report(message):
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as out:
        print(message, file=out)


def output(name, value):
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
        print(f"{name}={value}", file=out)


def git(*args):
    return subprocess.check_output(["git", "-C", str(BASE), *args]).decode()


def allowed(path):
    return (len(path) <= 200 and SOURCE.fullmatch(path)
            and "node_modules" not in path.split("/") and not SENSITIVE.search(path))


def tracked():
    files = git("ls-files", "-z").split("\0")[:-1]
    require(all((BASE / p).is_file() and not (BASE / p).is_symlink() for p in files),
            "Symlinks, submodules and missing tracked files are unsupported.")
    return files


def prepare():
    task = os.environ["TASK"]
    require(0 < len(task.strip()) <= 4000 and not KEY.search(task), "Invalid or sensitive task.")
    for name in tracked():
        if allowed(name) or name in ("package.json", "tsconfig.json"):
            content = (BASE / name).read_bytes()
            require(not KEY.search(content.decode()), "Possible credential in source. Review manually.")
            Path(name).parent.mkdir(parents=True, exist_ok=True)
            Path(name).write_bytes(content)
    Path("TASK.json").write_text(json.dumps({"task": task}), encoding="utf-8")


def validate(files):
    require(isinstance(files, dict) and 1 <= len(files) <= 12, "Expected 1 to 12 file changes.")
    for path, text in files.items():
        require(allowed(path) and isinstance(text, str), "Out-of-scope file.")
        require(text.strip() and "\0" not in text and len(text.encode()) <= 128 * 1024,
                "Empty, binary or oversized file.")
        require(not KEY.search(text), "Possible credential in candidate.")
        target = BASE / path
        require(target.resolve() == target, "Symlinks are forbidden.")
        previous = target.read_bytes().decode() if target.is_file() else ""
        for bypass in ("eslint-disable", "@ts-ignore", "@ts-nocheck", "@ts-expect-error"):
            require(text.count(bypass) <= previous.count(bypass), "New check suppression is forbidden.")
        if target.exists():
            require(target.is_file() and previous != text, "Invalid or unchanged file.")
        else:
            require(subprocess.run(["git", "-C", str(BASE), "check-ignore", "-q", "--", path]).returncode == 1,
                    "Ignored files cannot be added.")


def package(temp, sha):
    # Exit success alone is insufficient if the CLI stopped partway through.
    result = json.loads(Path("gemini-artifacts/stdout.log").read_bytes())
    status = result.get("response", "").strip()
    require(not result.get("error") and status in ("READY", "NO_CHANGE"),
            "Gemini did not confirm completion. Discarding partial edits.")
    expected = {p for p in tracked() if allowed(p)}
    files = {}
    require(Path("src").is_dir() and not Path("src").is_symlink(), "Source tree must be a directory.")
    for path in Path("src").rglob("*"):
        require(not path.is_symlink(), "Symlink in proposed source.")
        if path.is_dir():
            continue
        name = path.as_posix()
        require(allowed(name) and path.is_file() and path.stat().st_size <= 128 * 1024,
                "Unexpected or oversized file.")
        expected.discard(name)
        content = path.read_bytes()
        if not (BASE / path).exists() or content != (BASE / path).read_bytes():
            files[name] = content.decode()
    require(not expected, "Source deletions are forbidden.")
    for name in ("package.json", "tsconfig.json"):
        require(not Path(name).is_symlink() and Path(name).read_bytes() == (BASE / name).read_bytes(),
                "Configuration changes are forbidden.")
    if not files:
        report("No source changes. No branch or pull request created.")
        output("changed", "false")
        return
    require(status == "READY", "Gemini reported no changes but files differ.")
    validate(files)
    raw = json.dumps({"base": sha, "files": files}, sort_keys=True, ensure_ascii=False).encode()
    require(len(raw) <= LIMIT, "Candidate exceeds 512 KiB.")
    (temp / "candidate.json").write_bytes(raw)
    output("digest", hashlib.sha256(raw).hexdigest())
    output("changed", "true")
    report(f"### Proposed changes against {sha}\n" + "\n".join("- " + p for p in sorted(files)))


def candidate(temp, sha):
    path = temp / "incoming/candidate.json"
    require(path.is_file() and not path.is_symlink() and path.stat().st_size <= LIMIT,
            "Invalid candidate artifact.")
    raw = path.read_bytes()
    require(hashlib.sha256(raw).hexdigest() == os.environ["DIGEST"], "Candidate digest mismatch.")
    data = json.loads(raw)
    require(set(data) == {"base", "files"} and data["base"] == sha, "Incorrect candidate base.")
    validate(data["files"])
    return data["files"]


def assemble(temp, files):
    work = temp / "app"
    work.mkdir()
    for name in tracked():
        if name.startswith((".github/", ".env")):
            continue
        (work / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(BASE / name, work / name)
    for name, text in files.items():
        (work / name).parent.mkdir(parents=True, exist_ok=True)
        (work / name).write_bytes(text.encode())
    scripts = json.loads((BASE / "package.json").read_bytes())["scripts"]
    output("tests", "true" if scripts.get("test") else "false")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def api(path, body=None):
    # The API client and token are used only by the isolated publisher.
    url = "https://api.github.com/repos/" + REPO + path
    req = Request(url, data=json.dumps(body).encode() if body else None, headers={
        "Authorization": "Bearer " + os.environ["GH_TOKEN"],
        "Content-Type": "application/json", "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2026-03-10",
    })
    try:
        with build_opener(NoRedirect).open(req, timeout=30) as response:
            return json.load(response)
    except HTTPError as error:
        hint = "Check Actions contents write permission and rules for nexora-ai-* branches."
        if path == "/pulls":
            hint = ("Check pull-requests write permission and Settings > Actions > General > "
                    "Workflow permissions > Allow GitHub Actions to create and approve pull requests. "
                    "An organization policy may require an administrator.")
        raise ValueError(f"GitHub {path} returned HTTP {error.code}. {hint}") from None
    except (URLError, TimeoutError):
        raise ValueError(f"GitHub request failed at {path}. Check GitHub before retrying.") from None


def publish(files, sha):
    run = os.environ["GITHUB_RUN_ID"]
    require(re.fullmatch(r"[0-9]+", run), "Invalid run ID.")
    branch = "nexora-ai-" + run
    url = f"https://github.com/{REPO}/actions/runs/{run}"
    main = api("/git/ref/heads/main")["object"]["sha"]
    require(main == sha, "main advanced during checks. Review the new base and dispatch again.")
    tree = api("/git/trees", {
        "base_tree": git("rev-parse", "HEAD^{tree}").strip(),
        "tree": [{"path": p, "type": "blob", "mode": "100644", "content": text}
                 for p, text in files.items()],
    })
    title = f"Cricket Poll development task — run {run}"
    commit = api("/git/commits", {"message": title, "tree": tree["sha"], "parents": [sha]})
    # Only create a new ref. There is no update, force push or merge path.
    api("/git/refs", {"ref": "refs/heads/" + branch, "sha": commit["sha"]})
    report(f"### Created branch {branch}\n\nCommit {commit['sha']}\n")
    task = "\n".join("    " + line for line in os.environ["TASK"].splitlines())
    body = (f"### Approved task\n\n{task}\n\n### Proposed files\n\n"
            + "\n".join("- " + p for p in sorted(files))
            + f"\n\n[Check results]({url}) for base {sha}. Human review required.")
    pr = api("/pulls", {"head": branch, "base": "main", "draft": True, "title": title, "body": body})
    report(f"Draft pull request — {pr['html_url']}")
    print("Draft pull request", pr["html_url"])


def main():
    stage = sys.argv[1]
    sha = os.environ["GITHUB_SHA"]
    temp = Path(os.environ["RUNNER_TEMP"])
    require(os.environ["GITHUB_REPOSITORY"] == REPO and os.environ["GITHUB_REF"] == "refs/heads/main"
            and os.environ["GITHUB_EVENT_NAME"] == "workflow_dispatch"
            and os.environ["GITHUB_ACTOR"] == os.environ["GITHUB_TRIGGERING_ACTOR"] == "sahill911"
            and os.environ["GITHUB_RUN_ATTEMPT"] == "1" and git("rev-parse", "HEAD").strip() == sha,
            "Invalid owner, repository, event or revision.")
    if stage == "prepare":
        prepare()
    elif stage == "package":
        package(temp, sha)
    elif stage == "assemble":
        assemble(temp, candidate(temp, sha))
    elif stage == "publish":
        publish(candidate(temp, sha), sha)
    else:
        raise ValueError("Unknown stage.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError) as exc:
        message = str(exc) if type(exc) is ValueError else "Runner input or file operation failed."
        report("**Stopped** — " + message)
        sys.exit(message)
