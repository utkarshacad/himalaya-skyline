# Always and never

The owner's standing rules for all work here. A newer message from the owner wins; when one changes a rule, change the line here too.
How to write, test and merge code is in `docs/engineering-principles.md` and is not repeated here.

## Speed comes before beauty

**Always**
- Keep the map and panorama at 60 fps on the owner's iPhone, and add no waiting time to the opening. If pretty and fast pull apart, fast wins, and say so.
- Say what a change costs in download size and frame time. If it was not measured on a real phone, say that.
- Make movement follow the finger at once, and stop when it stops.

**Never**
- Add a loading screen, blur or jumps during movement, or an effect that redraws the whole map while nobody touches it.
- Fly the camera by itself, unless the person pressed a button for it. A film can be skipped at any moment.

## Working with the owner

**Always**
- When the owner brings an idea, say it back and settle what is unclear before building. "Go", "do it" or "take control" means build now, without more questions.
- Show pictures to choose from for every look decision, inside a real game screen, at phone size. Say which one you would pick.
- Try new looks in the sandbox first. They enter the game only on the owner's word, one screen at a time.
- Keep everything the owner did not mention exactly as it was.
- Report in short lists: done, now, next. Ask few questions, each with a suggested answer.

**Never**
- Merge, or change the live site, without the owner's yes for that change.
- Offer again an idea the owner has dropped.
- Pass off a guess as the owner's wish, or an untested thing as working.

## Look and feel

**Always**
- Read the taste guide first: `/mnt/project-files/taste/taste.md`. Score the picture with its nine checks and fix anything under 4 before showing it.
- Make each new screen look like part of the same game as the others.
- Keep peaks true: real place, real name, real height. The drawing may stretch how tall they look.
- Keep place pins small and fixed to their spot on the ground.

**Never**
- Leave a panel standing over the map, let controls overlap, or put words over a trail.
- Use a pink or yellow accent, a pure white ground or a pure black shadow. The accent is copper `#b8734a`.
- Ship mountains that look cartoony, blurry, blocky or out of shape, or snow that stops at a hard line.
- Show a peak's name or story in the quiz before the player has named it.
- Copy another artist's picture or another game's art. Learn the method, draw our own.
