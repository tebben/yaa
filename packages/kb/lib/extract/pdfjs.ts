import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { WorkerMessageHandler } from "pdfjs-dist/legacy/build/pdf.worker.mjs";

// pdf.js parses in a worker, or in this thread when it runs under Node. In
// Electron's utility process it does not see Node, so it looks for a worker
// file that the bundle does not have; handing it the parser makes it parse
// in this thread there too.
Object.assign(globalThis, { pdfjsWorker: { WorkerMessageHandler } });

export { getDocument };
