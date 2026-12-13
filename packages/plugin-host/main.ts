// Entry of the plugin host, which the core forks when it needs one; its IPC
// channel is its port to the core (docs/decisions/0134-headless-core.md).
// It ends with that channel.
import { fromIpc } from "@yaa/contracts/service-port";
import { startPluginHost } from "./lib/plugin-host.ts";

const port = fromIpc(process);
port.onClose(() => process.exit(0));
startPluginHost(port);
