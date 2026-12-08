import {
	type ChangeRequest,
	isRequestResource,
	REQUESTS_RESOURCE,
	sourceControlProtocol,
} from "@yaa/contracts/source-control";

const listed = sourceControlProtocol.requests["sc.listRequests"].result;
const single = sourceControlProtocol.requests["sc.getRequest"].result;

// What the left menu's badge, the overview and the merge watcher read of a
// request; other fields may differ between the two calls without meaning.
const shown = ({ state, headSha, checks }: ChangeRequest) =>
	JSON.stringify([
		state,
		headSha,
		checks.map(({ id, status }) => [id, status]),
	]);

// Whether a branch's request, as its own cache entry just read it, says
// something the repository's list does not yet: a new request, a merge, a
// push or a check that moved on. Then the list is read again, so the badges
// follow the panel within seconds instead of at the list's slow pace.
export const listBehind = (list: unknown, latest: unknown): boolean => {
	const one = single.safeParse(latest);
	const all = listed.safeParse(list);
	if (!one.success || one.data.request === null || !all.success) return false;
	const { request } = one.data;
	const copy = all.data.requests.find(
		({ number }) => number === request.number,
	);
	return copy === undefined || shown(copy) !== shown(request);
};

type RequestSyncOptions = {
	snapshot(
		connector: string,
		repository: string,
		resource: string,
	): { data?: unknown };
	invalidate(filter: {
		connector: string;
		repository: string;
		resource: string;
	}): void;
};

// Reads a repository's request list again when a branch's request changed
// and the list lags behind it. A request the list does not hold, such as one
// older than its newest 50, asks once per change, not on every poll.
export const createRequestSync = ({
	snapshot,
	invalidate,
}: RequestSyncOptions) => {
	const seen = new Map<string, string>();
	return ({
		connector,
		repository,
		resource,
		snapshot: { data },
	}: {
		connector: string;
		repository: string;
		resource: string;
		snapshot: { data?: unknown };
	}) => {
		if (!isRequestResource(resource)) return;
		const one = single.safeParse(data);
		if (!one.success || one.data.request === null) return;
		const key = `${connector}\0${repository}\0${resource}`;
		const now = shown(one.data.request);
		if (seen.get(key) === now) return;
		seen.set(key, now);
		const list = snapshot(connector, repository, REQUESTS_RESOURCE).data;
		if (listBehind(list, data)) {
			invalidate({ connector, repository, resource: REQUESTS_RESOURCE });
		}
	};
};
