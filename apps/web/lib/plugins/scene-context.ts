import type {
	PanelSettings,
	SceneContext,
	SceneProp,
	SceneSurfaces,
} from "@yaa/plugin-api/ui";
import { captureKeys } from "../commands/index.ts";
import type { CoreConnection } from "../core-connection.ts";
import type { PanelHandlers } from "./panel-handlers.ts";
import {
	createPluginBackend,
	createPluginSettings,
	createTracking,
} from "./plugin-backend.ts";
import { createPluginStorage } from "./plugin-storage.ts";

// Where a scene's commands are registered: scenes are not tied to a worktree.
export const sceneScope = (scene: string) => `__scene__ ${scene}`;

export type SceneContextOptions = {
	core: CoreConnection;
	settings: PanelSettings;
	commands: PanelHandlers<void>;
	keysFor(command: string): readonly string[];
	runCommand(command: string): void;
	watchSurfaces(listener: (surfaces: SceneSurfaces) => void): {
		dispose(): void;
	};
	// The props one scene finds, put back when it closes.
	propsForScene(): { find(): readonly SceneProp[]; dispose(): void };
	plugin: string;
	scene: string;
	declared: ReadonlySet<string>;
	close(): void;
};

// The context of one open scene. `dispose` undoes everything the scene
// registered through it.
export const createSceneContext = ({
	core,
	settings,
	commands,
	keysFor,
	runCommand,
	watchSurfaces,
	propsForScene,
	plugin,
	scene,
	declared,
	close,
}: SceneContextOptions): { context: SceneContext; dispose(): void } => {
	const { track, dispose } = createTracking();
	const props = propsForScene();
	track(props);
	const context: SceneContext = {
		backend: createPluginBackend(core.client, plugin, track),
		commands: {
			keysFor,
			run: runCommand,
			register(command, handler) {
				if (!declared.has(command)) {
					throw new Error(
						`Plugin ${plugin} registered ${command}, which its manifest does not contribute to scene ${scene}`,
					);
				}
				return track(commands.register(sceneScope(scene), command, handler));
			},
		},
		settings: createPluginSettings(settings, plugin, track),
		storage: createPluginStorage(core.client, plugin),
		watchSurfaces: (listener) => track(watchSurfaces(listener)),
		findProps: () => props.find(),
		captureKeys: captureKeys("game"),
		close,
	};
	return { context, dispose };
};
