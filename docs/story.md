# The story

Lore that unlocks as a diver goes deeper, kept in the Logbook as **The Recovered Log**.

- The words: `src/content/story.json`. Nothing else holds any of the story.
- The rules: `src/game/story.ts` (what is found, what is unread, what waits). Tests: `tests/story.test.ts`.
- The pages on screen: `src/screens/story.ts`, `src/styles/story.css`.

**Status: draft.** The story in the file is "the City of Forgotten Things", told through the
first expedition's recovered log. Will has not chosen a direction yet. To change the story,
replace `story.json`; no code changes.

## Where a player meets it

- **Logbook, Keepsakes:** "The Recovered Log · 5 of 19 pages · 2 unread". It opens every page
  found so far, in the story's order, and says what the nearest sealed one waits for.
- **Results of a daily dive:** "A page is recovered", with a button to read it. It stays until
  the story has been opened once.
- Practice dives, the séance and the classroom never show it.
- To read the whole story without earning it (in a preview, say), add `?story=all` to the address.

## The file

```json
{
  "id": "forgotten-things",
  "title": "The Recovered Log",
  "intro": "One or two lines under the title.",
  "unit": { "one": "page", "many": "pages" },
  "empty": "Shown before anything is found.",
  "complete": "Shown once everything is found.",
  "fragments": [
    {
      "id": "midnight-line",
      "at": { "career": 1000 },
      "title": "The time of day",
      "found": "Recovered at the Midnight Line, 1,000 m",
      "voice": "log",
      "text": ["A paragraph.", "Another."],
      "note": "Optional: the finder's remark under the page.",
      "hint": "Optional: what to say it waits for, in place of the worked-out words."
    }
  ]
}
```

- `id` of the story: reading progress is kept per story id, so a new story starts unread.
- `id` of a fragment: never reuse or rename one once players have it, or it shows as unread again.
- The order of `fragments` is the order of the pages.
- `at` is what unlocks it. Every key given must hold:
  - `career`: career depth in metres (the deepest the career has ever been)
  - `streak`: days of lantern (the longest it has ever burned)
  - `dives`: daily dives played
  - `relics`: Forbidden and Unspeakable answers kept in the Reliquary
  Nothing found is ever taken back by drifting up or by a lantern going out.
- `voice` sets the hand: `log` (typewritten), `hand` (pen), `wire` (a telegram: capitals, each
  STOP in red), `margin` (pencil in the diver's own log).
- In `text`: a paragraph wholly inside `*asterisks*` is the deep speaking; a paragraph all in
  capitals (outside a wire) is set as an inscription; `___` is a ruled line left blank.
- A fragment with no id, no gate or no words is left out rather than shown to everyone.

## House rules (the tests hold the first two)

No exclamation marks. No Lovecraft names. Nothing a class could not see on the big screen. The
deep never explains itself: a page may answer one question and should open two. The Sleeper is
never explained.
