# friendslop

A fast arena FPS for private lobbies, 1v1 up to 4v4, that runs in the browser. Friends open a link and play.
The maps and most sounds are generated in code. Model, texture and sound files are credited below.

## Run it

```bash
npm install
npm start
```

Open http://localhost:3000 and you are standing in your own lobby.

- **Lobby** shows the code to share, a button for a new code, and a place to type a friend's code.
- **Team settings** has the team colors. The host can drag players between teams; dropping someone on another player swaps the two.
- **Match settings** has the map, mode, time of day and rules. Turn on **Fill with bots** to play alone.
Use Chrome or Edge for raw mouse input. Slide with `C`. Hold left `Ctrl` for silent walk: you move at walking speed and nobody, you included, hears your movement. Go fullscreen before using `Ctrl` (outside fullscreen, `Ctrl+W` closes the tab).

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
- Hold **jump and forward** at a window sill, a crate or a wall to grab the edge and pull yourself up. Edges up to 2.15 m above where you jumped, just over your head, are in reach. You can't shoot until you are over it.

## Maps

Saltmarket is the big one for team fights and rounds, for 3v3 and 4v4. The others suit smaller teams. Switchyard is used for search and destroy only: a hill town with site A at the top, site B 8 m lower at the other end, about 20 seconds between them, and two- and three-storey houses with windows over both.

The host picks **day or night** in the match settings. Night has moonlight, lit windows and lamps; it looks the same to everyone in the match.

**Graphics quality** (video settings) has three steps. High adds contact shadows, glow and reflections. Medium drops the contact shadows. Low keeps the same walls and cover and is much lighter; it applies from the next match. **Automatic resolution** draws a little smaller when a computer can't keep up.

## Search and destroy

One attacker starts with the bomb and has two minutes to plant it on A or B (hold `F` inside the painted area). Once it's planted, the defenders have 40 seconds to defuse it. If time runs out before a plant, the defenders win the round. Kills still refill your health, but there are no respawns until the next round. Bots can plant and defuse.

Attackers see the planted bomb on the minimap. A defender sees it there only after having it in view from within 10 metres, and never gets a marker over the bomb itself.

### HUD

Under Settings > HUD you can set the size of the HUD, how solid it is (with separate settings for enemy and teammate health bars), and under Settings > Colours, or Colours at the top of the lobby, the colour of the menus and HUD, together or apart. Team colours belong to the lobby.

## Minimap

Top left, drawn from the real map when a match starts. Under Settings > HUD: zoom 1 (the whole map) to 10 (just around you), keep yourself in the middle or move across the map, and turn with your view.

## Teams

Team Alpha and Team Bravo. The host can set each team's color in the lobby; suits, the scoreboard and the markers all follow.

## Health and damage

- 250 health. Automatic primaries take about a second of body shots to kill; most headshots do about 1.5x.
- Being hit only lowers health: no slow, flinch, screen shake, knockback or screen tint.
- Every kill instantly refills your health, in every mode. Nothing else heals.

## Gunplay

- Hip fire is accurate for everything but the shotgun and the sniper, even while moving or jumping. The sniper only shoots straight when you are scoped in **and** standing still; a red ring in the scope shows how far it can stray. Aiming adds zoom and removes the last bit of spread.
- While you run, big guns are carried low by the body; the MP5K and the pistols go straight up in the right hand. The crosshair stays clear either way.
- The gun gives a tiny bounce with each shot. It is only for looks: the sight stays on the target and shots always go to the centre of the screen.
- A grenade does 200 damage within 1 m, 150 at 2 to 3 m and 75 from 5 m out to 6 m, where it stops. Your own does 40% of that to you.
- Every gun except the sniper can use iron sights, a holo or a red dot. Pick them under your loadout, even mid-match.
- The ARX-250 carries two 30-round magazines clamped together. Changing to the second takes 0.4 s; once both are used, a full reload takes 1.2 s. The small number beside your ammo is what is left in the other one.
- The view climbs gently as you fire and settles into a sway you can learn. Pull down to hold it.
- You keep 88% of your speed while aiming, so strafe, hop and duck through fights.

## Where things are

| Change this | Here |
| --- | --- |
| Gun stats | `shared/weapons.js` |
| Gun model files | `client/gunmodels.js`, `scripts/prepare-gun.js`, `scripts/prepare-pistol.js` |
| Movement feel | `MOVE` in `shared/sim.js` |
| Maps | `shared/maps.js` (layout), `client/dressing.js` (detail), `client/arena.js` (windows, roofs, murals, stadium), `client/surfaces.js` (materials) |
| Light, sky and screen effects | `client/world.js`, `client/sky.js`, `client/post.js` |
| Pictures in `client/assets/tex` | `scripts/prepare-textures.py`, `scripts/prepare-sky.py`, `scripts/prepare-mural.js` |
| Player model and poses | `client/character.js`, `scripts/prepare-runner.js` |
| Sounds | `client/synth.js`; `node scripts/sound-reel.js out.wav` renders a preview. Hit markers: files in `client/assets`, listed in `client/audio.js`. Steps on metal: `scripts/prepare-steps.py` |
| In-match display | `client/hud.js`, `client/style.css` |
| Lobby options | `shared/rules.js` |
| Default keybinds and settings | `client/settings.js` |

## Credits

- MP5K: ["Mp5"](https://sketchfab.com/3d-models/mp5-fa9b8914fda34acb9a54fa64e99d5608) by [Long Nguyễn](https://sketchfab.com/LongNguyen89), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Realigned, relit, and shown without its iron sights when an optic is fitted; the file itself is unmodified.
- Players: ["Player model"](https://sketchfab.com/3d-models/player-model-da670d71c2dc4b3387fa67a7c53c1665) by [Just8](https://sketchfab.com/Just8), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Recoloured per team with the red removed, HQ logo added, simplified, and skinned to a skeleton by `scripts/prepare-runner.js`.
- VK-47: ["AR15"](https://sketchfab.com/3d-models/ar15-4728f22de29a43a3bc222f8389005ca2) by TORI106, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Simplified, realigned and repacked by `scripts/prepare-gun.js`.
- M-12 Riot: ["YJ12-3 Tactical Shotgun (Modernized Type 97-2)"](https://sketchfab.com/3d-models/yj12-3-tactical-shotgunmodernized-type-97-2-de4b7fbea19b44dea56573a854b6b569) by SpinningBolt, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Simplified, realigned and repacked. **Non-commercial only:** replace it before making money with this game.
- P-19: "Glock 19 Gen 6" by AisuruArmy (Sketchfab Standard licence), and a gunshot tagged "SFX Producer". Neither may be passed on as a file, so they are **not in this repository**. Put them in `client/assets/licensed/` as `pistol.glb` and `pistol-shot.wav` (`scripts/prepare-pistol.js` makes the first). Without them the game uses a built-in pistol and sound.
- Steps on metal: "Footsteps on metal floor" by freesound_community on [Pixabay](https://pixabay.com/sound-effects/), [Pixabay licence](https://pixabay.com/service/license-summary/), cut into single steps.
- Wall and floor materials: scans from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), CC0.

## How the netcode works

The server decides everything, at 60 updates a second. Client and server run the same 120 Hz movement and weapon code (`shared/sim.js`), so your own actions show instantly and are checked afterwards. Other players are drawn a few hundredths of a second in the past, and the server rewinds up to 300 ms to judge each shot by what the shooter saw. Traffic uses WebSockets (TCP), which works everywhere but can hitch on connections that lose packets.

```bash
npm test
```

`npm run build:solo` writes `dist/`, a static bots-only version that runs the match inside the page. It's for quick testing; playing with friends needs the server.

Lettering is Saira and Saira Semi Condensed by The Saira Project Authors (SIL Open Font License 1.1). The logo, crown and paint in `client/assets/brand` come from the project owner's own artwork.
