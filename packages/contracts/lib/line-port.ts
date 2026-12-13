import type { Port } from "./port.ts";

// The part of a Node stream socket the adapter uses, written out so
// contracts needs no Node types: core, main and yaa-kb pass their real
// sockets.
export type SocketLike = {
	write(data: string): unknown;
	on(event: "data", listener: (chunk: { toString(): string }) => void): unknown;
	on(event: "close", listener: () => void): unknown;
	on(event: "error", listener: (error: Error) => void): unknown;
	end(): unknown;
	destroy(): unknown;
};

// A port over a byte stream, one JSON message a line: the socket core
// serves the app, its windows and yaa-kb on
// (docs/decisions/0018-core-transport-messageport.md). Every message the protocols carry
// is plain JSON; bytes travel as base64.
export const fromSocket = (socket: SocketLike, received = ""): Port => {
	const listeners = new Set<(message: unknown) => void>();
	const closers = new Set<() => void>();
	let buffered = received;
	let closed = false;
	// Lines wait until someone listens.
	const deliver = () => {
		if (listeners.size === 0) return;
		let end = buffered.indexOf("\n");
		while (end !== -1) {
			const line = buffered.slice(0, end);
			buffered = buffered.slice(end + 1);
			if (line.length > 0) {
				const message: unknown = JSON.parse(line);
				for (const listener of listeners) listener(message);
			}
			end = buffered.indexOf("\n");
		}
	};
	const close = () => {
		if (closed) return;
		closed = true;
		for (const closer of closers) closer();
	};
	socket.on("data", (chunk) => {
		buffered += chunk.toString();
		deliver();
	});
	socket.on("close", close);
	socket.on("error", () => socket.destroy());
	return {
		postMessage(message) {
			if (!closed) socket.write(`${JSON.stringify(message)}\n`);
		},
		onMessage(listener) {
			listeners.add(listener);
			if (buffered.length > 0) queueMicrotask(deliver);
		},
		onClose(listener) {
			closers.add(listener);
		},
		close() {
			socket.end();
			close();
		},
	};
};

// The part of a Node child process, or of a forked child's own `process`,
// the adapter uses: its IPC channel.
export type IpcLike = {
	send?(message: unknown): unknown;
	on(event: "message", listener: (message: unknown) => void): unknown;
	on(event: "disconnect", listener: () => void): unknown;
	disconnect?(): void;
};

// A port over a forked process's IPC channel: core and the plugin host or
// knowledge base it forks.
export const fromIpc = (channel: IpcLike): Port => {
	if (channel.send === undefined) {
		throw new Error("The process has no IPC channel");
	}
	return {
		postMessage: (message) => channel.send?.(message),
		onMessage: (listener) => channel.on("message", listener),
		onClose: (listener) => channel.on("disconnect", listener),
		close: () => channel.disconnect?.(),
	};
};
