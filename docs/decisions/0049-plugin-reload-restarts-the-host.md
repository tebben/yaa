# 0049 Reloading a backend restarts the plugin host

Status: decided, 2026-11-28.

Context: dev-mode hot reload (M3 step 10) was to deactivate and re-import one backend module in the running host. That requires undoing every registration, and Node never evicts imported modules, so memory grows with each change.

Decision: a change to a backend module restarts the whole plugin host. Core already restarts a crashed host, forgets what it had activated and tells panels to start over, and agents and terminals belong to core. The UI module is still swapped in place, which needs the renderer to undo what the plugin's manifest registered: commands, keys, panels, overlays and settings.

Rejected: unloading one module in place, for the reasons above.

Consequences: a backend change restarts every backend, so state must be in plugin storage, as the spec already requires. A build or load failure keeps the running host.
