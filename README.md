# repo-trailer

**Your git history is a movie. This cuts the trailer.**

An agent skill for Claude Code, Codex and other agents that read `SKILL.md`. It finds the story in your commits and renders a trailer with music.

<!-- Drag a trailer MP4 into the GitHub editor here so it plays at the top. -->

```
npx skills add Rahulbeniwal26119/repo-trailer -g
```

## Why it is different

- **It is true.** Numbers, dates, quotes and their order are checked against git. Each shot shows its commit.
- **It finds a story.** The running joke, the 90-day silence, the Christmas Eve deletion. Not a list of statistics.
- **Everyone gets credit.** Contributors appear in the credits.
- **Three styles:** thriller, documentary and 90s action, in wide, vertical or square.
- **Nothing to license.** The music is synthesized on your machine, and the fonts are open.
- **Simple setup.** Node and git. No browser, API key or sudo. ffmpeg is downloaded only if you lack it.

## Install

**One command**, for Claude Code, Codex, Cursor, Gemini CLI and others (Node 22.20 or newer):

```bash
npx skills add Rahulbeniwal26119/repo-trailer -g
```

**Or paste this prompt into your agent:**

```
Run `npx skills add Rahulbeniwal26119/repo-trailer -g -y`, then read the
installed trailer skill and make a trailer for this repo.
```

**Or install it as a Claude Code plugin** (2.1.275 or newer):

```
/plugin install repo-trailer --marketplace Rahulbeniwal26119/repo-trailer
```

## Use

Open any git repository in your agent and say:

```
make a trailer for this repo
```

More ideas: "make a vertical trailer for the v2.0 release", "make a 90s action trailer for this project".

The first run downloads the renderer (about 120 MB, mostly ffmpeg) into your user cache.

## Privacy

- Your history stays on your machine, apart from what your agent reads to write the script.
- Email addresses are never written to any output.
- Messages that mention secrets, vulnerabilities, contact details or profanity are held back. This is a filter, not a guarantee, so read the script before you post.
- You approve the script and the names before anything is rendered.

## What the checker cannot do

It verifies numbers, dates, quotes and order. It cannot judge tone, or whether a line implies something the commits do not show. That is what the approval step is for.

## Use the scripts directly

```bash
cd skills/trailer
node scripts/setup.mjs
node scripts/history.mjs ~/my-project --out /tmp/work
# write /tmp/work/script.json (see references/scenes.md)
node scripts/check.mjs /tmp/work/script.json /tmp/work
node scripts/render.mjs /tmp/work/script.json /tmp/work -o trailer.mp4
```

Run the tests with `npm test`.

## Licenses

MIT. Downloaded separately at setup: [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) (MIT), [Fontsource](https://fontsource.org) fonts (OFL-1.1), and [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static) (GPL-3.0-or-later, run as a separate program).
