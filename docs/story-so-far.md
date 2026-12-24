# The story so far

## How the idea got here

1. **A project written as if it were finished**, with words that get heavier as they come true. `first-prototype.html` is that version, with styling and an invented project.
2. **Finding shallow wording** in a new idea and asking what is underneath. Set aside as the main idea. It may return for projects that have not started.
3. **A lens over the tracker you already have.** The final story is the product. An agent decides what has progress and how it is measured. This is the current idea.
4. **Any stage**, not only work under way.
5. **One paragraph** as the way to show it to people: "The whole project lives in this one paragraph."

6. **A skill any AI can run**, so the scoring stays in code and the reading and writing move to whichever AI the person has.
7. **A story, not a series of statements**, for people drowning in context. The first version of the paragraph could be shuffled without losing anything. The second went too far the other way and read like a poem. The voice is now a colleague explaining.

## What the examples showed

**Under way** (Kafka cluster mirroring, KAFKA-20186). 22 of 46 tickets were closed and no sentence was true. 8 of 16 reasons had a piece with no ticket. Several closed tickets only added commands that answer "unsupported".

**Finished** (Kafka controller membership, KAFKA-14094). The epic closed on 15 August 2024 with 1 of 6 promises built and none released. 23 tickets had been moved out of it. One promise in the design had no ticket that we found until April 2025. The last sentence became usable on 17 February 2026.

Moving work out of an epic is normal. The point is that the epic does not show it.

## How the north star was settled

Claude wrote a first draft and Gemini Neon challenged it for three rounds.

- "It finds what the tracker hides" was dropped as a goal. It is a strong demo, but an honest project may hide nothing. Repeat use replaced it.
- "Not started" and "10 minutes" were dropped. The owner had asked for neither.
- Goal 1 now fails a story that is too cautious, not only one that claims too much.
- An open problem removes the bold only if it stops the sentence from holding. Otherwise no shipped software would ever be bold.
- The rule against narrowing a promise came from KAFKA-20427: a controller can move to a new address, but moving all of them at once can fail.
- Afterwards the owner ruled out testing with other people for now. AI readers stand in, and the owner is the one who uses it for goal 2.

## Taste (24 December 2026)

The owner asked that anyone who forks this can define their own taste, and go wild with it: 3D, moving backgrounds, effects, sound.
The north star says styling waits for milestone 1. The owner chose to do this earlier. It serves none of the three goals directly. The default look did not change.
What was learned while building it: a font with one thickness made every sentence look true, so the page now weighs the two looks when it opens. The first version locked what bold, light, red and amber look like. The owner took the locks away: a taste may write what is not ready in Japanese characters if it likes. Then red and amber stopped being special too: a state is a fact, and its look is a choice. The next limits to go were technical: no libraries, no modules, no internet, only some kinds of files. A taste now works like an ordinary web page. What replaced the locks is a button, outside the reach of the taste, that brings the plain page back.

## Not proven

- Whether readers still understand the paragraph in a wild taste. The reader test has only seen the default look.
- Tastes were tried only in Chrome. Sound was seen to start after a touch, but nobody has listened to it.

- Whether a person understands the paragraph. AI readers cannot settle that.
- No owner has checked a story. One agent chose the sentences and the tickets behind them.
- Trello has no import. Linear has one, run live on two made-up or small projects.
- The page has not been tried with a screen reader, and only in Chrome.
- A finished project needs a wide search for moved tickets and later problems. A miss there makes the story look better than it is.
- Usable depends on release dates in the tracker, or a named release ticket.

## Reader test, round 1: failed

24 December 2026. Four AIs from three makers each read pictures of an earlier version. One got everything right. A fifth declined, because the request came from another agent.
That version used four font weights, a dotted line and an asterisk. Readers mixed up the weights and missed which parts were dotted.
Now there are two looks, bold and light, and gaps are named in words.

## Reader test, round 2: close, not passed

24 December 2026. Five fresh AI readers, four pictures (`examples/answers.md`). Marked strictly, three of five got everything right.
The other two said nothing false. On the picture that mixes bold and light, they answered "the bold parts work" without naming them. One also gave only part of the promise.
Four of the models had also read round 1, in other conversations. Several said the page does not show which sentences have known problems until you click.

## Reader test, round 3: 5 of 5 (with caveat)

24 December 2026. Five fresh AI readers from four makers each read four pictures of the layered paragraph page (`examples/answers.md`: A, B, C, D) after adding the title/date header, softening resting amber underlines, and fixing the key line so uncoloured bold sentences with known problems are still counted.
All five got all three questions right on all four pictures, including naming the bold and light sentences separately on picture D and noting the known problems.
Caveat: these readers ran inside this workspace (where `AGENTS.md` was preloaded) and each saw all four pictures in one turn, so it is not a fully blind test — and AI readers still do not prove a person understands it in a minute.

## Reader test, round 4: not passed, on an invented project

24 December 2026. Five fresh AI readers, three models from one maker, one picture each (`examples/answers.md`: E, the checkout example in the default look). They were told nothing about the project and opened only the picture. One AI wrote the answers and marked them.
What works now: five of five right. What does not work yet: five of five right, and all five said that the picture does not name who is on it.
What it promises: nobody named all four promises in that answer. Four gave only the saved cards, one left out the receipts. Every promise did come up somewhere in each reader's answers. Marked strictly, as in round 2, that is a fail.
Four of five said that red and amber are not explained. One wrote that red might mean nobody is on it, which is wrong.
Two noticed that the example's first sentence complains about typing the address, and that nothing in it says the address is saved.
This does not count for milestone 1. That needs two real projects the owner knows.

## Reader test, rounds 5 and 6: not passed, colours explained

24 December 2026. After round 4 the key names a colour while it is on the page. The example no longer complains about typing the address. Same set-up as round 4, ten new readers. The question did not change.

| Round | The key says | Promises | Works now | Not yet | All three |
|---|---|---|---|---|---|
| 4 | nothing about colours | 0 / 5 | 5 / 5 | 5 / 5 | 0 / 5 |
| 5 | Red is stopped. Amber could go wrong. | 2 / 5 | 4 / 5 | 5 / 5 | 2 / 5 |
| 6 | Red is stopped. Amber has a risk. | 2 / 5 | 4 / 5 | 5 / 5 | 1 / 5 |

Nobody said any more that the colours are unexplained, and nobody missed what does not work yet. In both rounds one reader now doubted that the amber sentence works, although it is bold. No reader did in round 4.
The differences are one or two readers, too few to choose between the two wordings. The second one stayed.
The promise is the question that fails. Many readers take the first change in the paragraph for the promise and call the rest features. That can be the paragraph or the question.

## First run by another AI

An AI from another maker followed the skill on a project it had not seen (KAFKA-16891) and produced a valid story with one light sentence. It was told of a change to the skill halfway.
It found that a problem vanished once its fix was written, even if the fix was not released. That is corrected. Its paragraph still used words only a Kafka expert knows, so the story writing is the weaker half.

## The name

Until 24 December 2026 this was called Already. That name asked the right question, "what is already real?", but it said nothing about a story, was hard to use in a sentence and hard to search for. "The story so far" is what the page is: a story, true up to today, with more to come. The page's scripts use `sofar`, the files `so-far`.

## Marketing notes

- Line: "The whole project lives in this one paragraph."
- Open on the day the tracker says done and the paragraph is still faint.
- Use a project a stranger understands, and one whose owner agreed. Do not make an example of a volunteer project.
- Say how many tickets sit outside the paragraph.

## Old skill against new skill (24 December 2026)

One AI model (Grok 4.7) wrote stories for public Apache projects it had not been given before. The expected answers were written before the runs. A mistake here is a sentence that works today but was shown as light.

| Projects | Old skill | New skill |
|---|---|---|
| Cassandra automatic repair and ZSTD dictionaries, two runs each | 9 | 9, before the last three fixes |
| Cassandra data masking and management through CQL, one run each | 3 | 0, after the last three fixes |

No run on these four projects made an unfinished sentence bold.

The tie showed three causes, and each one got a fix:

- Finished work inside an epic had no release date. It now takes the date of its epic.
- A bug that only happens sometimes took the bold away. `check` now asks if it fails for everyone, every time.
- One small unfinished detail made a whole sentence light. `check` now names that detail.

This is one run on two projects, with one model. It is a good sign, not proof. The new skill has not been run again on the two projects that tied.
