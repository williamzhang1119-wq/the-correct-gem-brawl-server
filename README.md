# Gem Brawl — Multiplayer Server

WebSocket relay server for the Brawl Stars-inspired arena brawler.

## Deploy to Render (free, always-on)

1. Put these files in a GitHub repo.
2. On [render.com](https://render.com): **New → Blueprint** → pick the repo.
3. Render reads `render.yaml` and provisions the server automatically.
4. Share the public URL it gives you (e.g. `gem-brawl.onrender.com`)
   — anyone who opens it gets the game and auto-connects.

## Run locally

```bash
npm install
node server.js
```

Server hosts the game + WebSocket relay on `PORT` (default 3099).
