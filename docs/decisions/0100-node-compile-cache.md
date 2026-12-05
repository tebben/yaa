# 0100 Node's compile cache in the core and the plugin host

Status: decided, 2026-12-05.

Context: `0068-startup-and-streaming.md` keeps the renderer's compiled code between launches with Chromium's code cache. The core and the plugin host compile their bundles again on every launch; the production core bundle is about 1 MB.

Decision:
- Main forks the core and the plugin host through `boot.js`, a small first module that calls `module.enableCompileCache()` with `compile-cache` in the data folder, then imports the bundle it was given. The cache has to be on before the bundle loads, so the bundle cannot turn it on itself. Plugin backends and the plugin watcher, imported later, are cached too.
- Node writes the cache only when the process exits, and a killed core never does, so `boot.js` writes it 10 seconds after start, once startup has loaded and run its modules.
- Node keys the cache by the file's content and Node's version, so a changed bundle or a new Electron compiles again.
- Rejected: `NODE_COMPILE_CACHE` in the environment, which agents, terminals and every program the core starts would inherit.

Measured in a `utilityProcess` of Electron 45.5.0 on the desktop of `0022-smoke-test.md`, importing the production bundle, median of runs: the core's import took 57 ms without the cache and 39 ms with it; the plugin host's 14.5 ms and 11 ms. A slower machine likely saves more, which was not measured. The unpacked Linux package, started on an empty data folder, cached `core.js`, the plugin watcher and its node modules from inside the asar archive. Not measured: launch as a whole, whose run-to-run spread is larger than the gain on this machine.

Consequences: the first launch after an update compiles as before and writes the cache. The `compile-cache` folder can be deleted at any time.
