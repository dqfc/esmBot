# <img src="./docs/assets/esmbot.png?raw=true" width="128"> esmBot

![GitHub license](https://img.shields.io/github/license/esmBot/esmBot.svg)

esmBot is a free and open-source bot designed to entertain your server on Bro app, a small self-hosted chat app. It's a port of [the Discord bot of the same name](https://github.com/esmBot/esmBot), and comes with image, music, and utility commands out of the box.

## Features

- Powerful, efficient, and performant image processing powered by [libvips](https://github.com/libvips/libvips)
- Lots of image manipulation and processing commands out of the box
- Handling of output images larger than Bro app's upload limit via a local web server
- Optional WebSocket/HTTP-based external media API
- Music playback from YouTube, SoundCloud, uploaded files and more, via [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [FFmpeg](https://ffmpeg.org)
- Server tags system for saving/retrieving content
- Low RAM and CPU usage when idle
- Support for slash commands and classic, prefix-based message commands
- Support for multiple database backends (PostgreSQL and SQLite backends included)
- Flexible command handler allowing you to create new commands by adding script files

## Setup

You need [Node.js](https://nodejs.org) 22.22.2, 23.11.1, 24.15.0 or 26.0.0 and above, pnpm, and a few [system packages](./docs/setup.md#1-install-the-required-native-dependencies). Music also needs FFmpeg and yt-dlp.

1. In Bro app, open **Settings**, then **Bots**, and create a bot. Copy its token.
2. Download and build the bot:
   ```sh
   git clone --recursive https://github.com/dqfc/esmBot
   cd esmBot
   pnpm install
   pnpm build
   cp .env.example .env
   ```
3. Open `.env` and fill in:
   - `BRO_URL`: the address you open Bro app at
   - `BRO_TOKEN`: the token you copied
   - `OWNER`: your username with an @ in front, such as `@olive`
4. Back in Bro app, add the bot to a server. You have to be the owner or an admin of it.
5. Start the bot with `pnpm start`, then type `/help` in the server.

Never share the token or commit it. If it does get out, replace it in **Settings**, then **Bots**.

The [setup guide](./docs/setup.md) has more detail, and the [config reference](./docs/config.md) lists every setting. Coming from the Discord version? See [what's different](./docs/porting.md).

## Tests

```sh
pnpm test
```

These use fake replies and never connect to Bro app.

## Contributing

esmBot is licensed under the MIT License. Issues and pull requests are accepted to introduce features and fix bugs, and translations into different languages are accepted via [Weblate](https://translate.codeberg.org/projects/esmbot/esmbot/). More information can be found in [CONTRIBUTING.md](./CONTRIBUTING.md).

<a href="https://translate.codeberg.org/engage/esmbot/">
<img src="https://translate.codeberg.org/widget/esmbot/esmbot/multi-auto.svg" alt="Translation status" />
</a>

## Credits

Icon by [Steel](https://twitter.com/MintBurrow).
All images and fonts are copyright of their respective owners.
