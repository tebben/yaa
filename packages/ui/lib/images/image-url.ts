import DOMPurify from "dompurify";

// An SVG's source as a URL, with whatever could run taken out.
export const svgUrl = (svg: string): string => {
	const clean = DOMPurify.sanitize(svg, {
		USE_PROFILES: { svg: true, svgFilters: true },
		FORBID_TAGS: ["foreignObject", "script"],
	});
	return `data:image/svg+xml,${encodeURIComponent(clean)}`;
};

// An image's bytes, base64 encoded, as a URL.
export const imageUrl = ({
	data,
	mime,
}: {
	data: string;
	mime: string;
}): string => {
	if (mime !== "image/svg+xml") return `data:${mime};base64,${data}`;
	const bytes = Uint8Array.from(atob(data), (character) =>
		character.charCodeAt(0),
	);
	return svgUrl(new TextDecoder().decode(bytes));
};
