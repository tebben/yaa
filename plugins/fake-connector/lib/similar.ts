// How the scripted trackers search: an issue matches when its title or
// description holds a word of three letters or more from the query, as a
// tracker's full-text search would find it for a title.
export const matchesWords = (query: string, ...texts: string[]): boolean => {
	const words = query
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter((word) => word.length >= 3);
	const haystack = texts.join(" ").toLowerCase();
	return words.some((word) => haystack.includes(word));
};
