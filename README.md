# so-far

**The whole project lives in one paragraph. Bold works today.**

> [!IMPORTANT]
> **Context lens, not proof of completion.** `so-far` helps a person understand project context quickly. It is **not** a proof-of-completion check, release sign-off, or verification audit. AI can make mistakes when reading and mapping tickets, and every generated page says so at the top.

For people with too much to read. An AI goes through the hundreds of tickets, and you read one short story.
What works today is bold. Click a sentence only if you want to know why.

<div align="center">

https://github.com/user-attachments/assets/ad90fead-26f3-4594-aacc-8e1d42d4c744

</div>

## Install & use

Needs Node 22 or newer. Nothing to install in your project, and read-only against your tracker.

**1. Install the skill**

With the [skills CLI](https://skills.sh):

```sh
npx skills add hilmimuktitama/so-far
```

Or clone and copy/symlink `skills/so-far` into your agent's skills folder (for example `.agents/skills/so-far` or `~/.claude/skills/so-far`):

```sh
git clone https://github.com/hilmimuktitama/so-far.git
```

Using an AI without a skills folder? Point it straight at the file: *"Follow `skills/so-far/SKILL.md` for `SHOP-1`."*

**2. Ask your AI**

The AI uses whatever read-only tracker access (Jira, Linear, or exported tickets) it already has:

- **New story:** *"Show me `SHOP-1` as a so-far story."*
- **Update it later:** *"Refresh the so-far story for `SHOP-1`."*
- **Change the look:** *"Style this so-far page with a dark monospace taste."*

It writes `paragraph.html` locally in `so-far/<project>/` and gives you the paragraph plus where to open it.

## How it works

```
tracker ──> tickets.json ──┐
            (facts)        ├──> lens.mjs ──> the story, or one paragraph
AI agent ─> story.json ────┘    (progress)
            (meaning)
```

A snapshot from the public Apache Kafka Jira ([KAFKA-14094](https://issues.apache.org/jira/browse/KAFKA-14094), `examples/finished/`, 95 tickets read, 32 set aside; not reviewed by a Kafka maintainer), showing `so-far`'s reading on the day the epic closed in Jira ahead of the release (**15 August 2024**: 0 of 6 mapped sentences bold) versus three months later (**12 November 2024**: 3 bold, 3 still light):

![Finished Kafka example on 15 August 2024 when the tracker closed the epic with nothing usable yet](docs/example-finished-closed.png)

![Finished Kafka example on 12 November 2024 showing mixed bold and light sentences](docs/example-finished-mixed.png)

## See the examples

![Illustrative checkout example showing bold and light sentences, risk, stuck work, and a gap](docs/example-checkout.png)

*Illustrative everyday project (`examples/checkout/`, 14 tickets read, 3 set aside): bold vs. light, amber risk, red blocker, and a gap with nobody on it.*

Build and open the one-paragraph pages first:

```sh
node skills/so-far/scripts/paragraph.mjs examples/checkout/tickets.json examples/checkout/story.json
node skills/so-far/scripts/paragraph.mjs examples/finished/tickets.json examples/finished/story.json
node skills/so-far/scripts/paragraph.mjs examples/in-progress/tickets.json examples/in-progress/story.json
```

Each writes `paragraph.html` (or pass a third argument for an output path). For the full page with every reason and ticket open at once, use `lens.mjs view`:

```sh
node skills/so-far/scripts/lens.mjs view examples/in-progress/tickets.json examples/in-progress/story.json
```

To run the checks and tests:

```sh
npm test
npm run check:examples
```

- `examples/checkout/`: an **illustrative everyday example** (not a real tracker export) that opens on a mixed bold-and-light frame and exercises every story field.
- `examples/finished/` and `examples/in-progress/`: real projects from the public Apache Kafka tracker. This project has no link to Apache.

## Make it yours

Put a `taste.json` next to `story.json` for one project, or in `skills/so-far/` for all of them. Name only what you want to change:

```json
{ "font": "Charter, Georgia, serif", "light": 400, "bold": 700, "paper": ["#fbf6ea", "#1d1a16"], "ink": ["#241c15", "#f3ebdf"] }
```

The same story in other tastes, [`book.json`](examples/tastes/book.json) and [`terminal.json`](examples/tastes/terminal.json):

| ![The checkout example in a serif font on cream paper](docs/taste-book.png) | ![The checkout example in a monospace font on a dark page](docs/taste-terminal.png) |
|---|---|

```sh
node skills/so-far/scripts/paragraph.mjs examples/checkout/tickets.json examples/checkout/story.json paragraph.html examples/tastes/book.json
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

That one uses Three.js from the internet. Any library, module, 3D model, shader or live data works, packed into the page or loaded from the web. Tell your AI what you imagine; [taste.md](skills/so-far/references/taste.md) tells it how.

In [`balloons`](examples/tastes/worlds/balloons.json), sentences fill with air as the work gets on, and float when people can use them. In [`city`](examples/tastes/worlds/city.json), every letter is a building seen from above at night, and the lights go on when it works:

| ![The checkout example made of pink balloons in a blue sky, the unfinished sentence flat and wrinkled](docs/taste-balloons.png) | ![The checkout example as a city at night, lit where it works and dark where it does not](docs/taste-city.png) |
|---|---|

```sh
node skills/so-far/scripts/paragraph.mjs examples/checkout/tickets.json examples/checkout/story.json paragraph.html examples/tastes/worlds/balloons.json
```

In [`orbit`](examples/tastes/orbit), each sentence is a planet: solid if it works today, glass if it does not.

![The checkout example floating in space, with solid and glass planets beside the text](docs/taste-orbit.png)

```sh
node skills/so-far/scripts/paragraph.mjs examples/checkout/tickets.json examples/checkout/story.json paragraph.html examples/tastes/kana/taste.json
```

Taste decides how a sentence looks. It never decides whether it is true. Tracking staging-only work where nothing is released yet? Use `looks` in `taste.json` to bold `built` (level 3) instead of waiting for `usable` (level 4), and the key updates automatically. Every wild page has one button that brings the plain page back.
Forking? This repository has no `skills/so-far/taste.json`, so yours never conflicts when you pull updates. All fields are in [taste.md](skills/so-far/references/taste.md).

## Read next

- [skills/so-far/SKILL.md](skills/so-far/SKILL.md): what the AI follows
- [AGENTS.md](AGENTS.md): the idea and rules, for anyone changing this repository

## License

MIT. See [LICENSE](LICENSE).
