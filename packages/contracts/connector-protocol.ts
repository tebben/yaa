import * as z from "zod";
import {
	cachePriority,
	cacheSnapshot,
	connectorReport,
	projectConnectorConfig,
} from "./connectors.ts";
import { issueTrackerMatch } from "./issue-tracker.ts";
import { sourceControlMatch } from "./source-control.ts";

// Requests and events for connectors and their shared per-repository polling
// cache (docs/spec/04-connectors.md): part of the core protocol.

export const connectorRequests = {
	"connectors.inspect": {
		params: z.object({ connector: z.string() }),
		result: connectorReport,
	},
	"connectors.signIn": {
		params: z.object({
			connector: z.string(),
			worktree: z.string().optional(),
			values: z.record(z.string(), z.string()).optional(),
		}),
		result: z.discriminatedUnion("kind", [
			z.object({ kind: z.literal("terminal"), terminal: z.string() }),
			z.object({ kind: z.literal("report"), report: connectorReport }),
		]),
	},
	"connectors.signOut": {
		params: z.object({
			connector: z.string(),
			worktree: z.string().optional(),
		}),
		result: z.discriminatedUnion("kind", [
			z.object({ kind: z.literal("terminal"), terminal: z.string() }),
			z.object({ kind: z.literal("report"), report: connectorReport }),
		]),
	},
	"connectors.call": {
		params: z.object({
			connector: z.string(),
			method: z.string(),
			params: z.unknown(),
		}),
		result: z.object({ result: z.unknown() }),
	},
	"connectors.resolveSourceControl": {
		params: z.object({ project: z.string() }),
		result: z.object({ match: sourceControlMatch.nullable() }),
	},
	// The connector that serves the project's issues, from its choice and its
	// `origin` remote; null without a choice or a repository it can read.
	"connectors.resolveIssueTracker": {
		params: z.object({ project: z.string() }),
		result: z.object({ match: issueTrackerMatch.nullable() }),
	},
	"connectors.projectConfig": {
		params: z.object({ project: z.string() }),
		result: projectConnectorConfig,
	},
	// Replaces the project's choices; `connectors.projectConfigChanged` says so.
	"connectors.setProjectConfig": {
		params: z.object({
			project: z.string(),
			config: projectConnectorConfig,
		}),
		result: z.object({}),
	},
	"connectors.watch": {
		params: z.object({
			connector: z.string(),
			repository: z.string(),
			resource: z.string(),
			method: z.string(),
			params: z.unknown(),
			priority: cachePriority,
		}),
		result: z.object({
			subscriptionId: z.string(),
			snapshot: cacheSnapshot,
		}),
	},
	"connectors.unwatch": {
		params: z.object({ subscriptionId: z.string() }),
		result: z.object({}),
	},
	"connectors.refresh": {
		params: z.object({
			connector: z.string(),
			repository: z.string(),
			resource: z.string(),
			method: z.string(),
			params: z.unknown(),
		}),
		result: z.object({ snapshot: cacheSnapshot }),
	},
	"connectors.invalidate": {
		params: z.object({
			connector: z.string(),
			repository: z.string().optional(),
			resource: z.string().optional(),
		}),
		result: z.object({}),
	},
};

export const connectorEvents = {
	"connectors.projectConfigChanged": z.object({
		project: z.string(),
		config: projectConnectorConfig,
	}),
	// The request of a worktree's branch was merged while core watched it; core
	// has marked the worktree done. The app offers to finish it.
	"connectors.requestMerged": z.object({
		worktree: z.string(),
		number: z.number().int().positive(),
		title: z.string(),
	}),
	"connectors.cacheChanged": z.object({
		connector: z.string(),
		repository: z.string(),
		resource: z.string(),
		snapshot: cacheSnapshot,
	}),
};
