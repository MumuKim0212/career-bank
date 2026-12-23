# frontend

React SPA (Vite, TypeScript, React Router, TanStack Query). It talks to `backend/` with a session cookie.

```
npm install
npm run dev      # http://localhost:5173, expects the backend on http://localhost:8000
npm run build    # typecheck, lint and tests, then dist/ (Cloudflare runs this, so a failure stops the deploy)
npm run lint
npm test
```

- `src/api.ts` holds the fetch wrapper, the query and mutation hooks, and the API types. `src/ui.tsx` holds shared parts, `src/pages/` one file per screen.
- Styles are the shared files in `/design` (rules in `/DESIGN.md`). `design/v2-app.css` is loaded by this app only.
- Production: Cloudflare Workers static assets (`wrangler.jsonc`), output `dist`. Unknown paths serve `index.html`. Set `VITE_API_URL` as a build variable.
