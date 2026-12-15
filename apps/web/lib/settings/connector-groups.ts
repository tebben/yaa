import type {
	ConnectorCategory,
	ConnectorReport,
} from "@yaa/contracts/connectors";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";

export type ListedConnector =
	PluginManifest["contributes"]["connectors"][number];

export type ConnectorGroup = {
	title: string;
	connectors: readonly ListedConnector[];
};

export const connectorStateLabels: Record<ConnectorReport["state"], string> = {
	connected: "Connected",
	"signed-out": "Signed out",
	missing: "Not installed",
	failed: "Not working",
};

export const connectorCategoryLabels: Record<ConnectorCategory, string> = {
	"source-control": "Source control",
	"issue-tracker": "Issue trackers",
	messages: "Messages",
	files: "Files",
};

export const connectorAccountLine = (
	report: Extract<ConnectorReport, { state: "connected" | "signed-out" }>,
): string =>
	[report.version, report.state === "connected" ? report.account : undefined]
		.filter(Boolean)
		.join(" · ");

export const connectorHasErrorHost = (
	report: ConnectorReport | undefined,
): boolean =>
	(report?.state === "connected" || report?.state === "signed-out") &&
	(report.hosts?.some(({ state }) => state === "error") ?? false);

// Groups connectors by what they provide so the Settings page lists
// source-control services, dual services, issue trackers, message services
// and file services in fixed order. A connector sits in the first group its categories fit.
export const groupConnectors = (
	connectors: readonly ListedConnector[],
): ConnectorGroup[] => {
	const sourceControl: ListedConnector[] = [];
	const both: ListedConnector[] = [];
	const issueTrackers: ListedConnector[] = [];
	const messages: ListedConnector[] = [];
	const files: ListedConnector[] = [];
	for (const connector of connectors) {
		const hasSourceControl = connector.categories.includes("source-control");
		const hasIssueTracker = connector.categories.includes("issue-tracker");
		if (hasSourceControl && hasIssueTracker) both.push(connector);
		else if (hasSourceControl) sourceControl.push(connector);
		else if (hasIssueTracker) issueTrackers.push(connector);
		else if (connector.categories.includes("messages"))
			messages.push(connector);
		else if (connector.categories.includes("files")) files.push(connector);
	}
	return [
		{ title: "Source control", connectors: sourceControl },
		{ title: "Source control and issue trackers", connectors: both },
		{ title: "Issue trackers", connectors: issueTrackers },
		{ title: "Messages", connectors: messages },
		{ title: "Files", connectors: files },
	].filter((group) => group.connectors.length > 0);
};
