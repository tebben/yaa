// The Catppuccin set draws its icons in Macchiato's colours. Each becomes
// the file icon token of that colour, so a theme can repaint the icons.
const tokens: Readonly<Record<string, string>> = {
	"#cad3f5": "text",
	"#c6a0f6": "mauve",
	"#f5a97f": "peach",
	"#ed8796": "red",
	"#8aadf4": "blue",
	"#f5bde6": "pink",
	"#b7bdf8": "lavender",
	"#a6da95": "green",
	"#8bd5ca": "teal",
	"#eed49f": "yellow",
	"#7dc4e4": "sapphire",
	"#8087a2": "overlay",
	"#ee99a0": "maroon",
	"#91d7e3": "sky",
	"#f4dbd6": "rosewater",
	"#f0c6c6": "flamingo",
};

export const themedIcon = (body: string): string =>
	body.replace(/#[0-9a-f]{6}/gi, (colour) => {
		const token = tokens[colour.toLowerCase()];
		return token === undefined ? colour : `var(--color-file-icon-${token})`;
	});
