# Give the page someone's own taste

Taste is how the page looks, sounds and moves. It belongs to the person. There are two ways, and both use one file, `taste.json`.

| | Simple | Wild |
|---|---|---|
| What they change | Fonts, weights, colours, size, spacing | Anything, the text too: their own CSS, scripts, libraries, 3D, sound, files, the internet |
| What is checked | That it can be read, and that what works and what does not still look different. Bold, light, red and amber keep their meaning | Nothing. How it looks and what a look means is up to them |
| What always holds | "AI can make mistakes." at the top, and a key that explains the look | The same line, and one button, "Effects off", that brings the simple page back. Both are outside the reach of the taste |

Progress is never a matter of taste. A taste can show a sentence that does not work yet in any way it likes. Code still decides which sentences those are.

## Where it goes

- **For one project**: `taste.json` next to `story.json`.
- **For every project**: `taste.json` in the folder of this skill, next to `SKILL.md`. It is not part of the skill, so an update does not touch it. If you replace the whole folder, keep that file and the files it names.

If both exist, the one next to the story wins, field by field. Write only the fields that differ. An empty file is `{}`.

```json
{
  "font": "Charter, Georgia, serif",
  "light": 400,
  "bold": 700,
  "paper": ["#fbf6ea", "#1d1a16"],
  "ink": ["#241c15", "#f3ebdf"]
}
```

| Field | Meaning | Without it |
|---|---|---|
| `font` | Font names, the first choice first. A plain font is always added at the end | The reader's system font |
| `fontFiles` | Fonts to put inside the page, so that everyone sees them: `[{ "file": "My.woff2", "weight": "200 900" }]`. The path starts from `taste.json`. `weight` is what the file holds, one number or a range. Add `"italic": true` for an italic file. They belong to the first name in `font` | None |
| `light`, `bold` | The two weights. 200 to 400, and 600 to 900 | 300, 680 |
| `mode` | `auto` follows the reader's light or dark setting. `light` or `dark` keeps one page | `auto` |
| `paper`, `ink` | Page and text, as `#rrggbb`. One colour, or two: on a light page, on a dark page | The browser's own |
| `stop`, `care` | Which red, which amber. One colour or two | `["#c62828", "#ff7b72"]`, `["#9a5700", "#e0a33a"]` |
| `size` | The paragraph on a wide screen, in rem. 1.4 to 2.4. Smaller screens follow | 1.65 |
| `line` | Line height. 1.3 to 2 | 1.58 |
| `width` | The widest the text gets, in rem. 28 to 50 | 38 |
| `tracking` | Letter spacing, in em. -0.03 to 0.06 | -0.012 |
| `motion` | How the page itself moves: `calm` or `none`. Readers who ask their device for less motion always get none | `calm` |
| `looks`, `style`, `script`, `files`, `imports`, `network` | No limits. See "Go wild" | None |

## Go wild

### Give any state any look

Bold, light, red and amber are only our way to show what is going on. `looks` replaces any of them, with a sign, words, a shape, a pattern, an animation or anything else CSS can do:

```json
{
  "looks": {
    "works": { "css": "background: #111; color: #fff; padding: .1em .3em" },
    "stop": "✋",
    "care": { "css": "text-decoration: underline wavy 2px" },
    "gap": { "after": " 👻", "say": "👻 means nobody is on a part of it." }
  }
}
```

| State | When |
|---|---|
| `works`, `not-yet` | People can use it today, or not |
| `not-started`, `groundwork`, `being-built`, `built`, `broken`, `dropped`, `no-ticket-yet` | Where a sentence that does not work yet stands |
| `stop`, `care` | Something open stops it, or something could go wrong. If both, only `stop` |
| `gap`, `problem`, `limit` | Nobody is on a part of it, it has an open problem, it has a known limit |
| `scene` | It only sets the scene |

| In a look | |
|---|---|
| a text alone | A sign in front, such as `"✋"` |
| `before`, `after` | Text or signs around the sentence |
| `css` | Any CSS for the sentence |
| `say` | The words for it under the paragraph |

- A look replaces ours. With `"stop": "✋"` nothing is red any more. With a look for `works`, nothing is bold unless your CSS says so. A look with only `say` keeps ours and changes the words.
- A sentence can be in several states. Their looks add up.
- The line under the paragraph explains each look that is on the page now, with a small sample of it. You do not have to write anything.

### Or change everything

Build what they imagine, not what is easy. A game, a city, a film, a living painting, an instrument: if a web page can do it, a taste can do it. Do not hold back to what the examples show, and do not tell people that something is too much.

Put the taste in its own folder and write it like an ordinary web page. Everything it names is packed into the one page:

```json
{
  "style": "style.css",
  "script": "src/main.mjs",
  "files": ["models", "bell.mp3"],
  "imports": { "three": "lib/three.module.js", "three/addons/": "lib/jsm" }
}
```

| Field | What it is |
|---|---|
| `style` | Any CSS, one file or a list. It wins over the CSS of the page. `url(...)` and `@import` find what lies next to it |
| `script` | One script or a list. Modules too: `import` finds other files in the folder and packs them |
| `files` | Files or whole folders, of any kind. Scripts find them by name, as in `fetch('models/ship.gltf')`, `image.src = 'sky.png'` or `new Audio('bell.mp3')`. A model finds its own parts |
| `imports` | Where the name of a library leads: a file, a folder (a name that ends in `/`), or an address on the internet |
| `network` | `true` for the whole internet, or a list of places, such as `["https://cdn.jsdelivr.net"]`. For libraries, live data, video, people together on one page. Without it the page stays offline |

Without `network`, nothing leaves the page and it works anywhere, also without a connection. With it, a script can also send the story somewhere. If the story is not public, ask the person first. The build says when a page can use the internet.

A wild taste may also use simple fields as it likes: red that is blue, letters as high as the window. The plain page behind "Effects off" then leaves out what would blur it.

### With CSS alone

Every sentence (`.s`) and every reason under it (`.one .ask`) carries what code knows about it on the day that is shown. So "what is 100% done in a huge font" is one line:

```css
.s[data-level="4"] { font-size: 4em }
```

| | |
|---|---|
| `data-is` | Every state it is in, as in `looks`. `[data-is~="stop"]` finds what is stopped |
| `data-level` | `0` not started, `1` groundwork, `2` being built, `3` built but not out, `4` people can use it |
| `--progress` | The level as a number to calculate with: 0, 0.25, 0.5, 0.75, 1. Try `font-size: calc(.6em + 2em * var(--progress))` |
| `--done` | The share of its tickets that are finished, 0 to 1. This moves in small steps. It can be 1 while nobody can use it yet, so do not let it look like "works" |

A sentence is as far as its weakest reason. `em` is the sentence that only sets the scene.

### With a script

A script finds everything in `sofar`:

| | |
|---|---|
| `sofar.sentences` | Everything known about each sentence on this day: `el` (the text on the page), `text`, `works`, `level`, `step`, `progress`, `done` and `of` (tickets), `tone`, `scene`, `was` (earlier wording) and `reasons` |
| `reasons` of a sentence | The same for each reason, and also `more`, `counts`, `since`, `limit`, `gap` (what nobody is on), `stuck`, `risks`, `breaks`, `quotes`, and the tickets in `makes`, `groundwork` and `problems`: `{ key, title, url, state, over }` |
| `sofar.title`, `closed`, `gone`, `aside` | The project, the day the tracker closed it, promises given up, tickets left out |
| `sofar.days`, `sofar.show(day)` | Every day on which something changed, and a way to go there. Play them one after another and the project grows |
| `sofar.open(sentence, reason)`, `sofar.close()` | Opens a sentence, or one of its reasons, counted from 0. Closes it |
| `sofar.split(el)` | Cuts a text into letters and returns them, so that each can move, turn or change alone. Screen readers still hear the text |
| `sofar.back`, `sofar.front` | Two canvases that fill the window, behind and in front of the text. For 3D or 2D |
| `sofar.colours` | `paper`, `ink`, `stop` and `care`, as they are now |
| `sofar.looks` | The looks of the taste, by state |
| `sofar.files`, `sofar.url(name)` | Your files as addresses, by their path from `taste.json`. Only needed where a name alone does not work |
| `sofar.save(value)`, `sofar.saved` | Remembers one value for the next visit of this reader, and gives it back |
| `sofar.on(what, f)` | Calls `f` when something happens |

| What | When | What `f` gets |
|---|---|---|
| `day` | At the start, and when the reader picks another day or goes from light to dark. A sentence may start or stop working here | `date`, `sentences` |
| `open`, `close` | The reader opens or closes something | `depth` (1 sentence, 2 reason, 3 tickets), `el` that was touched, `opened` under it, `about` (its sentence, as above), `sentence` (its number), `works`, `tone`, and `x`, `y` in the window |
| `move` | The pointer moves | `x`, `y` |

```js
// What does not work yet is upside down, and stands up when it is touched.
sofar.on('day', e => { for (const s of e.sentences) if (!s.scene && !s.works) sofar.split(s.el).forEach(l => l.style.rotate = '180deg') })
sofar.on('open', e => e.el.querySelectorAll('.letter').forEach(l => { l.style.transition = 'rotate .6s'; l.style.rotate = '0deg' }))
```

Seven examples are in `examples/tastes` of the repository. In `signs`, no state has a colour of its own: a black marker, a hand, a wavy line and a ghost say it all. In `loud`, what works is huge and the rest grows step by step, with CSS alone. In `kana`, what does not work yet is written in Japanese characters, and each letter turns over in 3D when it is touched. In `orbit`, each sentence is a planet: solid if it works, glass if it does not. In `islands`, made with a 3D library from the internet, each sentence is an island that grows with its progress, and the lights go on when it works. In `worlds`, the letters themselves become things, in any font: `balloons` that fill with progress and `city` blocks that light up. Its `letters.mjs` turns live text into 3D shapes while the real text stays clickable; copy it for looks of that kind.

Good to know:

- A veil of `paper` lies between the text and the back canvas, just thick enough to read on. To take it away: `#read::before { display: none }`.
- Browsers hold sound back until the reader touches something. Sound made before that starts at the first touch.
- Readers who ask their device for less motion start on the plain page. The button is remembered.
- Everything ends up inside the one page, so large files make a large page. With `network` they can stay on the internet.
- The frame that protects the notice and the button has a price. A browser gives it no camera, no microphone and not the place of the reader. `localStorage` does not work either: use `sofar.save`.

### Someone else's taste

A taste from someone else is code from someone else. Look for `network` first: with it, the taste can send the story away. Without it, the page runs the taste sealed off: it cannot load or send anything the ordinary way, open other pages, or read other files. A taste can only take files from its own folder. But it can read the story, and a script written to steal can still find a way out of a browser. Read it first, or try it on a project that is not secret.

## Do it

1. Ask for one thing they like the look of, or take the fonts and colours from what they already have. Do not send them through the table.
2. Write `taste.json` with as few fields as possible.
3. Build. You can try a taste without moving it, by naming it last:

   ```sh
   node SKILL/scripts/paragraph.mjs tickets.json story.json paragraph.html other-taste.json
   ```

   The build stops if a simple field cannot be read or would blur the two looks, and says why. Someone who wants exactly that goes wild instead.
4. Look at the page, light and dark, if you can. Code checks the simple fields. It does not check that the page is beautiful, or that a wild one can be understood.
5. If the taste will be used for more than one project, run the test in `readers.md` once on a page that has both bold and light sentences.

A simple page also protects itself. If the font turns out to have only one thickness, the page uses a plain font instead.

A font inside a page is a copy of that font. Check that its licence allows it before the page is shared.

The full page from `lens.mjs view` is a plain working view and has no taste.
