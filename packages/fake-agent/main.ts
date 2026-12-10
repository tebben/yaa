// The fake agent as a process: ACP over stdin and stdout, as a real agent
// runs. Anything it logs goes to stderr. It exits when core closes stdin.
import { Readable, Writable } from "node:stream";
import { ndJsonStream } from "@agentclientprotocol/sdk/unstable";
import { createFakeAgent } from "./lib/fake-agent.ts";

// The smoke test plays turns faster, which `YAA_FAKE_AGENT_DELAY_SCALE`
// multiplies every delay by.
const delayScale = Number(process.env["YAA_FAKE_AGENT_DELAY_SCALE"] ?? "1");
if (!(delayScale >= 0)) {
	throw new Error("YAA_FAKE_AGENT_DELAY_SCALE is not a number of 0 or more");
}

const connection = createFakeAgent({ delayScale }).connect(
	ndJsonStream(Writable.toWeb(process.stdout), Readable.toWeb(process.stdin)),
);
await connection.closed;
process.exit(0);
