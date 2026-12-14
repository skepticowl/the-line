# The Line: game rules reference

Every rule the game follows, with its numbers, as of 10 November 2026. It is taken from [DESIGN.md](DESIGN.md), [`src/data/difficulty.json`](../src/data/difficulty.json), [`src/data/tune.ts`](../src/data/tune.ts) and [`src/game/game.ts`](../src/game/game.ts). Where the design notes and the code disagree, the shipped numbers in `difficulty.json` win. When you change a rule or a number, update this page too.

## Contents

- [Overview](#overview)
- [Controls](#controls)
- [Wavell, the line and dying](#wavell-the-line-and-dying)
- [Enemies and hazards](#enemies-and-hazards)
- [The boss: THE SILENCER](#the-boss-the-silencer)
- [Sparkles and power-ups](#sparkles-and-power-ups)
- [Scoring and levels](#scoring-and-levels)
- [Music, beat and sound](#music-beat-and-sound)
- [Visuals and screens](#visuals-and-screens)
- [Online scoreboard](#online-scoreboard)
- [Platform and saving](#platform-and-saving)
- [Where the rules live](#where-the-rules-live)

## Overview

Wavell walks right along a line while its end crumbles in behind him. He has to keep moving and deal with whatever the line throws at him.

- **One design rule.** Every threat is something the line does. Every answer is something Wavell does to the line.
- **The line is physical.** It is a vibrating string simulated with the wave equation (`src/game/line.ts`). Footsteps dent it and attacks act on it.
- **Everything is one stroke.** Wavell is a knot in the line. Creatures are stretches of the line bent into shape. Nothing is a sprite.
- **Two sides.** Wavell can walk on top of the line or upside down underneath it. All rules work the same from either side.
- **Time is the pressure.** Stopping, flipping or attacking all cost ground to the end of the line.
- **Play area.** Every screen shows the same 16:9 area, 356 × 200 world units, so nobody sees further ahead.

## Controls

The player can change keys and joypad buttons under CONTROL in the menu, and pick the keyboard, the mouse or the joypad there. These are the defaults.

| Action | Keyboard | Joypad | Mouse | Touch | LG TV remote |
| --- | --- | --- | --- | --- | --- |
| Walk | ← → or A D | D-pad or left stick | Point left or right of Wavell | Left thumb, sideways | ← → |
| Go through the line | Towards it: ↓/S on top, ↑/W underneath | Towards it | Point to the other side of the line | Left thumb, towards the line | Towards it (↑ ↓) |
| Float in a bubble | Away from it: ↑/W on top, ↓/S underneath | Away from it | Wheel away from the line (up on top, down underneath); the bubble then follows the pointer | Left thumb, away from the line | Away from it (↑ ↓) |
| Pull | X or Ctrl | X | Right click | Right thumb, swipe sideways | CH − (or green) |
| Wipe | Z, Shift or Space | A | Left click | Right thumb, swipe up or down | CH + (or red) |
| Mute | M | | Speaker icon | Speaker icon | |
| Fullscreen | F (also in the installed app on a computer) | | Corners icon | Corners icon, under the audio icon (not in the installed app on a phone, which is fullscreen already) | |
| Nostalgia (low-resolution look) | N | | Checkerboard icon | Checkerboard icon | |
| Pause | P | Start | Middle click (or P) | | OK or Play, or Back |
| Back to the start screen | Esc | Back | Esc | | Back, while paused |

- **LG TV.** On webOS the remote's buttons are keys like any other, and can be bound under CONTROL (one the game has no name for shows as REMOTE and its number). CH + wipes, CH − pulls and OK pauses (in menus OK still picks, and on the game-over screen it carries on). CH +/−, red, green, OK and Play are bound on every device, after its own keys, so Enter also pauses on a computer, since a TV's browser may not say it is one. The game takes itself for a TV when the browser says so, or at the first button only a remote has (Back, a colour, a media button, or a key that comes with no name). The remote's buttons then come first, so the hints name them, unless the player has bound keys of their own. Back never leaves the page: in a game it pauses, and pressed again while paused it goes back to the start screen; OK carries on. Anywhere else Back does what Esc does. On a TV, CONTROL shows a drawing of the remote with what each button does, instead of the list of keys; ← → there switches to the joypad, whose buttons can be changed. A TV never counts as a touch screen, even if its browser takes the Magic Remote's pointer for a finger: no thumb controls, and hints name the remote's buttons. In the TV app there is no fullscreen icon: it is always fullscreen.
- **Mouse.** On a computer the mouse is a control of its own: pick MOUSE under CONTROL (INPUT cycles KEYBOARD, MOUSE, JOYPAD with ← →; a TV has no MOUSE). The keyboard and the mouse never mix in a game: with MOUSE picked, the playing keys only work the menus (Esc, P, M, F and N still do their jobs), and with KEYBOARD picked, the mouse does nothing in a game. The joypad always works. Whatever is picked, the mouse clicks the top-right icons, the menus' lines and the DEV box and its editors, and the wheel moves through the menus a line at a time (one line per 0.15 s at most). With MOUSE picked:
  - **Walking:** the pointer left of Wavell walks him left, right of him walks him right, turning round the moment it crosses him. Over him or close to it (within 8 u of his middle, at his smallest; more as he grows) he stops, and standing he only sets off again once it is half as far again (12 u), so he never flickers between standing and walking. It is measured from where the camera holds him, which the camera trails a little as he walks.
  - **Side of the line:** the pointer above the line puts him on top, below it underneath. It is measured from the line at rest, 16 px past it either way, so the line's waves and the dent of his own weight never send him through it with the pointer just above or below the line. He goes through as soon as he is on the line and free. The pointer never floats him.
  - **In the bubble:** the pointer steers it. Left or right of it moves it that way, as walking does; more than 8 px above or below it moves it up or down until it is within 3 px. Pointed at or past the line, the bubble comes down onto it and lands; with the pointer past the line (beyond the 16 px either side), he goes straight on through it once he is down. Pointed within 16 px of the line, he lands and stays on his side.
  - **Wheel:** turned away from the line (up on top, down underneath) it floats him off it, once per turn of it (a gap of 0.3 s starts a new turn); turned towards the line on the line it does nothing. In the bubble, each event also holds up or down for 0.35 s, so turning it moves the bubble too.
  - **Buttons:** the left one wipes, the right one pulls (no browser menu), the middle one pauses and carries on again.
  - CONTROL lists these and can't change them (THE MOUSE BUTTONS CAN'T BE CHANGED). The hints name them: LEFT CLICK, RIGHT CLICK, WHEEL UP, POINT ACROSS THE LINE.
- **Joypad stick and stuck keys.** The stick counts past half way. Each axis only counts once it has been seen near the middle (within 0.25), so a trigger or a joypad that comes back with its axes in another order can't hold a direction down. Held keys are let go when a game starts, when a joypad turns up or comes back, and when the page loses focus or goes to the background. On Android a joypad's first press can come in as a key whose release never arrives, which used to keep up held, so the bubble only rose.
- **Android TV app.** It turns the joypad into keys: the d-pad and the left stick are the arrows, A wipes, X pulls, Start pauses and carries on, and B (or Back) goes back to the start screen from the pause; in a game it does nothing, and anywhere else it does what Esc does. It opens the game with `?pad`, so the hints and CONTROL name the joypad's buttons (A, X, START, B) and CONTROL can't change them; picking one says THE APP SETS THESE BUTTONS.
- **Directions are relative to the line.** "Towards" goes through it and "away" floats off, on whichever side Wavell is.
- **Menu.** ↑ and ↓ (or the mouse wheel) cycle the entries (START, CONTROL, CREDITS, SCORES, FLATTEN; SCORES only in a build with the online board, see [Online scoreboard](#online-scoreboard)). Enter, a wipe, a pull or joypad A picks the front one: Wavell pulls it in to open it. On a phone, swipe up or down and tap.
- **Top-right buttons without a pointer.** The speaker, nostalgia and fullscreen buttons can be reached from the start screen's menu and from the pause. → lights the speaker with a pulsing ring, ← goes to nostalgia and ← again leaves the buttons, ↓ from the speaker goes to fullscreen and ↑ back. Enter or joypad A presses the lit button; Esc, B or Back leaves the buttons first, rather than the pause. In the pause, Start (or P) still carries on from a lit button, and Enter presses the button rather than carrying on. A tap or click anywhere leaves the buttons. A browser may not go fullscreen from a joypad button, since it only allows it after a key, click or tap.
- **FLATTEN** quits: the screen goes dark over 1.2 s and the game closes (the installed app's window, the LG TV app, and the Android TV app, which closes itself when the page asks, since its web view ignores the browser's close). A browser tab the page did not open itself may stay open: then it says so, and after 0.5 s any key or tap brings the menu back.
- **First-time hints.** Each enemy and each mistake (such as a wrong attack) shows a hint the first time, for 3.5 s, worded for keys or touch depending on the input in use. Once the levels start over after the boss, no hints show again.
- **Saved.** Key bindings are saved in the browser.

## Wavell, the line and dying

Wavell has one life, and his size is his armour. The game ends when he is hit with no size left, when his bubble pops, or when the end of the line reaches him. Nothing else ends it: beating the boss starts the levels over.

### The end of the line

- It crumbles in at 40 u/s at level 1, +2 u/s per level, up to 80 u/s. During the boss fight it crumbles at 60 u/s.
- Wavell can build a lead of at most 240 u. A gauge under the size counter shows what is left; it reads full while a wiped Whiplash holds the end off the screen.
- After (re)spawning, the end waits 1.6 s before it moves.
- If it reaches Wavell he burns away along his outline, whatever his size. A creature it reaches burns the same way: the break crosses it at the speed the end crumbles in, and the end carries on from its far side.

### Moving

- Walk speed is 100 u/s, plus 8% per size.
- **Flip** (go through the line) takes 0.34 s. Afterwards he walks on the other side until he flips back.
- **Float**: his head fills into a bubble (0.45 s) and he leaves the line. The bubble stays on its side of the line and changes colour as its time runs out. Landing takes 0.4 s.
- A bigger Wavell makes a bigger bubble: it lasts 35% longer per size but is easier to hit. **If the bubble pops, the game is over**, whatever his size.

### The two attacks

| Attack | What it does | Use it on |
| --- | --- | --- |
| **Pull** | Grabs the line ahead and hauls it taut. Flattens the nearest creature in view ahead. Sends no wave | A creature close by on **his own side** |
| **Wipe** | Lifts the line overhead and sends a crest along it the way he faces. Spent on the first creature it reaches | A creature on the **other side** |

The rule to remember: **pull in what is close on your side, wipe what is on the other.** The Disturchin and the Worm are exceptions (see [Enemies](#enemies-and-hazards)).

**The wrong attack feeds a creature.** It grows and is knocked back along the line (knockback 650). Each growth needs one more right attack. A creature can grow at most 3 sizes; a Sinepede at most 8 segments.

### Opposite waves cancel

- Wavell and an enemy on opposite sides are opposite waves. As they close in (from 80 u, over 57 u), the enemy is pressed down to 20% while Wavell keeps his shape.
- If they cross, they cancel. The flattened enemy melts into a plain hump that rolls on and dies away (0.5 s).
- Wavell loses a size. With no size left, he sinks into the line and the game ends.

### Size

- Every 10 sparkles caught make him one size bigger, up to 3 sizes. Each size makes him 30% bigger and 8% faster.
- Growing plays a bright run of notes, and copies of his outline ripple out for 1.5 s.
- The counter at the top left has one circle per size; each sparkle draws a tenth of the next one.
- A hit takes one whole circle and keeps the sparkles towards the next. He is then safe for 1.2 s and flashes.
- **Dizzy** (from Worm bites and Bubble Burst spray): no moves for 0.9 s, slow walking for 2 s.

## Enemies and hazards

There are six threats, and from level 6 a hazard, the Quake. Each has one clear rule and one sound that matches its shape.

| Threat | Where it is | Answer | First appears | How often (level 1 → limit) |
| --- | --- | --- | --- | --- | --- |
| **Sinepede** | Crawls along the line as crests above and troughs below | The right attack for the segment facing you, one segment at a time | From level 2, 1.75 s into it | Every 4.25 s → 1.8 s (−0.18 s/level) |
| **Worm** | Crawls underneath, sagging the line | Pull it, from either side | After 10 s of play | Every 6.6 s → 2.6 s (−0.2 s/level) |
| **Bubble Burst** | Blisters out of either side, swells and bursts | Pop it early with the right attack, or keep clear | After 6 s of play | Every 5.15 s → 2.4 s (−0.18 s/level) |
| **Disturchin** | Stays still, on both sides of the line | Pull it, or wait it out | After 14 s of play | Every 7 s → 3.5 s (−0.2 s/level) |
| **Line reflux** | Runs parallel to the line on one side, half Wavell's height away | Be on the other side | After 5 s of play | 29% chance every 3 s, +2%/level |
| **Whiplash** | Rolls in from behind | Float over it, or turn and answer it | From level 3, after 22 s of play | 35% chance every 4 s, +2.5%/level |
| **Quake** | A fuzz closes in on him from both edges of the screen; where it meets, the whole line turns into a saw | Float high before the ends meet | From level 6, 20 s into the level, with the end of the line off the screen | Once a level on levels 6–7, twice on levels 8–9 |

### Sinepede

- The basic enemy. Each segment is half a wave; segments alternate crest and trough.
- It comes from level 2 on: level 1 has none. Its clock only starts then, so the first one comes 1.75 s into level 2.
- Length: 1 segment at level 1, +0.2 per level (rounded down), up to 4: 1 segment on levels 2–5 and 2 on levels 6–9. 3 only come on later loops. Wrong attacks can grow it to 8.
- Speed 90 u/s. Its clock runs at 40% while Wavell is not walking.
- **Heard before it is seen**: it is called 2 beats before it comes in, and its hum starts then, fading in. With the beat on, it is called 2 beats before a cue beat it may take, and it takes that beat. With the beat off, it comes in 1.6 s after it is called. On the levels where threats come one at a time, nothing else comes in while one is on its way.
- The right attack cancels the facing segment and sends a ripple on, and what is left of it is set back a little (knockback 150, about 30 u), so even a long one can be worn down. The wrong one throws it back (knockback 650) and adds a segment at the far end.
- **Running into it**: both bounce apart (his knockback 300) and he loses that ground. On his side it gains a segment. On the other side the waves cancel: it loses a segment, or flattens if it was the last, and he loses a size. A bubble always pops on it.
- **Sparkles:** every segment flattened, by the right attack or by running into it on the other side, leaves 2 sparkles there and then, one on each side of the line.

### Worm

- Speed 70 u/s. Its clock runs 1.6× faster while Wavell is under the line.
- A pull kills it from either side. A wipe makes it grow a size and pushes it back. Dots over it show how many pulls are left.
- If it reaches him underneath, it bites and leaves him dizzy. Walked over from on top, it hurts.

### Bubble Burst

- It appears on Wavell's side 65% of the time. Time to burst: 1.74 s at level 1, −0.03 s per level, down to 1.1 s.
- Its spray makes him dizzy. The wrong attack makes it swell and burst sooner, with a bubbling blub. Walking into it on his side of the line pops it but still leaves him dizzy; on the other side he walks by it.
- Popped by the right attack, it leaves its 2 sparkles. Walked into, it leaves none.
- **From level 6**, half of them float off the line partway and burst after 1.6 s in the air. Attacks along the line can't reach those, and a fed one is too heavy to fly. The spray pops his bubble, and leaves him dizzy if he is on the line under it.

### Disturchin

- It comes up 185–205 u ahead of Wavell at level 1, 6 u closer each level, down to 110–130 u, but always further than he can walk in its warning, and never past the right of the screen (at least 20 u inside it), and never on a Rage knot (it tries again on a later beat). It is always to the right of him, even when he has turned round: never behind him, where the end of the line is.
- It starts as a fuzz on the line (warning 1.6 s at level 1, −0.07 s per level, down to 0.8 s), then bursts out in spikes for 1 s. With the beat on, the warning is whole beats: 2 beats on levels 1–6, 1 beat from level 7.
- The opposite-sides rule doesn't apply: **a pull always kills it and a wipe always feeds it.**
- Each wipe bounces it back (knockback 250), restarts its time with 0.5 s more, makes it bigger and takes one more pull. Dots show how many are left.
- **Walking into its spikes**, on either side of the line, hits him (he loses a size, or the game with none left) and throws him back out of them (knockback 300), the way he came.

### Line reflux

- Speed 175 u/s. It hits him on the line if he is on its side, or his bubble if it passes through it.

### Whiplash

- It used to be called the Backwave. That name survives in the difficulty settings' keys (`backSpeed`, `backLevel` and so on) and in `docs/original-events.txt`, the original game's events.
- It only comes from level 3 on, so the first two levels have none.
- Height 22 u, speed 180 u/s, growing 15% of its height per second.
- Only an attack facing it works; attacking the other way does nothing.
- A pull cancels it. A wipe throws it back off the left of the screen, carrying the end of the line back with it, all the way to the left of the screen even when that is more than the 240 u lead. The end then stays just off the left of the screen for 2 s, even if he walks back towards it, before it crumbles in again. The lead gauge fills up for that pause.

### Quake

- **When:** once a level on levels 6 and 7, twice on levels 8 and 9 (Quake knobs: once from level 6, twice from level 8), never on the boss's level or during his visit. The first comes 20 s into the level, the second at least 25 s after the first, both on a beat. The clock only runs while Wavell is alive and no quake is going. It waits for the end of the line to be off the left of the screen, for Wavell to be standing or walking on the line (not flying or flipping), and for no Rage knot, Rage or Orca. In later loops the harder level counts, so loop 2 has one from its level 4 and two from its level 6.
- **Closing in:** a fuzz comes in along the line from both edges of the screen at once and closes in on Wavell, wherever he goes, in 2.2 s (with the beat on, whole beats): each front comes in from its edge at the pace that has both meet at him together. The fuzz trembles faster and harder as it comes, and turns from the line's yellow to orange as it nears him, with the line trembling under it and the screen shaking a little. Meanwhile the Silencer's wobble bass plays ("whoaa... whooa"), its swing speeding up from about once to 9 times a second and growing louder as the fronts close in.
- **The saw:** when the two fronts meet at him, the wobble stops dead, the screen jolts, and the whole line turns into a saw: teeth out on both sides at once (10 u high, out in 0.12 s), running right on top and left underneath, like a band saw, and flashing red-orange and orange 10 times a second. The Silencer's saw buzz plays, a whine spinning up. It stays out for 1.8 s, then the teeth go back in over 0.25 s.
- **Nothing kills it.** Caught on the line as it cuts, or landing on it while it is out, he takes **one hit**, and no knockback: he loses a size, or the game with none left. It never hits him a second time. A bubble that touches the teeth (comes within their height of the line) bursts, and that is the game.
- **The way out is to float**, high enough, before the fronts meet. The bubble lasts about 3.85 s at his smallest and the saw about 2.2 s, so a float taken in the last 1.5 s before they meet carries him over; he lands once the teeth have gone back in. Floating as soon as the fuzz appears bursts the bubble before the saw has gone.
- No other enemy comes while it runs. The end of the line keeps crumbling.

### Order on the line

- **Up to level 3**, threats come one at a time, with 1 s of clear line between them.
- **From level 4** they overlap, but at most 2 are out at once (2 at level 1, +0.1 per level rounded down, up to 4: 2 on every level of the first loop), and two never come in less than 0.8 s apart. **After the boss**, from loop 2's level 1, up to 4 are out at once (the limit), with no one-at-a-time levels. A Sinepede counts from when it is called. The Orca comes on its own clock, outside this count.
- Enemies on the line never overlap. Crawlers queue behind whatever is ahead; a Disturchin or Bubble Burst only appears where there is room. A thrown-back enemy stops at the next one or shoves it along. One on its way out (fading, sinking, melting, or a Disturchin pulling its spikes in) keeps its room until it has gone.
- The Whiplash and Reflux are waves in the line, so they pass through the others. A bubble in the air is off the line.

## The boss: THE SILENCER

Level 10 is the boss fight. On reaching it, every enemy on the line sinks and the music fades over 8 s, quieter and quieter as its layers drop out one after another, while his own music creeps in under it: nothing for the first 30%, then his drums, then his sub bass too from 65%, louder and louder (see Music) (the end of the line crumbles at the fight's speed meanwhile). For the last 5 s of it the line quakes where he will come up, harder and harder: ripples, sparks flying up off it, the screen trembling, and a deep, rough rumble swelling (a driven sub and low noise, rolling faster as it grows), which carries on through his rise. Then THE SILENCER climbs out of the line ahead of Wavell, slowly (4.5 s, no title), as his own music starts (see Music): the line swells into a low mound (1.5 s), quivers, and surges up into his blob (from 2.2 s, with a burst and a hard shake), bits of the line flying off him all the while; his eyes stay shut until the end, then open (their middles are always red). Then he glares at Wavell (2.2 s): his eyes wide for 0.6 s, then they snap to a squint and their rims flare and turn red, with a sting (a dark, clashing low stab and a cold metal ring), and his name and size circles fade in at the top of the screen; after 1 s his eyes open again and their rims go back to the line's colour. 1 s after the glare, on a beat, he uses his first power.
- **He squints before every attack**, the player's hint that it is coming: from 0.3 s before it goes off (the beat it waits for not counted, so he keeps squinting through that wait) until 0.2 s after. The cat's shots, the saw starting to roll and Tide-Al crashing down all count. On visits too. A bubble that comes close during his rise or glare makes him bristle as at any other time. No other threat comes while he is there.

- **He is a shape-shifter.** He is a stretch of the line on top of it, and he takes a different shape for each power. His outline flows from one shape to the next (0.35 s for most). His shapes and the steps of each power are in `src/data/boss.json`, edited in the lab (Edit boss); the times below are its current numbers.
- **Idle**, he is a wobbly blob that never holds its shape, with two eyes floating in it, staring at Wavell.
- **He walks on to the right**, about 150 u ahead and always in view (the knob says how far, but never past the edge of the view), at 60 u/s, faster (up to 170 u/s) when Wavell closes in. He waits at the edge of the view if Wavell stops. Walking into him hurts and throws Wavell back.
- **No getting past him as a bubble.** When Wavell's bubble floats within 14 u of his front (or past it), he drops whatever he is doing (its sound stops too) and bristles into a big urchin in 0.15 s, with a deep crunch and a small shake: 14 spikes on both sides of the line, reaching about 37 u from his middle at his smallest size and 42 u at his biggest. The urchin turns a spike to face the bubble, and it shoots out at 420 u/s (draws back at 160 u/s) until it pops it; touching the spikes pops it too, and walking into him hurts. He stays an urchin while the bubble is that close and 1 s more, can't be hurt meanwhile, then flows back into his blob (0.4 s) and goes on. He does this on his visits too, and not while he is rolling as a saw. A hint shows the first time: NO GETTING PAST THE SILENCER.
- **The end of the line** crumbles at a steady 60 u/s during the fight.
- **Only his own front wave, Tide-Al, hurts him**, sent back at him while he is in his place (not while he is rolling as a saw).
- **His sizes are his armour**: 3 hits flatten him. Each hit takes a size, throws him back, and he is safe for 1.1 s. The circles next to his name at the top show what is left. He is a little bigger for each size he has.

| Power | His shape | Telegraph | Answer |
| --- | --- | --- | --- |
| **Front wave: Tide-Al** | A breaking wave with a face: a long back slope, a curling lip dripping fingers of foam, angry eyes and a toothy mouth under the lip | From his blob he flows straight into the wave (1.5 s), glowing, with spray blowing off its crest, and holds it, rearing up, until a beat (at least 0.3 s). On that beat it leans over, its head forward and down (0.1 s), and comes down (0.1 s), landing as a dome over its crushed face. Its lean, crash and mound are the wave's own points moved, teeth and eyes included, so it flows from one to the next. A deep bass builds up all the while, heard from the moment the wave starts to rise: a sub and a driven, detuned bass rising a fifth, its filter opening, louder and throbbing faster (3 to 16 times a second), held until the crash. Landing, it crashes with a crash cymbal ringing out over 2 s, the slap of the water and a deep boom, and bursts into a splash along its front: 18 tall jets of water and about 90 drops thrown up, fanning out, that fall back and vanish into the line, while it sinks into a low mound (0.1 s) and flat (0.4 s) | **Wipe facing the wave** (its crest, or the line held up as it comes, +10): it rolls back at 260 u/s and hits him. Or pull it flat facing it (+10), or float over it (+6) |
| **Cat** | A chunky cat, rear at Wavell, shooting **three** line refluxes from its rear, the three moves **in a random order** each time | Once it has reached each pose, it charges: sparks are drawn into its rear and a ball of light swells there, more and faster as the charge fills. Low: crouches and meows, charges 0.4 s, shoots on the beat. High: rises with its rear up and meows, charges 0.4 s, shoots on the beat. Under: rolls on its back (0.3 s) and on over to under the line (0.55 s), like a barrel turning over round the line, its body never going flat; crouches there hanging upside down, meows, charges 0.4 s, shoots on the beat, and rolls back up the same way (0.3 s, then on into its next shape, or 0.6 s back to the blob). Its moves flow into each other without stopping | Low: along the **top** of the line at 14 u (half Wavell's smallest height): be under the line. High: along the top at 49 u (1.75 times his smallest height): it clears him on the line unless he is at full size (size 3, 53 u tall), and it pops his bubble if it meets it. Under: along the **bottom** at 14 u: be on top. +6 for each that passes |
| **Saw** | A sawblade through the line, both sides (the line doesn't show inside it) | Spins up for 1 s, then rolls at Wavell on the next beat, at 150 u/s | **Float over it** (+6). It cuts Wavell anywhere on the line, on either side, and pops a bubble that is too low. It flattens out 40 u before the end of the line, and he grows back out of the line in his place (0.8 s) |
| **Toad** | A squat toad, which sinks until only its eyes show | Croaks and squats (0.6 s), sinks (0.6 s) | For 3.5 s, a Bubble Burst blisters up every 0.45 s, anywhere in view, on either side of the line at random (on top floating up, under it floating down), but never within 18 u of Wavell. He croaks again every third bubble. Each sits on the line for a beat, then floats off and bursts in the air 1.6 s later. Keep clear: walking into one on his side, or its spray, leaves him dizzy, and the spray pops his bubble. |

- **Front wave**: 30 u high, 120 u/s towards Wavell, its crest on top of the line, spilling water as it rolls: about 40 a second of the crash's jets and drops, thrown off its crest forward and down the way it goes (bottom left as it comes in), at about 1.6 times its speed so they run out ahead of the crest, sized to its height and gone within 0.5 s, with spray blowing off it. It hits him on the line from either side.
- **Saw**: 16 u radius with 12 teeth 7 u long, plus 8% for each size he has left. It cuts and pops out to the tips of its teeth (23 u, plus 2 u).
- **His size**: every shape is drawn 8% bigger for each size he has left.
- **Phases**: each hit makes him angrier.

| Phase | Sizes left | Powers | Front wave after | Rest between powers |
| --- | --- | --- | --- | --- | --- |
| 1 | 3 | Front wave, cat, saw | every 2 other powers | 2.4 s |
| 2 | 2 | (same) | every 3 other powers | 1.95 s |
| 3 | 1 | + Toad; 30% chance of a power straight after another | every 4 other powers | 1.5 s |

- **His choices**: he never uses the same power twice in a row. He never opens with the front wave (the one that can be sent back at him): he opens with 2 other powers, picked from all of them (cat, saw, or the toad, even though it otherwise only comes in phase 3), and only then sends the front wave. After it come exactly as many other powers as his phase says (2, 3, then 4: he gets harder to hurt as he shrinks), then the front wave again. The others are picked by weight (cat 4, saw 4, toad 4), from the phase each comes in.
- **Powers on the beat**: he picks a power on a beat, and Tide-Al's lean, the shot and the saw's roll land on the beat.
- **Sparkles** keep coming during the fight, at most 3 at a time. Each hit leaves 2 by him.

### His visits

Before the fight he comes to check on Wavell once a loop, near the end of level 6 or level 7, picked at random each loop (Boss knobs: the first and last level it may be; 0 turns the visit off).

- **When**: once at least 80% of the way through the level by score, counted from the score the level began at (so a game started at level 6 with `?level=6`, or the difficulty editor's level picker, gets a visit too), and not with the next level already due, and only when the line is quiet: Wavell alive and on the line, no Whiplash, reflux or front wave about, no Rage or Orca going.
- **He comes in quietly**: first the music fades over 8 s as his creeps in, as before the fight (no quake), and nothing new comes meanwhile. Then he rises with no shake, a low tremble, and his own music plays, its first three layers, for as long as he is there. Nothing new comes (no enemies, no power-ups) and the level doesn't go up; what is already on the line stays. He rises out of the line ahead of Wavell in 1.5 s, at his smallest (one size), and no name or circles show at the top. The end of the line crumbles at the level's own speed.
- **One power, once**, 0.4 s after he is up, on a beat, with the same telegraph as in the fight. On the first loop: the **cat**, a single shot (one of its three moves, at random). On later loops: any power but the front wave, at random; the toad's bubbles then come for 1.5 s instead of 3.5 s. The front wave is kept for the fight. Dodging scores as in the fight (+6).
- **He can't be hurt**, and walking into him hurts as in the fight.
- **He goes**: back to his blob, a stare for 0.8 s, then he sinks into the line (1.4 s), with a low tremble and a small hump rolling away to the right. All the while he keeps moving right, at least twice his walking speed (120 u/s) and faster if Wavell closes in (up to 255 u/s), so Wavell can't walk into him. The level's music comes back, from its first bar.
- No hint or text shows for a visit.

### Beating him

- He melts flat into the line (1.4 s), and one huge hump rolls away to the right, with 250 base points. No text shows.
- After 3.5 s of quiet line, the levels start over at level 1 on the next loop, with a screen shake and no banner: THE LINE CONTINUES is written in the title's hand by the nearest of the two lines behind the game, going by from right to left at 40 u/s (its letters about 20 u high). The letters are that line itself, as faint as the rest of it. The score carries on, and so does the count of levels: loop 2's level 1 costs like a level 11 (see [Levels](#levels)).
- **Every enemy comes from the start of loop 2.** Each kind's first-after time (Disturchin 14 s, Worm 10 s, Bubble Burst 6 s, Whiplash 22 s, reflux 5 s) no longer applies, and every kind is due at once, so they all come in the first bars, one after another on the cues; up to 4 threats are out at once (see [One at a time](#one-at-a-time)), and enemies come on two beats a bar from loop 2's level 1.
- **Each loop counts 2 levels harder** for every ramp (crumble speed, spawn rates and so on): loop 2's level 1 plays like level 3. The tempo is the exception: it carries on from the boss (see [The beat](#the-beat)). The level gates (Whiplashes, threats overlapping, two enemies a bar, floating bubbles) use the same harder level.
- The music keeps going with all its layers: from the second loop on, every level plays them all (seven for Epic). The chosen style comes back from its first bar as he is beaten.
- **The bar gets shorter each loop**, from the next bar, so the enemies' cues (once or twice a bar) come closer together. Bars by length in quarter notes: 5/4 (5), 4/4 (4), 7/8 (3.5), 3/4 (3), 2/4 and 6/8 (2). Each new loop goes to the next shorter one: from 4/4, loop 2 plays in 7/8, loop 3 in 3/4 and loop 4 on in 2/4. One already as short as they go (2/4 or 6/8) stays. The audio menu can still change it. A new game starts in the one picked in the audio menu.
- The HUD shows the loop: LOOP 2 · LEVEL 1.

## Sparkles and power-ups

Sparkles are the bait: chasing them gives ground to the line. The power-ups are the Rage knot and the Killerwave, an enemy you can ride.

- Every enemy killed leaves 2 sparkles, one on each side of the line, except a Bubble Burst he walks into. A Sinepede leaves 2 for each segment flattened, as it goes.
- More appear on their own about every 3 s, at most 6 at a time, as many below the line as above, often behind Wavell.
- They drift at random and blink out after a few seconds.
- 12% are **gold**. Gold ones sit 45–65 u off the line, where only his bubble reaches, and are worth 5×. Normal ones sit 6–40 u off.
- Each sparkle counts towards his next size (10 per size).
- Catching them in a chain within 2.2 s of each other scores 1, 2, 3… up to 8 points each (see [Scoring](#scoring-and-levels)).

### Rage

A small scribble of loops tangled into the line (24 u long, up to 15 u off it on each side). It throbs fast and keeps changing shape and colour. It is the original game's Nuke, used the moment it is picked.

- **When:** at most one a level, from level 4 on, 10 s into the level; never during the boss fight. A level passed in under 10 s has none. Never while the Killerwave is out, nor within 15 s of it going. It sits 100–160 u ahead of Wavell, never on a Disturchin (it waits for a clear spot), swells from a small tangle to full size in 0.3 s, and stays 12 s, blinking for the last 2 s. The end of the line eats it if it gets there first.
- **Picking it:** walk into it from either side of the line, or touch it with the bubble. The bubble then heads straight back to the line (160 u/s) and lands whatever the keys say; he ties back in and takes the knot once he is standing. Nothing can hurt him on the way down, the bubble's time stands still, and the knot waits for him.
- **Untying it:** sparks of every colour burst out of it, and his outline takes on its changing colours until the last wave is gone. For 0.55 s he tugs the loops apart, shaking, as they pull out into his hands. From then until the last wave is gone, Wavell holds still on a flat stretch of line, nothing can hurt him, and every sparkle on the screen spins in to him in small, fast loops (110 u/s straight in towards him, running round loops about 8 u across at 170 u/s, three and a half a second, some one way round and some the other; the loops shrink close in, so each lands; through the line too) and counts as caught, chain points and all. The end of the line stops while he unties it.
- **Making the waves:** he shouts YEEEEH! and the screen shakes; no word comes up. His eyes go red and look up. He crouches and grabs the line with both hands, 13 u out on each side (0.2 s), and heaves it up over his head (to 0.45 s). The line in his hands follows them, down to rest 17 u further out, while the stretch under his feet stays flat. Then he beats it down and up, one stroke every 0.36 s. A huge wave (50 u tall) goes out each way at the end of each stroke: a crest with his arms up, a trough with them down, a crest again: three each way, at 130 u/s. Then he lowers the line back to rest over 0.6 s.
- **Clearing:** the waves end every creature they pass, and once they reach the edge of the screen, everything beyond it on that side. That covers Sinepedes, Worms, Disturchins, Bubble Bursts (in the air too), Whiplashes, Line refluxes and spray. Each creature cleared scores 5 and leaves its 2 sparkles. A Sinepede still on its way in is called off.
- **The line:** the waves going left carry the end of the line back off the screen, and it then stops for 2 s, as after a wiped Whiplash. The lead gauge fills.
- **After it:** no new enemy comes until all the waves are gone.

### Killerwave

An orca made of the line (a killer whale: a killer wave). It is an enemy, and a power-up for whoever rides it.

- **When:** from level 5, one every 35 s, never during the boss fight, while a Rage knot is on the line or being used, nor within 15 s of the last one going. It needs Wavell on the line with at least 220 u of line behind him. It comes up as far back as that line allows (its head up to 140 u behind him, its tail at least 15 u clear of the end), and the end of the line waits until it charges.
- **Coming up:** first only its fin cuts up out of the line, growing from a low bulge to the full fin over 1 s on an otherwise flat line, and comes after him at 1.15× his walking speed (his speed at his size), so he can't outwalk it. Its head never comes closer than 8 u behind him while only the fin shows. Once its head is as far behind him as it goes in a third of its rise (about 50 u), or after 2 s of chasing, the rest of it comes up (1.2 s) and it opens its jaws (0.5 s), keeping its pace all the while: it does not slow down for him, and once it is nearly all out it clears every creature along its body. Then it charges off to the right at 240 u/s, faster than he walks or floats.
- **On the line, he is hit:** if it reaches him, or he walks into it, while he is on the line (either side), it hits him once (while only the fin is out, only the fin hits), like any enemy: he loses a size, or it is game over at no size. He is thrown back along the line away from its fin (knockback 400), and it dives straight back in where it is: its body sinks to the fin (0.2 s), then the fin into the flat line (0.15 s). It never charges after hitting him, and the end of the line comes on again.
- **Up in the bubble, it goes by:** under the bubble it does nothing to him. It clears every creature along its body as it goes, as Rage does (5 points each, and their sparkles), and leaves at the right of the screen.
- **Ridden:** if his bubble comes down on the back of its fin (touching the fin, no further forward than its tip), he grabs the tip and rides it. If it was still coming up, it carries on coming up at its own pace with him on it. He hangs from it by one hand, his body streaming out behind like a flag. He shouts YEE-HAA!, and it races to the right at 340 u/s for 4 s, clearing every creature along its body. Meanwhile the controls do nothing and nothing can hurt him. Then it slows down (0.6 s) and sinks back into the line (1.1 s). As it goes down he hangs straight, and once his feet reach the line he lets go, standing, and the controls are his again.
- Attacks do nothing to it.

## Scoring and levels

Every score is multiplied by 1 + half Wavell's size: ×1 at no size, ×1.5, ×2, up to ×2.5 at full size (rounded to whole points). A hit lowers the multiplier along with the size. The multiplier shows left of the score. Levels go by the score, so staying big brings the levels on faster.

| Event | Base points |
| --- | --- |
| Sinepede segment cancelled | 4 |
| Worm killed | 5 + 3 per size it grew |
| Disturchin killed | 4 + 3 per size it grew |
| Bubble Burst popped | 3 |
| Whiplash pulled flat | 10 |
| Whiplash wiped back | 10 |
| Whiplash floated over | 6 |
| Line reflux passed safely | 6 |
| Boss's front wave floated over | 6 |
| Boss's front wave pulled flat, or sent back | 10 |
| Boss's saw floated over | 6 |
| Boss hit | 50 |
| Boss flattened | 250 |
| Sparkle | Chain position (1–8), ×5 if gold |
| Creature cleared by Rage | 5 |
| Creature cleared by the Killerwave | 5 |

### Levels

- There are 10 levels. Each level costs 50 points more than the one before, and past level 2 another 75 more again (Progress knobs), so from level 3 each costs 125 more than the last: level 2 starts at 50 points, level 3 at 150, level 4 at 375, level 5 at 725, level 6 at 1200, level 7 at 1800, level 8 at 2525, level 9 at 3375 and level 10 at 4350. Later loops carry on the count, as if the levels went on past 10: loop 2's level 1 costs 1225 points (like a level 11), its level 2 costs 1350, and so on up to 2225 for its level 9; loop 3's level 1 costs 2475.
- A level-up shakes the screen and plays the level sound. There is no banner: the nearest of the two lines behind the game writes LEVEL 2, LEVEL 3 and so on (at level 10, the boss fight: THE SILENCER) in the title's hand, going by from right to left at 40 u/s, the same way as THE LINE CONTINUES after the boss. A new word replaces one still going by.
- Level 10 is the last: the boss fight (see [The boss](#the-boss-the-silencer)). Beating him starts the levels over on the next loop, 2 levels harder.
- The best score is saved in the browser.

### What changes with the level

Anything that gets harder is a ramp: a value at level 1, a change per level and a limit. The steps are small enough that level 9, the last before the boss, is still fair; most limits are only reached in later loops.

| Ramp | Level 1 | Per level | Limit |
| --- | --- | --- | --- |
| End of the line speed | 40 u/s | +2 | 80 u/s |
| Tempo | 70 BPM | +2 | 120 BPM |
| Sinepede segments | 1 | +0.2 | 4 |
| Disturchin warning | 1.6 s | −0.07 | 0.8 s |
| Disturchin distance ahead | 185 u | −6 | 110 u |
| Bubble Burst time to burst | 1.74 s | −0.03 | 1.1 s |
| Whiplash chance per roll | 35% | +2.5% | 100% |
| Reflux chance per roll | 29% | +2% | 100% |
| Threats out at once (from level 4) | 2 | +0.1 | 4 |
| Music layers (one instrument per level; all from loop 2 on; the Silencer's music: 3 on a visit, 4 in the fight +1 per hit) | 1 | +1 | 5 (7 for Epic) |

Spawn intervals are in the [Enemies](#enemies-and-hazards) table. Other level gates: Sinepedes come from level 2, Whiplashes from level 3, threats overlap from level 4 (at most 2 at once on the first loop), enemies come on two beats per bar from level 7 (from level 1 after the boss), Bubble Bursts float off from level 6, and the Quake comes once a level from level 6 and twice from level 8.

## Music, beat and sound

The game has no recorded soundtrack. Web Audio synthesizes every note as the game plays, so the music follows any tempo and time signature exactly.

### The beat

- The beat is on by default (first knob of the Beat group in the difficulty editor).
- The whole world runs at BPM / 75, so everything stays the same length in beats. At 75 BPM the walk cycle is exactly half a beat.
- The tempo starts at 70 BPM, rises 2 BPM per level up to 120 (so the first levels run a little slower than the base 75, and level 9 plays at 86), and only changes at the start of a bar. After the boss it does not start over: loop 2's level 1 plays at 90 BPM (one step past the boss's 88), and from there it rises 1 BPM per level, on through every loop (loop 2's level 9 at 98, loop 3's level 1 at 100), up to 120. After the boss, each loop switches to the time signature with the next shorter bar.
- The beat is counted in simulation steps (96 steps of 1/120 s per beat), never on a clock, so replays are exact.
- The line lights up on each beat, brighter on the first beat of a bar, so the beat can be seen with the sound off.
- **Enemies come in on the beat**: on the last beat of the bar, and from level 7 also on the beat half a bar before it. That is never more than two per bar. Kinds take turns: the one furthest past its due time goes next. A Sinepede is called 2 beats ahead of its cue beat, so its hum is heard first.
- **Enemy actions wait for the beat**: a Disturchin's spikes, a Whiplash or Reflux setting off, a Bubble Burst letting go or bursting. Warnings and fuses last whole beats.
- **Time signature** (2/4, 3/4, 4/4, 5/4, 6/8 or 7/8, from the audio menu) sets the beats per bar. A change waits for the next bar.
- **The tempo counts quarter notes.** In 2/4 to 5/4 a beat is a quarter. In 6/8 and 7/8 a beat is an eighth note:
  - **6/8**: six eighths of a third of a quarter, so a bar lasts two quarters. The music is felt in two steps of three eighths, one per quarter of the tempo: the kick on 1, the snare on 4, and each step split in three, so it sways.
  - **7/8**: seven eighths of half a quarter. The music is felt in three uneven steps, 2 + 2 + 3 eighths, so it limps: the kick on the first and third steps, the snare on the second.
  - The world runs at the same speed in all six, and a Sinepede is still called two quarters before it comes in (six eighths in 6/8, four in 7/8). Enemies come in on the eighths, as on any beat.

### Music styles

| Style | Sound | Swing |
| --- | --- | --- |
| Vibe | Swung lo-fi, electric piano | 0.22 |
| Chill | Pads and bells | none |
| Trip | Trip-hop: heavy lazy beat, vinyl crackle, Rhodes, strings, sliding theremin-like lead, over B Em7 A B | 0.3 |
| Lotus | Temple woods alone at level 1, then a koto arpeggio, then shakuhachi-like flutes, then a soft drone, then taiko and koto sweeps; in the yo scale (A B D E F♯) | none |
| Epic | An orchestra over Am F C G (two bars each), in A natural minor. Level 1: timpani on the root and fifth and driving cellos. 2: marching drums, syncopated: a field drum on a 3 + 3 + 2 over two beats (on 1, the last sixteenth of 1 and the "and" of 2), pushing ahead of the beat, and a military snare playing a marching cadence over the same two beats: "TAT, ta-ta" (a flammed accent on 1, two taps on its last sixteenths), then "rrrrr-TAT" (a buzz roll swelling into an accent on the "and" of 2), rolling right through the last beat of each phrase. A snappy, high crack of the wires and rim on top of every accent and tap. 3: basses and violas holding the chords, a choir singing "aah" on the second bar of each chord. 4: violins in syncopated triplet hits on the chord's top notes (over two beats of triplets: hit, rest, accent, then rest, accent, hit; the accents off the beat, held a little), a glockenspiel sparkling down the chord at the end of each 4-bar phrase. 5: a horn tune on the strong beats, trombones punching the chord on the off beats. 6: a bass drum on each bar, a military snare on the triplets rolling into each phrase, a crash opening each phrase (a cymbal swell and a timpani roll lead into it), trumpet fanfares. **7: the tuba call**, every two bars: a short root, then the fifth held long to the end of the bar (A 110 to A 220 range, wide open so it carries on small speakers, with a horn an octave over it and a sine under it), the loudest part of the orchestra while it plays. | none |
| Anxiety | A tempo that seems to run away for ever, built on two endless loops 8 bars long that join with no seam. Level 1: the anchor, a heartbeat (lub-dub) on every downbeat over a low A, and a clock tick on every beat. 2: a Risset rhythm, ticks on five rungs each twice as fast as the one under it, every rung speeding up smoothly to twice its speed over the 8 bars, the loudest in the middle, the fastest fading out and the slowest fading in, so the ticking seems to speed up for ever; it floats free of the beat between and lands on it at the head of every 8 bars. 3: a Shepard tone, octaves of a sine all gliding up an octave over the 8 bars, the top one fading out as a new one fades in under, so it seems to rise for ever. 4: a hemiola, a pluck on every sixteenth in groups of three (A, B♭, A, the first leaning in) against the beat's four, and a bass note every three eighths. 5: strings on a tense chord (A, B♭, E) swelling and ebbing over the 8 bars | none |
| Tekno | Four-on-the-floor kick, offbeat bass, acid line, rave stabs, over Am7 Dm7 Fmaj7 E7 | none |
| Funky | Hard funk, everything on the one: eight bars of bright ninth chords, a bar each, A9 A9 D9 D9 A9 C9 D9 E9 (the E9 pulling back to A9 on the one), in A mixolydian. Level 1: the kick hard on the one, again on the "and" of each strong beat and before the backbeat, and a fat synth bass, tight and sliding (the root on the one, the octave popped, then down the seventh and the fifth, sliding into the major third on the way back to the root). 2: handclaps, a big one on every backbeat, a quick double clap into it every other bar and one on the "and" of the last beat every 4 bars, and tight hats. 3: an electric piano stabbing the ninth chord (its third, seventh and ninth) short on the off sixteenths and pushing ahead of each bar. 4: a talk box singing a riff up the chord, "wow, wow-wow". 5: horn hits on the one of every other bar and stabs on the "and" of each last beat, and a high synth lead whining a bright tune in A major pentatonic | 0.1 |
| Chiptune | Square waves and noise | none |
| Bluegrass | Upright-style bass, guitar strum, banjo rolls (Karplus-Strong plucks) | 0.08 |

- **One key.** Every style is in A, the key of the Sinepede's two notes, so game tones always fit. With Lotus on, Wavell's tones move to the nearest note of the yo scale; with Epic on, to A natural minor; with Funky on, to A mixolydian.
- **The style dresses every sound.** A lowpass and an echo timed in beats go over all game sounds, and Wavell's tones use the style's waveform.
- **Building up.** Every style has five instruments. Level 1 plays the first, and each level adds one, until all five play from level 5. Epic has seven: its sixth joins at level 6 and its tuba call at level 7. The start screen plays the first five.
- **Chords by name.** Tekno's and Trip's progressions are one line each (`TEK_CHORDS`, `TRIP_CHORDS` in `src/core/styles.ts`), and their bass and leads follow each chord's scale.
- **Levels.** Sound effects play at 0.55 and music at 0.5, so the effects sit under the music.
- Each style plays on the strong beats and backbeats of the chosen time signature, not a fixed count of four.
- **Nostalgia mode** bitcrushes the music to match the low-resolution look: 8,000 samples a second at 8 bits, filtered at 6.5 kHz before and 4.5 kHz after. The crusher is only made the first time Nostalgia mode is turned on: it needs an AudioWorklet, which moves all the sound onto the worklet's own thread, and on an Android TV box that thread fell behind until every sound buzzed and crackled.

### Sound matches shape

- **The Silencer:** a low tremble as he rises and as he rears up, a deep bass building up as his wave rears and a crash cymbal, a slap of water and a boom when it crashes, a meow for the cat (a buzzy tone through a vowel-like filter), a whine that spins up for the saw, a deep, rasping two-part croak for the toad ("rrr-ribbit": a buzzy voice falling in pitch, chopped 35 times a second, through two throat formants), as he turns into it and every third bubble, a tone rising away when his wave is sent back at him, and a big falling groan when it hits.
- **Sinepede:** pure sine tones whatever the style. It announces itself as it comes on screen with one note per segment, high for a crest, low for a trough, at 0.45 (`CALL_VOLUME`). Each cancelled segment plays its own note. The nearest one also hums: a sine at 220 Hz for one segment and 110 Hz more for each segment after it (330 Hz for 2, 440 Hz for 3), slightly saturated and with a little reverb (the cheap room where the sound is light, below). The hum starts 2 beats before a Sinepede comes in and gets louder as it closes in.
- **Disturchin:** a low tremble under the fuzz with a faint crackle of static and a thin buzz over it, both growing through the warning, then a harsh, clipped sound while its spikes are out. Each size it has grown (fed by the wrong attack) makes it a major third lower (an octave at 3 sizes) and louder (×1.4 at 1, ×2.2 at 3: about +7 dB). The blip as a wipe feeds it or a pull shrinks it plays at its new size.
- **Whiplash:** from the left (behind him), a recorded whiplash made for the remake (`whiplash.mp3`, 2.2 s, a quiet recording peaking at -10 dB): played lower and darker than recorded (at 0.8 speed, about 4 semitones down, and through a lowpass at 1.8 kHz), so it runs 2.7 s: a short wind-up, then the crack 0.49 s in, then its own tail. It starts 0.49 s before the wave sets off, so the crack lands as it does (with less warning than that, it starts part of the way in), and is cut off if the wave never comes. It plays at 3.8 (`WHIP_SAMPLE_VOLUME`), about as loud as the music, and like the other sounds goes through the style's lowpass and echo, so it takes on each style's colour. Until the recording has loaded, a synthesized one made after it stands in (a whoosh winding up, the crack heavy from 400 Hz to 2.5 kHz, a soft bright hiss after it, a 2.5 s hall). The wipe and the Whiplash share one hall rather than each making its own: a hall is the costliest sound there is, and one per swing piled up until the sound broke up on slow devices. Where the sound is light (below) the cheap room stands in for it. It no longer sounds like a Reflux.
- **Worm:** from the moment it appears until it is gone, the nearest one drones: a low, buzzy A (55 Hz) through a vowel-like filter opening and shutting about twice a second, once per hump of its body ("wah, wah, wah"). It is heard from where the Worm is, and swells as it closes in on him. Each size it has grown (fed by the wrong attack) makes it a major third lower (an octave at 3 sizes) and louder (×1.4 at 1, ×2.2 at 3: about +7 dB).
- **Bubble Burst:** three blubs as it starts to form on the line, each a sine sweeping quickly up.
- **Quake:** the Silencer's own sounds. While the fuzz closes in, his wobble bass (`sawWobble`: two detuned saws and a square an octave under on A 110, driven into a resonant lowpass), its swing speeding up from 1.2 to 9 times a second and swelling; when it meets at Wavell, his saw's whine (`whirr`) for as long as the saw is out.
- **Flipping:** as he goes to the other side of the line, a round "whooop", like a voice or a slide whistle: a soft tone (a triangle with a sine) gliding an octave and a fifth in 0.4 s, D 294 up to A 880 for flipping up and A 880 down to D 294 for flipping down (the style's nearest notes), quick at first and easing into the note. Its filter opens as it starts, with a breath of air (the "wh"), and a little vibrato comes in as it settles.
- **Wipe attack:** the whip swung round: a soft whoosh rising in pitch (300 Hz to 1.5 kHz) and running across the stereo the way he faces, ending on a softer, lower version of the Whiplash's snap (around 1.8 kHz, with no air on top), both ringing on in a 2.5 s hall (`WIPE_WET` 0.6), which stays in the middle while the swing runs across, at the moment he lets go and the wave sets off. It goes past the style's lowpass. The pull keeps the original sample.
- **Floating:** as his head fills up to float (0.45 s) a breathy, flute-like whistle rises an octave, from A 440 to A 880, over a rush of air, its vibrato deepening as it fills, ending in a soft tick as the bubble lets go. Landing (0.4 s) is the same backwards: the tick as he touches down, then the whistle and the air sink an octave and die away.
- **Sparkles:** one twinkles in with two soft, high bells rising a fifth (E then B, over A 880) and, if it runs out uncaught, twinkles out with the same two falling. Several at once (within 0.08 s) make one sound. Catching one rings a bell one step up the scale for each sparkle in the chain: A 880 for the first, then B, C, D and on, an octave and more up for the eighth. A gold one rings an octave over it too. The chain, and so the notes, start over once it breaks.
- **Decorations under the music:** the Whiplash, Worm, Bubble Burst, flipping, floating, static and sparkle sounds go through the style's lowpass and echo and keep to its scale (A minor, or the style's own). Their levels (in `sfx.ts`, inside the sound effects' 0.55): `WORM_VOLUME` 0.3, `BLUB_VOLUME` 0.8, `FLIP_VOLUME` 0.25, `FLOAT_VOLUME` 0.35, `STATIC_VOLUME` 0.1, `CATCH_VOLUME` 0.3, `TWINKLE_VOLUME` 0.08; the Whiplash's recording plays at `WHIP_SAMPLE_VOLUME` 3.8, and the wipe goes past the lowpass at `WIPE_VOLUME` 2.2 (its snap at `WIPE_SNAP` 0.45). The Whiplash peaks about as loud as the music, the flip about 6 dB under the original flip, the wipe about 10 dB under the original wipe, and the Worm, blubs and the Sinepede's call about 10 to 14 dB under the music, the twinkles about 25 and the static about 30.
- **Wavell:** a bright run of notes when he grows, a falling one when he shrinks, and recorded shouts: YEEEEH! when he strikes the Rage pose (`yeah.mp3`) and YEE-HAW! when he mounts the Killerwave (`yeehaa.mp3`).
- **Killerwave:** an orca's whistle as it starts to come up, a quick rise then a long, shivering fall with a few clicks under it, and the same call higher as it charges.
- **Samples** from the original 2003 game cover the rest: appearing, vanishing, the pull, hits, kills, being eaten, Reflux, bubble pop, level pass, the Whiplash bonus and the Rage knot appearing (the original's bonus sound).

### Audio menu

- The speaker button at the top right opens it: sound on or off, music style, time signature.
- The game pauses while it is open, and the music keeps playing so a choice can be heard at once.
- M mutes in one press. Audio choices are saved in the browser.

### Start screen

- The start screen plays the chosen style, all five instruments, once the title has formed and Wavell has risen out of the line. Browsers only allow sound after the first tap or key, so on a first visit it starts then.
- It keeps the game's own beat clock, so it keeps playing through the audio menu without going back to the first bar.
- The version and build date sit small in the bottom right corner. Two taps or clicks on it within 0.5 s show the DEV box (links to the settings and the animation editor) in the bottom left corner, and two more hide it. It is hidden each time the page opens.
- Under the menu, hints take turns, 5 s each, fading in and out. They start from the first once Wavell has climbed out of the line, and start over each time the start screen comes back. The "↑ ↓ choose, Enter select" prompt is gone: how to use the menu is under Menu, in the controls.
- **The Silencer's music.** While he is on the line (in the fight and on a visit) his own music plays instead of the chosen style, whatever it is, in the game's tempo and time signature. It is heavy, dark dubstep in A Phrygian, over Am, Bb, Am, Gm, two bars each, at half time: the snare lands once a bar, halfway through it (the middle strong beat), so it seems to drag at half the tempo. Seven layers: half-time drums (a huge kick on the bar, a ghost kick into the snare every other bar, a big snare and clap, quiet eighth hats, a snare roll into each 4-bar phrase); a deep sine sub on the root with the kick and the snare; a wobble bass (detuned saws and a square an octave under, driven hard into a resonant lowpass swinging 1, 2, 4, 2, 1, 3, 6 times a beat and resting on the eighth, on the root an octave over the sub, jumping to the octave and the flat second); low brass stabs and a dark choir with a crash at each phrase; a theremin sliding through his falling motif over two bars; strings screeching in sixteenths on the chord's top and the flat second; timpani. A visit plays the first three; the fight plays four, and one more each time his wave hits him (six at his last size). It plays alongside the game's music through faders of its own: before he comes it creeps in, drums first, while the game's music fades (both ease to their loudness over about half a second). The game's music is silent while he is there, and starts again from its first bar when he goes or is beaten, as his fades out.
- Picking START doesn't restart it: the same beat and bar carry on, and the music thins to level 1's one instrument while the other four fade away over a second or two. Each level then adds one back.

## Visuals and screens

Everything is drawn as glowing vector strokes at the screen's native resolution. Nothing is a sprite.

- **Resolution and frame rate.** The canvas uses up to 2 pixels per CSS pixel, and at most about 4.1 million pixels in all (roughly 2560 x 1600). On a big tablet that lowers it, but never below 1 per CSS pixel. When more than 15% of the frames come over 1.5 times late in two 60-frame windows in a row, the game makes drawing lighter, one step at a time. The refresh rate it measures against is the shortest 20% of the last 120 gaps between refreshes, not the single shortest one, so a stray early frame can't make every frame look late. On a screen of 100 Hz or more it first draws on every other refresh, so 120 Hz runs at an even 60. After that, each step cuts the resolution by 20%, down to half. It goes below 1 pixel per CSS pixel only on a screen tall enough to keep at least 720 canvas pixels (a TV or a big monitor, where the browser's stretching hardly shows), so a phone stops at 1 per CSS pixel. The last step is lite mode: text and the title lose their blurred shadows (text gets a wide faint stroke instead), the title loses the haze behind it, every line loses its widest, faintest halo, and lines out of focus behind the menu take 3 strokes instead of 6. A device far too slow, with more than half its frames slower than 1/16 s in a window, goes straight to the lowest resolution and lite mode in one step. A window is 60 frames or 1.5 s, whichever comes first, after 30 frames or 0.5 s of settling, so a slow TV gets there within about 2 s. Only a gap of over 1 s counts as a pause rather than slowness. It never steps back up while the page is open. A steady throttle, such as a battery saver's 30 fps, doesn't count as slow. Faded-out lines aren't drawn at all, and the sky and the haze along the line are drawn once and reused.
- **Slow frames.** The game catches up on up to 0.1 s per frame, so it keeps real time down to 10 fps; below that it slows down. Beats are scheduled 30 ms ahead on the audio clock, or a little more than the longest recent frame (up to 0.25 s) on a slow device, so the music keeps time when frames come late.
- **Light orchestra.** On a TV (including the TV apps, which open the game with `?tv`), once a slow device has gone to lite mode, or once the sound can't keep up (below), the music plays light: a string section, a choir's note and a brass note each play one voice instead of three (or two for brass), as loud as they all were, with no vibrato. The same notes, a little plainer; it matters most for Epic, whose orchestra is by far the heaviest style to play (from about 120 voices sounding at once at level 7 to about 55). In Anxiety the light strings also leave out the top A of their chord.
- **Cheap room.** Where the music is light, the reverbs of the Sinepede's hum and of the wipe and Whiplash hall are a cheap room instead: four short echoes (30 to 44 ms) fed back at 0.82 to 0.85, through a 3 kHz lowpass each time round, fed at 0.15. It rings about as loud as the halls, shorter and plainer. On an Android TV box the hum's reverb alone took over a quarter of the time there is to make the sound and the hall nearly half; the room takes a twentieth. It always dies away: each echo comes back quieter and its filter has no peak.
- **Sound buffer on a TV.** The TV apps (`?tv`) make the sound 20 ms ahead instead of the browser's usual 5 ms. On an Android TV box the 5 ms buffer ran dry many times a second whenever the music was busy (433 times in 10 s of Epic at 7 layers), and the sound cut out; at 20 ms it did not once. On a TV the delay can't be felt.
- **Notes made once.** The music plays the same few notes over and over, and each one built afresh is a handful of oscillators, filters and gains. So the drums, timpani, glockenspiel, crash, strings, brass and choir make each note once, alone, with the same code, and play it back after as one buffer and one gain. A note plays as before until it is made, up to 3 at a time and none longer than 5 s; about 150 s of sound is kept (some 29 MB), and past that the notes unheard longest are let go. A drum with noise in it is made in 3 versions, so it doesn't hit exactly the same every time. It cut Epic, by far the heaviest style, to a fifth of its cost (in an offline render of 16 s at 7 layers, from 3.8 s of work to 0.8 s), below what Funky cost before; Anxiety and Funky cost about half.
- **Sound that can't keep up.** Each bit of sound has to be made before the speakers need it; when there is too much for the device, the audio clock falls behind the page's, or (on an Android TV box) the clock carries on while the sound runs dry, and the sound stutters and breaks up. The game checks every 4 s: when the audio clock falls behind, or the sound runs dry, by more than 5% (0.2 s) in two checks in a row (where the browser reports when it runs dry: Chrome), the music turns light; each time after that, it plays one layer fewer than it was playing, down to 2. Pauses, a hidden page and suspended sound don't count. It never steps back up while the page is open. `?perf` shows it as audio strain.
- **Testing performance.** Add `?perf` to the address to see the frame rate, what was chosen, whether the browser is taken for a TV, whether the music is light, and the last key pressed (its keyCode and name). `?lite` starts at the lowest resolution in lite mode, with the light orchestra. `?cpu` draws without the GPU, as a TV's browser may, for finding what costs the most on a computer.

- **One stroke.** Wavell leaves the line at his back toe, loops through his arms and head, and returns at his front toe. Creatures are spliced into the same stroke. Nothing crosses his face.
- **Appearing.** He climbs out of the line hands first, then head, then a press-up and his legs. On first load the line stays flat for 0.8 s and he rises slowly over 3 s; after that, appearing takes 1 s.
- **Dying.** Killed by an enemy, he sinks back into the line looking up (0.6 s) until one raised hand is the last of him. Burnt by the end of the line, the break runs along his outline from foot to foot (1.25 s) and drifts away in sparks.
- **Enemy deaths.** A killed creature melts into a hump that rolls on with the wave that hit it. A Sinepede leaves a ripple as each segment dies.
- **Screens.** The title is one unbroken stroke. Starting a game breaks it apart. At game over, FLATLINED appears and turns back into the title.
- **HUD.** Top left: size circles, with the lead gauge under them. Score with its multiplier to the left. Points pop up where they are earned. Each new level is written along the line behind (see above), not shown as a banner. During the boss fight, THE SILENCER and a circle for each size he has left sit under the level, fading in as he first glares at Wavell (not while he climbs out).
- **Nostalgia mode** (N or the checkerboard icon) gives a low-resolution look and is saved in the browser.

## Online scoreboard

The hosted game has an online board of the best players. It runs on a small server of its own (a Cloudflare Worker with a D1 database, in `server/`); the game stays on GitHub Pages. A build made without the board's address (`VITE_SCORE_API`) has no board: no SCORES entry and no initials at game over, as before.

- **Initials at game over.** After FLATLINED (0.8 s in), any game that scored at least 1 point asks for three initials, arcade style: letters A to Z and digits 0 to 9. ↑ and ↓ change the letter (wrapping from 9 back to A), ← and → move between the three, Enter or OK moves to the next and sends from the last. Esc or Back skips: nothing is sent. With touch or a mouse, tap the arrows above and below a letter, then SEND or SKIP. The initials start as the ones last sent (AAA the first time). Then "press any key" carries on to the title, 0.6 s after sending or skipping.
- **Not sent:** a game started with `?level` or `?size`, and initials on a short blocklist of rude words ("PICK OTHER LETTERS"). Quitting a game from the pause doesn't offer the board either: only a game over does.
- **What is sent:** the initials, score, level, loop, seconds played (game time, all loops) and the game's version.
- **The answer:** "ABC: PLACE N ON THE BOARD", where N is the place of that score among the best of each set of initials. Offline, or with the server down or busy, the score is saved in the browser ("OFFLINE: IT GOES ONLINE NEXT TIME") and sent the next time the game starts or the browser comes back online, oldest first. At most 20 wait; past that the oldest go. A score the server refuses is dropped.
- **SCORES page.** The menu's SCORES entry shows the top 10: place, initials, best score, and the level (and loop, past the first) it reached. Each set of initials shows once, at its best; on a tie the earlier score is above. The player's own initials (the last sent from this browser) are bright. It is fetched afresh each time the page opens, and says LOADING..., THE BOARD IS OFFLINE or NO SCORES YET when there is nothing to list. Enter, OK, a tap or Esc goes back.
- **Checks on the server.** Malformed scores are refused: initials not 3 of A–Z and 0–9 or blocked, a score not a whole number from 1 to 10,000,000, a level not 1 to 30, a loop not 0 to 50, a time not above 0 and at most 24 hours. A score above 3,000 + 40 points per second played is kept but hidden from the board (it gets no place: "SCORE SENT"); hidden ones can be shown by hand in the database. One address may send 10 scores an hour; past that the score waits in the browser.
- **Privacy.** The server keeps a salted hash of the sender's address for the hourly limit and clears it after a day. Nothing else about the player is stored.
- **Not proof.** The game runs in the player's browser, so a determined cheat can send a made-up score that passes the checks. The board is for fun, not prizes.

## Platform and saving

The game runs in the browser at <https://skepticowl.github.io/the-line/> and installs as an app (PWA), which also lets it play offline.

- **Updates in the installed app.** The app keeps a copy of the whole build and plays from it. Each new version is fetched in the background and shows the next time the app is opened. The files are fetched straight from the server, past the browser's own cache (GitHub Pages lets browsers keep a page for 10 minutes). A copy whose page loads code that isn't in that build is refused: the app keeps the version it has and tries again later. Before this, two deploys a few minutes apart could leave the app stuck on the owl.

- **Saved in the browser:** best score, key bindings, audio choices (mute, style, time signature), Nostalgia mode, the initials last sent and scores waiting to be sent. Only scores sent to the [online scoreboard](#online-scoreboard) are saved online.
- **Phones:** best held sideways. Held upright, the play area is the same and the view grows taller around it: more sky and two more far lines above and below, the HUD at the top of the screen, the thumb controls at the bottom; nothing changes in play. The screen is not locked sideways, in fullscreen or in the installed app. The corners icon goes fullscreen, except on iPhone. Install from the start screen's install button; on iPhone, from the Share menu.
- **Old address:** the game used to live at matamadio.github.io/the-line/. That address now forwards here (with the same query, so the TV apps still open in TV mode), and retires the old offline copy of an app installed from it. Best scores and settings saved there stay there: they are kept per address.
- **Own id:** the game lives under skepticowl.github.io, where other apps may join it, so the manifest has its own explicit id (`/the-line/`).
- **Loading screen:** black until the game is ready. When there is loading to cover (always in the installed app; in a browser tab only if the game is not up within 0.5 s) the owl picture (`public/loading.webp`) fades in from black over 1.6 s and calls (the owl recording, `public/assets/sounds/owl.mp3`, not when muted), stays 0.2 s, then fades into the game over 1.6 s. If the browser holds the sound back, he calls at the first tap or key while still showing. The game waits for the font (at most 3 s), and the title and menu animations start only once the screen has fully faded. The picture is in the offline cache.
- **Sound** starts at once where the browser allows it (as the installed app often does), so the title music needs no tap; otherwise it starts after the first tap or key press.

## Where the rules live

| To change | File | Edited with |
| --- | --- | --- |
| Difficulty: speeds, spawn rates, ramps, scoring, sizes, beat | `src/data/difficulty.json` (defaults in `difficulty.ts`) | Difficulty editor, `npm run difficulty` |
| Feel: walk, flip, float, wave, death and melt timings, and the look of Tide-Al's wave | `src/data/tune.ts` | Animation lab sliders, `npm run lab` (copy values back by hand) |
| Animation keyframes | `src/data/anim.json` | Keyframe editor in the lab |
| Rules and point values | `src/game/game.ts` | Code |
| The boss's shape, powers and phases | `src/game/actors/flattener.ts` (his numbers in `difficulty.json`, Boss group) | Code, difficulty editor |
| Beat and cue beats | `src/game/beat.ts` | Code |
| Music styles | `src/core/styles.ts`, `src/core/music.ts` | Code |
| Sound effects | `src/core/sfx.ts` | Code |
| Online scoreboard: what it accepts and hides | `src/core/scoreRules.ts` (shared by the game and `server/`) | Code |
| Design intent | [`docs/DESIGN.md`](DESIGN.md) | Text |

**Open question:** Wavell has one life and size as armour. The design notes call this a trial that may prove too hard.
