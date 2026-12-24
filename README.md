# Already

**The whole project lives in one paragraph. Bold works today.**

It helps a person understand a project quickly. It is not proof of what is finished: AI can make mistakes, and every page says so at the top.

For people with too much to read. An AI goes through the hundreds of tickets, and you read one short story.
What works today is bold. Click a sentence only if you want to know why.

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

```sh
node skills/already/scripts/paragraph.mjs examples/finished/tickets.json examples/finished/story.json
node skills/already/scripts/lens.mjs view examples/in-progress/tickets.json examples/in-progress/story.json
node --test
```

The first writes `paragraph.html`, the second `story.html`. Open them in a browser.
Both examples are real projects from the public Apache Kafka tracker. Already has no link to Apache.

## Read next

- [NORTHSTAR.md](NORTHSTAR.md): what this is for, and how we know it works
- [AGENTS.md](AGENTS.md): the idea and the rules, for anyone changing this repository
- [skills/already/SKILL.md](skills/already/SKILL.md): what the AI follows
