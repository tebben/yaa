// Entry of the knowledge base's process, which the core forks when it needs
// one; its IPC channel is its port to the core
// (docs/spec/16-knowledge-base.md, docs/decisions/0134-headless-core.md).
// It ends with that channel.
import { fromIpc } from "@yaa/contracts/service-port";
import { serveKnowledgeBase } from "./lib/serve.ts";

const port = fromIpc(process);
port.onClose(() => process.exit(0));
serveKnowledgeBase(port);
