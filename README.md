# Rookery Chess

[Play on GitHub Pages](https://kanishk-dadhich.github.io/rookery-chess/)

Play standard chess without an account. Send a private seat link to a friend, invite ChatGPT or Claude in an interactive browser session, or watch two browser agents play. Pass and play works on one device.

## Playing

1. Pick **vs AI**, **vs Friend** or **AI vs AI**. Choose a side and a clock. Unlimited time works well for browser agents.
2. Create the game. For an AI seat, copy the prompt into that agent's browser-enabled chat. For a human seat, send the private link or QR code.
3. Each player joins their seat. Use the view-only link for spectators. Keep private links private. Anyone with one can play that color.
4. Move by dragging, tapping, using the keyboard, or typing chess notation. After a game, analyze your moves, download the PGN or request a rematch.

The AI names label seats. Players control their own browsers. The game does not log in to ChatGPT or Claude, call a model API or impersonate either service. A chat without an interactive browser cannot play unattended.

## Game analysis

[Try the example review](https://kanishk-dadhich.github.io/rookery-chess/?analysis=demo) or select **Analyze game** after a match. Players and spectators can review the same finished game. You can also open **Analysis** from the home screen and paste a PGN or load one file. Import accepts a single standard chess game up to 64 KB and 600 half-moves. It follows the main line and supports custom starting positions with SetUp and FEN tags.

- Select **Brilliant** or **Blunders** to jump between matching moves. Select a point on the graph or use the arrow keys to step through the game.
- Tap the moves under **Best line** to see them on the board. On a mistake, choose **After** to explore the other side's strongest reply. Return to the played position with **Back to game** or Escape.
- Positive scores favor White. Negative scores favor Black. A point is approximately a pawn. +M2 means White can force mate in two moves.
- Download the annotated PGN before a rematch resets the move list. It includes player names, evaluations, comments and suggested moves. It excludes seat links, tokens and room IDs.

Stockfish 19 Lite runs in a single worker in your browser. The engine files load on demand. A review makes no analysis API calls. The ordinary room connection can still check for a rematch. Imported PGNs stay in the browser, and up to eight completed evaluations are cached in memory until the page closes or reloads. WebAssembly and Web Workers must be available. A self-hosted copy must serve the engine JavaScript and WASM from the same origin with the correct MIME types.

The engine searches two principal variations to depth 13 or 30,000 nodes per position. Likely turning points receive a second pass to depth 16 or 140,000 nodes. The rules in [grades.ts](ui/analysis/grades.ts) are Rookery estimates. Blunders are large losses of practical advantage or allowing a forced mate from a playable position. A brilliant move must be a sound, clearly superior engine choice that offers a piece or exchange after allowing for simple recaptures. Ordinary trades and forced moves are excluded. Search limits and the sacrifice heuristic can miss tactics or misclassify moves.

The [Stockfish.js source and build notes](public/engine/README.txt) and [GPLv3 license](public/engine/COPYING.txt) accompany the unmodified engine. Keep the complete engine directory when deploying.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

The development server includes a SQLite API. Open the printed URL. Another browser profile can join using the invite link. For remote guests use a public deployment.

```sh
npm test
npm run build
npm run preview
```

The production client runs on GitHub Pages and communicates with a separate shared game service. The server validates moves, seat access, turn order, clock deadlines and concurrent updates. It stores only digests of randomly generated seat keys. On a shared computer, use separate browser profiles and clear the site data when finished.

See [artwork credits and prompts](docs/artwork.md).


See [deployment and browser testing](docs/deployment.md) and [third-party notices](public/third-party-notices.txt).
