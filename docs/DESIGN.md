# Game design

**Every threat is something the line does, and every answer is something Wavell does to the line.**

This page explains the design. For every rule with its current numbers in one place, see [RULES.md](RULES.md).

## The line and the characters

- **The line is physical** (`src/game/line.ts`). It is a vibrating string simulated with the wave equation. Footsteps dent it, and Wavell's attacks act on it.
- **The characters are part of the line.** Wavell (`src/game/actors/wavell.ts`) is a knot: one stroke that leaves the line at his back toe, loops through his arms and head and returns at his front toe. He walks by sliding his feet along the line like a wave, climbs out of it when he appears, hands first, then his head between them, then a press-up and his legs (slowly the first time, out of a flat line, when the game loads), turns inside out through it when he flips under, fills his head up into a bubble to float off, the rest of him shrinking into the knot under it until the bubble snaps free and the line closes behind it, and lands the same way backwards: the bubble touches down, ties into the line, and he grows out of the knot as his head empties. When an enemy kills him he sinks back into it, looking up, until his eyes pop at the line and one raised hand is the last of him. Going up and coming down, the line runs over what shows of him and nothing crosses his face. Floating, the line loops away and ties off into a bubble that changes colour as time runs out. Landing, the bubble dives back in.
- **Creatures are spliced into the same stroke.** A Sinepede is a stretch of the line itself, bent into a sine wave, with narrow spikes in the same stroke, and it leaves a ripple as each segment dies.
- **The line has two sides.** Going down through the line leaves Wavell walking upside-down underneath until he goes back up. Everything works the same from there: pressing towards the line goes through it, and pressing away from it floats off in a bubble, which stays on its side of the line.

## Time is the pressure

The end of the line crumbles in, slowly at first and faster every level, and a lead of at most 240 units can be built up. A gauge under the size counter shows what is left. Every flip, attack or stop costs ground. If the end reaches Wavell he crumbles with it: the break runs along his outline from one foot to the other, and the burnt stroke drifts away in sparks, in every direction. Any creature it reaches burns the same way, along its own contour, as fast as the end of the line crumbles in, and the end carries on from its far side.

## Two attacks

- A **wipe** lifts the line overhead and sends a crest along it the way Wavell faces. It is spent on the first creature it reaches.
- A **pull** grabs the line ahead and hauls it in taut, flattening the nearest creature in view ahead of him. It sends no wave.

A creature is a bulge of the line, so: **pull in what is close on your side, wipe what is on the other.**

The wrong attack feeds it instead. It grows and is thrown back along the line, and each growth takes one more right attack. A Sinepede grows by a segment. A Worm grows a size, with dots over it showing how many attacks are left, and is worth 3 more points per size.

## Opposite waves cancel

Enemies on Wavell's side can hurt him, and the other side is no hiding place. Wavell and an enemy on opposite sides are opposite waves: as they close in, the enemy is pressed down while Wavell keeps his shape, and if they cross they cancel out. A flattened enemy melts into a plain hump of line that rolls on with the wave that hit it and dies away. With no size left to lose, Wavell sinks into the line.

## One at a time

Up to level 3, threats come one at a time, with a second of clear line between them. After that, they overlap, but only a few at once (two on the first loop), and never two arriving within a moment of each other.

## Levels

There are 10 levels, each costing 50 points more than the one before, and from level 3 125 more (level 10 starts at 4350, so the boss should take well over ten minutes to reach), so the bigger scores of the later levels, and of a bigger Wavell, still take a while to climb through. The end of the line crumbles faster each level. A new level is not announced by a banner: the nearest background line writes it, LEVEL 2 … and at level 10 the boss's name, THE SILENCER, in the title's hand, going by from right to left. Level 10 is the last: the boss fight against THE SILENCER (see [The boss](#the-boss)). Beating him starts the levels over from level 1, on a harder loop with every enemy in from the start and a shorter bar each loop (4/4, 7/8, 3/4, 2/4), so the enemies' cues come closer together, with the music still in full: the line continues. The tempo and the points a level costs do not start over: they carry on from the boss, the tempo rising more gently (1 BPM a level from 90) and each level costing what a level 11, 12 and so on would.

## The threats

| Threat | Where it is | Answer |
| --- | --- | --- |
| **Sinepede** (`sinepede.ts`) | Crawls along the line, as crests above it and troughs below it | The right attack for the segment facing you, one at a time |
| **Worm** (`worm.ts`) | Crawls underneath, sagging the line so you see it coming | Pull it, from either side. A wipe makes it grow and pushes it back. If it reaches you underneath it bites and leaves you dizzy. Walked over from on top, it hurts |
| **Whiplash** | Rolls in from behind | Float over it, or face it and answer it (attacking the other way does nothing). A pull cancels it (+10). A wiped one rolls back off the left of the screen (+10), carrying the end of the line back with it, and the end of the line then stops for 2 seconds |
| **Line reflux** | Runs parallel to the line, on one side of it, half Wavell's height away | Be on the other side |
| **Disturchin** (`urchin.ts`) | Stays still, on both sides of the line. It starts as a fuzz on the line, then bursts out in spikes for a second | Pull it, or wait it out |
| **Bubble Burst** (`bubble.ts`) | Blisters out of either side of the line, swells and bursts. From level 6, some float off and burst in the air | Pop it early with the right attack, or keep clear |
| **Quake** (`quake.ts`) | From level 6, the line itself: a fuzz closing in on him from both edges of the screen, yellow turning orange, to the Silencer's wobble bass. Where it meets, at him, the whole line turns into a flashing saw for a couple of seconds, to his saw's whine | Nothing kills it. Float high before the ends meet, and land once it has gone. On the line it is one hit; a bubble that touches the teeth bursts |

The rule for opposite sides doesn't apply to the Disturchin, which sticks out on both sides of the line: a pull always kills it and a wipe always feeds it. Each wipe bounces it back a little, as the wrong attack does to the other enemies, starts its time over and adds half a second to it, makes it bigger and takes one more pull to undo, with dots showing how many are left. Each size is worth 3 more points.

The Sinepede is the basic enemy. Each segment is half a wave. They alternate, so one that starts on a crest is a sine and one that starts on a trough is a cosine. It comes from level 2, one segment long at first, and gets longer with the level, up to three before the boss. The right attack cancels the segment facing you and sets the rest back a little: one attack takes longer than a segment takes to crawl its own length, so without that a long one could not be worn down in time. The wrong one throws it back and adds a segment at the far end.

Running into it, you both bounce back, away from each other, and you lose that ground to the end of the line. On your side of the line it gains a segment, at no other cost. On the other side the two waves cancel: it loses one and is thrown back, or if that was its last it flattens where it is, and you lose a size, or the game with no size left. A bubble always pops on it.

A Bubble Burst sprays drops that make Wavell dizzy: no moves for a moment and slow walking for two seconds. The wrong attack makes it swell and burst sooner. Walking into one on his side pops it but leaves him dizzy too; on the other side of the line he just walks by. Popped by an attack it leaves its sparkles like any kill; walked into, it leaves none.

From level 6, half of them let go of the line partway and float off, the way his own bubble does. Attacks along the line can't reach them, and a fed one is too heavy to go. When one bursts in the air, the spray pops his bubble, and leaves him dizzy if he is on the line under it.

The Quake is the late game's hazard: once a level on levels 6 and 7, twice on 8 and 9, and only when the end of the line is off the screen. It is not an enemy to answer but a timing test for the bubble: the two fronts closing in on him are the clock, wherever he walks. Float too late and the saw catches him, or the bubble bursts on its teeth; float as soon as the fuzz shows and the bubble bursts before the saw has gone. It turns the one escape the player has always had into the only one. It borrows the Silencer's sounds, his wobble bass and his saw, as a taste of what is coming.

## The boss

THE SILENCER (`flattener.ts`) is the original game's boss brought back, but not on a fixed screen: Wavell keeps running along the line, the end of the line keeps crumbling in behind him (at a steady 60 u/s, slower than level 10 would be), and the boss walks on ahead, always facing him from the right side of the screen.

He is made of the line, so he can take any shape, and **each shape is one power**. His outline flows from one shape into the next. Idle, he is a wobbly blob that never holds its shape, with eyes floating in it, staring at Wavell.

| Power | His shape | What it does | Answer |
| --- | --- | --- | --- |
| **Front wave: Tide-Al** | A breaking wave with a face: angry eyes, a toothy mouth under a lip dripping foam | Flows from his blob into its full curl, spraying, as a deep sound rises; leans over and crashes down on the line with a roar, bursting into a splash of water jets and drops, and sending a wave rolling at Wavell, like a Whiplash from the front. Its timing follows a reference animation, kept out of the repo | Wipe it facing it: it rolls back and hits him. The only way to hurt him |
| **Cat** | A chunky cat, its rear at Wavell | Charges with sparks drawn into its rear, and shoots three line refluxes from it, in a random order: crouched, at Wavell's height along the top of the line; risen, over his head (it only reaches him at full size, or floating); rolled on its back over to under the line (turning over round it like a barrel, never going flat), along the bottom | Be on the other side of the line from each low shot; stay on the line under the high one |
| **Saw** | A sawblade through the line, cutting it | Spins up for a second, then rolls at Wavell and flattens out before the end of the line | Float over it |
| **Toad** | A toad that sinks into the line until only its bulging eyes show | Bubbles blister up along the line, float off and burst | Keep clear, or get under the line |

As in the original, nothing Wavell does hurts him directly: only his own front wave, sent back. His sizes are his armour, as Wavell's are: three hits flatten him, and each makes him angrier. Phase 1 has the wave, the cat and the saw, phase 3 adds the toad, and sometimes one power straight after another. He never repeats a power, and the wave, the only way to hurt him, comes on a fixed rhythm that slows as he shrinks: after every 2 other powers at full size, then 3, then 4. Walking into him hurts.

His entrance takes its time, to make the fight an event: the music falls silent, the line quakes, he swells up out of it, opens his eyes, squints at Wavell and his eyes turn red, and only then does he attack.

He can't be skipped: a bubble that floats close to him, or tries to go over him, makes him bristle into a big urchin, spiky on both sides of the line, and one spike shoots out at the bubble and pops it. The fight is about facing him, not getting past him, and getting close is punished at once.

He is seen before the fight: once a loop, near the end of level 6 or 7, he comes to check on Wavell. The music goes quiet, one layer after another, then he rises quietly, smaller, to a lighter version of his own music, uses one power once (on the first loop a single cat shot), stares, and sinks back into the line, still moving right so he never ends up in Wavell's way. Nothing is written: the hush and his rising say it. He can't be hurt on a visit, and he never shows the front wave: the way to hurt him is kept for the fight. The visits are a threat that breaks up the levels and a preview of the fight, so level 10 doesn't come out of nowhere.

He climbs out with the screen shaking rather than a title. Beaten, the music plays on in full, and THE LINE CONTINUES is written by the nearest background line, in the title's hand, going by from right to left.

His shapes and powers are data (`src/data/boss.json`), made in the lab's boss editor: a shape is an outline drawn point by point with eyes and extra strokes, and a power is a list of steps, each flowing into a shape, on either side of the line, holding it and firing (a front wave, a reflux at a set height, a roll). New attacks can be put together there without code, from the same few actions.

Flattened, he melts into one huge hump that rolls away along the line. After a moment's quiet the levels start over from level 1 on the next loop, with the score carrying on. Each loop counts the difficulty two levels harder, and the music builds up from one instrument again.

## Size is armour

Wavell has one life, and his size is all that protects it. This is a trial and may turn out too hard. Every 10 sparkles caught make him bigger and walking faster, up to three sizes, with a bright run of notes. For a second and a half, fine copies of his outline ripple outwards and light runs along him from his feet to his head. The counter at the top left has a circle for each size: every sparkle draws a tenth of the next one. An enemy's hit takes a whole circle and leaves the sparkles towards the next one in place, and he flashes for a moment while nothing can hurt him. A hit with no circle left is game over.

This doesn't apply to the bubble. A bigger Wavell makes a bigger bubble, which lasts longer but is easier to hit, and when it pops the game is over. The end of the line also ends it, whatever his size.

Size is also worth points: everything he scores is multiplied by 1 plus half his size, so ×1.5 at the first size, ×2 at the second and ×2.5 at full size. The multiplier shows to the left of the score. Levels go by the score, so a bigger Wavell reaches the end sooner, and the multiplier tells the player why. A hit takes the multiplier down with the size, so a bigger Wavell has more to lose.

## Sound and shape match

The music is meant to be generated by the game itself, from the sounds of actions and enemies, so there is no recorded soundtrack. Mechanics stay simple and immediate, and an enemy's sound should say the same thing as its shape.

- **Sinepede:** pure sine tones. It announces itself with one note per segment, high for a crest and low for a trough. Its steady tone starts two beats before it comes in, so it is heard before it is seen, and gets louder as it closes in. Its pitch says how long it is: 220 Hz for one segment, 110 Hz more for each one after. Each segment you cancel plays its own note.
- **Disturchin:** a low tremble and a faint crackle of static under the fuzz on the line, then a harsh, clipped sound for as long as its jagged spikes are out. Fed by wipes, it sounds bigger: lower and louder with each size.
- **Whiplash:** a recorded whip from behind him, winding up as the line trembles and cracking just as the wave sets off down the line.
- **Bubble Burst:** a few blubs as it starts to swell.
- **Flipping:** a round "whooop", like a slide whistle, gliding up as he comes over the line and down as he goes under it.
- **Wipe attack:** a soft whoosh as the whip swings round, ending on a soft snap as he lets go, ringing on in a hall.
- **Worm:** a low, buzzy wah-wah drone, one wah per hump of its body, heard from where it is and swelling as it closes in. Fed by wipes, it sounds bigger: lower and louder with each size.
- **Floating:** his head fills like a balloon, a breathy, flute-like whistle rising an octave, and empties the same way backwards when he lands.
- **Sparkles:** they twinkle in and out with two soft bells, and each one caught in a chain rings a step higher than the last, so a good run climbs the scale.

These decorate the music rather than sit on top of it: they take the style's sound and scale, and play quietly, from the side the thing comes from.

## Rage

Now and then the line ties itself in a knot ahead: a scribble of loops on both sides of it, never still. Touching it, from either side or in the bubble, Wavell unties it, his outline catching its colours, then, red eyes to the sky, grabs the line in both hands and beats it up and down like a rope, sending three huge waves out each way. They clear every creature on the line and carry its end back off the screen. It is the original's Nuke, but used the moment it is picked, and like everything else it is the line itself. It and the Killerwave never come together, so each one gets its own moment.

## Killerwave

An orca of line comes up behind Wavell, fin first, and charges. It is an enemy and a power-up at once, and which one is up to the player: stay on the line and it hits, throws him clear and dives straight back in, so the two shapes never lie over each other and the line stays one line; float and it goes by under, clearing the way; come down behind its fin and he rides it, hanging on by one hand and streaming out like a flag, while it clears everything ahead. Its name is the joke: a killer whale, a killer wave.

## Sparkles are the bait

Every enemy killed leaves two sparkles behind, one on each side of the line. A few more pop up on their own, as many below the line as above it, often behind Wavell. They drift about at random and blink out after a few seconds. Each one counts towards his next size. Catching them in a quick chain is worth more and more, and gold ones, far off the line on either side, where it takes his bubble to reach them, are worth five times as much. Chasing them means giving ground to the line.

Enemies on the line never overlap. Those that crawl queue up behind whatever is ahead of them, a Disturchin or Bubble Burst only appears where there is room, and an enemy thrown back stops at the next one or shoves it along. The Whiplash and the Reflux are waves in the line, so they pass through the others, and a bubble in the air is off the line.

## The beat

A music-timing core for the game ([issue #3](https://github.com/skepticowl/the-line/issues/3)). It is on by default; the first knob of the Beat group in the difficulty editor turns it off.

- The beat is music, made by the game as it plays: drums, bass and chords in the style picked in the audio menu, with one instrument joining per level up to level 5. There is no recorded music. See [Music](#music).
- The line lights up on each beat, so the beat can be seen with the sound off.
- The whole world runs at `BPM / 75`, and the tempo starts at 70 BPM and rises by 2 BPM per level, then after the boss by 1 BPM per level from 90 without starting over, changing only at the start of a bar.
- Enemies come in on the beat, one to a beat and never more than two to a bar: on beat 4 only up to level 6, and on beats 2 and 4 from level 7. The kinds take turns, the one furthest past its time going next, so the commonest doesn't take every beat.
- What they do with a sound also waits for the beat: a Disturchin's spikes, a Whiplash or Reflux setting off, a Bubble Burst letting go or bursting. Warnings and fuses are whole beats.
- The time signature (2/4, 3/4, 4/4, 5/4, 6/8 or 7/8, from the audio menu) sets how many beats make a bar. In any of them, enemies come in on the last beat of the bar, and later also on the one half a bar before it. A new time signature, like a new tempo, waits for the next bar. The tempo counts quarter notes, and 6/8 and 7/8 are real eighth-note meters. The game counts their eighths, but the music is felt in bigger steps: 6/8 in two steps of three eighths, each as long as a quarter, so it sways at the pace of the others; 7/8 in three uneven steps, 2 + 2 + 3 eighths of half a quarter, so it limps. Each style plays its pattern once per step, and a step of three eighths is split in three. They were first built as six and seven slow quarters, really 6/4 and 7/4, which sounded much like 3/4; then as quick eighths with the whole pattern on each one, which sounded like a busy 4/4. The world's speed follows the tempo, not the beat, so it is the same in all of them.

## Music

The speaker button up to the right opens the audio menu: sound on or off, the music style and the time signature. The game waits while it is open, and the music keeps playing on its own so a choice can be heard straight away. M still mutes in one press.

The start screen plays the music too, all five layers, once the title has formed and Wavell has risen out of the line (and the browser has let sound start, after the first tap or key). It runs on the game's own beat clock, so it goes on through the audio menu, and a game started from the menu simply carries it on: same beat, same bar, thinned to level 1's single layer. Each layer plays through its own fader, so the four that drop out fade away (a pad can otherwise ring to the end of its bar) instead of stopping dead.

- **Made, not recorded.** Every note is synthesized with Web Audio (`src/core/music.ts`, styles in `src/core/styles.ts`): it follows any tempo and time signature exactly, costs nothing to download, and needs no licence. Plucked strings use Karplus-Strong, which is what makes Bluegrass possible without samples.
- **Styles:** Vibe (swung lo-fi, electric piano), Chill (pads and bells), Trip (trip-hop: a heavy, lazy beat with vinyl crackle, Rhodes, strings and a sliding theremin-like lead, over B, Em7, A, B in E dorian, set in `TRIP_CHORDS`), Lotus (a quiet, relaxing piece for shakuhachi-like flutes, koto, temple woods and taiko over a soft hum, in the bright yo scale of Japanese folk song), Epic (a glorious, pompous orchestra of timpani, cellos, basses, violas, a choir, violins, glockenspiel, horns, trombones, trumpets, marching drums and cymbals over Am, F, C, G, set in `EPIC_CHORDS`, with seven layers: the marching drums at level 2 and a glorious tuba call at level 7), Anxiety (a tempo that seems to run away for ever: a heartbeat anchor on the beat, a Risset rhythm that seems to speed up for ever, a Shepard tone that seems to rise for ever, a hemiola ostinato in threes against the beat's four, and strings swelling and ebbing), Tekno (a four-on-the-floor kick, offbeat bass and hats, and a squelchy acid line over Am7, Dm7, Fmaj7, E7: change the chords by name in `TEK_CHORDS` in `src/core/styles.ts`), Funky (hard funk, everything on the one: a fat sliding synth bass, a room of handclaps, electric piano stabs, a talk box, horn hits and a whining synth lead over eight bars of bright ninth chords (A9 A9 D9 D9 A9 C9 D9 E9), in A mixolydian, set in `FUNK_CHORDS`), Chiptune (square waves and noise) and Bluegrass (a soft, round upright-style bass, guitar strum, and mellow banjo rolls in the background) (in the order the audio menu lists them). Each plays on the strong beats and backbeats the time signature gives it, not on a fixed count of four. To add one, add an entry to `STYLES`. The Silencer has music of his own, `SILENCER` in the same file, which plays over whatever style is chosen while he is on the line: the music falling silent before he comes is his name made heard, and the fight's music builds up as he is hit. It is half-time dubstep, a heavy wobble bass and a backbeat that seems to drag, so the fight feels anxious and heavy, and it creeps in under the game's music as that fades.
- **Building up.** Every style is five layers. Level 1 plays the first, the base, and each level adds one instrument until all five play from level 5 on. The audio menu plays all five when no game is on, and the game's own number during one.

  | Style | Level 1 | 2 | 3 | 4 | 5 |
  | --- | --- | --- | --- | --- | --- |
  | Vibe | kick, bass, electric piano | snare | hi-hats | piano melody | warm pad |
  | Chill | pad, deep bass, woodblock | soft kick | shaker | bells | flute |
  | Trip | heavy kick, sub bass, Rhodes | dusty snare, vinyl crackle | lazy hi-hats | theremin lead | string swell |
  | Lotus | temple woods (block and clappers) | koto arpeggio | flutes (shakuhachi, high flute) | soft drone | taiko, koto sweep |
  | Epic | timpani, cellos | marching drums (syncopated field drum, military snare cadence) | basses, violas, choir | violins (syncopated triplet hits), glockenspiel | horns, trombones; at level 6, bass drum, snare, crash and swell, trumpet fanfare; at level 7, a tuba call |
  | Anxiety | heartbeat, low A, clock | Risset rhythm | Shepard tone | hemiola ostinato, bass | swelling strings |
  | Tekno | kick, offbeat bass | open hi-hat | clap | acid line | rave stabs |
  | Funky | kick, synth bass | handclaps, hi-hats | electric piano | talk box | horns, whining synth lead |
  | Chiptune | kick, triangle bass | noise drums | arpeggio | square lead | tom fills |
  | Bluegrass | bass, guitar, brushes | banjo | mandolin chop | fiddle | spoons |
- **One key.** Every style is in A, the key of the Sinepede's two notes, so the game's tones always fit the music. Lotus's yo scale (A, B, D, E, F sharp) keeps both of them, and with Lotus on, Wavell's tones are moved to the nearest note of the scale too.
- **The style dresses every sound.** A lowpass and an echo timed in beats go over all the game's sounds, and Wavell's tones take the style's wave. A Sinepede's tones stay pure sines whatever the style: it looks like a sine, so it sounds like one.
- **Nostalgia mode** puts the music through a bitcrusher, to match the low-resolution look: 8,000 samples a second at 8 bits, with filters at 6.5 kHz before and 4.5 kHz after. An earlier version, with 16 levels per sample, hissed and swallowed quiet notes.

## The online board

The best players go on a board everyone can see. Entering a name is arcade style, three initials picked with the arrows, so it works the same on a keyboard, a phone, a joypad and a TV remote, and keeps names short and mostly clean. A game over offers it; a game quit halfway doesn't. The board is for bragging, not prizes: the game runs in the player's browser, so the server only keeps out scores that can't have been played.
