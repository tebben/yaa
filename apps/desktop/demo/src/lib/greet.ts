const DEFAULT_NAME = "stranger";

export const greet = (name: string): string => {
	const who = name.trim() || DEFAULT_NAME;
	return `Hello, ${who}!`;
};

export const farewell = (name: string): string => `Bye, ${name}.`;
