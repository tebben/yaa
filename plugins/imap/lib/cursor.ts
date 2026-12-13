// Where a mailbox was read to: its UIDVALIDITY and the last UID given. A
// different UIDVALIDITY means the server renumbered the mailbox, so it is
// read again from the start.
export const formatCursor = (validity: bigint | string, uid: number) =>
	`${validity}:${uid}`;

export const lastUid = (cursor: string | null, validity: bigint | string) => {
	if (cursor === null) return 0;
	const [was, uid] = cursor.split(":");
	return was === String(validity) && uid !== undefined ? Number(uid) || 0 : 0;
};

// The UIDs after the last one given, lowest first, at most `limit`, and
// whether more are left. A search for `n:*` also gives the highest UID when
// it is below n, so those are dropped.
export const nextUids = (
	uids: readonly number[],
	after: number,
	limit: number,
) => {
	const later = [...new Set(uids)]
		.filter((uid) => uid > after)
		.sort((a, b) => a - b);
	return { uids: later.slice(0, limit), more: later.length > limit };
};
