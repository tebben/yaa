// Where the Workflows section is: a drawer entry with the run open in it, a
// bot's page (a new bot's without an id), or a workflow.
export type Place =
	| { kind: "inbox"; run?: string | undefined }
	| { kind: "runs"; run?: string | undefined }
	| { kind: "triggers" }
	| { kind: "bots" }
	| { kind: "bot"; id?: string | undefined }
	| { kind: "workflow"; file: string };

const withId = (kind: string, id: string | undefined) =>
	id === undefined ? kind : `${kind}/${encodeURIComponent(id)}`;

// The path of a place, as navigation history names it
// (docs/spec/10-workflows.md, The Workflows section).
export const placePath = (place: Place): string => {
	switch (place.kind) {
		case "inbox":
		case "runs":
			return withId(place.kind, place.run);
		case "bot":
			return withId(place.kind, place.id);
		case "workflow":
			return withId(place.kind, place.file);
		case "triggers":
		case "bots":
			return place.kind;
	}
};

// What a path to the section shows: a place, or a run's page, from a yaa
// link such as a Notify step's, in the list already open.
export type WorkflowsLink =
	| { kind: "place"; place: Place }
	| { kind: "run"; run: string };

export const workflowsLink = (path: string): WorkflowsLink | undefined => {
	const [kind, encoded, ...rest] = path.split("/");
	if (rest.length > 0) return undefined;
	const id =
		encoded === undefined || encoded === ""
			? undefined
			: decodeURIComponent(encoded);
	switch (kind) {
		case "run":
			return id === undefined ? undefined : { kind: "run", run: id };
		case "inbox":
		case "runs":
			return { kind: "place", place: { kind, run: id } };
		case "bot":
			return { kind: "place", place: { kind, id } };
		case "workflow":
			return id === undefined
				? undefined
				: { kind: "place", place: { kind, file: id } };
		case "triggers":
		case "bots":
			return id === undefined ? { kind: "place", place: { kind } } : undefined;
		default:
			return undefined;
	}
};
