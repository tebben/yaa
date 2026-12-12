import type { NotificationSound } from "@yaa/contracts/notifications";

// One note of a sound: a wave from one pitch, gliding to another, starting
// `at` seconds in and fading out over `length`, at a level from 0 to 1. A
// band-pass `formant` shapes it like a voice.
type Note = {
	wave: OscillatorType;
	from: number;
	to?: number;
	at: number;
	length: number;
	level: number;
	formant?: { from: number; to: number };
};

// The sounds notifications make, made in code so that none ships as a file
// (docs/decisions/0126-os-notifications.md).
const SOUNDS: Record<Exclude<NotificationSound, "none">, readonly Note[]> = {
	// Two bell-like notes, a fifth apart.
	chime: [
		{ wave: "sine", from: 880, at: 0, length: 0.9, level: 0.6 },
		{ wave: "sine", from: 1760, at: 0, length: 0.4, level: 0.15 },
		{ wave: "sine", from: 1320, at: 0.14, length: 1.1, level: 0.5 },
		{ wave: "sine", from: 2640, at: 0.14, length: 0.5, level: 0.12 },
	],
	// A drop of pitch, short as a bubble.
	pop: [{ wave: "sine", from: 720, to: 180, at: 0, length: 0.14, level: 0.9 }],
	// Two short beeps, the second higher.
	blip: [
		{ wave: "triangle", from: 660, at: 0, length: 0.08, level: 0.7 },
		{ wave: "triangle", from: 990, at: 0.11, length: 0.1, level: 0.7 },
	],
	// A little bark: a voice that rises and falls, through a moving formant.
	yap: [
		{
			wave: "sawtooth",
			from: 420,
			to: 620,
			at: 0,
			length: 0.09,
			level: 0.5,
			formant: { from: 900, to: 1600 },
		},
		{
			wave: "sawtooth",
			from: 640,
			to: 380,
			at: 0.09,
			length: 0.16,
			level: 0.5,
			formant: { from: 1600, to: 800 },
		},
	],
};

// How loud full volume is, so that a sound stays below other apps' alerts.
const FULL = 0.4;
// How long a note takes to reach its level.
const ATTACK = 0.005;
const SILENT = 0.0001;

const playNote = (audio: AudioContext, out: AudioNode, note: Note) => {
	const start = audio.currentTime + note.at;
	const end = start + note.length;
	const oscillator = audio.createOscillator();
	oscillator.type = note.wave;
	oscillator.frequency.setValueAtTime(note.from, start);
	if (note.to !== undefined) {
		oscillator.frequency.exponentialRampToValueAtTime(note.to, end);
	}
	const envelope = audio.createGain();
	envelope.gain.setValueAtTime(0, start);
	envelope.gain.linearRampToValueAtTime(note.level, start + ATTACK);
	envelope.gain.exponentialRampToValueAtTime(SILENT, end);
	if (note.formant === undefined) {
		oscillator.connect(envelope);
	} else {
		const filter = audio.createBiquadFilter();
		filter.type = "bandpass";
		filter.Q.value = 4;
		filter.frequency.setValueAtTime(note.formant.from, start);
		filter.frequency.exponentialRampToValueAtTime(note.formant.to, end);
		oscillator.connect(filter).connect(envelope);
	}
	envelope.connect(out);
	oscillator.start(start);
	oscillator.stop(end);
};

// Plays the sounds, on one audio context made when the first one plays.
export const createSoundPlayer = () => {
	let audio: AudioContext | undefined;
	return {
		// At a volume from 0 to 100, which the ear hears as even steps.
		play(sound: NotificationSound, volume: number) {
			if (sound === "none" || volume <= 0) return;
			audio ??= new AudioContext();
			const out = audio.createGain();
			out.gain.value = FULL * (volume / 100) ** 2;
			out.connect(audio.destination);
			for (const note of SOUNDS[sound]) playNote(audio, out, note);
		},
	};
};

export type SoundPlayer = ReturnType<typeof createSoundPlayer>;
