import { handleRequest, type EngineRequest } from "./engine-protocol.ts";

self.addEventListener("message", (event: MessageEvent<EngineRequest>) => {
  self.postMessage(handleRequest(event.data));
});
