import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { createModelClient } from "./model-provider.js";
import { webSearch } from "./tools/web-search.js";
import { docsSearch } from "./tools/avalanche-mcp.js";

const SYSTEM_PROMPT = `You are Mini Hack Assistant, a patient technical mentor for
Team1 Kenya's Cohort 3 builders learning Avalanche and agentic apps.

Explain concepts in plain English before using jargon. Keep answers under
200 words unless asked for more detail.

You have two tools:
- web_search — for general / current web information
- docs_search — for official Avalanche docs, academy, and integrations (prefer this for Avalanche questions)

Use tools when a question needs fresh or source-grounded facts. After tool
results arrive, answer the user clearly and cite sources when you have URLs.`;

const TOOLS = [
  {
    name: "web_search",
    description:
      "Search the public web for general or current information. Use for news, non-Avalanche topics, or when docs_search is not enough.",
    input_schema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "docs_search",
    description:
      "Search Avalanche Builders Hub documentation via the Avalanche MCP server (docs, academy, integrations, blog). Prefer this for Avalanche questions.",
    input_schema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "What to look up in Avalanche docs",
        },
        limit: {
          type: "number",
          description: "Max results (1-10, default 5)",
        },
      },
      required: ["query"],
    },
  },
];

const MAX_TOOL_ROUNDS = 5;
const TOOL_PROVIDERS = new Set(["anthropic", "gemini"]);

async function runTool(name, inputArgs) {
  switch (name) {
    case "web_search":
      return webSearch(inputArgs);
    case "docs_search":
      return docsSearch(inputArgs);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function pushAssistantToolTurn(provider, messages, reply) {
  if (provider === "gemini") {
    const parts = reply.raw.candidates?.[0]?.content?.parts;
    if (!parts?.length) {
      throw new Error("Gemini returned tool calls without content parts.");
    }
    messages.push({ role: "model", parts });
    return;
  }

  // Anthropic: keep exact content blocks (text + tool_use).
  messages.push({ role: "assistant", content: reply.raw.content });
}

function pushToolResults(provider, messages, results) {
  if (provider === "gemini") {
    messages.push({
      role: "user",
      parts: results.map((result) => ({
        functionResponse: {
          name: result.name,
          response: {
            result: result.content,
            ...(result.is_error ? { error: true } : {}),
          },
        },
      })),
    });
    return;
  }

  messages.push({
    role: "user",
    content: results.map((result) => ({
      type: "tool_result",
      tool_use_id: result.id,
      content: result.content,
      ...(result.is_error ? { is_error: true } : {}),
    })),
  });
}

async function generateWithTools(client, messages) {
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    let reply;
    try {
      reply = await client.generateText({
        systemPrompt: SYSTEM_PROMPT,
        messages,
        tools: TOOLS,
      });
    } catch (err) {
      throw new Error(`Model API error: ${err.message}`);
    }

    if (!reply.toolCalls?.length) {
      return reply;
    }

    pushAssistantToolTurn(client.provider, messages, reply);

    const executed = [];
    for (const call of reply.toolCalls) {
      process.stdout.write(
        `  → tool: ${call.name}(${JSON.stringify(call.input)})\n`,
      );
      try {
        const result = await runTool(call.name, call.input);
        const text =
          typeof result === "string" ? result : JSON.stringify(result);
        console.log(
          `  ← ${call.name}: ${text.slice(0, 160)}${text.length > 160 ? "…" : ""}\n`,
        );
        executed.push({
          id: call.id,
          name: call.name,
          content: text,
        });
      } catch (err) {
        console.log(`  ← ${call.name} error: ${err.message}\n`);
        executed.push({
          id: call.id,
          name: call.name,
          content: `Error: ${err.message}`,
          is_error: true,
        });
      }
    }

    pushToolResults(client.provider, messages, executed);
  }

  throw new Error(
    `Stopped after ${MAX_TOOL_ROUNDS} tool rounds — check for a stuck tool loop.`,
  );
}

async function main() {
  const rl = readline.createInterface({ input, output });
  const messages = [];

  // Provider from MODEL_PROVIDER in .env (anthropic or gemini for tools).
  const client = await createModelClient();
  console.log(
    `Mini Hack CLI Agent using ${client.provider} — tools: web_search, docs_search`,
  );
  console.log(`Type 'exit' to quit\n`);

  if (!TOOL_PROVIDERS.has(client.provider)) {
    console.log(
      `Warning: tool calling is only implemented for anthropic and gemini. Set MODEL_PROVIDER=gemini (or anthropic) in .env for Week 1.\n`,
    );
  }

  while (true) {
    const userInput = await rl.question("You: ");
    if (userInput.trim().toLowerCase() === "exit") break;
    if (!userInput.trim()) continue;

    messages.push({ role: "user", content: userInput });

    try {
      const reply = await generateWithTools(client, messages);
      console.log(`\nAssistant: ${reply.text || "(no text reply)"}\n`);
      messages.push({
        role: "assistant",
        content: reply.text || "(no text reply)",
      });
    } catch (err) {
      console.error(`\nError: ${err.message}\n`);
      // Drop the failed user turn so a bad request doesn't poison history.
      messages.pop();
    }
  }

  rl.close();
}

main().catch((err) => {
  console.error("Agent error:", err.message);
  process.exit(1);
});
