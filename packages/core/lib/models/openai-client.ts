import type { ServerReport } from "@yaa/contracts/model-servers";
import * as z from "zod";

// How core reaches one OpenAI-compatible server: its base URL and its key.
export type ServerAccess = { url: string; key: string | undefined };

const LIST_TIMEOUT_MS = 5_000;
const COMPLETE_TIMEOUT_MS = 90_000;

const modelList = z.object({ data: z.array(z.object({ id: z.string() })) });

const completion = z.object({
	choices: z
		.array(z.object({ message: z.object({ content: z.string().nullable() }) }))
		.min(1),
});

const headers = (key: string | undefined) => ({
	"content-type": "application/json",
	...(key === undefined ? {} : { authorization: `Bearer ${key}` }),
});

// Why a request reached nothing, as the user reads it.
const unreachable = (url: string, error: unknown) =>
	error instanceof Error && error.name === "TimeoutError"
		? `${url} did not answer in time`
		: `Nothing answers at ${url}`;

// What an answer other than OK means: a key is wanted, or something else.
const refusal = (
	response: Response,
): Extract<ServerReport, { state: "offline" }> =>
	response.status === 401 || response.status === 403
		? {
				state: "offline",
				problem:
					response.status === 401
						? "The server wants a key, or another one"
						: "The server refuses this key",
				signIn: true,
			}
		: {
				state: "offline",
				problem:
					`The server answered ${response.status} ${response.statusText}`.trim(),
				signIn: false,
			};

// The server's models, from GET /models, by id.
export const listModels = async ({
	url,
	key,
}: ServerAccess): Promise<ServerReport> => {
	let response: Response;
	try {
		response = await fetch(`${url}/models`, {
			headers: headers(key),
			signal: AbortSignal.timeout(LIST_TIMEOUT_MS),
		});
	} catch (error) {
		return {
			state: "offline",
			problem: unreachable(url, error),
			signIn: false,
		};
	}
	if (!response.ok) return refusal(response);
	const parsed = modelList.safeParse(await response.json().catch(() => null));
	if (!parsed.success) {
		return {
			state: "offline",
			problem: "The server's answer is not an OpenAI model list",
			signIn: false,
		};
	}
	return {
		state: "online",
		models: parsed.data.data
			.map(({ id }) => ({ value: id, label: id }))
			.sort((a, b) => a.label.localeCompare(b.label)),
	};
};

// One chat completion: the prompt, with PNGs (base64) as images, and the
// reply's text.
export const completeChat = async (
	{ url, key }: ServerAccess,
	model: string,
	prompt: string,
	images: readonly string[],
): Promise<string> => {
	const content =
		images.length === 0
			? prompt
			: [
					{ type: "text", text: prompt },
					...images.map((data) => ({
						type: "image_url",
						image_url: { url: `data:image/png;base64,${data}` },
					})),
				];
	let response: Response;
	try {
		response = await fetch(`${url}/chat/completions`, {
			method: "POST",
			headers: headers(key),
			body: JSON.stringify({
				model,
				messages: [{ role: "user", content }],
				stream: false,
			}),
			signal: AbortSignal.timeout(COMPLETE_TIMEOUT_MS),
		});
	} catch (error) {
		throw new Error(unreachable(url, error), { cause: error });
	}
	if (!response.ok) {
		const { problem } = refusal(response);
		const detail = (await response.text().catch(() => "")).trim();
		throw new Error(
			detail === "" ? problem : `${problem}: ${detail.slice(0, 300)}`,
		);
	}
	const parsed = completion.safeParse(await response.json().catch(() => null));
	if (!parsed.success) {
		throw new Error("The server's answer is not an OpenAI chat completion");
	}
	const text = parsed.data.choices[0]?.message.content ?? "";
	if (text.trim() === "") throw new Error("The model replied with nothing");
	return text;
};
