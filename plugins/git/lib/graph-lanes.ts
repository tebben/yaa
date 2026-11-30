// Where the graph draws each commit and the lines between them.

export type GraphCommit = {
	hash: string;
	parents: readonly string[];
	// The lines to its parents are dashed: they are not on this branch yet.
	dashed: boolean;
};

// A line through half of a row, from one lane to another. Its colour is the
// branch line's, counted from 0 as lines start.
export type Edge = {
	from: number;
	to: number;
	colour: number;
	dashed: boolean;
};

export type GraphRow = {
	// The commit's node.
	lane: number;
	colour: number;
	// From the row's top to its middle, and from there to its bottom.
	top: Edge[];
	bottom: Edge[];
};

type Line = { next: string; colour: number; dashed: boolean };

// Lays commits out, which come children before parents. A commit's first
// parent carries its line on in the same lane, lines to one commit meet at
// it, and a merge's other parents join a line that waits for them or start
// one in the first free lane.
export const layoutGraph = (commits: readonly GraphCommit[]): GraphRow[] => {
	const lanes: (Line | undefined)[] = [];
	let colours = 0;
	const free = () => {
		const at = lanes.indexOf(undefined);
		return at < 0 ? lanes.length : at;
	};
	return commits.map(({ hash, parents, dashed }) => {
		const arriving = lanes.findIndex((line) => line?.next === hash);
		const lane = arriving < 0 ? free() : arriving;
		const colour = lanes[arriving]?.colour ?? colours++;
		const top: Edge[] = [];
		const bottom: Edge[] = [];
		for (const [at, line] of lanes.entries()) {
			if (line === undefined) continue;
			const ends = line.next === hash;
			top.push({
				from: at,
				to: ends ? lane : at,
				colour: line.colour,
				dashed: line.dashed,
			});
			if (ends) lanes[at] = undefined;
			else {
				bottom.push({
					from: at,
					to: at,
					colour: line.colour,
					dashed: line.dashed,
				});
			}
		}
		for (const [index, parent] of parents.entries()) {
			const waiting =
				index === 0 ? -1 : lanes.findIndex((line) => line?.next === parent);
			const to = index === 0 ? lane : waiting < 0 ? free() : waiting;
			const own = index === 0 ? colour : (lanes[to]?.colour ?? colours++);
			lanes[to] ??= { next: parent, colour: own, dashed };
			bottom.push({ from: lane, to, colour: own, dashed });
		}
		return { lane, colour, top, bottom };
	});
};

// How many lanes the rows use.
export const laneCount = (rows: readonly GraphRow[]) =>
	rows.reduce(
		(count, { lane, top, bottom }) =>
			Math.max(
				count,
				lane + 1,
				...[...top, ...bottom].map(({ from, to }) => Math.max(from, to) + 1),
			),
		0,
	);

export const LANE_WIDTH = 14;

// Where a lane is drawn when only `shown` fit: those past them share the
// last, so the graph never widens the panel past its room.
export const laneX = (lane: number, shown: number) =>
	LANE_WIDTH * Math.min(lane, shown - 1) + LANE_WIDTH;

// How many lanes a panel this wide shows, at most a quarter of it.
export const lanesShown = (count: number, width: number) =>
	Math.max(1, Math.min(count, Math.floor(width / 4 / LANE_WIDTH)));
