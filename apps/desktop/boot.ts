// First module of the core and of the plugin host and knowledge base it
// forks, run by the Electron program in Node mode with two arguments: the
// compile cache's folder and the bundle to run. Node keeps V8's compiled
// code of every module loaded after this in that folder, so a later launch
// skips compiling it.
import { enableCompileCache, flushCompileCache } from "node:module";
import { pathToFileURL } from "node:url";

// Node writes the cache only when the process exits, which a killed core or
// plugin host never does. By then startup has loaded its modules and
// compiled the functions it ran.
const FLUSH_AFTER_MS = 10_000;

const [cacheDir, entry] = process.argv.slice(2);
if (cacheDir === undefined || entry === undefined) {
	throw new Error("boot needs the compile cache folder and an entry");
}
enableCompileCache(cacheDir);
setTimeout(flushCompileCache, FLUSH_AFTER_MS).unref();
await import(pathToFileURL(entry).href);
