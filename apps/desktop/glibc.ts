// The newest glibc a binary asks for, from its dynamic symbols as `objdump -T`
// prints them (docs/spec/12-stack-packaging.md).

export type Version = readonly [number, number];

export const newer = ([a, b]: Version, [c, d]: Version): boolean =>
	a > c || (a === c && b > d);

export const newestGlibc = (symbols: string): Version | undefined => {
	let newest: Version | undefined;
	for (const [, major, minor] of symbols.matchAll(/GLIBC_(\d+)\.(\d+)/g)) {
		const version: Version = [Number(major), Number(minor)];
		if (newest === undefined || newer(version, newest)) newest = version;
	}
	return newest;
};
