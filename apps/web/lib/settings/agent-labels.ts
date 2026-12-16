import type { AgentReport, ProviderCapability } from "@yaa/contracts/providers";
import {
	checkingLook,
	optionalLook,
	type StateLook,
	stateLooks,
} from "../doctor/index.ts";
import type { LatestVersion } from "./agents.svelte.ts";
import type { Fact } from "./row-fact.ts";

const CAPABILITIES: Record<ProviderCapability, string> = {
	resume: "Resume",
	effort: "Thinking effort",
	usage: "Usage",
	"usage-log": "Usage per model",
	quota: "Subscription limits",
	discovery: "MCP and skill list",
	"mcp-toggling": "Switch MCP servers off",
	"mcp-tool-hiding": "Hide a server's tools",
	"skill-toggling": "Switch skills off",
};

export const capabilityLabels = (capabilities: readonly ProviderCapability[]) =>
	capabilities.map((capability) => CAPABILITIES[capability]).join(" · ");

// An agent's state as its row shows it, in the environment check's words
// and glyphs: one that is not installed is quiet while another is connected.
export const agentLook = (
	report: AgentReport | undefined,
	anyConnected: boolean,
): StateLook => {
	switch (report?.state) {
		case undefined:
			return checkingLook;
		case "connected":
			return stateLooks.ok;
		case "signed-out":
			return stateLooks["signed-out"];
		case "missing":
			return anyConnected ? optionalLook : stateLooks.missing;
		case "failed":
			return stateLooks.failed;
	}
};

const parts = (version: string) =>
	(version.match(/\d+/g) ?? []).map((part) => Number(part));

// Whether `latest` is a later version than `installed`, by their numbers
// from the left.
export const isNewer = (latest: string, installed: string): boolean => {
	const a = parts(latest);
	const b = parts(installed);
	for (let index = 0; index < Math.max(a.length, b.length); index++) {
		const diff = (a[index] ?? 0) - (b[index] ?? 0);
		if (diff !== 0) return diff > 0;
	}
	return false;
};

// The version an agent can be updated to, if it is behind.
export const updateTo = (
	report: AgentReport | undefined,
	latest: LatestVersion | undefined,
): string | undefined =>
	latest?.state === "found" &&
	(report?.state === "connected" || report?.state === "signed-out") &&
	isNewer(latest.version, report.version)
		? latest.version
		: undefined;

// What an agent's row says after its name: the version, the account and how
// many models it offers.
export const agentFacts = (report: AgentReport | undefined): Fact[] =>
	report?.state === "connected"
		? [
				{ text: report.version, mono: true },
				...(report.account === undefined ? [] : [{ text: report.account }]),
				{
					text:
						report.models.length === 1
							? "1 model"
							: `${report.models.length} models`,
				},
			]
		: report?.state === "signed-out"
			? [{ text: report.version, mono: true }]
			: [];

// The model a new chat starts on, by its label.
export const defaultModel = (
	report: Extract<AgentReport, { state: "connected" }>,
): string | undefined =>
	report.models.find(({ value }) => value === report.model)?.label ??
	report.model;
