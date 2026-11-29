# repo-trailer

**Your git history is a movie. This cuts the trailer.**

An agent skill for Claude Code, Codex and other agents that read `SKILL.md`. It finds the story in your commits and renders a trailer with music.

**[Watch the trailer it made for Git](examples/git-trailer.mp4)** (52 seconds, with sound)

```
npx skills add Rahulbeniwal26119/repo-trailer -g
```

## Why it is different

- **It is true.** Numbers, dates, quotes and their order are checked against git. Each shot shows its commit.
- **It finds a story.** The running joke, the 90-day silence, the Christmas Eve deletion. Not a list of statistics.
- **You see the project being born.** Every file is a star. The first commit is a big bang, deletions burn red, and the stars spell your project's name.
- **Everyone gets a character.** The Founder, The Bug Hunter, The Accelerator: roles come from what people built, never from when they work, and each person can get their own poster (`--posters`).
- **Stars and forks, with no login.** GitHub stars become a night sky, and forks fly away as comets.
- **Works on huge projects.** The Linux kernel, with 1.5 million commits, takes about four minutes.
- **Everyone gets credit.** Contributors appear in the credits.
- **Three styles:** thriller, documentary and 90s action, in wide, vertical or square.
- **Nothing to license.** The music is synthesized on your machine, and the fonts are open.
- **Simple setup.** Node and git. No browser, API key or sudo. ffmpeg is downloaded only if you lack it.

## Install

**One command**, for Claude Code, Codex, Cursor, Gemini CLI and others (Node 22.20 or newer):

```bash
npx skills add Rahulbeniwal26119/repo-trailer -g
```

For Codex only: `npx skills add Rahulbeniwal26119/repo-trailer -g -a codex -y`, then type `$trailer` and a link.

**Or paste this prompt into your agent:**

```
Run `npx skills add Rahulbeniwal26119/repo-trailer -g -y`, then read the
installed trailer skill and make a trailer for https://github.com/owner/repo
```

**Or install it as a Claude Code plugin** (2.1.275 or newer):

```
/plugin install repo-trailer --marketplace Rahulbeniwal26119/repo-trailer
```

## Use

Paste any link into your agent:

```
make a trailer for https://github.com/expressjs/express
```

Or, inside a project, just say `make a trailer for this repo`. About a minute later you have an MP4.

It also understands releases (`.../releases/tag/v5.1.0`), comparisons (`.../compare/v1.0...v2.0`), GitLab, Codeberg and Bitbucket. Ask for "vertical", "90s action" or "let's shape the story together" to change the result.

**No agent? No AI needed:**

```bash
git clone https://github.com/Rahulbeniwal26119/repo-trailer
node repo-trailer/skills/trailer/scripts/make.mjs https://github.com/expressjs/express
```

The first run downloads the renderer (about 120 MB, mostly ffmpeg) into your user cache. In Codex, approve that step and the repository download when asked; everything else works inside its sandbox.

## Privacy

- Everything is made on your machine. Automatic trailers use no AI, so nothing is sent to one unless your agent reads the results.
- Links are downloaded without running any of the repository's code, and marked "unofficial" in the credits.
- Email addresses are never written to any output.
- Messages that mention secrets, vulnerabilities, contact details or profanity are held back. This is a filter, not a guarantee, so read the script before you post.
- Nothing is uploaded. Watch the video and check the names before you post it.

## What the checker cannot do

It verifies numbers, dates, quotes and order. It cannot judge tone, or whether a line implies something the commits do not show. That is why you should watch it before posting.

Run the tests with `npm test`.

## Licenses

MIT. Downloaded separately at setup: [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) (MIT), [Fontsource](https://fontsource.org) and Noto fonts (OFL-1.1), and [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static) (GPL-3.0-or-later, run as a separate program).
