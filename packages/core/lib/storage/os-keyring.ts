import { AsyncEntry } from "@napi-rs/keyring";
import { errorMessage } from "@yaa/contracts/errors";
import type { Keyring } from "./secret-store.ts";

// On Linux only the Secret Service keeps secrets across a restart; the
// kernel's keyring, the library's fallback, forgets them, so it is refused.
const options = { linux: { store: "secret-service" as const } };

const backend =
	process.platform === "linux"
		? "secret-service"
		: process.platform === "darwin"
			? "keychain"
			: "credential-manager";

// The operating system's keyring through @napi-rs/keyring: the Secret
// Service on Linux (GNOME Keyring, KWallet, KeePassXC), the Keychain on
// macOS, the Credential Manager on Windows. `service` names yaa's entries,
// the data folder's app name, so a development build keeps its own.
export const createOsKeyring = (service: string): Keyring => {
	const entry = (account: string) => new AsyncEntry(service, account, options);
	return {
		async status() {
			try {
				await entry("status").getPassword();
				return { available: true, backend };
			} catch {
				return { available: false, backend };
			}
		},
		async get(account) {
			try {
				return await entry(account).getPassword();
			} catch (error) {
				throw new Error(
					`The keyring cannot be read (${backend}): ${errorMessage(error)}`,
				);
			}
		},
		async set(account, value) {
			try {
				await entry(account).setPassword(value);
			} catch (error) {
				throw new Error(
					`No keyring keeps secrets here (${backend}): ${errorMessage(error)}`,
				);
			}
		},
		async delete(account) {
			await entry(account).deletePassword();
		},
	};
};
