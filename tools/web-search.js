/**
 * Lightweight web search with no required API key.
 * Uses DuckDuckGo Instant Answer; falls back to Wikipedia summary when
 * Instant Answer has little to say (common for niche queries).
 */

async function searchDuckDuckGo(query) {
  const url = new URL("https://api.duckduckgo.com/");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("no_html", "1");
  url.searchParams.set("skip_disambig", "1");

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`DuckDuckGo request failed (${res.status})`);
  }

  const data = await res.json();
  const lines = [];

  if (data.Heading) lines.push(`# ${data.Heading}`);
  if (data.AbstractText) {
    lines.push(data.AbstractText);
    if (data.AbstractURL) lines.push(`Source: ${data.AbstractURL}`);
  }

  const related = (data.RelatedTopics || [])
    .flatMap((topic) => (topic.Topics ? topic.Topics : [topic]))
    .filter((item) => item.Text)
    .slice(0, 5);

  if (related.length) {
    lines.push("\nRelated:");
    for (const item of related) {
      lines.push(
        `- ${item.Text}${item.FirstURL ? ` (${item.FirstURL})` : ""}`,
      );
    }
  }

  return lines.join("\n").trim();
}

async function searchWikipedia(query) {
  const url = new URL("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(query));
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });

  if (res.status === 404) return "";
  if (!res.ok) {
    throw new Error(`Wikipedia request failed (${res.status})`);
  }

  const data = await res.json();
  if (!data.extract) return "";

  return [
    `# ${data.title}`,
    data.extract,
    data.content_urls?.desktop?.page
      ? `Source: ${data.content_urls.desktop.page}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function webSearch({ query }) {
  if (!query || typeof query !== "string") {
    throw new Error("web_search requires a non-empty string `query`");
  }

  try {
    const ddg = await searchDuckDuckGo(query);
    if (ddg && ddg.length > 40) return ddg;

    const wiki = await searchWikipedia(query);
    if (wiki) {
      return ddg ? `${ddg}\n\n---\nWikipedia fallback:\n${wiki}` : wiki;
    }

    return (
      ddg ||
      `No strong web results for "${query}". Try a more specific query.`
    );
  } catch (err) {
    throw new Error(`web_search failed: ${err.message}`);
  }
}
