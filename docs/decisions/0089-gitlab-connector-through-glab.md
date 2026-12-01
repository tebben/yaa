# 0089 GitLab connector through glab

Status: decided, 2026-12-01. Settles how the GitLab connector reaches merge requests, CI checks and issues (`docs/spec/04-connectors.md`).

Context: checked against installed `glab` 1.133.0 on 2026-12-01. `glab` provides JSON output for `mr list`, `mr view`, `ci get --merge-request <iid> --with-job-details`, `issue list` and `issue view`, while approvals, merge-request discussions, job traces, issue notes and issue state counts require REST calls.

Decision:
- The GitLab connector runs `glab` with `GLAB_CHECK_UPDATE=false` for CLI-backed reads and writes (`mr create`, `mr update --ready`, `mr merge --auto-merge=false --yes`, `issue note`, `issue close`, `issue reopen`, `issue update`, and resolving hosts via `glab auth status --all --output json`), and uses `glab api --hostname <host>` for approvals, MR discussions, job logs (`trace`), issue notes and `issues_statistics`.
- Because `glab auth status --all --output json` exits 1 whenever any host is in an error state (including unauthenticated `token_source: "none"`) while still writing valid JSON to stdout, the connector parses JSON from stdout before treating a non-zero exit code as failure, and filters out unauthenticated entries.

Consequences: self-hosted GitLab hosts signed in with `glab auth login` work without duplicating token management or adding a separate HTTP client.
