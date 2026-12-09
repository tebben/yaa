// The targets and repeat counts of the smoke test's timings.

export const LAUNCH_TARGET_MS = 1500;
export const PALETTE_TARGET_MS = 50;
export const SWITCH_TARGET_MS = 100;
// Flash jump reads the screen within a frame, then searches in memory.
export const FLASH_OPEN_TARGET_MS = 16;
export const FLASH_KEY_TARGET_MS = 4;
export const WARM_LAUNCHES = 3;
export const PALETTE_OPENS = 5;
// There and back again, this often.
export const SWITCH_ROUNDS = 5;
