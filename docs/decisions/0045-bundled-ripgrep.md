# 0045 ripgrep is bundled

Status: decided, 2026-11-28.

Context: text search runs ripgrep (`docs/plan.md` M3 step 8), which had to be bundled or required on the PATH.

Checked, `@vscode/ripgrep` 1.18.0 (MIT):
- The module is ESM and exports `rgPath`, resolved from the platform package beside it, an optional dependency (`@vscode/ripgrep-linux-x64`, 5.5 MB unpacked). Neither package has an install script.
- It ships ripgrep 15.0.0, statically linked, so glibc 2.35 is no concern. It takes the arguments search passes.
- Bundled into the core, `require.resolve` would start from the bundle, so the package stays external and `apps/desktop` depends on it, as for node-pty.

Decision: bundle ripgrep through `@vscode/ripgrep`. Search needs nothing on the PATH and the version is known. No `rg` on the PATH is used as a fallback.

Consequences: M6 packaging puts the binary outside the asar archive and gives core its path there.
