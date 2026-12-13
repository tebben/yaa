import type { DatabaseSync } from "node:sqlite";
import type { KeyringStatus } from "@yaa/contracts/connectors";
import * as z from "zod";

// The operating system's keyring, as the core reaches it itself
// (docs/decisions/0134-headless-core.md): entries by account, none when it
// has no such entry. It throws where no keyring is there to keep them.
export type Keyring = {
	status(): Promise<KeyringStatus>;
	get(account: string): Promise<string | null>;
	set(account: string, value: string): Promise<void>;
	delete(account: string): Promise<void>;
};

export type SecretStore = {
	status(): Promise<KeyringStatus>;
	get(plugin: string, key: string): Promise<string | undefined>;
	set(plugin: string, key: string, value: string): Promise<void>;
	delete(plugin: string, key: string): Promise<void>;
};

const row = z.object({ ciphertext: z.string() });

const account = (plugin: string, key: string) => `${plugin}/${key}`;

// Plugins' secrets, in the keyring. Before the core ran on its own,
// Electron's safeStorage encrypted them into the database: such a secret
// is decrypted through the app (`legacy`), moved into the keyring and
// dropped from the database the first time it is read.
export const createSecretStore = (
	db: DatabaseSync,
	keyring: Keyring,
	legacy: (ciphertext: string) => Promise<string>,
): SecretStore => {
	const where = "plugin = ? AND key = ?";
	const select = db.prepare(`SELECT ciphertext FROM secrets WHERE ${where}`);
	const remove = db.prepare(`DELETE FROM secrets WHERE ${where}`);
	return {
		status: () => keyring.status(),
		async get(plugin, key) {
			const kept = await keyring.get(account(plugin, key));
			if (kept !== null) return kept;
			const found = select.get(plugin, key);
			if (found === undefined) return undefined;
			const value = await legacy(row.parse(found).ciphertext);
			await keyring.set(account(plugin, key), value);
			remove.run(plugin, key);
			return value;
		},
		async set(plugin, key, value) {
			await keyring.set(account(plugin, key), value);
			remove.run(plugin, key);
		},
		async delete(plugin, key) {
			await keyring.delete(account(plugin, key));
			remove.run(plugin, key);
		},
	};
};
