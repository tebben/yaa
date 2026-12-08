# 0114 Plugin API: unstable until 1.0.0

Status: decided, 2026-12-08. Supersedes `0011-plugin-api-unstable-until-m6.md`.

Context: `0011-plugin-api-unstable-until-m6.md` tied the plugin API freeze to milestone M6. The API continues to grow with new features and user plugins past M6, and freezing it before app release `1.0.0` would either lock premature shapes or force compatibility shims during pre-1.0 work.

Decision: the plugin API stays public and unstable (`0.x`) until app release `1.0.0`, when it is reviewed, frozen as `1.0`, and manifests declare the version they target with version checks in the plugin manager. Until `1.0.0`, changes update `plugin-api`, `contracts`, core and every affected built-in plugin in one change, with no workarounds and no compatibility shims.

Consequences: M6 no longer includes the plugin API freeze or manifest API version checks; those move to `1.0.0` (`Later` in `docs/plan.md` and `docs/spec/11-platform-services.md`). Third-party plugins written before `1.0.0` may break on any release. Rules in `docs/spec/03-plugins.md`.
