// Bits of goo and dust that fly off Yap, splat where they land and drip
// down the window's sides.
import { between, type Random } from "./math.ts";
import { surfaceBelow, type World } from "./world.ts";

export type Particle =
	| {
			kind: "dust";
			x: number;
			y: number;
			vx: number;
			vy: number;
			age: number;
			life: number;
	  }
	| {
			kind: "drop";
			x: number;
			y: number;
			vx: number;
			vy: number;
			age: number;
			life: number;
	  }
	// A drop that landed: a smear `width` pixels either side.
	| {
			kind: "splat";
			x: number;
			y: number;
			width: number;
			age: number;
			life: number;
	  }
	// Goo on the window's side, `length` long, that drips for a while.
	| {
			kind: "wall";
			x: number;
			y: number;
			length: number;
			drip: number;
			age: number;
			life: number;
	  };

export const dust = (
	random: Random,
	x: number,
	y: number,
	count: number,
): Particle[] =>
	Array.from({ length: count }, () => ({
		kind: "dust",
		x: x + between(random, -4, 4),
		y: y - 1,
		vx: between(random, -30, 30),
		vy: between(random, -30, -8),
		age: 0,
		life: between(random, 0.25, 0.5),
	}));

export const drops = (
	random: Random,
	x: number,
	y: number,
	count: number,
	speed: { x: readonly [number, number]; y: readonly [number, number] },
): Particle[] =>
	Array.from({ length: count }, () => ({
		kind: "drop",
		x,
		y,
		vx: between(random, ...speed.x),
		vy: between(random, ...speed.y),
		age: 0,
		life: 1.6,
	}));

// Moves them on by `dt` and drops the ones that are gone.
export const advance = (
	particles: readonly Particle[],
	world: World,
	random: Random,
	dt: number,
): Particle[] =>
	particles.flatMap((particle): Particle[] => {
		const aged = particle.age + dt;
		if (aged >= particle.life) return [];
		switch (particle.kind) {
			case "splat":
				return [{ ...particle, age: aged }];
			case "wall":
				return [
					{
						...particle,
						age: aged,
						drip: aged < 1.6 ? particle.drip + dt * 2.2 : particle.drip,
					},
				];
			case "dust": {
				const vy = particle.vy + 260 * dt;
				return [
					{
						...particle,
						age: aged,
						vy,
						x: particle.x + particle.vx * dt,
						y: particle.y + vy * dt,
					},
				];
			}
		}
		// A drop flies until it hits the window's side or lands.
		const vy = particle.vy + 260 * dt;
		const x = particle.x + particle.vx * dt;
		const y = particle.y + vy * dt;
		if (x < 0 || x >= world.width) {
			return [
				{
					kind: "wall",
					x: x < 0 ? 0 : world.width - 1,
					y,
					length: 1,
					drip: between(random, 0, 2),
					age: 0,
					life: 2.4,
				},
			];
		}
		const surface = surfaceBelow(world, x, particle.y);
		if (y >= surface) {
			return [
				{
					kind: "splat",
					x,
					y: surface - 1,
					width: random() < 0.3 ? 2 : 1,
					age: 0,
					life: 2.6,
				},
			];
		}
		return [{ ...particle, age: aged, vy, x, y }];
	});
