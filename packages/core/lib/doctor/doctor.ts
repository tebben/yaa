import type { ConnectorReport } from "@yaa/contracts/connectors";
import type { DoctorItem } from "@yaa/contracts/doctor";
import { errorMessage } from "@yaa/contracts/errors";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { ProviderStatus } from "@yaa/contracts/providers";
import type { Machine } from "../machine/machine.ts";
import {
	type DoctorFindings,
	doctorItems,
	type GitFound,
	type GitIdentity,
	type ProviderFound,
	parseGitVersion,
} from "./doctor-report.ts";

export type DoctorOptions = {
	// This machine, where git runs.
	machine: Pick<Machine, "run">;
	manifests(): readonly PluginManifest[];
	checkProvider(provider: string): Promise<ProviderStatus>;
	inspectConnector(connector: string): Promise<ConnectorReport>;
	// Whether the app runs in Chromium's sandbox, once it has said.
	sandboxed(): boolean | undefined;
};

const GIT_MISSING =
	"git was not found. Install it and make sure `git` is on the PATH yaa starts with.";

// The environment check (docs/spec/11-platform-services.md, First run and
// environment check): git and its identity on this machine, each agent the
// plugins contribute, each connector that runs a CLI, and the sandbox.
export const createDoctor = ({
	machine,
	manifests,
	checkProvider,
	inspectConnector,
	sandboxed,
}: DoctorOptions) => {
	const findGit = async (): Promise<GitFound> => {
		try {
			const { code, stdout, stderr } = await machine.run("git", ["--version"]);
			const version = parseGitVersion(stdout.toString());
			if (code === 0 && version !== undefined) {
				return { installed: true, version };
			}
			return {
				installed: false,
				problem: `git --version failed: ${stderr.trim() || `exit code ${code}`}`,
			};
		} catch (error) {
			const notFound =
				error instanceof Error && "code" in error && error.code === "ENOENT";
			return {
				installed: false,
				problem: notFound ? GIT_MISSING : errorMessage(error),
			};
		}
	};
	// `git config --get` exits with 1 for a key that is not set.
	const gitConfig = async (key: string) =>
		(await machine.run("git", ["config", "--get", key])).stdout
			.toString()
			.trim();
	const findIdentity = async (): Promise<GitIdentity> => {
		const [name, email] = await Promise.all([
			gitConfig("user.name"),
			gitConfig("user.email"),
		]);
		return { name, email };
	};

	return {
		async check(): Promise<DoctorItem[]> {
			const plugins = manifests();
			const providers = plugins.flatMap(
				({ contributes }) => contributes.providers,
			);
			// The connectors that run a CLI, which has to be installed.
			const connectors = plugins
				.flatMap(({ contributes }) => contributes.connectors)
				.filter(({ auth }) => auth.kind === "terminal");
			const git = await findGit();
			const findings: DoctorFindings = {
				git,
				identity: git.installed ? await findIdentity() : undefined,
				providers: await Promise.all(
					providers.map(async (provider) => ({
						provider,
						status: await checkProvider(provider.id).catch(
							(error: unknown): ProviderFound => ({
								state: "failed",
								problem: errorMessage(error),
							}),
						),
					})),
				),
				connectors: await Promise.all(
					connectors.map(async (connector) => ({
						connector,
						report: await inspectConnector(connector.id).catch(
							(error: unknown): ConnectorReport => ({
								state: "failed",
								problem: errorMessage(error),
							}),
						),
					})),
				),
				sandboxed: sandboxed(),
			};
			return doctorItems(findings);
		},
	};
};

export type Doctor = ReturnType<typeof createDoctor>;
