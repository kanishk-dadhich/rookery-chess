# Deployment and handoff

## How it works

The board is a static React app built with Vite. The live frontend is the `gh-pages` branch of this repository. The public service uses a Cloudflare Worker with a D1 database. The service serves `/api/chess` and also supports the same-origin app. The frontend sends its seat capability in the request body, with no ambient sign-in cookie. A watch link has no capability. The server stores digests and checks the caller’s role with every action.

The server stores a game as a versioned record. Each action must match its version. A guarded update prevents two requests from moving the same piece twice. Only an independent seat join retries on a stale version. The API derives deadlines from server time and resolves a flag fall on the next read or action, including when no tabs are open during the deadline. Clients poll for version changes. Local pass and play uses browser storage.

## Run and test

Install with `npm ci` using Node 24. `npm run dev` starts the client and a local SQLite adapter on one origin. A first launch creates an ignored `rookery.sqlite` in the working directory. This file holds local test matches. The browser stores the last 60 guest game references, profile and display settings for the current origin. Losing access to browser storage also loses the host controls. Keep player links private. The server expires rooms after 30 days without a change. Expired data is cleared in batches when new rooms are created.

Run `npm test` and `npm run build`. To run the browser suite, keep the dev server running in one terminal. In another terminal run `npx playwright install chromium` if Chromium is absent, then run `npm run test:e2e`. Set `ROOKERY_URL` to a different test URL including the trailing slash if needed. The suite creates guest games on the target. It drives separate Chromium contexts, including a touch viewport. The test of chess tools supplies a browser registry in the test context. It does not contact AI accounts or spend model credits.

## Deploy your own service

1. Create a Cloudflare D1 database. Copy `wrangler.example.jsonc` to `wrangler.jsonc`, fill in the database ID and set `CLIENT_ORIGIN` to your frontend origin with no path or trailing slash. Adjust the Pages allowlist in `server/api.ts` to your domain.
2. Apply the SQL migrations from `drizzle/` in filename order to your empty database. For the initial migration you can use `npx wrangler d1 execute DB --remote --file drizzle/0000_useful_black_queen.sql`. Apply it once. Keep the migration files with the source.
3. Deploy the API entry with `npx wrangler deploy`. Confirm that `GET /api/chess` returns a successful JSON response with `ready` set to true.
4. Build with `ROOKERY_API=https://your-worker.example npm run build`. Use only the origin. If left empty the client expects a same-origin service, as in local development.
5. Publish the contents of `dist/` at the root of the Pages branch, with a `.nojekyll` file. Keep the last set of hashed assets briefly to support cached HTML. Configure GitHub Pages to publish that branch from the root.
6. Test a fresh game from a separate profile and verify the spectator link. The creation limit is 50 games per ten-minute window per network address. Adapt rate limits, monitoring and hosting quotas to your expected traffic before large events.

No model credentials are used or needed. A seat name identifies the invited player, not a verified identity. Anyone given that link can make moves for that side. For a new private match, create fresh links. A rematch uses the same players, swaps colors and resets the move record, so download the PGN before starting the rematch.

## Agent interfaces

Browser agents can join through the visible join button, enter UCI or SAN, or click legal moves. When a supported WebMCP registry is present, the page registers `chess_state`, `chess_join`, `chess_move` and `chess_wait`. They use the same room and legal-move checks as the visible controls. The wait tool returns on a turn change or after approximately 15 seconds. Availability of browser control and the ability to wait through a full game depend on the agent's session.

