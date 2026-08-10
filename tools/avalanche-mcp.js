/**
 * Thin HTTP client for the hosted Avalanche MCP server.
 * Endpoint docs: https://build.avax.network/docs/tooling/ai-llm/mcp-server
 *
 * Week 1 minimum: docs_search. Other tools on the same server can be
 * added later with the same callMcpTool helper.
 */

const MCP_URL =
  process.env.AVALANCHE_MCP_URL || "https://build.avax.network/api/mcp";

let nextId = 1;

async function callMcpTool(name, args = {}) {
  let res;
  try {
    res = await fetch(MCP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: nextId++,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    });
  } catch (err) {
    throw new Error(`Avalanche MCP network error: ${err.message}`);
  }

  if (!res.ok) {
    throw new Error(`Avalanche MCP HTTP ${res.status}`);
  }

  const payload = await res.json();
  if (payload.error) {
    throw new Error(
      `Avalanche MCP error: ${payload.error.message || JSON.stringify(payload.error)}`,
    );
  }

  const content = payload.result?.content;
  if (!Array.isArray(content)) {
    return JSON.stringify(payload.result ?? payload, null, 2);
  }

  return content
    .map((block) => {
      if (block.type === "text") return block.text;
      return JSON.stringify(block);
    })
    .join("\n")
    .trim();
}

export async function docsSearch({ query, limit = 5 }) {
  if (!query || typeof query !== "string") {
    throw new Error("docs_search requires a non-empty string `query`");
  }

  const capped = Math.min(Math.max(Number(limit) || 5, 1), 10);

  try {
    return await callMcpTool("docs_search", { query, limit: capped });
  } catch (err) {
    throw new Error(`docs_search failed: ${err.message}`);
  }
}
