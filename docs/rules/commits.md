# Commit and pull request rules

Source: `docs/spec/13-repo-conventions.md`. `release-please` builds the next version and `CHANGELOG.md` from commit titles on `main`, so pull request titles and commits pushed directly to `main` must follow Conventional Commits.

## Format
`<type>: <summary>` or `<type>(<scope>): <summary>`, with `!` before `:` for a breaking change.

- `<type>` is lowercase, from the lists below.
- `<scope>` is optional, lowercase, and names the area or plugin (for example `chat`, `editor`, `git`, `ui`, `core`). Separate multiple scopes with commas and no spaces.
- `<summary>` is non-empty text after `: `.
- Breaking changes use `!` (for example `feat(plugins)!: remove legacy hook`) or a `BREAKING CHANGE:` footer.

## Types
Included in `CHANGELOG.md` and bump the version:
- `feat`: user-facing feature (minor bump)
- `fix`: bug fix (patch bump)
- `perf`: measurable performance improvement (patch bump)
- `revert`: revert of an earlier commit

Hidden from `CHANGELOG.md` unless breaking:
- `docs`: documentation only
- `refactor`: internal code change with no behaviour change
- `test`: tests only
- `build`: packaging, dependencies or build tooling
- `ci`: GitHub Actions or CI scripts
- `chore`: repo maintenance and releases

## Pull request titles
- Squash-merge uses the pull request title as the commit on `main`. Write the pull request title in this format, including when opening one with `gh pr create`.
- Phrase `feat`, `fix` and `perf` titles for users, because they appear verbatim in `CHANGELOG.md` and GitHub releases.
- Put issue references (`Closes #123`) in the pull request body, not in the title.
- Feature-branch commits are not checked locally until a pull request is opened or commits are pushed directly to `main`.

## Fixing a merged pull request
If a squash-merged pull request landed without a valid title, edit its description on GitHub and append:

```text
BEGIN_COMMIT_OVERRIDE
feat(scope): user-facing summary
END_COMMIT_OVERRIDE
```

## What the checks enforce
| Rule | Check |
| --- | --- |
| Pull request title format | CI (`.github/workflows/check.yml`, `pr-title` job) |
| Direct commits pushed to `main` | `.githooks/pre-push` (`scripts/check-commit-msg.ts`) |
