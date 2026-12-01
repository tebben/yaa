import {
	type ConnectorAuthStatus,
	type ConnectorReport,
	connectorAuthStatus,
} from "@yaa/contracts/connectors";
import { detection } from "@yaa/contracts/providers";
import type { Connector } from "@yaa/plugin-api";

export const toConnectorReport = (
	auth: ConnectorAuthStatus,
	version?: string,
): ConnectorReport => {
	const shared = {
		...(version === undefined ? {} : { version }),
		...(auth.hosts === undefined ? {} : { hosts: auth.hosts }),
		...(auth.details === undefined ? {} : { details: auth.details }),
	};
	if (auth.state === "connected") {
		return {
			state: "connected",
			...shared,
			...(auth.account === undefined ? {} : { account: auth.account }),
		};
	}
	return {
		state: "signed-out",
		...shared,
		how: auth.how ?? "Sign in from Settings.",
	};
};

// Detects a connector and checks its sign-in state, validating every field
// returned by the plugin against contracts.
export const connectorStatusOf = async (
	connector: Pick<Connector, "detect" | "authStatus">,
): Promise<ConnectorReport> => {
	const found = detection.parse(await connector.detect());
	if (!found.installed) return { state: "missing", problem: found.problem };
	const auth = connectorAuthStatus.parse(await connector.authStatus());
	return toConnectorReport(auth, found.version);
};
