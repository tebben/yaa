import { safeStorage } from "electron";

// Decrypts a secret Electron's safeStorage kept in the database before the
// core kept secrets in the keyring itself; the core moves it there
// (docs/decisions/0018-core-transport-messageport.md).
export const createKeyring = () => ({
	async decrypt(cipher: string): Promise<string> {
		const { result } = await safeStorage.decryptStringAsync(
			Buffer.from(cipher, "base64"),
		);
		return result;
	},
});
