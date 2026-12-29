// Serves the built page with the same headers Vercel sends.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";

const { headers } = JSON.parse(await readFile(new URL("vercel.json", import.meta.url))).headers[0];
const types = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml" };

createServer(async (request, response) => {
  let name = new URL(request.url, "http://x").pathname.slice(1) || "index";
  if (!name.includes(".")) name += ".html";
  if (!/^[a-z0-9-]+\.[a-z]+$/.test(name)) return response.writeHead(404).end();
  try {
    const body = await readFile(new URL(`dist/${name}`, import.meta.url));
    for (const { key, value } of headers) response.setHeader(key, value);
    response.setHeader("content-type", `${types[name.split(".")[1]]}; charset=utf-8`);
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(Number(process.env.PORT ?? 5190), "127.0.0.1");
