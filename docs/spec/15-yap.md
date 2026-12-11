## Yap
Lands in: Yap (`docs/plan.md`), beside the milestones.

Yap is yaa's mascot: a goo drop whose curl tip glows, drawn in pixel art over the window by the built-in `mascot` plugin's scene (`03-plugins.md`, Scenes). The plugin is enabled by default, but Yap is not on screen until asked for, and is not brought back at start. Choices and rejected options: `docs/decisions/0123-yap-and-scenes.md`.

### Showing and playing
- `leader y y` or Show Yap in the palette shows Yap and has it say hello; `leader y h` or Hide Yap closes the scene.
- `leader y c`, Play as Yap, or a click on Yap gives Yap to the player: Yap's element takes focus and the keyboard (`01-ui-layout-theming.md`, Passthrough). Escape gives Yap back and returns focus to where it was; focus leaving Yap gives it back too.
- Played, A and D or the arrows run; W, Up, Space or K jump; Shift, X or J dash; S or Down drops through a panel. Keys are read by their place on the keyboard, so any layout works.
- A drag picks Yap up and the release throws it at the pointer's speed, capped. A hard landing or a throw into the window's side splats goo that drips and fades, and makes Yap dizzy for a moment.
- `leader y d`, `leader y v` and `leader y b` turn Yap into a dino, a viking, and back into the drop. The body flows from one outline to the next with a pop.
- `leader y g`, Yap's games in the palette, or G while playing Yap opens Yap's games (below).

### Settings
The plugin's page in the settings screen:
- Size: Small, Normal, Large or Huge, 3, 4, 5 or 6 CSS pixels to an art pixel.
- Glow: 0 to 150% of the designed brightness of the bloom and the pool of light.
- Activity, how busy Yap keeps itself on its own: Couch potato, Chill (the default), Curious, Hyper or Gremlin. A busier Yap rests less and for shorter, and gets the zoomies more often; a couch potato still gets them now and then.

### Movement
- Yap moves in whole art pixels (the Size setting's CSS pixels, rounded to whole device pixels), at a fixed 60 steps a second, so control is exact: it stops exactly at the window's sides and on surfaces.
- It stands on the floor, the footer's top, and on the tops of the panel groups on screen, which it jumps through from below.
- Running accelerates to a top speed; a jump has coyote time and a buffer of 0.1 seconds each, grows higher while held (variable jump height) and hangs briefly at its apex. One more jump is allowed in the air, and one dash, in any of eight directions or the way Yap faces; both come back on landing.
- In the air against the window's side, holding towards it slides Yap down slowly, and a jump pushes off it, up and away, and gives the dash back. For 0.12 seconds after, the keys cannot pull Yap back, but then they can: jumping off a wall and steering back to it climbs it, a little higher the longer jump is held.
- On its own Yap stands about, walks, jumps onto panels in reach, drops off them and sometimes gets the zoomies, as often as the Activity setting says, pressing the same input the player does. Zoomies into the window's side bonk.

### Look
- The body is rasterised from the form's outline without anti-aliasing and shaded by rule: light from above, an ink outline, dither low on the body. Eyes are pixel sprites per mood, at least a pixel apart, and follow the pointer nearby.
- A Yap standing still is pixel-still: squash only follows a real landing, and the goo's offsets snap to zero once too small to see. The goo cannot fold over itself.
- The forms: the drop, with its glowing curl tip; the dino, a small upright T-rex with a raised tail, a toothy grin and tiny two-clawed arms that flail as it runs and jumps; the viking, slim, in a helmet with a round bump, a ridge, a brim, curved horns and a nose guard, with a braided beard and a bearded axe.
- The dino and the viking wear a scarf: a band around the neck, a knot, and a long tail of linked points that hangs, streams back and ripples faster the faster Yap runs, lies on what Yap stands on, and never stretches past half again its length.
- The tip, the eyes and the scarf glow in the mood's tone from the theme (`--color-tone-*`), with a bloom and a soft pool of light on what is behind; the tip glows brightest. The body's own colours are the plugin's art palette.
- Speech shows in a bubble above Yap, typed out, at most about 220 CSS pixels wide, with a tail pointing at Yap. It stays inside the window: it slides along the sides, and goes below Yap where there is no room above. It lasts 1.4 seconds plus 0.07 a character, between 2.6 and 6 seconds.
- Only the part of the window that changed is drawn again, and nothing when a frame looks the same as the last.

### Games
Choices and rejected options: `docs/decisions/0124-yap-games.md`.
- The games cover the whole window, the app dimmed behind them, and take the keys while they have focus. Esc or G in the menu, or Q in a paused game, closes them and gives the keys back to where they were, or to Yap if it was being played.
- Every game plays in a field of 240 by 150 art pixels, scaled up by the largest whole number of device pixels that fits the window, so a run is the same on any screen. Yap plays in the shaft in its middle, 120 pixels wide; the HUD sits on the walls either side: hearts, the game's numbers, the run's number and the best score.
- The menu is a fixed 480 by 300 pixels, scaled the same way, in Yap's pixel font. It lists the games; for the one picked it shows what it is, its keys, the form to play it as (Left and Right change it) and its top ten. Up and Down pick a game, Enter or Space plays it.
- Each game keeps its top ten runs of all time in the plugin's storage: score, the game's detail such as the height, when, the run's number and the form. Where a run places shows at its end, and the new best plays a jingle.
- In a game, Esc pauses (Esc or Enter resumes, R restarts, M goes to the menu), Tab peeks at yaa through the game and back, and a game under way pauses when focus leaves it. At the end Enter plays again, M goes to the menu and Esc closes the games.
- Music and sounds are made as they play, from 16-bit style pulse, triangle and noise voices: soft, short and quiet. Each game has its tune, and the tune rests every fourth time round. N turns the music off and on, V the sounds; the choice is kept.

#### The wall-jump tower
- An endless open tower, built upward from the run's number as Yap climbs: ledges Yap jumps up through, some of them ice; every five to eight ledges a stretch of bare wall to climb with wall jumps, ending on a wide ledge; boost pads; thorns down some walls; and gems.
- Ice keeps the speed Yap had and gives little grip. A boost pad on a ledge throws Yap straight up; one on a wall throws it up and away from the wall. Either gives back the air jump and the dash.
- Purple goo rises from below, faster the higher Yap has been, and never more than 110 pixels behind. Touching it or thorns costs one of three hearts and bounces Yap up; at none the run ends.
- Higher up the ledges are narrower, ice and thorns more common and bare walls longer.
- The score is ten a metre of the best height, ten art pixels to a metre, and 25 a gem. The end shows the height, gems, wall jumps and boosts.
- Behind the tower, three layers of night sky scroll at their own speeds: stars and the moon barely, floating islands with lit houses at a fifth of Yap's, clouds at half.

### Later (proposed)
- Reacting to what happens in yaa, such as a worktree switch, a commit, a push, a failed check or an agent at work, with moods and lines; lines generated by a cheap model.
- More games, one or more per form, such as Drip, a dark cave the drop falls through; a hall of fame across the games.
- Landscapes drawn behind Yap while it is played.
