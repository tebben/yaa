/// <reference types="vitest/config" />
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [svelte({ compilerOptions: { runes: true } }), tailwindcss()],
	server: { port: 5173, strictPort: true },
	build: { target: "esnext" },
	// Tests import the entries, which bring Svelte components with them. Each
	// worker would compile those again, so one worker runs every file in one
	// module graph; the tests are pure and keep no state between files.
	test: { isolate: false, maxWorkers: 1 },
});
