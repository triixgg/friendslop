# friendslop

A fast arena FPS for private lobbies, 1v1 up to 4v4, that runs in the browser. Friends open a link and play.
The maps, most sounds and most weapons are generated in code. Model files are credited below.

## Run it

```bash
npm install
npm start
```

Open http://localhost:3000, create a lobby and send the invite link. Turn on **Fill with bots** to play alone.
Use Chrome or Edge for raw mouse input. Slide with `C`, or go fullscreen before using `Ctrl` (outside fullscreen, `Ctrl+W` closes the tab).

## Playing with friends online

Everyone connects to one Node server, so **put it near your group**; distance is most of your ping.

- **Same network:** share the "same network" address printed at startup.
- **Small cloud server (best):** any host that runs a Docker container and supports WebSockets. The `Dockerfile` is ready and the port comes from `PORT`. Run exactly **one** instance, because lobbies live in memory.
- **Your own PC:** forward TCP port 3000 on your router, or use a tunnel (which adds some ping).

Serve it over HTTPS when it isn't localhost. Browsers limit the invite-copy button, raw mouse input and Ctrl capture on plain HTTP. Most container hosts give you HTTPS automatically.

## Movement

- Run and hold **crouch** to slide. Slides get a speed boost (short cooldown) and gain speed downhill.
- **Jump out of a slide** to carry its speed through the air. Landing sheds part of it, and every jump needs its own press.
- You can bend your path in the air, but you can't gain speed there.
- Hold **jump and forward** into a ledge to mantle.

## Maps

Saltmarket is the big one, for 3v3 and 4v4. The others suit smaller teams. If a computer struggles, set **Map detail** to Low in the video settings.

## Health and damage

- 250 health. Automatic primaries take about a second of body shots to kill; most headshots do about 1.5x.
- Being hit only lowers health: no slow, flinch, screen shake, knockback or screen tint.
- Every kill instantly refills your health, in every mode. Nothing else heals.

## Gunplay

- Hip fire is accurate for everything but the shotgun and the sniper, even while moving or jumping. Aiming adds zoom and removes the last bit of spread.
- There is no visual recoil: the gun stays put when it fires, and shots always go to the centre of the screen.
- Every gun except the sniper can use iron sights, a holo or a red dot. Pick them under your loadout, even mid-match.
- The view climbs gently as you fire and settles into a sway you can learn. Pull down to hold it.
- You keep 88% of your speed while aiming, so strafe, hop and duck through fights.

## Where things are

| Change this | Here |
| --- | --- |
| Gun stats | `shared/weapons.js` |
| Gun model files | `client/gunmodels.js` |
| Movement feel | `MOVE` in `shared/sim.js` |
| Maps | `shared/maps.js` (layout), `client/dressing.js` (detail), `client/surfaces.js` (textures) |
| Player model and poses | `client/character.js`, `scripts/prepare-runner.js` |
| Sounds | `client/synth.js`; `node scripts/sound-reel.js out.wav` renders a preview. Hit markers: files in `client/assets`, listed in `client/audio.js` |
| In-match display | `client/hud.js`, `client/style.css` |
| Lobby options | `shared/rules.js` |
| Default keybinds and settings | `client/settings.js` |

## Credits

- Wasp: ["Mp5"](https://sketchfab.com/3d-models/mp5-fa9b8914fda34acb9a54fa64e99d5608) by [Long Nguyễn](https://sketchfab.com/LongNguyen89), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Realigned, relit, and shown without its iron sights when an optic is fitted; the file itself is unmodified.
- Players: ["Player model"](https://sketchfab.com/3d-models/player-model-da670d71c2dc4b3387fa67a7c53c1665) by [Just8](https://sketchfab.com/Just8), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Recoloured per team with the red removed, HQ logo added, simplified, and skinned to a skeleton by `scripts/prepare-runner.js`.

## How the netcode works

The server decides everything, at 60 updates a second. Client and server run the same 120 Hz movement and weapon code (`shared/sim.js`), so your own actions show instantly and are checked afterwards. Other players are drawn a few hundredths of a second in the past, and the server rewinds up to 300 ms to judge each shot by what the shooter saw. Traffic uses WebSockets (TCP), which works everywhere but can hitch on connections that lose packets.

```bash
npm test
```

`npm run build:solo` writes `dist/`, a static bots-only version that runs the match inside the page. It's for quick testing; playing with friends needs the server.
