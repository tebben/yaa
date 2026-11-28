// What to say about something thrown: an Error's message, or the value as
// text.
export const errorMessage = (reason: unknown): string =>
	reason instanceof Error ? reason.message : String(reason);
