// Yap's music and sounds, in its games and over the window, made as they play
// with WebAudio: no samples or files, so all of it is the plugin's own. Soft
// pulse and triangle voices through a low-pass and a short echo give a 16-bit
// feel; effects are short and quiet so they do not tire. Asshole mode adds the
// antics' cues, which each antic writes as data, and an engine; they are
// meant to tire.
import { type Cue, midi, type Voice } from "../antics/cue.ts";
import { GEM } from "../antics/noises.ts";
import type { MoveEvent } from "../controller.ts";

// A sound by name, or one written as data, as Yap's moves and what it plays
// with make.
export type Effect =
	| Cue
	| "jump"
	| "airJump"
	| "wallJump"
	| "dash"
	| "slam"
	| "slamLand"
	| "crystal"
	| "orb"
	| "gem"
	| "hurt"
	| "boost"
	| "over"
	| "best"
	| "move"
	| "select"
	| "yap";

export type Song = "drip" | "tower" | "warp";

// The sound of a move Yap made in a game, if it has one.
export const moveSound = (event: MoveEvent): Effect | undefined =>
	event.kind === "jump" ||
	event.kind === "airJump" ||
	event.kind === "wallJump" ||
	event.kind === "dash" ||
	event.kind === "slam" ||
	event.kind === "slamLand"
		? event.kind
		: undefined;

// A running engine: a saw and a square an octave down through a low-pass,
// its loudness chugging.
type Motor = {
	saw: OscillatorNode;
	sub: OscillatorNode;
	chug: OscillatorNode;
	gain: GainNode;
};

// Notes as [sixteenth, MIDI note, length in sixteenths], over four bars.
type Tune = readonly (readonly [number, number, number])[];

type Score = {
	bpm: number;
	// A chord a bar, MIDI notes, root first.
	chords: readonly (readonly number[])[];
	// The bass note at a sixteenth of the bar, if one plays.
	bass: (root: number, sixteenth: number) => number | undefined;
	// Sixteenths between the notes of the arpeggio.
	arp: number;
	lead: Tune;
	leadVoice: Voice;
	drums: { kick: readonly number[]; snare: readonly number[]; hat: number };
};

const SONGS: Readonly<Record<Song, Score>> = {
	// A minor, slow and echoing: Am, F, C, G.
	drip: {
		bpm: 96,
		chords: [
			[57, 60, 64],
			[53, 57, 60],
			[48, 52, 55],
			[55, 59, 62],
		],
		bass: (root, sixteenth) =>
			[0, 6, 8, 14].includes(sixteenth) ? root - 24 : undefined,
		arp: 2,
		lead: [
			[0, 76, 6],
			[8, 74, 2],
			[10, 72, 6],
			[16, 72, 6],
			[24, 69, 8],
			[32, 67, 6],
			[40, 72, 2],
			[42, 74, 6],
			[48, 71, 8],
			[56, 74, 4],
			[60, 76, 4],
		],
		leadVoice: "triangle",
		drums: { kick: [0, 8], snare: [], hat: 4 },
	},
	// C major and bouncy: C, G, Am, F.
	tower: {
		bpm: 132,
		chords: [
			[60, 64, 67],
			[55, 59, 62],
			[57, 60, 64],
			[53, 57, 60],
		],
		bass: (root, sixteenth) =>
			sixteenth % 2 === 0 ? root - (sixteenth % 4 === 0 ? 24 : 12) : undefined,
		arp: 1,
		lead: [
			[0, 72, 2],
			[2, 74, 2],
			[4, 76, 4],
			[8, 79, 4],
			[12, 76, 4],
			[16, 74, 4],
			[20, 71, 4],
			[24, 74, 8],
			[32, 72, 2],
			[34, 74, 2],
			[36, 76, 4],
			[40, 81, 4],
			[44, 79, 4],
			[48, 77, 4],
			[52, 76, 4],
			[56, 74, 4],
			[60, 72, 4],
		],
		leadVoice: "pulse",
		drums: { kick: [0, 8, 10], snare: [4, 12], hat: 2 },
	},
	// E minor and driving, four to the floor: Em, C, G, D.
	warp: {
		bpm: 148,
		chords: [
			[52, 55, 59],
			[48, 52, 55],
			[55, 59, 62],
			[50, 54, 57],
		],
		bass: (root, sixteenth) =>
			sixteenth % 2 === 0 ? root - (sixteenth % 4 === 0 ? 24 : 12) : undefined,
		arp: 1,
		lead: [
			[0, 76, 3],
			[3, 79, 3],
			[6, 83, 2],
			[8, 81, 4],
			[12, 79, 2],
			[14, 78, 2],
			[16, 76, 3],
			[19, 72, 3],
			[22, 76, 2],
			[24, 79, 6],
			[30, 76, 2],
			[32, 74, 3],
			[35, 79, 3],
			[38, 83, 2],
			[40, 86, 4],
			[44, 83, 2],
			[46, 81, 2],
			[48, 78, 4],
			[52, 79, 2],
			[54, 81, 2],
			[56, 83, 8],
		],
		leadVoice: "pulse",
		drums: { kick: [0, 4, 8, 12], snare: [4, 12], hat: 2 },
	},
};

// A pulse wave's sine terms for a duty cycle, from its Fourier series.
const pulseTerms = (duty: number) => {
	const n = 48;
	const imag = new Float32Array(n);
	for (let k = 1; k < n; k++) {
		imag[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
	}
	return { real: new Float32Array(n), imag };
};

const DUTY: Readonly<Record<"pulse" | "pulse25" | "pulse12", number>> = {
	pulse: 0.5,
	pulse25: 0.25,
	pulse12: 0.125,
};

type Graph = {
	ctx: AudioContext;
	music: GainNode;
	effects: GainNode;
	noise: AudioBuffer;
	waves: Map<Voice, PeriodicWave>;
};

// Builds the mix: music through a low-pass and an echo, effects dry.
const graph = (): Graph => {
	const ctx = new AudioContext();
	const master = ctx.createGain();
	master.gain.value = 0.7;
	master.connect(ctx.destination);
	const music = ctx.createGain();
	music.gain.value = 0.42;
	const tone = ctx.createBiquadFilter();
	tone.type = "lowpass";
	tone.frequency.value = 3200;
	const echo = ctx.createDelay(1);
	echo.delayTime.value = 0.27;
	const feedback = ctx.createGain();
	feedback.gain.value = 0.28;
	const wet = ctx.createGain();
	wet.gain.value = 0.3;
	music.connect(tone);
	tone.connect(master);
	tone.connect(echo);
	echo.connect(feedback);
	feedback.connect(echo);
	echo.connect(wet);
	wet.connect(master);
	const effects = ctx.createGain();
	effects.gain.value = 0.8;
	effects.connect(master);
	const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
	const data = noise.getChannelData(0);
	for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
	return { ctx, music, effects, noise, waves: new Map() };
};

export class Sound {
	music = true;
	effects = true;
	private mix: Graph | undefined;
	private song: Song | undefined;
	private timer: ReturnType<typeof setInterval> | undefined;
	private nextTime = 0;
	private sixteenth = 0;
	private running: Motor | undefined;

	// Starts the audio; browsers allow it only after a key press or a click.
	wake() {
		this.mix ??= graph();
		if (this.mix.ctx.state === "suspended") void this.mix.ctx.resume();
		if (this.song !== undefined && this.timer === undefined) this.startSong();
	}

	// Plays `song` from its start, or stops the music.
	setMusic(song: Song | undefined) {
		if (song === this.song) return;
		this.song = song;
		this.stopSong();
		if (song !== undefined && this.mix !== undefined) this.startSong();
	}

	play(effect: Effect) {
		if (typeof effect !== "string") {
			this.cue(effect);
			return;
		}
		const mix = this.mix;
		if (mix === undefined || !this.effects) return;
		const now = mix.ctx.currentTime;
		const t = (
			voice: Voice,
			freq: number,
			at: number,
			length: number,
			volume: number,
			to?: number,
		) => this.tone(mix, mix.effects, voice, freq, now + at, length, volume, to);
		switch (effect) {
			case "jump":
				t("pulse25", 420, 0, 0.09, 0.05, 720);
				break;
			case "airJump":
				t("pulse25", 560, 0, 0.08, 0.045, 940);
				break;
			case "wallJump":
				t("pulse25", 500, 0, 0.06, 0.05, 800);
				t("pulse25", 700, 0.05, 0.07, 0.045, 1050);
				break;
			case "dash":
				// A whoosh with a snap at its start.
				this.noise(mix, mix.effects, now, 0.16, 0.06, "bandpass", 3200, 700);
				t("pulse25", 1400, 0, 0.07, 0.035, 500);
				break;
			case "slam":
				t("triangle", 520, 0, 0.12, 0.08, 900);
				break;
			case "slamLand":
				t("sine", 140, 0, 0.22, 0.22, 40);
				this.noise(mix, mix.effects, now, 0.2, 0.12, "lowpass", 700, 120);
				break;
			case "crystal":
				this.noise(mix, mix.effects, now, 0.25, 0.06, "highpass", 3500);
				t("triangle", 1396, 0.01, 0.18, 0.05);
				t("triangle", 2093, 0.05, 0.22, 0.04);
				break;
			case "orb":
				t("triangle", 988, 0, 0.08, 0.06);
				t("triangle", 1319, 0.06, 0.12, 0.06);
				break;
			case "gem":
				this.cue(GEM);
				break;
			case "hurt":
				t("pulse", 420, 0, 0.2, 0.05, 140);
				break;
			case "boost":
				t("pulse25", 300, 0, 0.26, 0.05, 1300);
				this.noise(mix, mix.effects, now, 0.26, 0.03, "bandpass", 600, 4000);
				break;
			case "over":
				t("triangle", 523, 0, 0.16, 0.07);
				t("triangle", 392, 0.15, 0.16, 0.07);
				t("triangle", 262, 0.3, 0.4, 0.07, 180);
				this.noise(mix, mix.effects, now + 0.3, 0.3, 0.05, "lowpass", 900, 200);
				break;
			case "best":
				for (const [k, note] of [72, 76, 79, 84].entries()) {
					t("pulse25", midi(note), k * 0.08, 0.14, 0.045);
				}
				break;
			case "move":
				t("pulse25", 880, 0, 0.03, 0.025);
				break;
			case "select":
				t("pulse25", 660, 0, 0.05, 0.04);
				t("pulse25", 990, 0.05, 0.08, 0.04);
				break;
			case "yap":
				// A small bark: up, then down a little.
				t("pulse25", 620, 0, 0.06, 0.045, 940);
				t("pulse25", 900, 0.055, 0.08, 0.04, 700);
				break;
		}
	}

	// One of Yap's antics' sounds.
	cue(cue: Cue) {
		const mix = this.mix;
		if (mix === undefined || !this.effects) return;
		const now = mix.ctx.currentTime;
		for (const part of cue) {
			const bus = part.music === true ? mix.music : mix.effects;
			if (part.kind === "tone")
				this.tone(
					mix,
					bus,
					part.voice,
					part.freq,
					now + part.at,
					part.length,
					part.volume,
					part.to,
					part.vibrato,
				);
			else
				this.noise(
					mix,
					bus,
					now + part.at,
					part.length,
					part.volume,
					part.filter,
					part.freq,
					part.to,
				);
		}
	}

	// An engine at `level`, 0 to 1, starting it if it is off, or stops it.
	motor(level: number | undefined) {
		const mix = this.mix;
		if (mix === undefined) return;
		const now = mix.ctx.currentTime;
		const running = this.running;
		if (level === undefined || !this.effects) {
			if (running === undefined) return;
			this.running = undefined;
			running.gain.gain.setTargetAtTime(0.0001, now, 0.05);
			for (const osc of [running.saw, running.sub, running.chug])
				osc.stop(now + 0.3);
			return;
		}
		const motor = running ?? this.startMotor(mix);
		const freq = 42 + level * 110;
		motor.saw.frequency.setTargetAtTime(freq, now, 0.06);
		motor.sub.frequency.setTargetAtTime(freq / 2, now, 0.06);
		motor.chug.frequency.setTargetAtTime(freq / 4, now, 0.06);
		motor.gain.gain.setTargetAtTime(0.025 + level * 0.03, now, 0.06);
	}

	dispose() {
		this.motor(undefined);
		this.stopSong();
		void this.mix?.ctx.close();
		this.mix = undefined;
	}

	private startMotor(mix: Graph): Motor {
		const { ctx } = mix;
		const now = ctx.currentTime;
		const saw = ctx.createOscillator();
		saw.type = "sawtooth";
		const sub = ctx.createOscillator();
		sub.type = "square";
		const tone = ctx.createBiquadFilter();
		tone.type = "lowpass";
		tone.frequency.value = 900;
		const gain = ctx.createGain();
		gain.gain.setValueAtTime(0.0001, now);
		// The chug: the loudness swings with a slower square.
		const chug = ctx.createOscillator();
		chug.type = "square";
		const depth = ctx.createGain();
		depth.gain.value = 0.012;
		chug.connect(depth);
		depth.connect(gain.gain);
		saw.connect(tone);
		sub.connect(tone);
		tone.connect(gain);
		gain.connect(mix.effects);
		for (const osc of [saw, sub, chug]) osc.start(now);
		this.running = { saw, sub, chug, gain };
		return this.running;
	}

	private startSong() {
		const mix = this.mix;
		const song = this.song;
		if (mix === undefined || song === undefined) return;
		const score = SONGS[song];
		let step = 0;
		this.sixteenth = 60 / score.bpm / 4;
		this.nextTime = mix.ctx.currentTime + 0.1;
		// Notes are scheduled a little ahead, so a late timer does not stutter.
		this.timer = setInterval(() => {
			while (this.nextTime < mix.ctx.currentTime + 0.12) {
				if (this.music) this.playStep(mix, score, step, this.nextTime);
				step++;
				this.nextTime += this.sixteenth;
			}
		}, 25);
	}

	private stopSong() {
		if (this.timer !== undefined) clearInterval(this.timer);
		this.timer = undefined;
	}

	private playStep(mix: Graph, score: Score, step: number, at: number) {
		const sixteenth = this.sixteenth;
		const bar = Math.floor(step / 16) % score.chords.length;
		const inBar = step % 16;
		const chord = score.chords[bar] ?? [];
		const root = chord[0] ?? 60;
		const bass = score.bass(root, inBar);
		if (bass !== undefined) {
			this.tone(
				mix,
				mix.music,
				"triangle",
				midi(bass),
				at,
				sixteenth * 1.8,
				0.16,
			);
		}
		if (inBar % score.arp === 0) {
			const note = chord[(inBar / score.arp) % chord.length] ?? root;
			this.tone(
				mix,
				mix.music,
				"pulse12",
				midi(note + 12),
				at,
				sixteenth * 0.9,
				0.028,
			);
		}
		// The tune sits out the first time round and every fourth, so it does
		// not wear thin.
		if (Math.floor(step / 64) % 4 !== 0) {
			for (const [start, note, length] of score.lead) {
				if (start === step % 64) {
					this.tone(
						mix,
						mix.music,
						score.leadVoice,
						midi(note),
						at,
						sixteenth * length,
						0.055,
						undefined,
						0.006,
					);
				}
			}
		}
		const { kick, snare, hat } = score.drums;
		if (kick.includes(inBar))
			this.tone(mix, mix.music, "sine", 150, at, 0.16, 0.2, 45);
		if (snare.includes(inBar))
			this.noise(mix, mix.music, at, 0.12, 0.06, "bandpass", 1800);
		if (inBar % hat === hat / 2)
			this.noise(mix, mix.music, at, 0.03, 0.018, "highpass", 7500);
	}

	private wave(mix: Graph, voice: Voice): OscillatorType | PeriodicWave {
		if (voice === "triangle" || voice === "sine") return voice;
		let wave = mix.waves.get(voice);
		if (wave === undefined) {
			const { real, imag } = pulseTerms(DUTY[voice]);
			wave = mix.ctx.createPeriodicWave(real, imag);
			mix.waves.set(voice, wave);
		}
		return wave;
	}

	// A note that starts fast and fades, sliding to `to` if given, with a
	// slight vibrato if asked.
	private tone(
		mix: Graph,
		bus: AudioNode,
		voice: Voice,
		freq: number,
		at: number,
		length: number,
		volume: number,
		to?: number,
		vibrato = 0,
	) {
		const { ctx } = mix;
		const osc = ctx.createOscillator();
		const wave = this.wave(mix, voice);
		if (wave instanceof PeriodicWave) osc.setPeriodicWave(wave);
		else osc.type = wave;
		osc.frequency.setValueAtTime(freq, at);
		if (to !== undefined)
			osc.frequency.exponentialRampToValueAtTime(to, at + length);
		if (vibrato > 0) {
			const lfo = ctx.createOscillator();
			const depth = ctx.createGain();
			lfo.frequency.value = 5.5;
			depth.gain.value = freq * vibrato;
			lfo.connect(depth);
			depth.connect(osc.frequency);
			lfo.start(at + 0.12);
			lfo.stop(at + length + 0.05);
		}
		const gain = ctx.createGain();
		gain.gain.setValueAtTime(0.0001, at);
		gain.gain.exponentialRampToValueAtTime(volume, at + 0.008);
		gain.gain.exponentialRampToValueAtTime(volume * 0.6, at + length * 0.4);
		gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
		osc.connect(gain);
		gain.connect(bus);
		osc.start(at);
		osc.stop(at + length + 0.02);
	}

	// A burst of filtered noise, for dashes, drums and thuds.
	private noise(
		mix: Graph,
		bus: AudioNode,
		at: number,
		length: number,
		volume: number,
		filter: BiquadFilterType,
		freq: number,
		to?: number,
	) {
		const { ctx } = mix;
		const source = ctx.createBufferSource();
		source.buffer = mix.noise;
		// A second of noise, looped for longer bursts.
		source.loop = true;
		const shape = ctx.createBiquadFilter();
		shape.type = filter;
		shape.frequency.setValueAtTime(freq, at);
		if (to !== undefined)
			shape.frequency.exponentialRampToValueAtTime(to, at + length);
		const gain = ctx.createGain();
		gain.gain.setValueAtTime(volume, at);
		gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
		source.connect(shape);
		shape.connect(gain);
		gain.connect(bus);
		source.start(at, Math.random() * 0.5);
		source.stop(at + length + 0.02);
	}
}
