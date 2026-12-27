# Porting notes

This bot was made for Discord. This page lists everything the Discord version had, and what became of it on Bro app.

## What works differently

- **Commands are messages.** `/caption hello` is sent as a normal message, and the bot replies to it. If something's wrong with it, the reply says how to write it. Options look like `--font=impact`, and `--alt="more than one word"` if there are spaces. Bro app suggests up to 50 commands while you type, but all of them work.
- **Images come from messages.** Reply to a picture, upload one with the command, add a link, or let the bot pick the latest one in the channel.
- **Pages are turned with reactions.** Add or take away ◀️ or ▶️ to turn the page, and 🗑️ to delete the list. `/page 3` jumps to a page. This works for 2 minutes after the last time you used it, and only for whoever ran the command.
- **Private answers are direct messages.** The bot adds 📬 to your message to show it sent you one.
- **"Select Image" is a command.** Reply to a picture with `/selectimage`. If a command was waiting for a picture, react with 🔁 to run it.
- **Everyone sees the same language**, set with `LOCALE`. Bro app doesn't say which language someone uses.

## Features

| Discord version                                                                                    | On Bro app     | How                                                                         |
| -------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------- |
| Image commands (71, with subcommands)                                                              | Works the same | Results go up to 50 MB                                                      |
| Fun commands: `8ball`, `bird`, `bunny`, `cat`, `dice`, `dog`, `homebrew`, `sonic`                  | Works the same |                                                                             |
| `base64`, `count`, `donate`, `help`, `image`, `info`, `lengthen`, `prefix`, `qr`, `raw`, `youtube` | Works the same |                                                                             |
| Tags                                                                                               | Works the same | Tag roles changed, see [Permissions](#permissions)                          |
| Music                                                                                              | Replaced       | The bot plays audio itself with yt-dlp and FFmpeg, instead of with Lavalink |
| `avatar`, `banner`                                                                                 | Works the same | Without `--server`, since people have one picture everywhere                |
| `emote`                                                                                            | Workaround     | Looks up `:name:` instead of `<:name:id>`                                   |
| `ping`, `stats`                                                                                    | Works the same | Shards are gone                                                             |
| `snowflake`                                                                                        | Works the same | It's still for Discord IDs. The date is written out.                        |
| `channel`, `command`                                                                               | Works the same | They now apply to slash commands too                                        |
| `soundreload`                                                                                      | Changed        | Checks for FFmpeg and yt-dlp, instead of reconnecting to Lavalink           |
| `broadcast`, `eval`, `exec`, `reload`, `restart`, `mediareload`, `mediastats`                      | Works the same |                                                                             |
| Slash commands with typed options                                                                  | Workaround     | The bot reads and checks the message itself                                 |
| Buttons and the page picker                                                                        | Workaround     | Reactions and `/page`                                                       |
| "Select Image" in the right-click menu                                                             | Workaround     | `/selectimage`                                                              |
| Ephemeral replies, `--ephemeral`                                                                   | Workaround     | Direct messages                                                             |
| "Thinking…"                                                                                        | Workaround     | A typing indicator, and a message if it takes longer                        |
| Embed authors and timestamps                                                                       | Workaround     | In the description and footer                                               |
| Playing status                                                                                     | Workaround     | A status text, every 15 minutes                                             |
| `sticker`                                                                                          | Not possible   | Bro app has no stickers                                                     |
| `--spoiler`                                                                                        | Not possible   | Bro app can't hide images                                                   |
| A language for each person                                                                         | Not possible   |                                                                             |
| Spotify, Apple Music and Deezer links                                                              | Not possible   | yt-dlp can't play them                                                      |
| Sharding, clusters, HTTP interactions                                                              | Not needed     | There's one connection                                                      |

## Events

| Discord                                   | Bro app                                                       |
| ----------------------------------------- | ------------------------------------------------------------- |
| `ready`                                   | `ready`. Fills the cache again after every reconnect.         |
| `messageCreate`                           | `message_create`                                              |
| `interactionCreate`                       | `message_create` for commands, `message_update` for reactions |
| `guildCreate`, `guildDelete`              | `server_upsert`, `server_remove`                              |
| `voiceChannelLeave`, `voiceChannelSwitch` | `voice_leave`, `voice_state`                                  |
| `debug`, `warn`, `error`                  | Not needed                                                    |

## Timers

- The status changes every 15 minutes.
- Lists of pages stop working after 2 minutes.
- The bot waits 10 seconds for someone to come back to a call.
- Counting servers every minute isn't needed anymore, because `ready` has them all.

## Permissions

Bro app only has owners, admins and members.

| Discord permission                                              | Used for                                    | On Bro app                           |
| --------------------------------------------------------------- | ------------------------------------------- | ------------------------------------ |
| Administrator                                                   | `prefix`, `channel`, `command`, adding tags | Owner or admin                       |
| Manage Messages                                                 | Other people's tags, tag roles              | Owner or admin                       |
| Manage Channels                                                 | Controlling music someone else started      | Owner or admin                       |
| The bot's own Embed Links, Attach Files, Send Messages, Connect | Checks before replying                      | Gone, since bots can always do these |

Three things don't fit exactly:

- Moderators with only Manage Messages or Manage Channels can't do those things anymore, unless you make them an admin. That also lets them change the prefix.
- Tag roles can't pick a role. Either everyone can add tags (`/tags role add everyone`), or only the owner and admins can.
- You can't keep the bot out of one channel with permissions. Use `/channel disable` there.

## Database

The tables are the same: `guilds` (prefix, disabled channels and commands, tag roles), `tags`, `counts`, and `settings` (the broadcast). They were made for Discord IDs, and now get Bro app IDs in the same columns.

Nothing in an old database is changed or deleted. Its prefixes and tags belong to Discord servers though, so they don't show up on Bro app. How often commands were used does carry over.

## IDs

There are no server, channel, role or user IDs in the code. The ones that used to be in the settings are gone, apart from `OWNER`, which takes a Bro app `@username` or user ID.
