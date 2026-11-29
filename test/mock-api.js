// Finto server dell'API di Anthropic per i test: risponde in streaming (SSE) come l'API vera,
// così l'app si prova dall'inizio alla fine senza chiave e senza costi.
const http = require("http");

const SCRIPT = `# TEACHING ON THE MOUNTAIN: SAFETY FIRST

**Today's objective**

By the end of this lesson, you should be able to:
- Explain a safety procedure step by step.
- React to an unexpected problem on the route.

---

## PART 1 – WARM-UP: YOUR LAST COURSE
**Time: 10 minutes**

1. Where was your last course?
2. What surprised you?

---

## PART 2 – VOCABULARY ACTIVATION
**Time: 10 minutes**

| Expression | Meaning in context |
|---|---|
| 1. To keep an eye on | To watch carefully |
| 2. To call off | To cancel |

---

## PART 3 – FINAL SPEAKING CHALLENGE
**Time: 40 minutes**

Give a 2-minute briefing to a new group.

**Remember:** Keep talking, even when a word is missing.`;

const WEEK = `# SAFETY FIRST – SPEAKING & VOCABULARY PRACTICE

**Weekly objective**

This week you will practise explaining procedures.

**Important:** Record your speaking activities and send me your audio recordings for feedback.

---

## DAY 1 – VOCABULARY RETRIEVAL & SPEAKING

**Time: 15–20 minutes**

### 1. Vocabulary retrieval

| Category | Words you can use to get started |
|---|---|
| 1. Equipment | Rope, harness, helmet |

**Challenge:** Speak for one minute.

---

## END-OF-WEEK SELF-ASSESSMENT

1. Can you explain a procedure without stopping?

**Your goal for this week:** Speak more, stop less.`;

function sse(res, model, blocks, stop = "end_turn") {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  send("message_start", { type: "message_start", message: { id: "msg_test", type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } });
  let i = 0;
  const next = () => {
    if (i >= blocks.length) {
      send("message_delta", { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 100 } });
      send("message_stop", { type: "message_stop" });
      return res.end();
    }
    const b = blocks[i];
    if (b.type === "text") {
      send("content_block_start", { type: "content_block_start", index: i, content_block: { type: "text", text: "" } });
      const chunks = b.text.match(/[\s\S]{1,120}/g) || [""];
      let k = 0;
      const tick = () => {
        if (k < chunks.length) { send("content_block_delta", { type: "content_block_delta", index: i, delta: { type: "text_delta", text: chunks[k++] } }); return setTimeout(tick, 15); }
        send("content_block_stop", { type: "content_block_stop", index: i }); i++; next();
      };
      tick();
    } else {
      send("content_block_start", { type: "content_block_start", index: i, content_block: b });
      send("content_block_stop", { type: "content_block_stop", index: i }); i++; setTimeout(next, 5);
    }
  };
  next();
}

const log = [];
function start(port = 0) {
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", c => body += c);
    req.on("end", () => {
      const articleBase = `http://${req.headers.host}`;
      if (req.method === "GET" && req.url.startsWith("/article")) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return res.end(`<html><head><title>Avalanche safety explained</title><meta name="description" content="A clear guide."></head><body><nav>menu</nav><article><h1>Avalanche safety explained</h1>${"<p>Mountain guides check the snowpack every morning, read the weather forecast and decide whether a route is safe enough for the group. </p>".repeat(8)}</article><footer>cookie</footer></body></html>`);
      }
      if (req.method === "GET" && req.url.startsWith("/v1/models/")) {
        const id = decodeURIComponent(req.url.split("/v1/models/")[1].split("?")[0]);
        if (/sk-ant-bad/.test(req.headers.authorization || req.headers["x-api-key"] || "")) { res.writeHead(401, { "content-type": "application/json" }); return res.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } })); }
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ type: "model", id, display_name: id.replace("claude-", "Claude ").replace(/-/g, " "), created_at: "2026-10-01T00:00:00Z" }));
      }
      if (req.method === "POST" && req.url.startsWith("/v1/messages")) {
        const j = JSON.parse(body || "{}");
        const content = j.messages.map(m => typeof m.content === "string" ? m.content : JSON.stringify(m.content)).join("\n");
        if (process.env.SUMISURA_MOCK_DUMP) require("fs").writeFileSync(require("path").join(process.env.SUMISURA_MOCK_DUMP, `req-${log.length + 1}.txt`), content);
        log.push({ url: req.url, model: j.model, effort: j.output_config?.effort, fallbacks: j.fallbacks, beta: req.headers["anthropic-beta"], tools: (j.tools || []).map(t => t.type), head: content.slice(0, 80),
          variety: /VARIETY/.test(content), earlierWeeks: /Earlier weeks of this student/.test(content), weekRecipe: /VARIETY FOR THIS WEEK/.test(content) });
        if (j.tools?.some(t => t.type.startsWith("web_search"))) {
          const isVideo = /youtube/i.test(content);
          const results = isVideo
            ? [{ type: "web_search_result", url: "https://www.youtube.com/watch?v=abc123", title: "How mountain guides plan a safe day - YouTube", page_age: "2025-03-01", encrypted_content: "x" }]
            : [{ type: "web_search_result", url: `${articleBase}/article`, title: "Avalanche safety explained", page_age: "2025-05-02", encrypted_content: "x" },
               { type: "web_search_result", url: "https://example.org/other", title: "Other article", page_age: null, encrypted_content: "x" }];
          const json = { results: results.map(r => ({ url: r.url, title: r.title, publish_date: "", excerpt: `About ${r.title}: a short, clear explanation for learners.` })).concat([{ url: "https://invented.example/fake", title: "Invented", excerpt: "should be dropped" }]) };
          return sse(res, j.model, [
            { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "q" } },
            { type: "web_search_tool_result", tool_use_id: "srvtoolu_1", content: results },
            { type: "text", text: JSON.stringify(json) },
          ]);
        }
        if (/Give 3 queries for a short video/.test(content)) return sse(res, j.model, [{ type: "text", text: '```json\n{"video":["mountain guide safety briefing"],"article":["avalanche safety basics"],"video_goal":"a guide explaining","article_goal":"a clear guide"}\n```' }]);
        if (/VIDEO CANDIDATES/.test(content)) return sse(res, j.model, [{ type: "text", text: '{"video":[{"i":0,"why_it":"Parla di sicurezza in montagna.","about":"A guide explains planning."}],"article":[{"i":0,"why_it":"Articolo chiaro.","about":"Snowpack checks."}]}' }]);
        if (/weekly self-study plan|plan of autonomous activities/.test(content)) return sse(res, j.model, [{ type: "text", text: WEEK }]);
        return sse(res, j.model, [{ type: "text", text: SCRIPT }]);
      }
      res.writeHead(404); res.end();
    });
  });
  return new Promise(r => server.listen(port, "127.0.0.1", () => r({ server, port: server.address().port, log })));
}

module.exports = { start };
