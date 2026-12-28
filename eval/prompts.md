# Prompts

`DIR` is a folder with one folder for each project, holding `export.json` and `design.md`. Every prompt also told the session to read nothing else.

## Plain

> In DIR there are six project folders. Each holds export.json (a tracker export) and design.md. Today is 28 December 2026.
> For each project, one at a time, read its two files and write a short update for someone new to the project: what the project promises, and what people can use today. At most 100 words, plain prose. Save it as update.md in that project's folder.

## Rules

The plain prompt, and then:

> Follow these rules:
> - Closed does not mean usable. Something is usable only when it has been released, on or before today.
> - Work that only prepares the way does not make a promise usable.
> - An open problem that stops a feature for everyone means it is not usable until the fix is released. A problem that is rare, or only annoys, does not.
> - Go through every promise in the design. Say which ones no ticket covers.
> - Read the full text of every ticket, not only its title and status.

## so-far

> Follow the skill in SKILL.md. In DIR there are project folders. Do three of them, one at a time.
> For each one, the request is: "Use so-far to check export.json against design.md." Follow the skill fully, including its checker. Nobody can answer questions, so decide yourself. Then save exactly the final reply that the skill tells you to give the person, as update.md in that folder.

## Second run

The same prompts, with two changes: the plain one said "at most 200 words", and each session did all three projects.

## Reader

> You are a newcomer who reads short project updates. There are six files. Each holds one update and a numbered list of things people might do.
> For each file, go only by what the update says or shows. For each numbered item, answer whether people can do it today: "yes", "no", or "not said" if the update does not tell you. Do not guess from general knowledge.
