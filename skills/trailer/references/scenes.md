# Script format

```json
{ "title": "TakoVibe", "style": "thriller", "format": "wide", "unofficial": false, "scenes": [] }
```

- `title`: 32 characters or fewer.
- `style`: `thriller`, `documentary` or `action`.
- `format`: `wide` (default), `vertical` or `square`.
- Total length: 18 to 75 seconds. Aim for 35 to 55. Cuts snap to the music's beat, so lengths shift slightly.

Every scene has a `type`. Most need `cite`: a fact id from `facts.json`, or `commit:abc1234` for any commit in `commits.json`. Use a list to cite several. `hold` sets the length in seconds.

| type | shows | cite | other fields | hold |
|---|---|---|---|---|
| `commit` | a commit message being typed | any fact or commit with a message | | 2.4 to 6 |
| `card` | a line of text | whatever supports it | `text` (70 characters) | 1.2 to 5 |
| `counter` | a number counting up | a fact or commit with numbers | `value`: `deleted`, `added`, `commits`, `days`, `spanDays`, `activeDays`, `count`, `people`, `number`, `daysIn` or `minutes` | 2.2 to 5 |
| `barrage` | messages arriving faster and faster | `storm`, or 3 or more commits in date order | | 2.5 to 6 |
| `echo` | one message repeated | `repeat1` to `repeat5` | | 2.2 to 5 |
| `silence` | days passing with no commits | `silence` | | 3 to 6 |
| `clock` | a time of day | `night`, or a commit with a time | | 2.2 to 5 |
| `pulse` | commits per week, drawn as a line | `pulse` | `text` (60, optional) | 3 to 7 |
| `starring` | names, one at a time | `cast` | `max` (default 5) | 1.6 to 9 |
| `title` | the project name | optional | `tagline` (70, optional) | 3 to 6 |
| `billing` | credits; must be last | `totals` | `link` such as `github.com/owner/repo` | 2.5 to 6 |
| `black` | nothing, in silence | none | | 0.3 to 2 |

Any scene may carry a `note` for your own use.

The label under a counter is chosen from the fact (`busiest` shows "commits in one day"), so it cannot be mislabeled. For repeated messages, `echo` reads better than a counter.

## What the checker accepts in text

- Numbers, month names, weekdays and years that appear in the cited facts. Number words count too ("two people").
- "Over 300" when the real number is 300 to 375; "nearly 300" when it is 270 to 299.
- Time between two cited dates, in days, weeks, months or years ("two weeks later").
- Quoted words only if they are an exact message from a cited fact.
- The current time of day only from `night` or a commit with a `time`. Other timestamps may come from servers.

It rejects words such as "thousands", "millions" or "award", and anything security related.

## Example

A running joke: "rewamped" (a typo for "revamped") kept coming back for more than a year.

```json
{
  "title": "TakoVibe",
  "style": "thriller",
  "scenes": [
    { "type": "commit", "cite": "birth", "hold": 4.2 },
    { "type": "card", "text": "It started with a typo.", "cite": "birth", "hold": 2.1 },
    { "type": "barrage", "cite": ["commit:e7cb565", "commit:cecdf78", "commit:33044d7"], "hold": 3.3 },
    { "type": "card", "text": "Then it went quiet.", "cite": "silence", "hold": 2.1 },
    { "type": "silence", "cite": "silence", "hold": 4.2 },
    { "type": "black", "hold": 0.6 },
    { "type": "commit", "cite": "commit:804b0d0", "hold": 3.9 },
    { "type": "card", "text": "Christmas Eve.", "cite": "rewrite", "hold": 1.8 },
    { "type": "counter", "cite": "rewrite", "value": "deleted", "hold": 3.3 },
    { "type": "commit", "cite": "commit:58e7b98", "hold": 3.3 },
    { "type": "card", "text": "Two weeks later", "cite": ["commit:58e7b98", "commit:2a7c462"], "hold": 1.8 },
    { "type": "commit", "cite": "commit:2a7c462", "hold": 2.7 },
    { "type": "pulse", "cite": "pulse", "text": "100 weeks.", "hold": 3.9 },
    { "type": "title", "tagline": "Rewamped. Again.", "hold": 4.5 },
    { "type": "billing", "cite": "totals", "link": "takovibe.com", "hold": 4.2 }
  ]
}
```

The card "Two weeks later" works because the commit before it says `rewamped complete`. The audience does the rest.
