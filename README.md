# Mini Hack — Cohort 3, Session 2 Starter

**Building Agentic Solutions on Avalanche** · Team1 Kenya

This is where Session 2 starts from. Session 1 left every builder with a
CLI chatbot that holds a real conversation — it remembers everything said
so far, turn after turn, for as long as the program keeps running.
`chat.js` in this repo is exactly that: your Session 1 output, ready to
build on.

Session 2 starts here and adds tools — a web search tool, then the
Avalanche MCP server — turning this from something that only answers
into something that can act. That's the two-tool agent and the MCP
integration you're live-coding tonight, on top of this exact file.

If you've never called an AI API before in your life, this is still
exactly where you should be. Nothing here assumes you caught Session 1.

## What this agent does

Run `chat.js` and you get a terminal agent that:

- Asks you for a message, sends it to an LLM, and prints the reply
- Remembers every message you and the model have exchanged, and resends
  that whole history on every single call — this is *how* an LLM appears
  to have memory, even though the model itself is stateless between calls
- Uses a system prompt to give the model a consistent persona and rules
- Can call **two tools** when it needs facts:
  - `web_search` — DuckDuckGo Instant Answer (+ Wikipedia fallback)
  - `docs_search` — Avalanche Builders Hub via the hosted MCP server
- Keeps looping until you type `exit`, then shuts down cleanly

No hidden agent framework — one client, one system prompt, one history
array, one tool loop.

## How the conversation memory actually works

This trips people up the first time, so it's worth spelling out. The
model has no memory of its own — every API call is completely
independent. What makes this feel like a continuous conversation is:

1. Every message you type gets pushed into a `messages` array
2. Every reply from the model gets pushed into that same array too
3. On your *next* message, the entire array — the full history — gets
   sent again, not just your newest line
4. The model reads the whole thing fresh each time and replies as if it
   remembers, because from its point of view, it's reading a transcript
   that includes everything

That's the entire trick. No database, no session store — just an array
in memory that grows for as long as the program runs, and gets sent back
in full every time. Tonight's tool calls slot into this same array, as
extra turns in that history — the mechanism doesn't change, it just
carries more kinds of content.

## Model provider

`chat.js` doesn't hardcode which LLM it talks to — `model-provider.js`
picks the provider at runtime from `MODEL_PROVIDER` in your `.env` file,
defaulting to `anthropic` if you leave that out entirely. Switching
providers is a one-line edit to `.env`, not a code change:

```
MODEL_PROVIDER=anthropic   # or openai, gemini, ollama
```

| Provider | What you need | Runs where |
|---|---|---|
| Anthropic (default) | `ANTHROPIC_API_KEY` from console.anthropic.com | Anthropic's servers |
| OpenAI (GPT) | `npm install openai` + `OPENAI_API_KEY` | OpenAI's servers |
| Google Gemini | `GEMINI_API_KEY` from aistudio.google.com (default model: `gemini-3.6-flash`) | Google's servers |
| Ollama (local) | Install Ollama, `ollama pull llama3.1` | Your own machine, no API key |

Fill in the key(s) for whichever provider(s) you want in `.env` — see
`.env.example` for the exact variable names. You can also override the
provider for a single run without touching `.env`:
`MODEL_PROVIDER=openai npm start`, or force it in code with
`createModelClient("openai")`.

**Tool calling works for Anthropic and Gemini.** OpenAI and Ollama accept
a `tools` argument but ignore it for now. For Week 1, set
`MODEL_PROVIDER=anthropic` or `MODEL_PROVIDER=gemini`.

## Setup

```bash
npm install
cp .env.example .env
# paste your key from console.anthropic.com into .env
npm start
```

You should see:

```
Mini Hack CLI Chatbot — type 'exit' to quit

You: 
```

Type a message and press enter. To end the session, type `exit`.

## Files

| File | Purpose |
|---|---|
| `chat.js` | Week 1 CLI agent — system prompt, conversation memory, tool-calling loop |
| `tools/web-search.js` | `web_search` tool (DuckDuckGo + Wikipedia fallback) |
| `tools/avalanche-mcp.js` | Avalanche MCP HTTP client exposing `docs_search` |
| `model-provider.js` | Provider factory — picks anthropic/openai/gemini/ollama from `MODEL_PROVIDER` |
| `.env.example` | Template for your API key(s) — copy to `.env`, never commit `.env` |
| `package.json` | Dependencies for all four providers' SDKs plus `dotenv` |
| `COMMANDS.md` | Every command you need, copy-paste ready, from clone to PR |
| `CONTRIBUTING.md` | Submission flow — branching, testing, screenshots, X post, PR |
| `docs/PULL_REQUEST_TEMPLATE.md` | What your PR description needs to cover |

## Try the tools

After `npm start`, try prompts like:

```
What is an Avalanche L1?
Search the web for recent Avalanche news
How do I look up validators on the P-Chain?
```

You should see `→ tool: docs_search(...)` or `→ tool: web_search(...)` in
the terminal before the final answer.

## Week 1 deliverable

This branch implements the two-tool agent: web search + Avalanche MCP
`docs_search`. See `COMMANDS.md` and `CONTRIBUTING.md` for how to submit
(testing, screenshots, the X post, and the PR).

## Common issues

| Problem | Likely cause |
|---|---|
| `401` / invalid API key | `.env` isn't loading, or the key has extra quotes/spaces around it |
| `429` / rate limited | Sending requests too fast — wait a moment, or add retry logic |
| Reply looks cut off | You've hit the token limit — raise `MAX_TOKENS` or shorten your prompt |
| "Cannot find module" | Run `npm install` again — did you switch providers without installing their SDK? |
| Tool loop never ends | Check you're testing `stop_reason` correctly and pushing `tool_result` back into `messages` |

## Cost awareness

Every message you send and receive costs tokens, and tool calls add extra
round trips on top of that. Check your usage at
console.anthropic.com/settings/usage before and after a session so you know
what a typical session costs, and set a spend limit under Settings → Limits.
