# Cricket Poll coding runner

The repository owner can dispatch one approved task from the Actions tab. The workflow operates independently of the Nexora browser workspace. It can create a draft pull request and cannot approve, merge or deploy one. GitHub's built-in workflow token is the only publishing credential.

## Setup after reviewing these changes

1. Review the workflow, scripts, settings and Vercel exclusion together. GitHub lists a [manual workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow) after it reaches the default branch. Use branch protection on main, require review of workflow changes, and limit write access to trusted maintainers. This workflow accepts only fresh owner dispatches on main. It does not authorize forks, tags, reruns, comments or pull request events.
2. Under Settings → Secrets and variables → Actions, add the **repository secret** named `GEMINI_API_KEY` using a free-tier Gemini API project. Keep billing disabled if you require free usage. Do not put keys, credentials or private information in task text. Actions logs, summaries, artifacts and PRs may be public. No Firebase service account, PAT, OAuth app or cloud identity is required.
3. Under Settings → Actions → General, enable Actions and allow the pinned GitHub actions and Google’s `google-github-actions/run-gemini-cli` composite action, including its dependencies. Under **Workflow permissions**, enable **Allow GitHub Actions to create and approve pull requests**. Leave the default token read-only. Only the publish job requests contents write and pull requests write. If your organization prevents these permissions, an administrator must allow them. Branch rules must permit GitHub Actions to create `nexora-ai-*` branches. Keep main protected.
4. Check external deployment integrations before enabling the runner. The Vercel Git exclusion covers `nexora-ai-*` branches. Do not add a matching enable rule or other deploy-on-branch automation for them.
5. In Actions → Cricket Poll coding runner → Run workflow, select **main**, enter the development task with acceptance criteria (up to 4,000 characters), and confirm approval. Review the Actions summaries, changed files, checks and draft PR. Start a fresh dispatch for any retry.

## Boundaries and failure handling

- Only tracked TypeScript, TSX and CSS under src, package.json and tsconfig.json enter the editing copy. A static prompt reads the approved task as JSON. The pinned Google action auto-approves its tools, so the trusted Gemini system settings register only directory listing, glob, search, file reads, replace and file writes. Shell, web tools, MCP, extensions, agents and hooks are disabled. Review this behavior before upgrading either pin. This is a tool restriction, not an OS sandbox for the CLI.
- An explicit completion result, source path and size checks, and credential screening precede transfer. The one-day artifact holds only new or changed UTF-8 source files and their base SHA. The limit is 12 files, 128 KiB each, 512 KiB total. No deletion, symlinks, dependency changes or workflow edits. Screening is heuristic. Treat all suggestions as untrusted.
- A fresh job checks the artifact ID, digest and revision. Docker runs locked dependency installation with lifecycle scripts disabled, full ESLint, TypeScript, npm test if defined, and the Next.js production build. Public Firebase build-only values permit prerendering without credentials. There is no database integration test. The containers have network access for dependencies and Google Fonts, with no runner token, secret, Git directory or Docker socket mounted.
- The publisher independently verifies the original artifact and checks main has not moved. Only the trusted Python script executes there. It uses GitHub's Git Data API to create a new ref and requests a draft PR. The script never updates an existing branch. A rejected PR request may leave the new branch in GitHub. Inspect the run summary and branch before retrying. A timeout during publication can leave a partial result.
- Empty changes, incomplete output, quota limits, invalid artifacts and check failures prevent publication. Check the failing step for details. Wait for quota reset or address the error before starting another dispatch. A missing test script is explicitly reported as skipped. Existing lint failures also block publication.

## Local validation

Run from the Cricket Poll root with Python 3, Bash, and actionlint. The offline unit tests intercept every publishing request and use a disposable workspace. No Gemini API key is needed.

```sh
actionlint .github/workflows/coding-runner.yml
bash -n .github/coding-runner/check.sh
python3 -B .github/coding-runner/test_runner.py
```
