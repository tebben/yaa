// The MCP server an agent starts for yaa's tools: it carries the agent's
// stdio to core's socket, where the server is
// (docs/decisions/0079-agent-tools-over-mcp.md).
import { connect } from "node:net";

const { YAA_MCP_SOCKET: path, YAA_MCP_TOKEN: token } = process.env;
if (path === undefined || token === undefined) {
	throw new Error("yaa starts this program, with its socket and token");
}
const socket = connect(path);
socket.write(`${token}\n`);
process.stdin.pipe(socket).pipe(process.stdout);
socket.on("error", (error) => {
	console.error(`yaa's tools are not reachable: ${error.message}`);
	process.exitCode = 1;
});
socket.on("close", () => process.stdin.destroy());
