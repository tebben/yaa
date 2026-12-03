const RECOGNIZED_DESKTOPS = new Set([
	"cinnamon",
	"deepin",
	"gnome",
	"kde",
	"lxqt",
	"mate",
	"pantheon",
	"ukui",
	"unity",
	"x-cinnamon",
	"xfce",
]);

const isRecognizedDesktop = (value: string | undefined): boolean => {
	if (value === undefined) return false;
	return value
		.split(":")
		.some((part) => RECOGNIZED_DESKTOPS.has(part.trim().toLowerCase()));
};

// Chromium's os_crypt only auto-detects Secret Service / KWallet for a fixed
// list of desktops (GNOME, KDE, XFCE, ...), falling back to basic_text on
// Wayland compositors and tiling WMs (Hyprland, Sway, i3, Niri, etc.) even when
// org.freedesktop.secrets is running. Defaulting to gnome-libsecret lets
// safeStorage use any Secret Service provider (gnome-keyring, KWallet's
// secretservicecompat, KeePassXC) while still failing closed when none runs.
export const linuxPasswordStore = (options: {
	platform: NodeJS.Platform;
	hasSwitch: boolean;
	env: Readonly<Record<string, string | undefined>>;
}): string | undefined => {
	if (options.platform !== "linux" || options.hasSwitch) return undefined;
	if (
		isRecognizedDesktop(options.env["XDG_CURRENT_DESKTOP"]) ||
		isRecognizedDesktop(options.env["DESKTOP_SESSION"])
	) {
		return undefined;
	}
	return "gnome-libsecret";
};
