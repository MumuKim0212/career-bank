// Forwards /api/* and /auth/* to the backend, so the browser only ever sees this Worker's address.
// Names the wrong secret, never its value: an uncaught exception only shows "error code: 1101".
function configError(env) {
  if (!URL.canParse(env.API_ORIGIN)) return "API_ORIGIN is not set or is not a full https:// address";
  if (!/^[\x20-\x7e]+$/.test(env.PROXY_SECRET ?? "")) return "PROXY_SECRET is not set or has a line break or non-ASCII characters";
}

export default {
  fetch(request, env) {
    const detail = configError(env);
    if (detail) return Response.json({ detail }, { status: 500 });
    const url = new URL(request.url);
    const proxied = new Request(env.API_ORIGIN + url.pathname + url.search, request);
    // set() overwrites whatever a visitor sent under these names.
    proxied.headers.set("X-Proxy-Secret", env.PROXY_SECRET);
    // Cloudflare replaces CF-Connecting-IP on a Worker's request to another zone.
    proxied.headers.set("X-Client-IP", request.headers.get("CF-Connecting-IP") ?? "");
    return fetch(proxied, { redirect: "manual" }); // the login redirects must reach the browser
  },
};
