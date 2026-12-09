import type { PanelContext } from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";
import {
	clampView,
	fitView,
	isFit,
	PAN_STEP,
	type Point,
	panBy,
	percent,
	pixelated,
	type Size,
	STEP,
	toggleFit,
	type View,
	wheelFactor,
	zoomAround,
	zoomTo,
} from "./image-zoom.ts";

type ImageZoomOptions = {
	panel: PanelContext;
	// The file whose image is on screen; undefined while none is.
	shown(): string | undefined;
};

const EMPTY: Size = { width: 0, height: 0 };

// Zoom and pan of the image on screen, by mouse, wheel and the commands the
// keys run. Each image opens fitted. Call while the component sets up.
export const createImageZoom = ({ panel, shown }: ImageZoomOptions) => {
	let image = $state<Size>(EMPTY);
	let stage = $state<Size>(EMPTY);
	// What the zoom is of, to start over on another image.
	let of = $state<string>();
	// Undefined while the image is fitted, which follows the panel's size.
	let chosen = $state<View | undefined>();

	const ready = $derived(
		shown() !== undefined &&
			shown() === of &&
			image.width > 0 &&
			image.height > 0 &&
			stage.width > 0 &&
			stage.height > 0,
	);
	const view = $derived(
		chosen === undefined
			? fitView(image, stage)
			: clampView(chosen, image, stage),
	);
	const set = (next: View) => {
		chosen = isFit(next, image, stage) ? undefined : next;
	};
	const zoom = (factor: number, around: Point) => {
		if (ready) set(zoomAround(view, factor, around, image, stage));
	};
	const pan = (by: Point) => {
		if (ready) set(panBy(view, by, image, stage));
	};
	const actual = (around: Point) => {
		if (ready) set(zoomTo(view, 1, around, image, stage));
	};
	const fit = () => {
		chosen = undefined;
	};
	const CENTRE: Point = { x: 0, y: 0 };

	$effect(() => {
		if (!ready) return;
		const commands = {
			"editor.image.zoomIn": () => zoom(STEP, CENTRE),
			"editor.image.zoomOut": () => zoom(1 / STEP, CENTRE),
			"editor.image.fit": fit,
			"editor.image.actualSize": () => actual(CENTRE),
		};
		const pans = {
			"editor.image.panLeft": () => pan({ x: PAN_STEP, y: 0 }),
			"editor.image.panRight": () => pan({ x: -PAN_STEP, y: 0 }),
			"editor.image.panUp": () => pan({ x: 0, y: PAN_STEP }),
			"editor.image.panDown": () => pan({ x: 0, y: -PAN_STEP }),
		};
		const registered = Object.entries({ ...commands, ...pans }).map(
			([id, handler]) => panel.commands.register(id, handler),
		);
		return () => {
			for (const command of registered) command.dispose();
		};
	});

	// The pointer's place from the stage's centre.
	const fromCentre = (node: HTMLElement, event: MouseEvent): Point => {
		const rect = node.getBoundingClientRect();
		return {
			x: event.clientX - rect.left - rect.width / 2,
			y: event.clientY - rect.top - rect.height / 2,
		};
	};

	return {
		get view() {
			return view;
		},
		get percent() {
			return percent(view);
		},
		get pixelated() {
			return pixelated(view);
		},
		get fitted() {
			return chosen === undefined;
		},
		get ready() {
			return ready;
		},
		get image() {
			return image;
		},
		get panning() {
			return ready;
		},
		// The image has loaded at this size; another file starts fitted.
		loaded(file: string, img: HTMLImageElement) {
			// Let the browser resolve an SVG's intrinsic aspect ratio when its
			// natural dimensions are unavailable.
			const width = img.style.width;
			const height = img.style.height;
			img.style.width = "auto";
			img.style.height = "auto";
			const size = {
				width: img.naturalWidth || img.offsetWidth,
				height: img.naturalHeight || img.offsetHeight,
			};
			img.style.width = width;
			img.style.height = height;
			if (file !== of) chosen = undefined;
			of = file;
			image = size;
		},
		fit,
		actual: () => actual(CENTRE),
		attach: ((node: HTMLElement) => {
			const measure = () => {
				stage = { width: node.clientWidth, height: node.clientHeight };
			};
			measure();
			const observer = new ResizeObserver(measure);
			observer.observe(node);

			const wheel = (event: WheelEvent) => {
				if (!ready) return;
				event.preventDefault();
				zoom(wheelFactor(event.deltaY), fromCentre(node, event));
			};
			let drag: { id: number; at: Point } | undefined;
			const down = (event: PointerEvent) => {
				if (event.button !== 0 || !ready || drag !== undefined) return;
				event.preventDefault();
				node.focus({ preventScroll: true });
				drag = {
					id: event.pointerId,
					at: { x: event.clientX, y: event.clientY },
				};
				node.setPointerCapture(event.pointerId);
			};
			const move = (event: PointerEvent) => {
				if (drag?.id !== event.pointerId) return;
				pan({ x: event.clientX - drag.at.x, y: event.clientY - drag.at.y });
				drag.at = { x: event.clientX, y: event.clientY };
			};
			const up = (event: PointerEvent) => {
				if (drag?.id === event.pointerId) drag = undefined;
			};
			const double = (event: MouseEvent) => {
				if (!ready) return;
				set(toggleFit(view, fromCentre(node, event), image, stage));
			};
			node.addEventListener("wheel", wheel, { passive: false });
			node.addEventListener("pointerdown", down);
			node.addEventListener("pointermove", move);
			node.addEventListener("pointerup", up);
			node.addEventListener("pointercancel", up);
			node.addEventListener("lostpointercapture", up);
			node.addEventListener("dblclick", double);
			return () => {
				observer.disconnect();
				node.removeEventListener("wheel", wheel);
				node.removeEventListener("pointerdown", down);
				node.removeEventListener("pointermove", move);
				node.removeEventListener("pointerup", up);
				node.removeEventListener("pointercancel", up);
				node.removeEventListener("lostpointercapture", up);
				node.removeEventListener("dblclick", double);
			};
		}) satisfies Attachment<HTMLElement>,
	};
};

export type ImageZoom = ReturnType<typeof createImageZoom>;
