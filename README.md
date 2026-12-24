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

## Reader test progress

We test screenshots of the paragraph against pre-written ground-truth answers ([examples/answers.md](examples/answers.md)) — what the project promises, what works today, and what is unbuilt or has nobody on it:

| Round | Result | What changed after |
|---|---|---|
| Round 1 | 1 / 4 | Dropped 4 font weights, dotted lines and asterisks; kept bold vs. light and plain-word gaps |
| Round 2 | 3 / 5 | Fixed key line so known problems on uncoloured bold sentences aren't hidden; surfaced title and date |
| Round 3 | 5 / 5* | Passed on all 4 pictures across 4 model families (\*workspace rules were preloaded; AI readers ≠ human readers) |

## Read next

- [NORTHSTAR.md](NORTHSTAR.md): what this is for, and how we know it works
- [AGENTS.md](AGENTS.md): the idea and the rules, for anyone changing this repository
- [skills/already/SKILL.md](skills/already/SKILL.md): what the AI follows
- [docs/story-so-far.md](docs/story-so-far.md): how the idea got here and what is still unproven
- [docs/first-prototype.html](docs/first-prototype.html): early archived prototype with an invented project, kept for history
