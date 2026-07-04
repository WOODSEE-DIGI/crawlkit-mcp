#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { pathToFileURL } from "url";

const BASE_URL = process.env.CRAWLKIT_BASE_URL || "http://localhost:8088";
const RAW_TOKEN = process.env.CRAWLKIT_API_KEY || process.env.CRAWLKIT_MASTER_KEY || "ck_master_dev";
const API_TOKEN = !RAW_TOKEN || RAW_TOKEN.includes("${") ? "ck_master_dev" : RAW_TOKEN;

const TOOLS = [
  {
    name: "crawlkit_health",
    description: "Check CrawlKit API health and parser availability.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "crawlkit_parsers",
    description: "List available CrawlKit parsers.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "crawlkit_scrape",
    description: "Scrape a URL via CrawlKit and return structured AI-ready output.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Target URL to scrape." },
        parser: { type: "string", description: "Optional parser override." },
        format: {
          type: "string",
          enum: ["markdown", "text", "html_clean"],
          description: "Output format.",
        },
        chunk: { type: "boolean", description: "Enable chunking for RAG." },
        chunk_max_tokens: { type: "number", description: "Chunk token budget." },
        force_js: { type: "boolean", description: "Force JS rendering." },
        auto_extract: { type: "boolean", description: "Enable adaptive extraction." },
        nlp: { type: "boolean", description: "Enable NLP extraction." },
        ocr: { type: "boolean", description: "Enable OCR for scanned documents." },
        stealth: { type: "boolean", description: "Enable anti-bot stealth mode." },
        screenshot: { type: "boolean", description: "Capture screenshot during scrape." },
        lang: { type: "string", description: "Preferred subtitle language for video." },
      },
      required: ["url"],
    },
  },
  {
    name: "crawlkit_batch",
    description: "Batch scrape multiple URLs.",
    inputSchema: {
      type: "object",
      properties: {
        urls: { type: "array", items: { type: "string" }, description: "URLs to scrape." },
        parser: { type: "string", description: "Optional parser override." },
        format: {
          type: "string",
          enum: ["markdown", "text", "html_clean"],
          description: "Output format.",
        },
        chunk: { type: "boolean", description: "Enable chunking." },
        delay: { type: "number", description: "Delay between requests in seconds." },
      },
      required: ["urls"],
    },
  },
  {
    name: "crawlkit_discover",
    description: "Discover URLs from a source site/domain.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Source URL." },
        source: { type: "string", description: "Source parser/domain alias." },
        query: { type: "string", description: "Optional discovery query." },
        limit: { type: "number", description: "Maximum URLs to return." },
      },
    },
  },
  {
    name: "crawlkit_screenshot",
    description: "Capture webpage screenshot via CrawlKit.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Target URL." },
        full_page: { type: "boolean", description: "Capture full page." },
        format: { type: "string", enum: ["png", "jpeg"], description: "Image format." },
        quality: { type: "number", description: "JPEG quality (1-100)." },
        stealth: { type: "boolean", description: "Enable anti-bot stealth mode." },
      },
      required: ["url"],
    },
  },
  {
    name: "crawlkit_watch_create",
    description: "Create a CrawlKit watch rule for URL change monitoring.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "URL to monitor." },
        webhook_url: { type: "string", description: "Optional webhook callback URL." },
        check_interval_minutes: { type: "number", description: "Polling interval in minutes." },
        selector: { type: "string", description: "Optional CSS selector target." },
      },
      required: ["url"],
    },
  },
  {
    name: "crawlkit_watch_list",
    description: "List active CrawlKit watch rules for the current API key.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "crawlkit_watch_remove",
    description: "Remove a CrawlKit watch rule by watch ID.",
    inputSchema: {
      type: "object",
      properties: {
        watch_id: { type: "string", description: "Watch ID to remove." },
      },
      required: ["watch_id"],
    },
  },
];

function authHeaders() {
  return { Authorization: `Bearer ${API_TOKEN}` };
}

function cleanPayload(args = {}, allowedKeys = []) {
  if (!args || typeof args !== "object") {
    return {};
  }
  const payload = {};
  for (const key of allowedKeys) {
    if (args[key] !== undefined && args[key] !== null) {
      payload[key] = args[key];
    }
  }
  return payload;
}

async function callCrawlkit(path, method = "GET", payload = undefined, withAuth = true) {
  let url = `${BASE_URL}${path}`;
  const headers = {
    "Content-Type": "application/json",
    ...(withAuth ? authHeaders() : {}),
  };
  const options = { method, headers };

  if (method === "GET" && payload && Object.keys(payload).length > 0) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(payload)) {
      params.append(key, String(value));
    }
    const query = params.toString();
    if (query) {
      url += `?${query}`;
    }
  } else if (payload !== undefined && method !== "GET") {
    options.body = JSON.stringify(payload);
  }

  const response = await fetch(url, options);
  const raw = await response.text();
  let parsed;
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch {
    parsed = { raw };
  }

  if (!response.ok) {
    throw new Error(`CrawlKit API error ${response.status}: ${JSON.stringify(parsed)}`);
  }

  return parsed;
}

async function handleTool(name, args = {}) {
  switch (name) {
    case "crawlkit_health":
      return callCrawlkit("/v1/health", "GET", undefined, false);

    case "crawlkit_parsers":
      return callCrawlkit("/v1/parsers", "GET", undefined, false);

    case "crawlkit_scrape":
      return callCrawlkit(
        "/v1/scrape",
        "POST",
        cleanPayload(args, [
          "url",
          "parser",
          "format",
          "chunk",
          "chunk_max_tokens",
          "force_js",
          "auto_extract",
          "nlp",
          "ocr",
          "stealth",
          "screenshot",
          "lang",
        ])
      );

    case "crawlkit_batch":
      return callCrawlkit(
        "/v1/batch",
        "POST",
        cleanPayload(args, ["urls", "parser", "format", "chunk", "delay"])
      );

    case "crawlkit_discover":
      return callCrawlkit(
        "/v1/discover",
        "POST",
        cleanPayload(args, ["url", "source", "query", "limit"])
      );

    case "crawlkit_screenshot":
      return callCrawlkit(
        "/v1/screenshot",
        "POST",
        cleanPayload(args, ["url", "full_page", "format", "quality", "stealth"])
      );

    case "crawlkit_watch_create":
      return callCrawlkit(
        "/v1/watch",
        "POST",
        cleanPayload(args, ["url", "webhook_url", "check_interval_minutes", "selector"])
      );

    case "crawlkit_watch_list":
      return callCrawlkit("/v1/watch/list", "GET");

    case "crawlkit_watch_remove":
      if (!args.watch_id) {
        throw new Error("watch_id is required");
      }
      return callCrawlkit(`/v1/watch/${encodeURIComponent(args.watch_id)}`, "DELETE");

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

async function main() {
  const server = new Server(
    { name: "crawlkit-mcp", version: "0.1.0" },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      const result = await handleTool(request.params.name, request.params.arguments || {});
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    } catch (error) {
      return {
        content: [{ type: "text", text: `Error: ${error.message}` }],
        isError: true,
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

export { handleTool };

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  main().catch((error) => {
    console.error("crawlkit-mcp server failed:", error);
    process.exit(1);
  });
}
