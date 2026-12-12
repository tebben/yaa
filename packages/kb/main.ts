// Entry of the knowledge base's process, forked by Electron main as a
// utilityProcess when the core asks for one. Its one message carries the port
// to the core (docs/spec/16-knowledge-base.md).
import { toChildMessage } from "@yaa/contracts/process-control";
import { fromMessagePortMain } from "@yaa/contracts/protocol";
import { serveKnowledgeBase } from "./lib/serve.ts";

const parent = process.parentPort;

parent.once("message", (event) => {
	toChildMessage.parse(event.data);
	const [port] = event.ports;
	if (port === undefined) throw new Error("connect without a port");
	serveKnowledgeBase(fromMessagePortMain(port));
});
