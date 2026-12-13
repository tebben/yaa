import type { ConnectorReport } from "@yaa/contracts/connectors";
import type { DoctorItem } from "@yaa/contracts/doctor";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { ProviderStatus } from "@yaa/contracts/providers";

type Contributes = PluginManifest["contributes"];
export type ListedProvider = Contributes["providers"][number];
export type ListedConnector = Contributes["connectors"][number];

// What `git --version` printed, or why it did not run.
export type GitFound =
	| { installed: true; version: string }
	| { installed: false; problem: string };

// The git identity commits are made with; an empty value is unset.
export type GitIdentity = { name: string; email: string };

// A provider's status, or why checking it failed.
export type ProviderFound =
	| ProviderStatus
	| { state: "failed"; problem: string };

export type DoctorFindings = {
	git: GitFound;
	// Undefined when git is not there to ask.
	identity: GitIdentity | undefined;
	providers: { provider: ListedProvider; status: ProviderFound }[];
	connectors: { connector: ListedConnector; report: ConnectorReport }[];
	// Undefined until the app has said.
	sandboxed: boolean | undefined;
};

export const GIT_INSTALL = "https://git-scm.com/downloads/linux";

const IDENTITY_COMMAND =
	'git config --global user.name "Your Name" && git config --global user.email you@example.com';

// "git version 2.43.0" and the like.
export const parseGitVersion = (stdout: string): string | undefined =>
	/git version (\S+)/.exec(stdout)?.[1];

const gitItems = ({ git, identity }: DoctorFindings): DoctorItem[] => {
	if (!git.installed) {
		return [
			{
				id: "git",
				group: "tools",
				title: "git",
				state: "missing",
				message: git.problem,
				url: GIT_INSTALL,
			},
		];
	}
	const items: DoctorItem[] = [
		{
			id: "git",
			group: "tools",
			title: "git",
			state: "ok",
			version: git.version,
			message: "Installed.",
		},
	];
	if (identity === undefined) return items;
	const unset = [
		...(identity.name === "" ? ["user.name"] : []),
		...(identity.email === "" ? ["user.email"] : []),
	];
	items.push(
		unset.length === 0
			? {
					id: "git.identity",
					group: "tools",
					title: "git identity",
					state: "ok",
					account: `${identity.name} <${identity.email}>`,
					message: "Commits are made as this person.",
				}
			: {
					id: "git.identity",
					group: "tools",
					title: "git identity",
					state: "warning",
					message: `git has no ${unset.join(" or ")}, so commits fail until it has.`,
					command: IDENTITY_COMMAND,
				},
	);
	return items;
};

const providerItem = ({
	provider,
	status,
}: DoctorFindings["providers"][number]): DoctorItem => {
	const base = {
		id: `provider.${provider.id}`,
		group: "agents" as const,
		title: provider.title,
	};
	switch (status.state) {
		case "missing":
			return {
				...base,
				state: "missing",
				message: status.problem,
				...(provider.install === undefined ? {} : { url: provider.install }),
			};
		case "signed-out":
			return {
				...base,
				state: "signed-out",
				version: status.version,
				message:
					provider.login === undefined
						? "Installed, but not signed in. Sign in from the Agents settings page."
						: "Installed, but not signed in.",
				...(provider.login === undefined ? {} : { command: provider.login }),
			};
		case "failed":
			return { ...base, state: "failed", message: status.problem };
		case "ready":
			return {
				...base,
				state: "ok",
				version: status.version,
				...(status.account === undefined ? {} : { account: status.account }),
				message: "Signed in.",
			};
	}
};

const connectorItem = ({
	connector,
	report,
}: DoctorFindings["connectors"][number]): DoctorItem => {
	const base = {
		id: `connector.${connector.id}`,
		group: "connectors" as const,
		title: connector.title,
	};
	const login =
		connector.auth.kind === "terminal" ? connector.auth.login : undefined;
	switch (report.state) {
		case "missing":
			return {
				...base,
				state: "missing",
				message: report.problem,
				...(connector.install === undefined ? {} : { url: connector.install }),
			};
		case "signed-out":
			return {
				...base,
				state: "signed-out",
				...(report.version === undefined ? {} : { version: report.version }),
				// The command below says how; without one, the connector's words do.
				message:
					login === undefined ? report.how : "Installed, but not signed in.",
				...(login === undefined ? {} : { command: login }),
			};
		case "connected":
			return {
				...base,
				state: "ok",
				...(report.version === undefined ? {} : { version: report.version }),
				...(report.account === undefined ? {} : { account: report.account }),
				message: "Signed in.",
			};
		case "failed":
			return { ...base, state: "failed", message: report.problem };
	}
};

const sandboxItem = (sandboxed: boolean): DoctorItem =>
	sandboxed
		? {
				id: "sandbox",
				group: "app",
				title: "Chromium sandbox",
				state: "ok",
				message: "yaa's pages run inside Chromium's sandbox.",
			}
		: {
				id: "sandbox",
				group: "app",
				title: "Chromium sandbox",
				state: "warning",
				message:
					"yaa runs without Chromium's sandbox, because this system blocks the user namespaces it needs. On Ubuntu, install yaa's .deb package, which adds an AppArmor profile for it, or add an AppArmor profile for the AppImage.",
			};

// What the doctor shows, in the order it shows it.
export const doctorItems = (findings: DoctorFindings): DoctorItem[] => [
	...gitItems(findings),
	...findings.providers.map(providerItem),
	...findings.connectors.map(connectorItem),
	...(findings.sandboxed === undefined
		? []
		: [sandboxItem(findings.sandboxed)]),
];
