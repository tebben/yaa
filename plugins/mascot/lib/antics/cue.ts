// A sound an antic makes, as data the page plays if Yap's sound is on: tones
// and bursts of filtered noise, each at its time from the cue's start. Each
// antic writes its own, so the sound player knows no antic by name.

export type Voice = "pulse" | "pulse25" | "pulse12" | "triangle" | "sine";

export type Filter = "lowpass" | "highpass" | "bandpass";

// A note that starts fast and fades, sliding to `to` if given, with a
// vibrato of `vibrato` times its pitch if given. Music goes through the echo.
export type Tone = {
	readonly kind: "tone";
	readonly voice: Voice;
	readonly freq: number;
	readonly at: number;
	readonly length: number;
	readonly volume: number;
	readonly to?: number | undefined;
	readonly vibrato?: number | undefined;
	readonly music?: boolean;
};

// A burst of noise through a filter, swept to `to` if given.
export type Hiss = {
	readonly kind: "hiss";
	readonly filter: Filter;
	readonly freq: number;
	readonly at: number;
	readonly length: number;
	readonly volume: number;
	readonly to?: number | undefined;
	readonly music?: boolean;
};

export type Cue = readonly (Tone | Hiss)[];

export const tone = (
	voice: Voice,
	freq: number,
	at: number,
	length: number,
	volume: number,
	to?: number,
	vibrato?: number,
): Tone => ({ kind: "tone", voice, freq, at, length, volume, to, vibrato });

export const hiss = (
	at: number,
	length: number,
	volume: number,
	filter: Filter,
	freq: number,
	to?: number,
): Hiss => ({ kind: "hiss", filter, freq, at, length, volume, to });

// The same sounds played as music, through the echo.
export const asMusic = (cue: Cue): Cue =>
	cue.map((part) => ({ ...part, music: true }));

// The same sounds `seconds` later.
export const later = (seconds: number, cue: Cue): Cue =>
	cue.map((part) => ({ ...part, at: part.at + seconds }));

// A MIDI note's frequency.
export const midi = (note: number) => 440 * 2 ** ((note - 69) / 12);
