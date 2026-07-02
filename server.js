// Gem Brawl  multiplayer relay server
//   npm install ws
//   node server.js
//
// Serves the game + WebSocket relay on one port.
// For global access:  ngrok http 3099   (or deploy to Railway/Render/Fly.io)

const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3099;

// ---- tiny static file server (serves index.html) ----
const MIME = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };

const server = http.createServer((req, res) => {
  if (req.url === "/health") { res.writeHead(200); res.end("OK"); return; }
  let file = req.url === "/" ? "/index.html" : req.url;
  const ext = path.extname(file);
  const mime = MIME[ext] || "application/octet-stream";
  const filePath = path.join(__dirname, file);
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end("Not found"); return; }
    res.writeHead(200, { "Content-Type": mime });
    res.end(data);
  });
});

// ---- WebSocket relay on same HTTP server ----
const wss = new WebSocketServer({ server });

console.log(" Gem Brawl  http://localhost:" + PORT);
console.log(" For global play:  ngrok http " + PORT);

// ---- room state ----
const rooms = new Map();        // roomCode -> Set<ws>
const playerIds = new Map();    // ws -> { room, id }
const nextId = (() => { let n = 0; return () => "p" + (++n); })();
const roomBrawlers = new Map(); // roomCode -> Map<ws, brawlerId>

function code() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

function send(ws, obj) {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function broadcast(room, obj, exclude) {
  const peers = rooms.get(room);
  if (!peers) return;
  for (const ws2 of peers) {
    if (ws2 !== exclude) send(ws2, obj);
  }
}

function roomPlayers(room) {
  const peers = rooms.get(room);
  if (!peers) return [];
  const list = [];
  for (const w of peers) {
    const info = playerIds.get(w);
    if (info) list.push({ id: info.id });
  }
  return list;
}

wss.on("connection", (ws) => {
  let myRoom = null;

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (e) { return; }

    if (msg.type === "create") {
      let room;
      do { room = code(); } while (rooms.has(room));
      rooms.set(room, new Set([ws]));
      myRoom = room;
      const id = nextId();
      playerIds.set(ws, { room, id });
      if (!roomBrawlers.has(room)) roomBrawlers.set(room, new Map());
      send(ws, { type: "created", room, id, players: roomPlayers(room) });
    }

    else if (msg.type === "join") {
      const room = (msg.room || "").toUpperCase().trim();
      if (!rooms.has(room)) {
        send(ws, { type: "error", msg: "Room not found." });
        return;
      }
      const peers = rooms.get(room);
      if (peers.size >= 6) {
        send(ws, { type: "error", msg: "Room is full (max 6)." });
        return;
      }
      peers.add(ws);
      myRoom = room;
      const id = nextId();
      playerIds.set(ws, { room, id });
      if (!roomBrawlers.has(room)) roomBrawlers.set(room, new Map());
      send(ws, { type: "joined", room, id, players: roomPlayers(room) });
      broadcast(room, { type: "playerJoined", id, room }, ws);
    }

    else if (msg.type === "brawler") {
      const info = playerIds.get(ws);
      if (!info) return;
      const map = roomBrawlers.get(info.room) || new Map();
      map.set(ws, msg.brawlerId);
      roomBrawlers.set(info.room, map);
      broadcast(info.room, { type: "brawler", id: info.id, brawlerId: msg.brawlerId });
    }

    else if (msg.type === "state") {
      const info = playerIds.get(ws);
      if (!info) return;
      broadcast(info.room, { type: "state", id: info.id, data: msg.data }, ws);
    }

    else if (msg.type === "bullet") {
      const info = playerIds.get(ws);
      if (!info) return;
      broadcast(info.room, { type: "bullet", id: info.id, data: msg.data }, ws);
    }

    else if (msg.type === "event") {
      const info = playerIds.get(ws);
      if (!info) return;
      broadcast(info.room, { type: "event", id: info.id, data: msg.data });
    }

    else if (msg.type === "ready") {
      const info = playerIds.get(ws);
      if (!info) return;
      broadcast(info.room, { type: "ready", id: info.id });
    }

    else if (msg.type === "start") {
      const info = playerIds.get(ws);
      if (!info) return;
      const peers = rooms.get(info.room);
      if (!peers) return;
      const ids = Array.from(peers).map(w => playerIds.get(w) && playerIds.get(w).id).filter(Boolean);
      broadcast(info.room, { type: "start", host: ids[0] });
    }
  });

  ws.on("close", () => {
    const info = playerIds.get(ws);
    if (info && info.room) {
      const peers = rooms.get(info.room);
      if (peers) {
        peers.delete(ws);
        broadcast(info.room, { type: "playerLeft", id: info.id }, ws);
        if (peers.size === 0) {
          rooms.delete(info.room);
          roomBrawlers.delete(info.room);
        }
      }
    }
    playerIds.delete(ws);
  });

  ws.on("error", () => {});
});

server.listen(PORT);
