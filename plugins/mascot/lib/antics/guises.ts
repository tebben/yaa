// What Yap turns into for an antic: a motorbike and a Dutch street organ.
// They are forms like the drop, so Yap flows into them and back, but no one
// plays them. Their wheel is shared with the tow truck. Form space: art
// pixels, feet at y 0, facing +x.
import type { Draw, Form } from "../forms.ts";
import type { Point } from "../math.ts";
import { box, capsule, ellipse, outline } from "../shapes.ts";

export const WHEEL = 3.6;

// A wheel: a tyre, a rim and two spokes turned by `roll`.
export const wheel = (draw: Draw, hub: Point, roll: number) => {
	draw.poly("void", ellipse(hub, WHEEL, WHEEL), hub);
	draw.poly("metal", ellipse(hub, 2.3, 2.3), hub);
	draw.rotated(hub, roll, () => {
		draw.poly(
			"void",
			capsule([hub[0] - 2, hub[1]], [hub[0] + 2, hub[1]], 0.5),
			hub,
		);
		draw.poly(
			"void",
			capsule([hub[0], hub[1] - 2], [hub[0], hub[1] + 2], 0.5),
			hub,
		);
	});
	draw.poly("bronze", ellipse(hub, 0.8, 0.8), hub);
};

// The goo is the tank and the seat; the eyes look out of the tank and the
// headlight glows in Yap's mood.
export const MOTORBIKE: Form = {
	label: "Motorbike",
	outline: outline(
		[
			[-3, -4.5],
			[3, -4.5],
			[6, -6.5],
			[8, -9],
			[8.2, -11],
			[6.5, -12.6],
			[3, -13.4],
			[0, -12.8],
			[-2, -11.2],
			[-5, -11],
			[-9, -11],
			[-11.6, -10.4],
			[-12.2, -8.6],
			[-10.5, -7.2],
			[-7, -6.4],
		],
		1,
	),
	face: {
		hollow: [4, -10.4, 0, 0],
		rim: false,
		eyes: [
			[2, -10.4],
			[6, -10.4],
		],
	},
	shine: [
		[-0.6, -12],
		[1.8, -12.8],
	],
	feet: [],
	hand: [6, -14],
	mouth: [7, -9],
	extra(draw, pose) {
		draw.poly("wood", box(-10, -11.8, -3, -10.6), [-6, -11]);
		draw.poly("metal", capsule([-2, -6.2], [-12, -7.4], 0.8), [-6, -7]);
		draw.poly("void", ellipse([-12.4, -7.4], 0.6, 0.6), [-12, -7]);
		wheel(draw, [-7.5, -WHEEL], pose.roll);
		wheel(draw, [7.8, -WHEEL], pose.roll);
		draw.poly("metal", capsule([8.2, -10], [7.8, -WHEEL], 0.6), [8, -7]);
		draw.poly("metal", capsule([6.4, -12.4], [4.8, -15.2], 0.55), [6, -13]);
		draw.poly("void", capsule([4.8, -15.2], [3.4, -15.4], 0.7), [6, -13]);
		draw.poly("tip", ellipse([8.8, -10.6], 1.2, 1.1), [8, -10]);
	},
};

const PIPES = 9;

// A street organ on two wheels: a painted cabinet with an arched top, a row
// of pipes, a trim lit in Yap's mood and a crank turned by `roll`. Bigger
// than Yap, for a proper show.
export const STREET_ORGAN: Form = {
	label: "Street organ",
	outline: outline(
		[
			[-13, -3],
			[13, -3],
			[13, -21],
			[11.5, -23.5],
			[9, -27],
			[5, -30],
			[0, -31.5],
			[-5, -30],
			[-9, -27],
			[-11.5, -23.5],
			[-13, -21],
		],
		1,
	),
	face: {
		hollow: [0, -25.6, 4.6, 2.2],
		rim: true,
		eyes: [
			[-2, -25.8],
			[2, -25.8],
		],
	},
	feet: [],
	hand: [14, -14],
	mouth: [0, -24],
	extra(draw, pose) {
		draw.poly("wood", box(-13.6, -6, 13.6, -3), [0, -4]);
		for (let k = 0; k < PIPES; k++) {
			const x = -9.6 + k * 2.4;
			const top = -12 - 7 * Math.sin((Math.PI * (k + 0.5)) / PIPES);
			draw.poly("bronze", capsule([x, -7.2], [x, top], 0.85), [x, -12]);
			draw.poly("void", box(x - 0.5, -9.8, x + 0.5, -9), [x, -12]);
		}
		draw.poly("band", box(-13, -21.8, 13, -20.6), [0, -21]);
		draw.poly("bronzeHi", ellipse([0, -31.6], 1.3, 1.3), [0, -31]);
		for (const x of [-9, 9]) {
			draw.poly("wood", ellipse([x, -3], 3, 3), [x, -3]);
			draw.poly("bronze", ellipse([x, -3], 0.9, 0.9), [x, -3]);
		}
		const pivot: Point = [13.4, -13];
		draw.rotated(pivot, pose.roll, () => {
			draw.poly("metal", capsule(pivot, [16.4, -13], 0.55), pivot);
			draw.poly("wood", capsule([16.4, -13], [16.4, -15.6], 0.75), pivot);
		});
	},
};
