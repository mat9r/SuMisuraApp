// Lettura di una pagina web direttamente da questo PC (gratuita, senza Claude):
// titolo e testo principale di un articolo; titolo, durata e descrizione di un video YouTube.
const { net } = require("electron");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", eacute: "é", egrave: "è", agrave: "à", ograve: "ò", ugrave: "ù", igrave: "ì" };
function decode(s) {
  return String(s || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENT[e.toLowerCase()] ?? m;
  });
}
const meta = (html, name) => {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, "i"), tag = (html.match(re) || [])[0] || "";
  return decode((tag.match(/content=["']([^"']*)["']/i) || [])[1] || "").trim();
};

function htmlToText(html) {
  let h = String(html);
  h = h.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|svg|template|iframe|form|button|select)\b[\s\S]*?<\/\1>/gi, " ");
  const pick = tag => { const m = h.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i")); return m ? m[1] : null; };
  let body = pick("article") || pick("main") || pick("body") || h;
  body = body.replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " ");
  body = body.replace(/<h[1-6][^>]*>/gi, "\n\n## ").replace(/<\/(p|div|section|h[1-6]|li|tr|blockquote|figure|ul|ol|table)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ");
  return decode(body).replace(/[ \t\f\v ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n")
    .split("\n").filter(l => l.trim().length > 1 || l === "").join("\n").trim();
}

const fmtDur = s => { s = +s || 0; const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`; };

async function get(url, extraHeaders = {}) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await net.fetch(url, { signal: ctrl.signal, redirect: "follow", headers: { "User-Agent": UA, "Accept-Language": "en-GB,en;q=0.9,it;q=0.8", Accept: "text/html,application/xhtml+xml,*/*;q=0.8", ...extraHeaders } });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    if (!/text\/html|xhtml|text\/plain/i.test(type)) return null;
    return (await res.text()).slice(0, 3_000_000);
  } catch { return null; } finally { clearTimeout(t); }
}

// Restituisce il formato dei risultati che la pagina si aspetta dal connettore di ricerca web.
async function readUrl(url) {
  if (!/^https?:\/\/\S+$/i.test(url)) return null;
  const isYT = /(^|\.)youtube\.com$|(^|\.)youtu\.be$/i.test(new URL(url).hostname);
  if (isYT) {
    // Il cookie evita la pagina di consenso che YouTube mostra in Europa.
    const html = await get(url, { Cookie: "SOCS=CAI; CONSENT=YES+1" });
    let title = "", desc = "", len = 0;
    if (html) {
      const m = html.match(/ytInitialPlayerResponse\s*=\s*(\{[\s\S]+?\});\s*(?:var\s|<\/script>)/);
      if (m) { try { const v = JSON.parse(m[1]).videoDetails || {}; title = v.title || ""; desc = v.shortDescription || ""; len = +v.lengthSeconds || 0; } catch {} }
      title ||= meta(html, "og:title"); desc ||= meta(html, "og:description");
    }
    if (!title) return null;
    const head = len ? `0:00 / ${fmtDur(len)}\n\n` : "";
    return { url, title, publish_date: "", excerpts: [`${head}## Description\n${desc}`.trim()] };
  }
  const html = await get(url);
  if (!html) return null;
  const title = meta(html, "og:title") || decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").trim();
  const description = meta(html, "og:description") || meta(html, "description");
  const text = htmlToText(html);
  const full = [description, text].filter(Boolean).join("\n\n").slice(0, 20000);
  return { url, title, publish_date: meta(html, "article:published_time").slice(0, 10), excerpts: [full], full_content: full };
}

module.exports = { readUrl };
