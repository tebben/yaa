// Warp's tunnel, drawn by a WebGL shader at the field's size, one art pixel
// a fragment, so it stays pixel art: each pixel's ray is cast against the
// tunnel's sides, painted as its zone's kind, hazed with distance in
// dithered steps, and lit by the light at the end. Hyperspace blurs it
// towards that light and splits its colours; shockwaves ripple it. One
// canvas and context serve every run, as a page has few.
import type { Point } from "../math.ts";
import { WARP_ZONES, type WarpZone } from "./art.ts";
import { FIELD_H, FIELD_W } from "./field.ts";
import { EYE, PROFILE, ZONE_KINDS } from "./warp-map.ts";

// A ripple from field (x, y), `radius` pixels out, `strength` 0 to 1.
export type Wave = { x: number; y: number; radius: number; strength: number };

export type TunnelView = {
	// Where the tunnel's far end is seen.
	vanish: Point;
	distance: number;
	time: number;
	// The zone shown, and the one before while it fades into it, 0 to 1.
	zone: number;
	was: number;
	fade: number;
	// Hyperspace, 0 to 1; colours split apart, 0 to 1; how grey and dark
	// the tunnel is after the end, 0 to 1.
	hyper: number;
	split: number;
	dim: number;
	waves: readonly Wave[];
};

const WAVES = 4;
const SIDES = PROFILE.length;

const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec2 vanish;
uniform float eye;
uniform vec4 sides[${SIDES}];
uniform vec4 edges[${SIDES}];
uniform float distance;
uniform float time;
uniform int zoneA;
uniform int zoneB;
uniform float fade;
uniform vec3 paletteA[5];
uniform vec3 paletteB[5];
uniform float hyper;
uniform float split;
uniform float dim;
uniform vec4 waves[${WAVES}];
out vec4 colour;

float hash(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
		mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
		u.y
	);
}

// A line every period along x: a sharp core and a soft glow, thinner as
// the pixel covers more of the tunnel.
float grid(float x, float period, float width) {
	float f = abs(fract(x / period + 0.5) - 0.5) * period;
	float w = fwidth(x);
	return clamp(width / max(f, w * 0.6), 0.0, 1.0) * clamp(period / (w * 6.0), 0.0, 1.0)
		+ 0.18 * exp(-f / (1.0 + w)) * clamp(period / (w * 3.0), 0.0, 1.0);
}

struct Hit {
	float depth;
	float along;
	float around;
	int side;
};

// Where the ray through field point s leaves the tunnel.
Hit trace(vec2 s) {
	vec2 ray = s - vanish;
	Hit h;
	h.depth = 1e6;
	h.side = 0;
	for (int i = 0; i < ${SIDES}; i++) {
		float facing = dot(sides[i].xy, ray);
		if (facing <= 1e-4) continue;
		float d = eye * sides[i].z / facing;
		if (d < h.depth) {
			h.depth = d;
			h.side = i;
		}
	}
	vec2 p = ray * h.depth / eye;
	vec4 e = edges[h.side];
	h.around = sides[h.side].w + dot(p - e.xy, e.zw);
	h.along = h.depth - eye + distance;
	return h;
}

vec3 neon(Hit h, vec3 pal[5]) {
	bool ground = h.side == 0;
	vec3 base = pal[0] * (ground ? 1.3 : 1.0);
	float width = ground ? 0.5 : 0.3;
	float lines = grid(h.along, 48.0, width) + grid(h.around, ground ? 20.0 : 24.0, width);
	vec3 tint = ground ? pal[1] : pal[2] * 0.7;
	float pulse = pow(0.5 + 0.5 * sin(h.along * 0.012 - time * 7.0), 14.0);
	float glow = ground ? exp(-(h.depth - eye) / 900.0) * 0.12 : 0.0;
	return base + pal[1] * glow + tint * lines * ((ground ? 0.55 : 0.3) + 1.2 * pulse);
}

vec3 magma(Hit h, vec3 pal[5]) {
	vec2 p = vec2(h.around * 0.07, h.along * 0.025);
	float rock = noise(p) * 0.6 + noise(p * 2.3) * 0.4;
	float vein = noise(p * 0.8 + vec2(0.0, time * 0.15));
	float crack = exp(-abs(vein - 0.5) * 40.0);
	float flicker = 0.75 + 0.25 * sin(time * 9.0 + h.along * 0.05);
	// The floor is dark and its cracks faint, so only real lava glows there.
	float ground = h.side == 0 ? 0.25 : 1.0;
	return pal[0] * (0.5 + rock) + pal[1] * crack * 1.6 * flicker * ground;
}

vec3 crystal(Hit h, vec3 pal[5]) {
	vec2 p = vec2(h.around * 0.06, h.along * 0.018);
	vec2 cell = floor(p);
	float best = 9.0;
	float second = 9.0;
	vec2 id = cell;
	for (int y = -1; y <= 1; y++) {
		for (int x = -1; x <= 1; x++) {
			vec2 c = cell + vec2(x, y);
			vec2 at = c + vec2(hash(c), hash(c + 7.1));
			float d = length(p - at);
			if (d < best) {
				second = best;
				best = d;
				id = c;
			} else if (d < second) {
				second = d;
			}
		}
	}
	float facet = hash(id + 3.3);
	float edge = exp(-(second - best) * 18.0);
	float glint = step(0.985, hash(id + floor(time * 4.0)));
	vec3 c = pal[0] * (0.7 + facet * 0.9) + pal[1] * edge * (0.5 + glint);
	if (h.side >= 3) {
		float aurora = sin(h.around * 0.08 + time * 1.3 + sin(h.along * 0.004) * 3.0);
		c += pal[2] * pow(0.5 + 0.5 * aurora, 6.0) * 0.8;
	}
	return c;
}

vec3 emptiness(Hit h, vec3 pal[5]) {
	// Stars a point each, however near: no bigger than a pixel or so.
	vec2 q = vec2(h.around, h.along * 0.5) / 8.0;
	vec2 cell = floor(q);
	float off = length(fract(q) - 0.5) * 8.0;
	float point = clamp(1.0 - off / (0.5 + fwidth(h.around)), 0.0, 1.0);
	float star = step(0.93, hash(cell)) * point * (0.6 + 0.4 * sin(time * 5.0 + hash(cell + 1.0) * 30.0));
	float seam = 0.0;
	for (int i = 0; i < ${SIDES}; i++) {
		float f = abs(h.around - sides[i].w);
		seam += exp(-f / (0.8 + fwidth(h.around)));
	}
	float band = grid(h.along, 420.0, 0.9);
	return pal[0] + vec3(star) * 1.4 + pal[1] * seam * 0.35 + pal[2] * band * 0.7;
}

vec3 paint(int zone, Hit h, vec3 pal[5]) {
	if (zone == 1) return magma(h, pal);
	if (zone == 2) return crystal(h, pal);
	if (zone == 3) return emptiness(h, pal);
	return neon(h, pal);
}

const float bayer[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);

float dither(vec2 s) {
	ivec2 i = ivec2(mod(floor(s), 4.0));
	return bayer[i.y * 4 + i.x] / 16.0;
}

// The tunnel as zone's kind with its palette, hazed and lit.
vec3 shade(vec2 s, int zone, vec3 pal[5]) {
	Hit h = trace(s);
	vec3 c = paint(zone, h, pal);
	float far = 1.0 - exp(-max(h.depth - eye, 0.0) / 520.0);
	far = clamp(floor(far * 7.0 + dither(s)) / 7.0, 0.0, 1.0);
	c = mix(c, pal[3], far);
	float q = length(s - vanish);
	float core = exp(-q / (4.0 + 10.0 * hyper)) * 1.6 + exp(-q / 26.0) * 0.22;
	float angle = atan(s.y - vanish.y, s.x - vanish.x);
	float rays = pow(noise(vec2(angle * 5.0, time * 0.6)), 5.0) * exp(-q / 60.0) * 0.9;
	if (zone == 3) {
		float disc = exp(-pow((q - 7.0) / 1.6, 2.0));
		core = core * smoothstep(3.0, 6.0, q) + disc * 1.5;
	}
	return c + pal[4] * (core + rays);
}

vec3 scene(vec2 s) {
	vec3 a = shade(s, zoneA, paletteA);
	if (fade >= 1.0) return a;
	return mix(shade(s, zoneB, paletteB), a, fade);
}

// Hyperspace streaks the tunnel towards its end.
vec3 blurred(vec2 s) {
	if (hyper <= 0.001) return scene(s);
	vec3 sum = vec3(0.0);
	for (int k = 0; k < 5; k++) {
		vec2 at = vanish + (s - vanish) * (1.0 - float(k) * 0.045 * hyper);
		sum += scene(at);
	}
	return sum / 5.0;
}

vec3 rainbow(float t) {
	return 0.5 + 0.5 * cos(6.2831 * (t + vec3(0.0, 0.33, 0.67)));
}

void main() {
	vec2 s = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
	for (int i = 0; i < ${WAVES}; i++) {
		vec4 w = waves[i];
		if (w.w <= 0.0) continue;
		vec2 d = s - w.xy;
		float r = length(d);
		float band = exp(-pow((r - w.z) / 5.0, 2.0)) * w.w;
		s -= d / max(r, 0.001) * band * 4.0;
	}
	if (dim < 0.5) s += vec2(sin(s.y * 0.35 + time * 7.0), 0.0) * 0.35 * float(zoneA == 1);
	vec3 c;
	if (split > 0.001) {
		vec2 apart = normalize(s - vanish + 0.001) * split * 2.5;
		c = vec3(blurred(s + apart).r, blurred(s).g, blurred(s - apart).b);
	} else {
		c = blurred(s);
	}
	// Hyperspace tints the tunnel in rainbow bands rushing outward.
	vec3 bands = rainbow(time * 0.9 - length(s - vanish) * 0.012);
	c = mix(c, c * (0.55 + bands * 0.9) + bands * 0.12, hyper);
	vec2 uv = s / size - 0.5;
	c *= 1.0 - 0.5 * dot(uv * vec2(1.2, 1.5), uv * vec2(1.2, 1.5));
	// Darker either side of the shaft, where the numbers are.
	c *= 1.0 - 0.45 * smoothstep(56.0, 66.0, abs(s.x - size.x * 0.5));
	float grey = dot(c, vec3(0.3, 0.55, 0.15));
	c = mix(c, vec3(grey) * 0.45, dim);
	c = floor(c * 31.0 + dither(s)) / 31.0;
	colour = vec4(c, 1.0);
}
`;

const compile = (gl: WebGL2RenderingContext, type: number, source: string) => {
	const shader = gl.createShader(type);
	if (shader === null) throw new Error("No shader for Warp's tunnel");
	gl.shaderSource(shader, source);
	gl.compileShader(shader);
	if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
		throw new Error(`Warp's tunnel: ${gl.getShaderInfoLog(shader) ?? ""}`);
	return shader;
};

const channels = (zone: WarpZone) =>
	new Float32Array(zone.tunnel.flatMap((rgb) => rgb.map((c) => c / 255)));

const zoneOf = (zone: number): WarpZone => {
	const found = WARP_ZONES[zone % ZONE_KINDS];
	if (found === undefined) throw new Error(`No zone ${zone}`);
	return found;
};

export type Tunnel = {
	readonly canvas: HTMLCanvasElement;
	draw(view: TunnelView): void;
};

const NAMES = [
	"size",
	"vanish",
	"eye",
	"sides",
	"edges",
	"distance",
	"time",
	"zoneA",
	"zoneB",
	"fade",
	"paletteA",
	"paletteB",
	"hyper",
	"split",
	"dim",
	"waves",
] as const;

const create = (
	canvas: HTMLCanvasElement,
	gl: WebGL2RenderingContext,
): Tunnel & { lost(): boolean } => {
	const program = gl.createProgram();
	gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
	gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS))
		throw new Error(`Warp's tunnel: ${gl.getProgramInfoLog(program) ?? ""}`);
	const at = new Map(
		NAMES.map((name) => [name, gl.getUniformLocation(program, name)] as const),
	);
	const uniform = (name: (typeof NAMES)[number]) => at.get(name) ?? null;
	const buffer = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array([-1, -1, 3, -1, -1, 3]),
		gl.STATIC_DRAW,
	);
	const shape = gl.createVertexArray();
	gl.bindVertexArray(shape);
	const corner = gl.getAttribLocation(program, "corner");
	gl.enableVertexAttribArray(corner);
	gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
	gl.viewport(0, 0, FIELD_W, FIELD_H);
	const sides = new Float32Array(SIDES * 4);
	const edges = new Float32Array(SIDES * 4);
	const waves = new Float32Array(WAVES * 4);

	// Each side of the cross-section as seen from the vanishing point: its
	// outward normal, how far out it lies, and where it starts round the
	// tunnel; and its first corner and direction, to measure along it.
	const measureSides = (vanish: Point) => {
		let around = 0;
		for (let i = 0; i < SIDES; i++) {
			const a = PROFILE[i] ?? [0, 0];
			const b = PROFILE[(i + 1) % SIDES] ?? [0, 0];
			const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
			const dx = (b[0] - a[0]) / length;
			const dy = (b[1] - a[1]) / length;
			let nx = dy;
			let ny = -dx;
			let reach = nx * (a[0] - vanish[0]) + ny * (a[1] - vanish[1]);
			if (reach < 0) {
				nx = -nx;
				ny = -ny;
				reach = -reach;
			}
			sides.set([nx, ny, reach, around], i * 4);
			edges.set([a[0] - vanish[0], a[1] - vanish[1], dx, dy], i * 4);
			around += length;
		}
	};

	return {
		canvas,
		lost: () => gl.isContextLost(),
		draw(view) {
			gl.useProgram(program);
			gl.bindVertexArray(shape);
			measureSides(view.vanish);
			waves.fill(0);
			for (const [i, wave] of view.waves.slice(0, WAVES).entries())
				waves.set([wave.x, wave.y, wave.radius, wave.strength], i * 4);
			gl.uniform2f(uniform("size"), FIELD_W, FIELD_H);
			gl.uniform2f(uniform("vanish"), view.vanish[0], view.vanish[1]);
			gl.uniform1f(uniform("eye"), EYE);
			gl.uniform4fv(uniform("sides"), sides);
			gl.uniform4fv(uniform("edges"), edges);
			gl.uniform1f(uniform("distance"), view.distance);
			gl.uniform1f(uniform("time"), view.time);
			gl.uniform1i(uniform("zoneA"), view.zone % ZONE_KINDS);
			gl.uniform1i(uniform("zoneB"), view.was % ZONE_KINDS);
			gl.uniform1f(uniform("fade"), view.fade);
			gl.uniform3fv(uniform("paletteA"), channels(zoneOf(view.zone)));
			gl.uniform3fv(uniform("paletteB"), channels(zoneOf(view.was)));
			gl.uniform1f(uniform("hyper"), view.hyper);
			gl.uniform1f(uniform("split"), view.split);
			gl.uniform1f(uniform("dim"), view.dim);
			gl.uniform4fv(uniform("waves"), waves);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		},
	};
};

let shared: (Tunnel & { lost(): boolean }) | undefined;
let unsupported = false;

// The tunnel's canvas and shader, made on first use and again if the page
// lost its context; none where the page has no WebGL 2, such as with the
// GPU turned off.
export const tunnel = (): Tunnel | undefined => {
	if (unsupported) return undefined;
	if (shared !== undefined && !shared.lost()) return shared;
	const canvas = document.createElement("canvas");
	canvas.width = FIELD_W;
	canvas.height = FIELD_H;
	const gl = canvas.getContext("webgl2", {
		alpha: false,
		antialias: false,
		depth: false,
		preserveDrawingBuffer: true,
	});
	if (gl === null) {
		unsupported = true;
		return undefined;
	}
	shared = create(canvas, gl);
	return shared;
};
