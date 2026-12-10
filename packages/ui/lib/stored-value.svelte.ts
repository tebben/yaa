// Where a view keeps what it stores, as a plugin's view storage does.
type ValueStorage = {
	get(key: string): Promise<unknown>;
	set(key: string, value: unknown): Promise<void>;
};

type StoredValueOptions<T> = {
	initial: T;
	// The value from what is stored, or undefined for what does not fit,
	// which leaves `initial`.
	parse(stored: unknown): T | undefined;
	// What is stored for the value; the value itself when left out.
	format?: ((value: T) => unknown) | undefined;
	failed(error: unknown): void;
};

// A choice of the view that a reload keeps, such as list or tree: `initial`
// until what `storage` holds under `key` is read, unless the user chose
// first, and written on every change.
export const createStoredValue = <T>(
	storage: ValueStorage,
	key: string,
	{ initial, parse, format = (value) => value, failed }: StoredValueOptions<T>,
) => {
	let value = $state.raw(initial);
	let chosen = false;
	// Settles once the stored value is read, or reading it failed.
	const read = storage.get(key).then((stored) => {
		if (chosen) return;
		const parsed = parse(stored);
		if (parsed !== undefined) value = parsed;
	}, failed);
	return {
		get value() {
			return value;
		},
		set value(next: T) {
			value = next;
			chosen = true;
			storage.set(key, format(next)).catch(failed);
		},
		read,
	};
};
