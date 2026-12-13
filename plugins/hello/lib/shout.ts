// The hello plugin's workflow step: the text in capitals, said `times`
// times (1 to 5), as `hello.shout` hands it to later steps.
export const shout = (text: string, times: number): { text: string } => {
	const count = Math.min(5, Math.max(1, Math.round(times)));
	return {
		text: Array.from({ length: count }, () => text.trim().toUpperCase()).join(
			" ",
		),
	};
};
