// AstroTracker Gallery wrote this file from site.toml [[downloads]]: a download link that always
// gives the newest release of a GitHub repository. Cloudflare Pages runs it (a Pages Function)
// at the link's address and sends the visitor on to the file; GitHub serves the file itself.
// Change site.toml, not this file: every build writes it again.
const LINK = {"repository": "blew676/astrotracker-releases", "file": "AstroTracker-Setup-{version}.exe"};

// How long the newest release's address is remembered (Cloudflare's cache, per data centre),
// and how long GitHub is waited for.
const REMEMBER_S = 300;
const WAIT_MS = 5000;
const ASK = { "User-Agent": "AstroTracker Gallery download link" };
const TAG = /\/releases\/tag\/([A-Za-z0-9._+-]+)$/;

export async function onRequest(context) {
  const { request } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Only GET and HEAD", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  let to = null;
  try {
    to = await newest(context);
  } catch {
    to = null; // GitHub did not answer in time, or answered oddly: its release page instead
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: to || `https://github.com/${LINK.repository}/releases/latest`,
      "Cache-Control": "no-store",
    },
  });
}

// The newest release's file, or null when GitHub does not say which release is newest or that
// release has no such file. GitHub's own /releases/latest leaves out drafts and pre-releases.
async function newest(context) {
  const here = new URL(context.request.url);
  const key = new Request(`${here.origin}${here.pathname}?newest`);
  const cache = globalThis.caches ? globalThis.caches.default : null;
  const kept = cache ? await cache.match(key) : undefined;
  if (kept) return await kept.text();

  const latest = await ask(`https://github.com/${LINK.repository}/releases/latest`);
  const found = TAG.exec(latest.headers.get("Location") || "");
  if (!found) return null;
  const tag = found[1];
  const file = LINK.file.replaceAll("{tag}", tag).replaceAll("{version}", tag.replace(/^v/, ""));
  const url = `https://github.com/${LINK.repository}/releases/download/${tag}/${file}`;
  const there = await ask(url);
  if (!(there.status === 200 || (there.status >= 301 && there.status <= 308))) return null;
  if (cache) {
    const remember = cache.put(
      key,
      new Response(url, { headers: { "Cache-Control": `max-age=${REMEMBER_S}` } }),
    );
    if (context.waitUntil) context.waitUntil(remember);
    else await remember;
  }
  return url;
}

function ask(url) {
  return fetch(url, {
    method: "HEAD",
    redirect: "manual",
    headers: ASK,
    signal: AbortSignal.timeout(WAIT_MS),
  });
}
