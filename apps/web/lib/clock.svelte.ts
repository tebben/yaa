import { createSubscriber } from "svelte/reactivity";

// Ages are in whole minutes, so half a minute keeps them at most that late.
const TICK_MS = 30_000;

// The time for ages such as "4m": reading `now` in an effect reads it again
// every half minute, and the timer stops when nothing on screen reads it.
export const createClock = () => {
	const subscribe = createSubscriber((update) => {
		const timer = setInterval(update, TICK_MS);
		return () => clearInterval(timer);
	});
	return {
		get now() {
			subscribe();
			return Date.now();
		},
	};
};
