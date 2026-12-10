import { describe, expect, it } from "vitest";
import {
	createPluginRegistrations,
	type PluginRegistration,
} from "../plugin-registrations.ts";

const setup = () => {
	const log: string[] = [];
	const failures: string[] = [];
	const registrations = createPluginRegistrations((plugin, error) =>
		failures.push(`${plugin}: ${String(error)}`),
	);
	const step = (name: string) => () => {
		log.push(`+${name}`);
		return { dispose: () => void log.push(`-${name}`) };
	};
	const failing = (name: string) => () => {
		throw new Error(`${name} clashes`);
	};
	const plugin = (
		id: string,
		signature: string,
		steps: PluginRegistration["steps"] = [step(`${id}.a`), step(`${id}.b`)],
	): PluginRegistration => ({ id, signature, steps });
	return { log, failures, registrations, step, failing, plugin };
};

describe("plugin registrations", () => {
	it("register a plugin once, and again only when its signature changes", () => {
		const { log, registrations, plugin } = setup();
		registrations.sync([plugin("one", "1")]);
		registrations.sync([plugin("one", "1")]);
		expect(log).toEqual(["+one.a", "+one.b"]);
		registrations.sync([plugin("one", "2")]);
		expect(log.slice(2)).toEqual(["-one.b", "-one.a", "+one.a", "+one.b"]);
	});

	it("undo a removed plugin's parts, last first", () => {
		const { log, registrations, plugin } = setup();
		registrations.sync([plugin("one", "1"), plugin("two", "1")]);
		log.length = 0;
		registrations.sync([plugin("two", "1")]);
		expect(log).toEqual(["-one.b", "-one.a"]);
	});

	it("undo what a failing plugin registered, and keep the others", () => {
		const { log, failures, registrations, step, failing, plugin } = setup();
		registrations.sync([
			plugin("bad", "1", [step("bad.a"), failing("bad.b"), step("bad.c")]),
			plugin("good", "1"),
		]);
		expect(log).toEqual(["+bad.a", "-bad.a", "+good.a", "+good.b"]);
		expect(failures).toEqual(["bad: Error: bad.b clashes"]);
		// Not kept, so it is tried again on the next sync.
		registrations.sync([plugin("bad", "1", [step("bad.a")])]);
		expect(log.slice(4)).toEqual(["-good.b", "-good.a", "+bad.a"]);
	});
});
