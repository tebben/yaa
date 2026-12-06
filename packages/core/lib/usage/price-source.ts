import { readFile, rename, writeFile } from "node:fs/promises";
import { errorData, type Logger } from "@yaa/contracts/log";
import * as z from "zod";
import { type PriceTable, parsePriceTable, priceTable } from "./price-table.ts";

export const PRICES_URL =
	"https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json";

const DAY_MS = 24 * 60 * 60 * 1000;
// A failed fetch is tried again after this, not on every read.
const RETRY_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 20_000;

const stored = z.object({ fetchedAt: z.number(), prices: priceTable });

type PriceSourceOptions = {
	// The file the rates are kept in.
	file: string;
	log: Logger;
	// A fetch brought new rates, so figures read before are out of date.
	changed(): void;
	// Reads the price list; tests pass their own.
	fetchList?: () => Promise<unknown>;
	now?: () => number;
};

const fetchList = async (): Promise<unknown> => {
	const response = await fetch(PRICES_URL, {
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return response.json();
};

// The model prices (docs/decisions/0103-usage-cost-estimate.md): the rates
// kept in a file, fetched again once a day old. A read waits for the file but
// never for the network: a fetch runs in the background and says when it
// brought new rates. Until then, or offline with no file, no model is priced.
export const createPriceSource = ({
	file,
	log,
	changed,
	fetchList: list = fetchList,
	now = Date.now,
}: PriceSourceOptions) => {
	let table: PriceTable = {};
	let fetchedAt: number | undefined;
	let attemptedAt = -Infinity;
	let refreshing = false;

	const keep = async (prices: PriceTable, fetched: number) => {
		const temporary = `${file}.tmp`;
		await writeFile(temporary, JSON.stringify({ fetchedAt: fetched, prices }));
		await rename(temporary, file);
	};

	const refresh = async () => {
		attemptedAt = now();
		refreshing = true;
		try {
			const prices = parsePriceTable(await list());
			const fetched = now();
			table = prices;
			fetchedAt = fetched;
			changed();
			await keep(prices, fetched).catch((error: unknown) => {
				log.error("keeping model prices failed", errorData(error));
			});
		} catch (error) {
			log.warn("fetching model prices failed", errorData(error));
		} finally {
			refreshing = false;
		}
	};

	const load = async () => {
		try {
			const read = stored.parse(JSON.parse(await readFile(file, "utf8")));
			table = read.prices;
			fetchedAt = read.fetchedAt;
		} catch (error) {
			// No file is the first start; anything else is worth a line.
			const missing =
				error instanceof Error && "code" in error && error.code === "ENOENT";
			if (!missing) log.error("reading model prices failed", errorData(error));
		}
	};
	const loaded = load();

	return {
		// The prices known now, after the file is read; starts a fetch when
		// they are a day old or there are none.
		async current(): Promise<PriceTable> {
			await loaded;
			const stale = fetchedAt === undefined || now() - fetchedAt >= DAY_MS;
			if (!refreshing && stale && now() - attemptedAt >= RETRY_MS) {
				void refresh();
			}
			return table;
		},
	};
};

export type PriceSource = ReturnType<typeof createPriceSource>;
