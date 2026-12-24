# Already

**The whole project lives in one paragraph. Bold works today.**

It helps a person understand a project quickly. It is not proof of what is finished: AI can make mistakes, and every page says so at the top.

For people with too much to read. An AI goes through the hundreds of tickets, and you read one short story.
What works today is bold. Click a sentence only if you want to know why.

### What it looks like

An illustrative everyday project (`examples/checkout/` — 14 tickets read, 3 set aside) showing bold vs. light, amber risk, red blocker, and a gap with nobody on it:

![Illustrative checkout example showing bold and light sentences, risk, stuck work, and a gap](docs/example-checkout.png)

A real Apache Kafka epic (`examples/finished/` — 95 tickets read, 32 set aside) on the day the tracker closed it (**15 August 2024**: 0 of 6 promises usable) versus three months later (**12 November 2024**: 3 usable, 3 still light):

![Finished Kafka example on 15 August 2024 when the tracker closed the epic with nothing usable yet](docs/example-finished-closed.png)

![Finished Kafka example on 12 November 2024 showing mixed bold and light sentences](docs/example-finished-mixed.png)

```
tracker ──> tickets.json ──┐
            (facts)        ├──> lens.mjs ──> the story, or one paragraph
AI agent ─> story.json ────┘    (progress)
            (meaning)
```

## Use it with any AI

The whole thing is one skill: `skills/already/`. It needs Node 22 or newer and installs nothing.

- **An AI that supports skills**: link or copy `skills/already` into its skills folder. Then ask: "Show me SHOP-1 as an Already story."
- **Any other AI that can read files and run commands**: tell it "Follow skills/already/SKILL.md for SHOP-1."

The AI uses whatever read access to the tracker it already has.

## See the examples

Build and open the one-paragraph pages first:

```sh
node skills/already/scripts/paragraph.mjs examples/checkout/tickets.json examples/checkout/story.json
node skills/already/scripts/paragraph.mjs examples/finished/tickets.json examples/finished/story.json
node skills/already/scripts/paragraph.mjs examples/in-progress/tickets.json examples/in-progress/story.json
```

Each writes `paragraph.html` (or pass a third argument for an output path). For the full page with every reason and ticket open at once, use `lens.mjs view`:

```sh
node skills/already/scripts/lens.mjs view examples/in-progress/tickets.json examples/in-progress/story.json
```

To run the checks and tests:

```sh
npm test
npm run check:examples
```

- `examples/checkout/`: an **illustrative everyday example** (not a real tracker export) that opens on a mixed bold-and-light frame and exercises every story field.
- `examples/finished/` and `examples/in-progress/`: real projects from the public Apache Kafka tracker. Already has no link to Apache.

## Make it yours

Put a `taste.json` next to `story.json` for one project, or in `skills/already/` for all of them. Name only what you want to change:

```json
{ "font": "Charter, Georgia, serif", "light": 400, "bold": 700, "paper": ["#fbf6ea", "#1d1a16"], "ink": ["#241c15", "#f3ebdf"] }
```

The same story in other tastes, [`book.json`](examples/tastes/book.json) and [`terminal.json`](examples/tastes/terminal.json):

| ![The checkout example in a serif font on cream paper](docs/taste-book.png) | ![The checkout example in a monospace font on a dark page](docs/taste-terminal.png) |
|---|---|

```sh
node skills/already/scripts/paragraph.mjs examples/checkout/tickets.json examples/checkout/story.json paragraph.html examples/tastes/book.json
```

**Or go wild.** Your own CSS, scripts, 3D, sound, and the text itself. Nothing is locked, and every sentence carries what the engine knows about it. "Show what is 100% done in a huge font" is one line of CSS:

```css
.s[data-level="4"] { font-size: 4em }
```

![What works today in giant capitals, the rest small](docs/taste-loud.png)

That is [`loud`](examples/tastes/loud). The rest grows step by step as it comes true.

No colours? In [`signs`](examples/tastes/signs.json), a black marker means it works, ✋ means it is stopped, a wavy line means a risk and 👻 means nobody is on it. The page explains the signs by itself:

```json
{ "looks": { "stop": "✋", "gap": { "after": " 👻" } } }
```

![The checkout example with signs instead of colours, and a line that explains each sign](docs/taste-signs.png)

In [`kana`](examples/tastes/kana), what does not work yet is written in Japanese characters. Touch it, and every letter turns over in 3D until you can read it:

![A sentence half way from Japanese characters to English, each letter turning in 3D](docs/taste-kana.png)

In [`islands`](examples/tastes/islands), each sentence is a floating island. It grows with real progress, and the lights go on when people can use it:

![The checkout example beside four floating islands, two of them with lit houses](docs/taste-islands.png)

That one uses Three.js from the internet. Any library, module, 3D model, shader or live data works, packed into the page or loaded from the web. Tell your AI what you imagine; [taste.md](skills/already/references/taste.md) tells it how.

In [`orbit`](examples/tastes/orbit), each sentence is a planet: solid if it works today, glass if it does not.

![The checkout example floating in space, with solid and glass planets beside the text](docs/taste-orbit.png)

```sh
node skills/already/scripts/paragraph.mjs examples/checkout/tickets.json examples/checkout/story.json paragraph.html examples/tastes/kana/taste.json
```

Taste decides how a sentence looks. It never decides whether it is true. Every wild page has one button that brings the plain page back.
Forking? This repository has no `skills/already/taste.json`, so yours never conflicts when you pull updates. All fields are in [taste.md](skills/already/references/taste.md).

## Reader test progress

We test screenshots of the paragraph against pre-written ground-truth answers ([examples/answers.md](examples/answers.md)) — what the project promises, what works today, and what is unbuilt or has nobody on it:

| Round | Result | What changed after |
|---|---|---|
| Round 1 | 1 / 4 | Dropped 4 font weights, dotted lines and asterisks; kept bold vs. light and plain-word gaps |
| Round 2 | 3 / 5 | Fixed key line so known problems on uncoloured bold sentences aren't hidden; surfaced title and date |
| Round 3 | 5 / 5* | Passed on all 4 pictures across 4 model families (\*workspace rules were preloaded; AI readers ≠ human readers) |
| Round 4 | 0 / 5 | The line under the paragraph now explains red and amber. All five knew what works and what does not, but none named every promise. An invented project, fresh readers who were told nothing |
| Rounds 5 and 6 | 2 / 5, 1 / 5 | Nothing yet. The colours are understood. Most readers still name only the first promise |

## Read next

- [NORTHSTAR.md](NORTHSTAR.md): what this is for, and how we know it works
- [AGENTS.md](AGENTS.md): the idea and the rules, for anyone changing this repository
- [skills/already/SKILL.md](skills/already/SKILL.md): what the AI follows
- [docs/story-so-far.md](docs/story-so-far.md): how the idea got here and what is still unproven
- [docs/first-prototype.html](docs/first-prototype.html): early archived prototype with an invented project, kept for history
