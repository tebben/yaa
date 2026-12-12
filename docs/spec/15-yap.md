## Yap
Lands in: Yap (`docs/plan.md`), beside the milestones.

Yap is yaa's mascot: a goo drop whose curl tip glows, drawn in pixel art over the window by the built-in `mascot` plugin's scene (`03-plugins.md`, Scenes). The plugin is enabled by default, but Yap is not on screen until asked for. Shown when the app quits, it is back at start; hidden, it stays hidden. Choices and rejected options: `docs/decisions/0123-yap-and-scenes.md`.

### Showing and playing
- `leader y y` or Show Yap in the palette shows Yap and has it say hello; `leader y h` or Hide Yap closes the scene.
- `leader y c`, Play as Yap, or a click on Yap gives Yap to the player: Yap's element takes focus and the keyboard (`01-ui-layout-theming.md`, Passthrough). Escape gives Yap back and returns focus to where it was; focus leaving Yap gives it back too.
- Played, A and D or the arrows run; W, Up, Space or K jump; Shift, X or J dash; S or Down drops through a panel, or slams in the air; E or L does the form's special move; 1, 2 and 3 turn Yap into the drop, the viking and the dino. Keys are read by their place on the keyboard, so any layout works.
- While Yap is played, its portrait, cut live from the window, its five hearts, its form and its special move, lit when ready, show in the window's top left corner, framed in the mood's tone.
- A drag picks Yap up and the release throws it at the pointer's speed, capped. A hard landing or a throw into the window's side splats goo that drips and fades, makes Yap dizzy for a moment and costs a heart. With no hearts left Yap faints for 2.6 seconds and comes back as the drop with all five.
- `leader y d`, `leader y v` and `leader y b` turn Yap into a dino, a viking, and back into the drop. The body flows from one outline to the next with a pop.
- `leader y g`, Yap's games in the palette, or G while playing Yap opens Yap's games (below).
- `leader y a` turns asshole mode (below) on or off, and shows Yap; `leader y m` mutes or unmutes Yap. Both write the setting, and Yap says what changed.

### Settings
The plugin's page in the settings screen:
- Size: Small, Normal, Large or Huge, 3, 4, 5 or 6 CSS pixels to an art pixel.
- Glow: 0 to 150% of the designed brightness of the bloom and the pool of light.
- Activity, how busy Yap keeps itself on its own: Couch potato, Chill (the default), Curious, Hyper or Gremlin. A busier Yap rests less and for shorter, gets the zoomies more often and plays more idle animations; a couch potato still gets them now and then, and naps soonest. In asshole mode it sets how many antics a minute: 0.6, 1.2, 2.5, 4 and 8.
- Decorations: on (the default) or off, whether things that fit Yap's form grow on the panels' tops while Yap is played.
- Sounds: on (the default) or off, whether Yap makes noise over the window. Turned off, what is playing stops at once. The games keep their own music and sound switches.
- Asshole mode: off (the default) or on.

### Movement
- Yap moves in whole art pixels (the Size setting's CSS pixels, rounded to whole device pixels), at a fixed 60 steps a second, so control is exact: it stops exactly at the window's sides and on surfaces.
- It stands on the floor, the footer's top, and on the tops of the panel groups on screen, which it jumps through from below.
- Running accelerates to a top speed; a jump has coyote time and a buffer of 0.1 seconds each, grows higher while held (variable jump height) and hangs briefly at its apex. One more jump is allowed in the air, and one dash, in any of eight directions or the way Yap faces; both come back on landing.
- In the air against the window's side, holding towards it slides Yap down slowly, and a jump pushes off it, up and away, and gives the dash back. For 0.12 seconds after, the keys cannot pull Yap back, but then they can: jumping off a wall and steering back to it climbs it, a little higher the longer jump is held.
- Down in the air, or held while dropping through a panel, slams: Yap hangs for 0.08 seconds, then falls straight down at 480 pixels a second until it lands. A dash cancels it, and so does a jump: an air jump if Yap has one left, or else a plain fall. Yap's own drops do not slam.
- On its own Yap stands about, reads the chat, walks, jumps onto panels in reach, drops off them and sometimes gets the zoomies, as often as the Activity setting says, pressing the same input the player does. Zoomies turn where Yap can still stop short of the window's sides, and its own charge stops short of them; one zoomies run in ten is reckless and bonks into the side. The player's charge into the side bonks.
- Reading: a quarter of Yap's rests, while a chat panel is in front in a group on screen, Yap walks up beside it, on its left or else its right, faces it and reads it for 6 to 11 seconds, its eyes running along each line from the top down, a page every five seconds, and sometimes says what it thinks of it.

### Moves
- A slam lands with two flat shockwaves along the surface, thick and nearly white at first, a shake and dust both ways. Each form falls and lands its own way: the drop stretches into a teardrop trailing goo and splashes; the viking raises its axe overhead and strikes sparks; the dino spins like a drill and lands dizzy.
- Special moves, with a short cooldown: the drop lashes its curl like a whip, its tip trailing light, and it cracks; the viking winds up and throws its axe, which spins out with a glowing edge, sticks where it hits or after 150 pixels, and flies back to the hand, now and then bonking the helmet and dropping first; the dino charges ahead at 2.5 times its pace for 0.85 seconds, jaw open.
- Resting on its own, Yap now and then plays an idle animation of its form: the drop sways its curl and snaps it with a shockwave, or shakes off drops; the viking tosses its axe up and catches it, or catches it with its head; the dino roars, with rings of sound, or chases its tail. After long enough still it naps, breathing, with Zs rising, until it moves or is played. How often, and how soon it naps, follows the Activity setting; Hyper and Gremlin never nap, and they use their special moves on their own.

### Asshole mode
Choices and rejected options: `docs/decisions/0128-yap-asshole-mode.md`.
- While asshole mode is on and Yap is on its own, not played and the games closed, Yap gets up to an antic every so often, the first 2.5 seconds after the mode is turned on, then 0.6 to 1.4 times a minute divided by the Activity setting's antics a minute. Once one is due, Yap finishes what it is doing, rests half a second or so and starts it, standing still; it wakes from a nap for it. After one it rests about a second before the next thing. Never the same one twice in a row, and some more often than others: a beer or a roast most; the motorbike, the street organ, the boombox, the wrecking ball, the car alarm, the pop-up ad, the crypto kiosk and the tow truck least. An antic that needs something on the page, such as an icon or a label, does not start without it, and another is picked. Taking Yap, dragging it, changing its form, opening the games or turning the mode off ends one at once: what Yap holds drops, and what it moved goes back.
- A beer: Yap cracks a can, which hisses and foams, chugs it with its head back, crushes it and burps. Then it throws the can at the screen, where it comes closer and bigger, cracks the glass with a clonk and a shake, and slides down out of sight; or on the ground; or winds up and YEETs it out of the window with YEET! over its head.
- A cigarette: Yap lights one with a lighter, glows orange, takes three drags, the ember flaring, and blows smoke: small puffs, and clouds that drift out and spread over the window for seven to ten seconds, thin enough to read through. It flicks the butt away.
- A snack: a sandwich, two bites, then the pickles: Yap spits out the bite and throws the rest away; or a chocolate bar, eaten in four bites, the wrapper crumpled and thrown over its shoulder.
- A motorbike: Yap turns into one, its headlight glowing, pulls a wheelie and blasts back and forth across the window at three times its pace for six seconds, hopping now and then, turning short of the sides, its engine roaring, its exhaust smoking, backfiring in bigger clouds, with big shouts over it such as BRAM BRAM! and BRRRRRR!!!, then turns back.
- A street organ: Yap turns into a Dutch street organ, bigger than itself, with pipes, a lit trim and a crank, and plays a fast, wobbly, slightly out-of-tune waltz for about seven seconds, a slide whistle tooting with each of three big shouts such as OOM-PA-PA!, bobbing on the beat, notes rising from it, then turns back.
- Before an antic that takes room beside Yap, such as the motorbike, the street organ, the boombox or the car alarm, Yap walks far enough from the window's sides for it to fit, for a few seconds at most.
- A grab: Yap leaps up to an icon or a short label on screen that it can hang from above the floor, one of the five nearest. Either it hangs from it for three seconds, swinging, the thing tilting and sagging under it, and drops; or it tugs, rips it off, falls with it, runs off and throws it, and the thing bounces off what it hits and lies where it lands for 1.5 seconds. The thing glides back to its place after. What counts as a prop: `03-plugins.md`, Scenes.
- A roast: Yap turns to the pointer, stands still and makes fun of you, your code and your vibe coding, for 1.4 seconds plus 0.09 a character, up to nine, then snickers.
- Stack overflow: Yap rips three or four icons off, piles them into a tower, leaps on top with LOOK AT ME!, and the tower sways, creaking, and topples: STACK OVERFLOW!, a crash, a shake and a flash. Yap lies dizzy to a sad trombone while everything glides back.
- Label swap: Yap rips a label off, hangs from another and swaps them, leans back smug with CTRL+X CTRL+V! and snickers; both glide home.
- Juggling: three icons, juggled over Yap's head faster and faster with WATCH THIS! and a fanfare, until it fumbles: one bonks its head, birds circle, and the icons lie a moment before gliding back.
- Paper plane: Yap folds a label into a plane, throws it on a loop, a swoop and a whistling nosedive, and it sticks nose first into a panel's top, quivering: BULLSEYE!.
- Hoops: Yap tears an icon off, dribbles with crossovers under a hoop off a panel's end and takes a jump shot: half the time SWISH! and a dance, half the time CLANK!, a sad trombone, and it blames you.
- Fishing: Yap leaps onto a panel above an icon, casts, the bobber bobs, BITE!, and it reels the icon up wriggling, holds it up with WHOPPER! and a camera flash, and tosses it back.
- Skateboard: Yap tears a label off, slaps it on two wheels, pushes off, KICKFLIP!, and bails: the wheels fly off, Yap tumbles and lies dizzy.
- Football: Yap headbutts an icon off, keeps it up, dribbles, and shoots with BOOM!; it bounces off the window's sides, GOOOAL! with a whistle, a crowd and an air horn, and a knee slide.
- Fly swat: a fly loops around Yap; Yap swats and misses three times, angrier each time, then the fly lands on an icon or a label and a wild leaping swing smacks it crooked with SMACK! as the fly escapes. "It was a feature."
- Table flip: Yap stomps up to the widest label near it, rips it off, holds it overhead shaking with RAGE QUIT!, flips it so it crashes down upside down further off with "(╯°□°)╯︵ ┻━┻", and storms off.
- git blame: a sign over Yap reads GIT BLAME: YOU in big red letters to a dun dun DUNNN, Yap jabs a finger at the pointer, and often the sign flips to EVERY COMMIT or LINES 1-9999.
- Fake CI: a red BUILD FAILED sign, a blinking light and a buzzer, until the pointer has been still a moment: it flips to a green JK LOL and Yap snickers.
- Rubber duck: Yap squeaks a yellow duck at the pointer, faster and faster into a long SQUEEEAK!, "Explain it to HIM.", and throws it at the screen, cracking the glass.
- Fake typing: beside the chat, Yap types on a tiny glowing laptop under "Yap is typing.", harder and harder, keys flying off, slams Enter, and then says nothing, or "k.".
- Sign: Yap slams a sign into the floor, such as WORKS ON MY MACHINE, SHIP IT or HIRE ME, nods at it with READ IT! and rattles a tin cup.
- Stand-up: a mic, feedback, two roasts each with a rimshot and canned laughter, then MIC DROP! with a thud, a flash and a howl of feedback; the mic stays behind.
- Boombox: a boombox with turning reels and a glowing antenna, a build-up, DROP IT!, a beat of silence and a wobble bass drop that shakes the window while Yap headbangs.
- Wrecking ball: Yap leaps off the top of the window and swings back in as an iron ball on a chain, three big swings knocking every icon and label it passes crooked with a clang, then drops with a thud and sits there dazed.
- Leaf blower: Yap revs a blower and walks with it, blowing litter, grit and clouds away, icons and labels fluttering in the wind, until it sputters out.
- Fart: Yap whistles innocently, strains, and lets out a long wet PFFFRRT!: a green cloud that blows litter away, which it fans at the pointer with a sheet of paper; it lingers seven to ten seconds.
- Gum: a pink bubble grows wider than Yap's head and POPs over its face; it spits the gum at the screen, where it sticks and slides slowly down.
- Territory: Yap walks to a panel's end or the window's side, sniffs, lifts a hind leg, pees a yellow puddle and kicks dust over it.
- Pizza: a box flies in and thuds down, Yap eats three slices with the cheese stretching, BUUURP!, and the crust and the box end up as litter.
- Coffee: three espressos, I CAN SEE SOUNDS, and Yap tears back and forth across the window at three and a half times its pace with NYOOOM!, sometimes bonking off the side, then sways and falls asleep.
- Air horn: Yap tiptoes up to the pointer and, once it has been still a moment, blasts an air horn: BWAAAMP!, a shake and a flash, and sometimes a second HONK!.
- Laser: Yap's glow turns red and a red dot circles, zigzags around and dares the pointer, darting away when it comes near, then lands with GOTCHA!.
- Selfie: Yap turns its back to your code and takes three or four selfies, each with a new pose, a shutter and a flash, then posts them "#blessed #coding" and brags about the likes.
- Car alarm: Yap parks a small red hatchback whose alarm goes off for five and a half seconds, siren, beeps, whoops and honks, its lights flashing and the car rocking, then one more burst: "Don't touch my car."
- Pop-up ad: Yap leaps to the middle and opens a pop-up ad, YOU WON!!! or FREE RAM!!!, with a blinking CLAIM! button; its close button hops away from the pointer, and after about seven seconds the ad closes itself.
- Crypto kiosk: a booth where Yap's coin climbs green TO THE MOON!, then at five seconds the rug pull: the chart crashes red, FUNDS ARE SAFU, and Yap dashes off with a money bag shedding notes, to slide back in from the other side whistling: "What rug?".
- Tow truck: Yap turns into a tow truck with a flashing beacon, backs up to an icon or a label with BEEP BEEP BEEP, drags it off scraping and sparking, drops it with TOWED! and leaves a parking ticket.
- Tantrum: Yap lies face down pounding the floor, rolls over kicking and wails NO NO NO! and WAAAAH! in tears, then stops at once, gets up, dusts itself off and says "Anyway.".
- What is thrown flies, bounces off what it lands on and lies there for 20 seconds, blinking out at the end; it falls if its panel moves away. Thrown at the screen, a thing cracks the glass with a clonk, or sticks to it with a splat, and slides down. Yap says a line for each antic. Big shouts are twice the font's size, over Yap, inside the window. A bang can flash the whole window for a moment in the theme's text colour, and clouds, such as smoke or a fart, have their own colour.
- With Sounds on, each antic makes its noises, such as the hiss, gulps and burp of the beer, a running engine whose pitch follows its speed, the waltz, the car alarm and the boombox's bass. All are made as they play, as the games' sounds are.

### Look
- The body is rasterised from the form's outline without anti-aliasing and shaded by rule: light from above, an ink outline, dither low on the body. Eyes are pixel sprites per mood, at least a pixel apart, and follow the pointer nearby.
- A Yap standing still is pixel-still: squash only follows a real landing, and the goo's offsets snap to zero once too small to see. The goo cannot fold over itself.
- The forms: the drop, with its glowing curl tip; the dino, a small upright T-rex with a raised tail, a toothy grin and tiny two-clawed arms that flail as it runs and jumps; the viking, slim, in a helmet with a round bump, a ridge, a brim, curved horns and a nose guard, with a braided beard and a bearded axe.
- The dino and the viking wear a scarf: a band around the neck, a knot, and a long tail of linked points that hangs, streams back and ripples faster the faster Yap runs, lies on what Yap stands on, and never stretches past half again its length.
- The tip, the eyes and the scarf glow in the mood's tone from the theme (`--color-tone-*`), with a bloom and a soft pool of light on what is behind; the tip glows brightest. The body's own colours are the plugin's art palette.
- Speech shows in a bubble just above the top of Yap's shape, however tall, typed out (a line that only adds to or cuts the one showing goes on from where it is), at most about 220 CSS pixels wide, with a tail pointing at Yap. It stays inside the window: it slides along the sides, and goes below Yap where there is no room above. It lasts 1.4 seconds plus 0.07 a character, between 2.6 and 6 seconds; a roast lasts longer (Asshole mode).
- Yap speaks English. Each thing it reacts to, such as being picked up, thrown hard, landing hard, splatting on or bonking into a wall, napping and waking, catching or missing, reading the chat, changing form and each antic, has a set of lines, from a handful to dozens, and Yap says one at random.
- Only the part of the window that changed is drawn again, and nothing when a frame looks the same as the last.
- While Yap is played and the Decorations setting is on, decorations in the form's theme sit on every panel's top, in art pixels: for the drop, a layer of goo with drips that grow, let go and start again, blobs and rising bubbles in the glow's tone; for the dino, grass and tufts that sway, ferns, bones, mushrooms and moss hanging over the edge; for the viking, snow, icicles that now and then let a drop go, rune stones whose rune glows, little pines, and snow drifting down over the window. When the player takes Yap or changes its form they grow out from where it stands, 160 pixels a second either way, and they leave when Yap is given back. A slam on a panel makes what lies on it hop, more the nearer it is. They are drawn on their own canvas under Yap, every frame, and stay where they are on a panel while other panels move.

### Games
Choices and rejected options: `docs/decisions/0124-yap-games.md`.
- The games cover the whole window, the app dimmed behind them, and take the keys while they have focus. Esc or G in the menu, or Q in a paused game, closes them and gives the keys back to where they were, or to Yap if it was being played.
- Every game plays in a field of 240 by 150 art pixels, scaled up by the largest whole number of device pixels that fits the window, so a run is the same on any screen. Yap plays in the shaft in its middle, 120 pixels wide; the HUD sits on the walls either side: hearts, the game's numbers, the run's number and the best score.
- The menu is a fixed 480 by 300 pixels, scaled the same way, in Yap's pixel font. It has a tab per form, each with a live portrait of Yap in that form fidgeting, and a tab for the games any form can play, whose portrait cycles through the forms. A tab lists its games, or says they are still to come; for the game picked it shows what it is, its keys and its top ten, and for a game any form can play, the form to play it as (F changes it). Left and Right or H and L change the tab, Up and Down, J and K, or Ctrl N and Ctrl P pick a game, Enter or Space plays it.
- B in the menu opens the hall of fame: every game's best runs side by side, two to a row. B or M goes back.
- Each game keeps its top ten runs of all time in the plugin's storage: score, the game's detail such as the height, when, the run's number and the form. Where a run places shows at its end, and the new best plays a jingle.
- In a game, Esc pauses (Esc or Enter resumes, R restarts, M goes to the menu), Tab peeks at yaa through the game and back, and a game under way pauses when focus leaves it. At the end Enter plays again, M goes to the menu and Esc closes the games.
- Music and sounds are made as they play, from 16-bit style pulse, triangle and noise voices: soft, short and quiet. Each game has its tune, and the tune rests every fourth time round. N turns the music off and on, V the sounds; the choice is kept.

- In every game Yap moves as it does over the window: it slams, and E or L does its special move.

#### Drip
- The drop alone falls down an endless dark cave, laid out from the run's number as Yap falls: crystal floors across the shaft at least every fourth row, gates of rock with a gap of at least 32 pixels, shelves from one wall, thorns down the walls and orbs. Rock holds even when Yap drops; crystal floors break when Yap falls or slams through them.
- The cave is dark but for the curl tip's light, in dithered steps; an orb, touched or whipped, lights it further for a while. Fungus, orbs and crystal shards glow through the dark.
- A crystal floor is worth 50 times the number broken in a row; landing on rock or touching a wall ends the row. Orbs are 25, and each metre fallen 10, ten pixels to a metre.
- Holding up floats Yap down slowly, to steer. Spikes on rock and thorns cost one of five hearts and bounce Yap up; so does the dark coming down from above, faster the deeper Yap is and never more than 160 pixels behind. At none the run ends.
- The first 55 metres or so have no spikes or thorns; deeper, gaps narrow and spikes and thorns grow common.
- The end shows the depth, crystals, orbs and the best row. Its tune is slow and echoing, in A minor.

#### The wall-jump tower
- An endless open tower, built upward from the run's number as Yap climbs: ledges Yap jumps up through, some of them ice; every five to eight ledges a stretch of bare wall to climb with wall jumps, ending on a wide ledge; boost pads; thorns down some walls; and gems.
- Ice keeps the speed Yap had and gives little grip. A boost pad on a ledge throws Yap straight up; one on a wall throws it up and away from the wall. Either gives back the air jump and the dash.
- Purple goo rises from below, faster the higher Yap has been, and never more than 110 pixels behind. Touching it or thorns costs one of three hearts and bounces Yap up; at none the run ends.
- Higher up the ledges are narrower, ice and thorns more common and bare walls longer.
- The score is ten a metre of the best height, ten art pixels to a metre, and 25 a gem. The end shows the height, gems, wall jumps and boosts.
- Behind the tower, three layers of night sky scroll at their own speeds: stars and the moon barely, floating islands with lit houses at a fifth of Yap's, clouds at half.

### Later (proposed)
- Reacting to what happens in yaa, such as a worktree switch, a commit, a push, a failed check or an agent at work, with moods and lines; lines generated by a cheap model.
- More games, one or more per form.
- Landscapes drawn behind Yap while it is played.
