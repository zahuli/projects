# Battleship (LAN, two players)

A browser-based, two-player Battleship game you run on your Mac. The second
player joins from any device on the same WiFi using your Mac's IP address.

## What it does

- Two 10×10 grids per player: **Your fleet** (your ships + incoming shots) and
  **Target grid** (your shots at the enemy). Columns are lettered **A–J**,
  rows numbered **1–10**, so coordinates read like `C4`, `E7`.
- Fleet per player: **2 ships of 3**, **3 ships of 2**, **4 ships of 1** (16 cells).
- Ships may **not touch** — not even diagonally. The placement screen previews
  valid (green) / invalid (red) drops and the server re-checks every fleet.
- A **miss** is marked and passes the turn. A **hit** is reported (and a sunk
  ship is announced by type), and the **same player fires again until they miss**.
- The game ends when one player loses all ships.

## Requirements

- macOS with **Node.js 18+** installed. Check with `node --version`.
  If you don't have it: install from <https://nodejs.org> or `brew install node`.

## Run it

From this folder, in Terminal:

```bash
npm install      # one time — downloads express + socket.io
npm start
```

You'll see output like:

```
  ⚓  Battleship server is running.

  On this Mac:        http://localhost:3000
  On your local WiFi: http://192.168.1.42:3000
```

- Open the **localhost** link on the Mac for player one.
- Send the **WiFi** link (e.g. `http://192.168.1.42:3000`) to player two — they
  open it in any browser on the same network.

Both players enter a name, deploy their fleet (drag-free: click to drop, press
**R** or the Rotate button to turn the ship, or hit **Randomize**), press
**Ready**, and the battle begins.

## Notes

- Only two players can be in a game at once. A third connection is turned away.
- If the macOS firewall prompts you, allow `node` to accept incoming connections,
  otherwise the other device can't reach the server.
- Change the port with `PORT=4000 npm start` if 3000 is taken.
- Use the **Rematch** button after a game to replay with the same captains.
