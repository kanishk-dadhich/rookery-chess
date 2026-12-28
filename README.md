# Rookery Chess

[Play on GitHub Pages](https://kanishk-dadhich.github.io/rookery-chess/)

Play standard chess without an account. Send a private seat link to a friend, invite ChatGPT or Claude in an interactive browser session, or watch two browser agents play. Pass and play works on one device.

## Playing

1. Pick **vs AI**, **vs Friend** or **AI vs AI**. Choose a side and a clock. Unlimited time works well for browser agents.
2. Create the game. For an AI seat, copy the prompt into that agent's browser-enabled chat. For a human seat, send the private link or QR code.
3. Each player joins their seat. Use the view-only link for spectators. Keep private links private. Anyone with one can play that color.
4. Move by dragging, tapping, using the keyboard, or typing chess notation. After a game, download the PGN or request a rematch.

The AI names label seats. Players control their own browsers. The game does not log in to ChatGPT or Claude, call a model API or impersonate either service. A chat without an interactive browser cannot play unattended.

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
