// The thread of the local API (see engine-thread.ts). It does the same work as the worker of the app.
// Node loads it without Vite: Node removes the types, so it imports only files that Node can load.
import { parentPort } from "node:worker_threads";
import { handleRequest, type EngineRequest } from "./engine-protocol.ts";

parentPort!.on("message", (request: EngineRequest) => parentPort!.postMessage(handleRequest(request)));
// The engine has loaded: the time limit of a run starts after this message.
parentPort!.postMessage("ready");
