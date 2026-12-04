import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

// Tests import the entries, which bring Svelte components with them. Each
// worker would compile those again, so one worker runs every file in one
// module graph; the tests are pure and keep no state between files.
export default defineConfig({
	plugins: [svelte({ compilerOptions: { runes: true } })],
	test: { isolate: false, maxWorkers: 1 },
});
