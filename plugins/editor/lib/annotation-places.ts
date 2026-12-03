// Where a text a view shows has the worktree's annotations.
import { locate } from "@yaa/contracts/annotation-anchor";
import {
	type Annotation,
	type AnnotationSource,
	sourceKey,
} from "@yaa/contracts/annotations";

export type AnnotatedText = {
	path: string;
	source: AnnotationSource;
	// Whether this is the text core anchors them to, unsaved edits aside. A
	// copy of another text, as the index is of the files in a staged diff,
	// shows only those whose lines it has.
	exact: boolean;
};

export type Placed = {
	annotation: Annotation;
	startLine: number;
	endLine: number;
	// Its lines are not here, so these are where it was.
	stale: boolean;
};

// The text's annotations on lines that are not resolved or dismissed, at their lines now. `previous`
// has the line each was last placed at here, where an edit may have left it.
export const placeAnnotations = (
	annotations: readonly Annotation[],
	{ path, source, exact }: AnnotatedText,
	lines: readonly string[],
	previous: ReadonlyMap<string, number>,
): Placed[] =>
	annotations.flatMap((annotation) => {
		const { id, anchor, state } = annotation;
		if (
			anchor.scope !== "lines" ||
			anchor.path !== path ||
			sourceKey(anchor.source) !== sourceKey(source) ||
			state === "resolved" ||
			state === "dismissed"
		) {
			return [];
		}
		const { snippet, startLine } = anchor;
		const near = previous.get(id) ?? startLine;
		const found = locate(snippet, lines, near);
		if (found === undefined && !exact) return [];
		const at = found ?? Math.min(Math.max(near, 1), lines.length);
		return [
			{
				annotation,
				startLine: at,
				endLine: Math.min(at + snippet.lines.length - 1, lines.length),
				stale: found === undefined,
			},
		];
	});

// The lines a selection covers: one that ends before a line's first character
// leaves that line out.
export const selectedLines = ({
	startLineNumber,
	endLineNumber,
	endColumn,
}: {
	startLineNumber: number;
	endLineNumber: number;
	endColumn: number;
}) => ({
	startLine: startLineNumber,
	endLine:
		endColumn === 1 && endLineNumber > startLineNumber
			? endLineNumber - 1
			: endLineNumber,
});
