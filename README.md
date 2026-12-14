# The Line

Your world is a line. You are a wave on it, and the end of the line is coming.

*The Line* is a browser game drawn entirely in glowing vector strokes, at the screen's native resolution, with keyboard, mouse, joypad and touch controls. Nothing is a sprite: the hero, the enemies and the ground are one vibrating string, simulated with the wave equation.

![The title screen](docs/images/title.png)

**Play it:** <https://skepticowl.github.io/the-line/>. On a phone it can also be [installed as an app](#on-a-phone).

## Contents

- [Run it](#run-it)
- [How to play](#how-to-play): [on a phone](#on-a-phone)
- [The editors](#the-editors): [difficulty editor](#difficulty-editor), [animation lab](#animation-lab), [keyframe editor](#keyframe-editor), [boss editor](#boss-editor)
- [Online scoreboard](#online-scoreboard)
- [Project layout](#project-layout)
- [Commands](#commands)
- [Contributing, credits and license](#contributing)

## Run it

**To just play or test**, open the link above. It always runs the latest version of `main`, and needs no install. Bugs and impressions go in [the issues](https://github.com/skepticowl/the-line/issues/new/choose).

**To work on it**, you need [Node.js](https://nodejs.org) 20 or newer:

```bash
git clone https://github.com/skepticowl/the-line.git
cd the-line
npm install
npm start
```

`npm start` opens the game in your browser. Edits to the code show up as soon as you save.

**To test on a phone**, run `npm run phone` and open the `Network:` address it prints, with the phone on the same Wi-Fi. Use this on networks you trust: anyone on the network can reach the dev server while it runs.

**To start at a later level**, add `?level=N` to the address, for example `?level=10` to go straight to the boss, or `?level=4` to see the boss's first visit, which comes once you have scored 100 points (half of level 4). The score starts at 0, and the level takes as many points as it does in a full game. It lasts for that page only and saves nothing.

**To start bigger**, add `?size=N` (1 to 3, the biggest he grows), for example `?level=9&size=3`. He starts every game that many sizes up: each size is one more hit he can take, and points count more. Like `?level`, it lasts for that page only and saves nothing.

**To check performance on a device**, add `?perf` to the address. The top left corner then shows the frame rate, whether the game draws on every refresh or every other one, the resolution it settled on, whether it went lite, whether it takes the browser for a TV, whether the music is light or has dropped layers because the sound couldn't keep up, and the last key pressed. Add `?lite` to start in the lightest mode, to compare, and `?cpu` to draw without the GPU, as a TV's browser may, to find what is slow.

## How to play

Keep walking right. The end of the line crumbles in behind you, faster every level, so every stop costs ground. The gauge under your size counter shows how much lead is left.

On a computer, CONTROL in the menu picks the keyboard, the mouse or the joypad (the keyboard and the mouse never play together), and the keys and the joypad's buttons can be changed there; on a TV, CONTROL shows what the remote's buttons do, and ← → switches to the joypad to change its buttons. The defaults:

| Action | Keyboard | Joypad | Mouse | Touch | LG TV remote |
| --- | --- | --- | --- | --- | --- |
| Walk | ← → or A D | D-pad or left stick | Point left or right of Wavell | Left thumb, sideways | ← → |
| Go through the line | Towards it: ↓ or S on top, ↑ or W underneath | Towards it | Point to the other side of the line | Left thumb, towards it | Towards it (↑ ↓) |
| Float | Away from it: ↑ or W on top, ↓ or S underneath | Away from it | Wheel away from the line (up on top, down underneath); the bubble then follows the pointer | Left thumb, away from it | Away from it (↑ ↓) |
| Pull | X or Ctrl | X | Right click | Right thumb, swipe sideways | CH − (or green) |
| Wipe | Z, Shift or Space | A | Left click | Right thumb, swipe up or down | CH + (or red) |
| Mute | M | | Speaker icon | Speaker icon | |
| Fullscreen | F (also in the installed app on a computer) | | Corners icon | Corners icon, under the audio icon (not in the installed app on a phone, which is fullscreen already) | |
| Nostalgia (low resolution look) | N | | Checkerboard icon | Checkerboard icon | |
| Pause | P | Start | Middle click (or P) | | OK or Play, or Back |
| Back to the start screen | Esc | Back | Esc | | Back, while paused |

In the menu, ↑ goes to the line behind and ↓ to the one before, round and round; Enter (or a wipe or a pull, or A) picks the line at the front: Wavell pulls it in, and that opens it. On a phone, swipe up or down and tap.

The one rule to remember: **pull in what is close on your side, wipe what is on the other.** The wrong attack feeds a creature and it grows. Each enemy is explained the first time it appears. [docs/RULES.md](docs/RULES.md) lists every rule with its numbers: controls, enemies, scoring, levels, music and the beat. [docs/DESIGN.md](docs/DESIGN.md) explains the design behind them.

Every screen shows the same play area, 16:9 and 356x200 world units, so nobody sees further ahead than anyone else. Whatever it doesn't fill stays empty around it.

### On a phone

Hold the phone sideways for the biggest view; held upright, the view grows taller around the same play area, with the thumb controls below. The corners icon goes fullscreen, except on iPhones, which don't allow it for web pages.

To install the game as an app, which also lets it play offline:

- **Android and desktop Chrome or Edge:** press **install app** on the start screen. If it isn't there, use the browser's menu.
- **iPhone and iPad:** press **install app** to see the steps: open the Share menu, then Add to Home Screen.

### On an LG TV

Open the game in the TV's web browser, or install the TV app (below). A Bluetooth joypad plays best; the remote works too, as in the table above. Back pauses instead of leaving the game.

The TV app is in `webos/`: it only opens the hosted game with `?tv`, so it is always the latest version. To put it on the TV:

1. Install **Developer Mode** from the LG Content Store, sign in with an LG developer account, and turn on Dev Mode and the Key Server. It lasts 50 hours and can be extended from the app.
2. On the computer, add the TV once and make it the default device, with the IP that Developer Mode shows and any name you like (here `LG TV`):
   `npx -p @webos-tools/cli@3.2.6 ares-setup-device -a "LG TV" -i "host=TV_IP" -i "port=9922" -i "username=prisoner"`, then
   `npx -p @webos-tools/cli@3.2.6 ares-setup-device -f "LG TV"`.
   Then get its key with `npx -p @webos-tools/cli@3.2.6 ares-novacom --device "LG TV" --getkey`, typing the passphrase Developer Mode shows. If that fails to get the key, turn Key Server off and on with the Developer Mode app on screen, and try again at once.
3. Run `npm run webos`, then `npm run webos:install`. The Line shows up with the TV's apps.

A Developer Mode app drops what it installed when its session runs out, and so does reinstalling Homebrew Channel or Developer Mode. To put The Line back, with Dev Mode Status ON on the TV, double-click `install-lg-tv.bat` (Windows). It checks that the TV answers, and if its key has changed, it asks you to turn Key Server on and type the passphrase to fetch the new one. Then it packages, installs and starts the app.

### On Android TV

On an NVIDIA Shield or another Android TV, play with a joypad. The app in `android/` opens the hosted game, like the LG one, so it is always the latest version. It turns the joypad into the game's keys, because Android's web view may not pass a joypad to the page: the d-pad and the left stick move, A wipes, X pulls, Start pauses and carries on, and B goes to the menu from the pause. The game names those buttons in its hints (it is opened with `?pad`), and they can't be rebound. FLATTEN on the menu closes the app; an app installed before that came in needs `npm run android:install` again for it.

To put it on the TV:

1. On the TV, turn on Developer options (Settings → Device Preferences → About, press Build 7 times), then **Network debugging** in Developer options, and note the address it shows.
2. On the computer you need a JDK and the Android SDK command-line tools, with `sdkmanager "platforms;android-34" "build-tools;34.0.0" "platform-tools"`. No Android Studio or Gradle.
3. Connect with `adb connect <address>` and allow it on the TV (tick Always allow).
4. Run `npm run android:install`. The Line shows up on the TV's home screen. It is a normal app: it stays until uninstalled.

## The editors

The game comes with two editors, each running the real game inside a page. They change the numbers the game reads, so what you see is what ships.

| | Difficulty editor | Animation lab |
| --- | --- | --- |
| **Open with** | `npm run difficulty` | `npm run lab` |
| **Page** | `/difficulty.html` | `/lab.html` |
| **From the game** | Dev box on the start screen: settings | Dev box on the start screen: editor |
| **For** | How hard the game is, level by level | How things move and feel |
| **Edits** | [`src/data/difficulty.json`](src/data/difficulty.json) | [`src/data/anim.json`](src/data/anim.json), [`src/data/boss.json`](src/data/boss.json) and the numbers in [`src/data/tune.ts`](src/data/tune.ts) |

The dev box is hidden: double-click or double-tap the version number, bottom right of the start screen, to show it, and again to hide it.

When you run them from `npm run ...`, Save writes the file in your checkout, so the change appears in `git diff` like any other and goes into a pull request. A running game picks it up without reloading.

Both editors also work on the [hosted version](https://skepticowl.github.io/the-line/difficulty.html), where there is no dev server to write to. There, Save copies the JSON to your clipboard instead: paste it into an issue, and a developer can put it in the file.

### Difficulty editor

![The difficulty editor](docs/images/difficulty.png)

The game runs on the left and every difficulty number sits on the right. Play while you change them. Most changes apply at once, and speeds and growth times apply from the next enemy.

**Reading the panel.** Anything that gets harder with level is a *ramp* of three numbers: its value at level 1, what each level adds, and a limit. Under each ramp a curve shows it from level 1 to 15, with a dot on the level being played.

| Group | What it controls |
| --- | --- |
| End of the line | Crumble speed, the most lead Wavell can build up, the pause after a respawn |
| One at a time | Up to which level threats come one at a time, and the clear line between them |
| Sinepede, Worm, Disturchin, Bubble Burst | Speed, how often they come, when they first appear. Also: the Sinepede's segments and its clock rate while Wavell stands, the Worm's while he is under the line, the Disturchin's warning and how long its spikes stay out, the Bubble's time to burst, its side, and when it starts floating off the line |
| Whiplash, Reflux | Chance per roll, how often it rolls, when it first appears |
| Quake | From which level it comes once a level and twice, how far into the level and how long between the two, how long the fuzz takes to close in on Wavell, how long the saw stays out |
| Fighting | Knockback, the most sizes a creature can grow |
| Rage | From which level a knot comes (one a level), how far into the level, how long it stays, its waves' speed and the points for each creature it clears |
| Killerwave | From which level it comes, how often, how much line it needs behind Wavell, how fast and how long its fin chases him, how long its body takes to come up, its speed charging and ridden, how long a ride lasts, and the points for each creature it clears |
| Sparkles | How many an enemy leaves, how often one comes on its own and how many at once, how many are gold, the chain window |
| Growing | How many sparkles make a size, how long he glows, how many times he can grow, and what each size adds to his scale, walking speed and bubble |
| Progress | Lives, points per level, extra lives, the starting level |
| Beat | Whether the beat is on, the tempo ramp, and from which level enemies come on more beats. See [docs/DESIGN.md](docs/DESIGN.md#the-beat) |

**The bar under the game** has restart, pause, level up and down (picking level 10 brings the boss on at once, starting a game if none is going, and leaving it sends him away), buttons that drop a Rage knot ahead of Wavell and bring up the Killerwave behind him, speeds from 0.5× to 4×, and *Endless lives*, so you can test level 10 without being good at level 9.

**The buttons:**

- **Save to game** writes `difficulty.json`.
- **Copy JSON** copies the numbers to the clipboard.
- **Revert to saved** goes back to what the file says.
- **Original values** goes back to the defaults in `src/data/difficulty.ts`, which follow the original game. Nothing is saved until you press Save.

Rows that differ from the saved file turn orange, and double-clicking a row puts it back. Unsaved edits stay in your browser between sessions.

### Animation lab

![The animation lab](docs/images/lab.png)

The lab plays every animation of the game on its own, slowly enough to see. Pick a scene on the right: walking, both attacks, flipping, floating, each enemy's death and bite, cancelling, dizziness, the Whiplash, Rage, riding the Killerwave or floating over it, the burn, and THE SILENCER climbing out with his wave (Tide-Al) in each of its outcomes.

**Playback**

| Control | Key |
| --- | --- |
| Play or pause | Space |
| One frame back or forward | `,` `.` |
| 12 frames back or forward | Shift + `,` `.` |
| Restart the scene | R |

The bar also has a timeline to scrub, speeds from 0.05× to 1×, zoom and a loop switch.

**Free play**, the last scene, gives you the controls and records your keys, so you can scrub back over what you just did. Playing from the middle overwrites the rest of the recording.

**Numbers.** Below the scenes, every number in `src/data/tune.ts` is a slider: walk speed, flip time, wave height, burn time, melt time and so on. A change replays the scene to the same moment, so you see its effect straight away. This works because the simulation runs on a seeded random, which makes every replay exact.

> **These sliders are not written to a file.** They stay in your browser. When you like a result, press **Copy changed values** and put those numbers in as the defaults in `src/data/tune.ts`. Double-click a row to reset it, or use **Reset all**.

### Keyframe editor

![The keyframe editor](docs/images/keyframes.png)

**Edit keyframes**, at the top of the lab, switches to the keyframe editor. Choose what to edit from the list:

- **Wavell:** walk cycle, wipe, pull, Rage (after untying the knot), idle pose
- **Killerwave (orca):** outline, eye and teeth (an upper and a lower zigzag, each moving with its jaw as the mouth shuts), all as one target. Drag any point; hover one to see what it is (the fin tip is where Wavell holds on, the last four points are the jaws, drawn open: the game shuts them by moving the upper tip and the corner of the mouth).
- **Killerwave: fin rising:** how its fin grows out of the line before the body comes up, keyed over time. Drag the tip handle up and down for how tall the fin has grown (g, 1 = full), left and right for how far its tip leans back (back: 0 over the middle of its foot, 1 where the outline has it). Four more handles shape it: the two points either side of the tip (b2, b1 before it, f1, f2 after it), each moved by an offset from where the growing fin puts it; the offsets fade out as the body comes up. The last key's time is how long the rise takes.
- **Worm:** rise, bite, sink

The real stroke is drawn over a grid, with the keys either side shown faintly (onion skin).

**Wavell's clips** are poses over time:

- Drag a joint to change the current key. Dragging between keys adds a new one.
- Each key has a time, an ease (smooth, linear, in, out, spline, hold) and a pose.
- A pose is either one of the shared poses (idle, reach, lift, haul, rageLow, rageHigh), which changes every key that uses it, or the key's own.
- Clips have named marks the game listens for: `grab` and `release` (when the hands hold and let go of the line), `haul`, and the walk's footfalls. In Rage, `grab` is when he takes hold of the line, and each `wave…` mark sends a wave out each way: a crest if his hands are up then, a trough if they are down. The editor moves marks; to change how many waves there are, add or remove `wave` marks in `src/data/anim.json`.
- In the walk, the knees follow the hips and feet automatically.

**The enemies' motions** are keyed numbers rather than poses: depth and head lunge for the Worm, growth and lean for the Killerwave's fin.

- Drag the handles on the Worm's belly (depth) and head (lunge), or on the Killerwave's fin, or use the sliders.
- Each number can have its own ease.
- In the bite motions, Wavell is drawn where the jaws close, and the `hit` mark is when they close on him.
- The melt after a kill is not keyed. Tune it with the lab's number sliders.

**Keys:** Ctrl+S saves to `anim.json`, Ctrl+Z and Ctrl+Y undo and redo.

### Boss editor

**Edit boss**, at the top of the lab (or `/lab.html#boss`), edits THE SILENCER: his shapes and his powers, saved to [`src/data/boss.json`](src/data/boss.json). Choose a shape or a power from the list.

**Shapes** are drawn as the real stroke on the line, at his full size, with Wavell standing by for scale:

- Drag the handles: white points are the outline (root to root; the roots stay on the line), yellow squares the eyes, pink the nose and the point his shots come from, blue the extra strokes (legs, a fang).
- Click a handle to select it. Insert (or "Add point after selected") adds a point halfway to the next, Delete removes it.
- Add a nose, a shot point or a stroke, and set the eyes' sizes, in the side panel.
- "Show under the line" shows the shape mirrored, as a step on the other side of the line uses it.
- The blob (his idle shape) and the saw are worked out from a few numbers: size, ripple, how far the eyes drift; size, teeth, tooth length.
- "Copy as new shape" starts a new one from the shape shown.
- **Connecting loose ends:** stroke ends that touch nothing are ringed in orange. Drag one near an outline point, another stroke's point or the line and it snaps exactly onto it (a green ring shows where); hold Alt to drag freely. With a stroke point selected, "Join to nearest stroke" makes it and the stroke whose end is nearest one stroke, and "Close stroke" brings its end back to its start.

**Powers** are lists of steps. Each step flows into a shape (over or under the line) for a time, holds it, then can wait for the beat and fire: a slam (the front wave, Tide-Al), a shot (a line reflux at a height in Wavell's heights) or a roll (the saw). A step can also make a sound as it starts, blister up bubbles while it holds, rear up (scale its heights), glow while charging, and hurt to walk into. Each power also has the phase it comes in from and how often he picks it. Two path shapes with the same number of points flow into each other point for point (and so do their strokes, if they match in number and length): make a new pose of a shape by moving its points rather than drawing it again. A step with no hold, beat or action flows straight into the next without slowing down, and a step on the other side of the line from the last rolls over to it.

- ▶ Play (or Space) plays the power on a loop, with a beat every 0.8 s. The shots are drawn as red dashes at their height.
- Add, move, copy and delete steps; copy a power to make a new one.
- **Shuffle:** a shuffled power plays its moves in a random order each time. Steps in a row with the same group number (1 and up) are one move; group 0 steps keep their place. The cat's three shots are shuffled this way.

**Keys:** Ctrl+S saves to `boss.json`, Ctrl+Z and Ctrl+Y undo and redo.

## Online scoreboard

The board of best players runs on a small server in `server/`: a [Cloudflare Worker](https://developers.cloudflare.com/workers/) with a D1 database, on Cloudflare's free plan. The game stays on GitHub Pages and calls it from the browser. The game is built with the server's address in `VITE_SCORE_API`; without one there is no board, and the game plays as before. The rules are in [docs/RULES.md](docs/RULES.md#online-scoreboard).

**To run it locally**, start the server with `npm run scores` (it listens on `http://localhost:8787`, with a database of its own in `server/.wrangler/`), then put this line in a file `.env.development.local` at the top of the repository and run `npm start`:

```text
VITE_SCORE_API=http://localhost:8787
```

**To put it online** (once, with a Cloudflare account):

```bash
cd server
npm install
npx wrangler login
npx wrangler d1 create the-line-scores
```

Copy the `database_id` it prints into `server/wrangler.jsonc`, then:

```bash
npm run migrate
npx wrangler secret put SALT
npm run deploy
```

`SALT` is any long random text: it is mixed into the hash of each sender's address. `deploy` prints the Worker's address, such as `https://the-line-scores.<account>.workers.dev`. Set it as the repository variable `SCORE_API` (Settings → Secrets and variables → Actions → Variables). The next deploy of the site builds it in, and so does the next itch.io release. Later changes to the server go out with `npm run deploy` from `server/`; a new file in `server/migrations/` needs `npm run migrate` first.

**To look at the scores**, or to show a hidden one, use the database's console in the Cloudflare dashboard, or for example:

```bash
npx wrangler d1 execute the-line-scores --remote --command "SELECT * FROM scores WHERE hidden = 1"
```

## Project layout

```text
index.html, lab.html, difficulty.html    The three pages
src/
  main.ts          Starts the game
  core/            Knows nothing about the game: canvas renderer, input, audio, fullscreen and install
  game/
    game.ts        The rules: the simulation, spawning, attacks, scoring
    render.ts      Draws the world
    hud.ts         Draws the score, menus and touch controls
    title.ts       Draws the title, one unbroken stroke
    line.ts        The line itself: a wave-equation string
    crumble.ts     A creature coming apart at the end of the line
    fx.ts          Sparks, score popups
    actors/        Wavell, Sinepede, Disturchin, Worm, Bubble Burst, the Quake, the Silencer (the boss)
  data/            The tunable numbers and the files the editors save
  editors/         The difficulty editor and the animation lab
test/              Headless tests: the real simulation, no browser
tools/             The dev server's save endpoint for the editors, the build's service worker
webos/             The LG TV app, which opens the hosted game
android/           The Android TV app (NVIDIA Shield), which does the same and turns a joypad into keys
server/            The online scoreboard: a Cloudflare Worker with a D1 database
install-lg-tv.bat  Puts the LG TV app back on the TV, fetching its key again if it has changed
public/            Sounds, app icons and the app manifest
docs/              Game rules reference (RULES.md), design notes and the original game's event list
```

## Commands

| Command | What it does |
| --- | --- |
| `npm start` | Runs the game and opens it in your browser |
| `npm run dev` | The same, without opening a browser |
| `npm run difficulty` | Opens the difficulty editor |
| `npm run lab` | Opens the animation lab |
| `npm run phone` | Runs the game so phones on your network can reach it |
| `npm run scores` | Runs the online scoreboard's server locally (see [Online scoreboard](#online-scoreboard)) |
| `npm run check` | Type-checks and runs the tests: what CI runs on each pull request |
| `npm run build` | Type-checks and builds the static site into `dist/` |
| `npm run preview` | Serves `dist/` to try out the build |
| `npm run webos` | Packages the LG TV app into `dist-webos/` |
| `npm run webos:install` | Installs that package on the default webOS device (see [On an LG TV](#on-an-lg-tv)) |
| `npm run android` | Builds the Android TV app into `dist-android/the-line.apk` |
| `npm run android:install` | Builds it and installs it on the device adb is connected to |

`dist/` can be hosted anywhere, under any path. It needs a web server, because browsers refuse to load it from a `file://` address.

### Releasing

Every push to `main` updates the test link on GitHub Pages. A release goes to [itch.io](https://skepticowl.itch.io/the-line) only when it is tagged with a version:

```bash
npm version 1.0.0
git push --follow-tags
```

`npm version` sets the version in `package.json` and makes the commit and the `v1.0.0` tag. The tag starts `.github/workflows/itch.yml`, which checks and builds the game and uploads `dist/` to the itch.io page's `html5` channel with [butler](https://itch.io/docs/butler/), only sending the files that changed. The release fails if the tag and `package.json` disagree.

The upload needs the secret `BUTLER_API_KEY`, an API key from itch.io's settings, kept in the repository's `itch` environment: only `v*` tags can use that environment, so a workflow on another branch can't read the key. Without it the workflow skips the upload. Only skepticowl can push `v*` tags, so only skepticowl can release; running the workflow by hand only works on a tag. After the very first upload, tick "This file will be played in the browser" on it in the itch.io page's settings; later uploads keep that.

### Repository rules

- `main` takes changes through a pull request whose CI (`check`) passes; no force-pushes or deleting it. The repository admin can bypass this.
- Secret scanning blocks pushes that contain keys or tokens. Dependabot opens pull requests for vulnerable dependencies.
- Security problems are reported privately: see [SECURITY.md](SECURITY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: branch, change, `npm run check`, open a pull request. You don't need to write code to help: playing and reporting, or tuning the difficulty and sending in the numbers, are both useful.

## Credits

*The Line* grows out of *The Line continues* (Bepposoft, 2003), a game made with The Games Factory/Multimedia Fusion. Kudos to all the crazy pals out there, still making games.
Everything has been vibecoded with Claude Code in the afterjob of leftover credits.

## License

*The Line* is released under the [Creative Commons Attribution-NonCommercial 4.0 International License](https://creativecommons.org/licenses/by-nc/4.0/) (CC BY-NC 4.0). The full terms are in [LICENSE](LICENSE).

- **You may** share the game and its code, and change it or build on it.
- **You must cite it.** Any copy or derived work has to credit the original, link to the license and say what was changed.
- **You may not use it commercially.** Neither the game nor anything derived from it may be sold or used for commercial purposes.

**How to cite:**

> *The Line*, by skepticowl and The Line contributors. <https://github.com/skepticowl/the-line>. Based on *The Line continues* (Bepposoft, 2003). Licensed under CC BY-NC 4.0.

The sound effects come from *The Line continues* and are not covered by this license. They remain the property of their respective authors.
