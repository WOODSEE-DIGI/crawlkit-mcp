# CrawlKit MCP Server

Local MCP wrapper for CrawlKit API endpoints:
- scrape
- batch
- discover
- watch
- screenshot
- health

## Install

```bash
cd crawlkit-mcp
npm install
```

## Run

```bash
node server.js
```

## Configure

Set environment variables:
- `CRAWLKIT_BASE_URL` — default: `http://localhost:8088`
- `CRAWLKIT_API_KEY` — optional
- `CRAWLKIT_MASTER_KEY` — optional

## License

MIT
