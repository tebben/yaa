import type { DatabaseSync } from "node:sqlite";
import type { KeyringStatus } from "@yaa/contracts/connectors";
import * as z from "zod";

export type SecretCipher = {
	status(): Promise<KeyringStatus>;
	encrypt(plain: string): Promise<string>;
	decrypt(cipher: string): Promise<string>;
};

export type SecretStore = {
	status(): Promise<KeyringStatus>;
	get(plugin: string, key: string): Promise<string | undefined>;
	set(plugin: string, key: string, value: string): Promise<void>;
	delete(plugin: string, key: string): void;
};

const row = z.object({ ciphertext: z.string() });

// Stores encrypted plugin secrets in SQLite; encryption/decryption always
// delegates to Electron's safeStorage keyring in main.
export const createSecretStore = (
	db: DatabaseSync,
	cipher: SecretCipher,
): SecretStore => {
	const where = "plugin = ? AND key = ?";
	const select = db.prepare(`SELECT ciphertext FROM secrets WHERE ${where}`);
	const remove = db.prepare(`DELETE FROM secrets WHERE ${where}`);
	const upsert = db.prepare(
		`INSERT INTO secrets (plugin, key, ciphertext) VALUES (?, ?, ?)
		ON CONFLICT (plugin, key) DO UPDATE SET ciphertext = excluded.ciphertext`,
	);
	return {
		status: () => cipher.status(),
		async get(plugin, key) {
			const found = select.get(plugin, key);
			if (found === undefined) return undefined;
			return cipher.decrypt(row.parse(found).ciphertext);
		},
		async set(plugin, key, value) {
			const ciphertext = await cipher.encrypt(value);
			upsert.run(plugin, key, ciphertext);
		},
		delete(plugin, key) {
			remove.run(plugin, key);
		},
	};
};
