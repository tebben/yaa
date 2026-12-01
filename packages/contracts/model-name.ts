// A model as a person says it, from the id an agent reports:
// `claude-haiku-4-5-20251001` is Haiku 4.5. An id that is not of that shape
// stays as it is.
export const modelName = (id: string): string => {
	const match = /^claude-([a-z]+)-(\d+(?:-\d+)?)(?:-\d{8})?$/.exec(id);
	if (match === null) return id;
	const [, family = "", version = ""] = match;
	return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${version.replace("-", ".")}`;
};
