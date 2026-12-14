import type { IncomingMessage, ServerResponse } from "node:http";
import { handleRequest } from "../server/index.js";

export const config = { api: { bodyParser: false } };

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const path = url.searchParams.get("__glasscrm_route");
  if (path !== null) {
    url.searchParams.delete("__glasscrm_route");
    if (url.pathname === "/api/handler") {
      if (!/^[a-z0-9][a-z0-9/-]*$/.test(path)) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end('{"error":"Not found"}');
        return;
      }
      url.pathname = `/api/${path}`;
    }
  }
  req.url = url.pathname + url.search;
  return handleRequest(req, res);
}
