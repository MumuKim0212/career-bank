// Forwards /api/* and /auth/* to the backend, so the browser only ever sees this Worker's address.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const proxied = new Request(env.API_ORIGIN + url.pathname + url.search, request);
    // set() overwrites whatever a visitor sent under these names.
    proxied.headers.set("X-Proxy-Secret", env.PROXY_SECRET);
    // Cloudflare replaces CF-Connecting-IP on a Worker's request to another zone.
    proxied.headers.set("X-Client-IP", request.headers.get("CF-Connecting-IP") ?? "");
    return fetch(proxied, { redirect: "manual" }); // the login redirects must reach the browser
  },
};
