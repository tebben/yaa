import type { Attachment } from "svelte/attachments";
import { clampSize, resizeKey } from "./resize.ts";
import type { NumberRange } from "./step-number.ts";

export type ResizeOptions = NumberRange & {
	value: number;
	defaultValue: number;
	onchange(value: number): void;
	oncommit?(): void;
};

export const createResizeHandle = (options: () => ResizeOptions) => {
	let dragging = $state(false);
	let drag:
		| { pointer: number; x: number; value: number; element: HTMLElement }
		| undefined;
	const change = (value: number) => {
		const current = options();
		const next = clampSize(value, current);
		if (next !== current.value) current.onchange(next);
	};
	const finish = () => {
		if (drag === undefined) return;
		const { element, pointer } = drag;
		drag = undefined;
		dragging = false;
		if (element.hasPointerCapture(pointer))
			element.releasePointerCapture(pointer);
		options().oncommit?.();
	};
	return {
		attach: (() => finish) satisfies Attachment<HTMLElement>,
		get dragging() {
			return dragging;
		},
		start(event: PointerEvent & { currentTarget: EventTarget & HTMLElement }) {
			if (event.button !== 0 || drag !== undefined) return;
			event.preventDefault();
			event.currentTarget.focus();
			event.currentTarget.setPointerCapture(event.pointerId);
			drag = {
				pointer: event.pointerId,
				x: event.clientX,
				value: options().value,
				element: event.currentTarget,
			};
			dragging = true;
		},
		move(event: PointerEvent) {
			if (drag === undefined || event.pointerId !== drag.pointer) return;
			change(drag.value + event.clientX - drag.x);
		},
		end(event: PointerEvent) {
			if (event.pointerId === drag?.pointer) finish();
		},
		finish,
		reset() {
			change(options().defaultValue);
			options().oncommit?.();
		},
		key(event: KeyboardEvent) {
			if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
				return;
			const current = options();
			const next = resizeKey(
				event.key,
				current.value,
				current.defaultValue,
				current,
			);
			if (next === undefined) return;
			event.preventDefault();
			event.stopPropagation();
			change(next);
			current.oncommit?.();
		},
	};
};
