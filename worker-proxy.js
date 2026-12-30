// AutoClaw 登录中转 Worker：把 /userapi/* 转发到 autoglm-api.autoglm.ai，并补 CORS。
// 背景：用户浏览器直连 autoglm-api.autoglm.ai 失败（Failed to fetch），
//       而 Cloudflare 边缘可达，故由 Worker 中转。
// 只允许 /userapi/ 路径，避免被当成通用代理。

const TARGET = "https://autoglm-api.autoglm.ai";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Max-Age": "86400",
};

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }
    if (!url.pathname.startsWith("/userapi/")) {
      return new Response(JSON.stringify({ error: "only /userapi/* is proxied" }), {
        status: 404,
        headers: { "Content-Type": "application/json", ...CORS },
      });
    }
    const headers = new Headers(request.headers);
    for (const h of ["host", "cf-connecting-ip", "cf-ipcountry", "x-forwarded-for", "x-real-ip", "content-length"]) {
      headers.delete(h);
    }
    let resp;
    try {
      resp = await fetch(TARGET + url.pathname + url.search, {
        method: request.method,
        headers,
        body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      });
    } catch (e) {
      return new Response(JSON.stringify({ error: "upstream fetch failed: " + (e && e.message) }), {
        status: 502,
        headers: { "Content-Type": "application/json", ...CORS },
      });
    }
    const out = new Headers(resp.headers);
    for (const [k, v] of Object.entries(CORS)) out.set(k, v);
    out.delete("content-encoding");
    out.delete("content-length");
    return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: out });
  },
};
