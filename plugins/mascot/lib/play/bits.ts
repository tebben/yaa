// Coloured bits flung about while Yap is played, for show: a bug's pieces
// as it dies, a gem's sparkle, confetti for a combo. Each flies off and
// fades; the heavy ones fall. Units are art pixels and seconds.
import { between, oneOf, type Random } from "../math.ts";

export type Bit = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	age: number;
	life: number;
	colour: string;
	// How fast it falls, 0 for a spark that drifts out and fades.
	gravity: number;
	// Two pixels square, not one.
	big: boolean;
};

export type Burst = {
	count: number;
	colours: readonly string[];
	// How fast the bits fly out, and how long they last.
	speed: readonly [number, number];
	life: readonly [number, number];
	gravity: number;
	// How much faster up than down they go, 0 for all round.
	lift: number;
	// How likely each is big.
	big: number;
};

// Bits flung out from x, y.
export const burst = (
	random: Random,
	x: number,
	y: number,
	{ count, colours, speed, life, gravity, lift, big }: Burst,
): Bit[] =>
	Array.from({ length: count }, () => {
		const angle = random() * Math.PI * 2;
		const fast = between(random, ...speed);
		return {
			x,
			y,
			vx: Math.cos(angle) * fast,
			vy: Math.sin(angle) * fast - lift * fast,
			age: 0,
			life: between(random, ...life),
			colour: oneOf(random, colours),
			gravity,
			big: random() < big,
		};
	});

// The bits a step on, without those that faded.
export const moveBits = (bits: readonly Bit[], dt: number): Bit[] =>
	bits.filter((bit) => {
		bit.age += dt;
		bit.vy += bit.gravity * dt;
		bit.vx *= Math.exp(-2 * dt);
		bit.x += bit.vx * dt;
		bit.y += bit.vy * dt;
		return bit.age < bit.life;
	});
