export type VirtualRowsAlign = "start" | "center" | "end" | "nearest";

export type VirtualRowsHandle = {
	scrollToIndex(index: number, align?: VirtualRowsAlign): void;
};
