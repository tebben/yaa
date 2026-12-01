import type { KeyringStatus } from "@yaa/contracts/connectors";
import { safeStorage } from "electron";

// Uses Electron's safeStorage backed by the OS keyring (macOS Keychain,
// Windows Credential Manager, or Secret Service / KWallet on Linux). Refuses
// plaintext storage when no OS keyring is active
// (docs/decisions/0088-keyring-through-safestorage.md).
export const createKeyring = () => {
	const status = async (): Promise<KeyringStatus> => {
		const available = await safeStorage.isAsyncEncryptionAvailable();
		const backend =
			process.platform === "linux"
				? safeStorage.getSelectedStorageBackend()
				: process.platform === "darwin"
					? "keychain"
					: "dpapi";
		if (
			process.platform === "linux" &&
			(backend === "basic_text" || backend === "unknown")
		) {
			return { available: false, backend };
		}
		return { available, backend };
	};

	const ensureAvailable = async () => {
		const { available, backend } = await status();
		if (!available) {
			throw new Error(
				`No operating system keyring is available (backend: ${backend}). Cannot store or read secrets without encryption.`,
			);
		}
	};

	return {
		status,
		async encrypt(plain: string): Promise<string> {
			await ensureAvailable();
			const encrypted = await safeStorage.encryptStringAsync(plain);
			return encrypted.toString("base64");
		},
		async decrypt(cipher: string): Promise<string> {
			await ensureAvailable();
			const { result } = await safeStorage.decryptStringAsync(
				Buffer.from(cipher, "base64"),
			);
			return result;
		},
	};
};

export type Keyring = ReturnType<typeof createKeyring>;
