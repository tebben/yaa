// Just enough of the protobuf wire format to read the fields of a message the
// CLI stores, without its schema: a field is a number or a run of bytes.
export type Field = { number: number; value: number | Uint8Array };

const FIXED64 = 1;
const LENGTH = 2;
const FIXED32 = 5;
const VARINT = 0;

// A varint's value, which is imprecise past 2^53: the fields read here are
// counts and times.
const varint = (bytes: Uint8Array, from: number): [number, number] => {
	let value = 0;
	let scale = 1;
	for (let at = from; at < bytes.length; at++) {
		const byte = bytes[at] ?? 0;
		value += (byte & 0x7f) * scale;
		if (byte < 0x80) return [value, at + 1];
		scale *= 128;
	}
	throw new Error("A protobuf message ends inside a number");
};

// The fields of a message, in order. Throws on bytes that are not one.
export const fieldsOf = (bytes: Uint8Array): Field[] => {
	const found: Field[] = [];
	let at = 0;
	while (at < bytes.length) {
		const [tag, afterTag] = varint(bytes, at);
		const number = Math.floor(tag / 8);
		const wire = tag % 8;
		at = afterTag;
		if (wire === VARINT) {
			const [value, next] = varint(bytes, at);
			found.push({ number, value });
			at = next;
		} else if (wire === LENGTH) {
			const [length, start] = varint(bytes, at);
			if (start + length > bytes.length) {
				throw new Error("A protobuf field is longer than its message");
			}
			found.push({ number, value: bytes.subarray(start, start + length) });
			at = start + length;
		} else if (wire === FIXED64 || wire === FIXED32) {
			// Not read: skipped.
			at += wire === FIXED64 ? 8 : 4;
		} else {
			throw new Error(`Unknown protobuf wire type ${wire}`);
		}
	}
	return found;
};

// The first number or bytes of a field, or undefined.
const first = (fields: readonly Field[], number: number) =>
	fields.find((field) => field.number === number)?.value;

export const numberOf = (fields: readonly Field[], number: number) => {
	const value = first(fields, number);
	return typeof value === "number" ? value : undefined;
};

export const bytesOf = (fields: readonly Field[], number: number) => {
	const value = first(fields, number);
	return value instanceof Uint8Array ? value : undefined;
};

export const textOf = (fields: readonly Field[], number: number) => {
	const value = bytesOf(fields, number);
	return value === undefined ? undefined : new TextDecoder().decode(value);
};

// The message in a field, or undefined.
export const messageOf = (fields: readonly Field[], number: number) => {
	const value = bytesOf(fields, number);
	return value === undefined ? undefined : fieldsOf(value);
};
