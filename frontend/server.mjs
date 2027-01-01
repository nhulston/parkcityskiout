import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { renderPage } from "./dist/server/entry-server.js";

export function createBlogServer({ template, backendUrl = "http://backend:8000" }) {
  return createServer(async (request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    const match = path.match(/^\/blog(?:\/([^/]+))?\/?$/);
    if (!match) {
      response.writeHead(404).end("Not found");
      return;
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    let slug;
    try {
      slug = match[1] ? encodeURIComponent(decodeURIComponent(match[1])) : undefined;
    } catch {
      response.writeHead(400).end("Invalid URL");
      return;
    }
    try {
      const upstream = await fetch(`${backendUrl}/api/public/blog-posts${slug ? `/${slug}` : ""}`, {
        signal: AbortSignal.timeout(10000),
      });
      const notFound = Boolean(slug && upstream.status === 404);
      if (!upstream.ok && !notFound) throw new Error(`Blog API returned ${upstream.status}`);
      const data = notFound ? { path, notFound: true } : {
        path,
        [slug ? "post" : "posts"]: await upstream.json(),
      };
      const html = renderPage(template, data);
      response.writeHead(notFound ? 404 : 200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache, must-revalidate",
      });
      response.end(request.method === "HEAD" ? undefined : html);
    } catch (error) {
      console.error("Blog rendering failed:", error.message);
      response.writeHead(503, { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "30" })
        .end("Blog temporarily unavailable. Please try again shortly.");
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const template = await readFile(new URL("./dist/client/index.html", import.meta.url), "utf8");
  createBlogServer({ template, backendUrl: process.env.BACKEND_URL })
    .listen(Number(process.env.PORT ?? 3000), "0.0.0.0");
}
