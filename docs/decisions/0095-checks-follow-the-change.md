# 0095 Checks follow the change

Status: decided, 2026-12-04.

Context: every push to a pull request ran the full checks twice (push and pull request events), every test of every package, the smoke test and all three packages. A pull request took 7 to 8 minutes to go green, and each extra run was another chance for a flaky step to fail it.

Decision:
- Branches are checked through their pull request only; `main` on push. A newer push to a pull request cancels its older run.
- `scripts/changes.ts` reads the files a change touches since it left `main` and says what it needs beyond the static checks, which always run. Docs and Markdown alone need nothing more. Package tests alone need their tests. Any file in a package needs the tests of the changed packages and their dependents, and the smoke test. A file outside the packages, such as the lockfile or a shared config, needs every test, since pnpm's filter sees only packages. Packaging inputs (`package.json` files, the lockfile, `.nvmrc`, patches, `apps/desktop`, `packages/plugin-build`, `package.yml`) also need the package build.
- The pre-push hook asks the same script, so a push checks what CI will.
- Static checks, tests, smoke and the package build run as parallel jobs. One `check` job waits for them and is what branch protection requires; a job skipped as not needed counts as passed.
- Pull requests build only the AppImage, the package the smoke test runs. `main` and releases build all three.
- A release commit on `main` ("chore: release X.Y.Z", from release-please's pull request) skips the package build and the smoke test in `check.yml`: `release.yml` builds the tag's packages and runs the smoke test against its AppImage. Decided 2026-12-10; it was built twice before.

Rejected: running everything on every pull request, which is what made CI slow; a third-party paths action, when a short script can be shared with the hook.

Consequences: `main` runs everything on every merge, so anything the rules miss, such as a deb- or rpm-only packaging problem, shows there before a release. A packaging input missing from the list means a pull request that breaks the package passes; add it to `scripts/changes.ts`.
