# Config

esmBot uses a mix of environment variables and JSON for configuration.

## Environment Variables (.env)

To make managing environment variables easier, an example `.env` file is included with the bot at `.env.example` and can be used to load the variables on startup.

### Required

- `NODE_ENV`: Used for tuning the bot to different environments. If you don't know what to set it to, leave it as is.
- `BRO_URL`: The address you open Bro app at, such as `https://bro.example.com`.
- `BRO_TOKEN`: Your bot's token. You can get one in Bro app under Settings, then Bots.
- `DB`: The database connection string. By default the `sqlite` and `postgresql` protocols are available, but this can be expanded by putting proper DB driver scripts into `utils/database/`.
- `OWNER`: Your Bro app username with an @ in front, such as `@olive`, or your user ID. This is used for granting yourself access to certain management commands, including ones that run any code you give them. Adding multiple users is supported by separating them with a comma; however, this is not recommended for security purposes.
- `PREFIX`: The bot's default command prefix for classic commands. Commands always work with a slash as well. Note that servers can set their own individual prefixes via the `prefix` command.
- `LOCALE`: The default language/locale for messages sent by the bot. A corresponding locale JSON must be present in the `locales` directory.

### Optional

These variables that are not necessarily required for the bot to run, but can greatly enhance its functionality:

- `STAYVC`: Set this to true if you want the bot to stay in calls after playing music/a sound effect. You can make it leave by using the stop command.
- `YTDLP_COOKIES_FROM_BROWSER`: The browser yt-dlp borrows cookies from, defaults to `firefox`. Without cookies, YouTube often thinks the bot is a bot. Add a profile's name or folder after a colon to pick one, such as `firefox:/home/me/bot-profile`. Set it to nothing to go without cookies.
- `YTDLP_PATH`: Where yt-dlp is, if it isn't in your `PATH`.
- `SUPPORT_URL`: Where people are sent when a command runs into an error. Defaults to the issues page of this repository.
- `KLIPY`: An API token from [KLIPY](https://klipy.com/docs). This is required for parsing share links from KLIPY.
- `OUTPUT`: A directory to output the help documentation in Markdown format to. It's recommended to set this to a directory being served by a web server.
- `TEMPDIR`: A directory that will store generated media files larger than Bro app's 50 MB limit. It's recommended to set this to a directory being served by a web server.
- `TMP_DOMAIN`: The root domain/directory that the media files larger than Bro app's 50 MB limit are stored at. Example: `https://projectlounge.pw/tmp`
- `THRESHOLD`: A filesize threshold that the bot will start deleting old files in `TEMPDIR` at.
- `METRICS_PORT`: The HTTP port to serve [Prometheus](https://prometheus.io/)-compatible metrics on.
- `API_TYPE`: Set this to "none" if you want to process all media locally. Alternatively, set it to "ws" to use a media API server specified in the `media` block of `config/servers.json`. If your Bro app is on a private network address, start the media API server with `BRO_URL` set as well, or it won't open pictures from there.

## JSON

The JSON-based configuration files are located in `config/`.

### commands.json

```js
{
  "types": {
    "classic": true, // Enable/disable commands that start with the prefix or a mention, and ones without either in direct messages
    "application": true // Enable/disable commands that start with a slash
  },
  "blacklist": [
    // Names of commands that you don't want the bot to load
  ],
  "suggested": [
    // Names or aliases of commands that Bro app suggests while someone types a slash, up to 50
    // Every other command still works with a slash, it just isn't suggested
  ]
}
```

### messages.json

```js
{
  "emotes": [
    // Emoji to use in the "Processing... This might take a while" messages, e.g. "⚙️" or ":processing:" for one of a server's own
  ],
  "messages": [
    // Strings to use in the bot's status
  ]
}
```

### servers.json

```js
{
  "media": [ // Objects containing info for connecting to WS media server(s)
    {
      "name": "test", // A human-friendly name for the server
      "server": "localhost", // IP address or domain name for the server
      "auth": "verycoolpass100", // Password/authorization code for the server
      "tls": false // Whether or not this is a secure TLS/wss connection
    }
  ],
  "search": [ // Objects containing metasearch server info for the search commands (image and youtube)
    {
      "type": "searxng", // Metasearch server type (can be "searxng" or "degoog")
      "url": "https://searx.projectlounge.pw", // Base HTTP/HTTPS URL for the server (instance must support getting results over JSON, degoog instances must have "Serve the SearXNG API shape" enabled)
      "engines": ["google cse images", "startpage images"], // List of image search engine source IDs to query from (searxng only, check instance preferences page)
      "ytBang": "!youtube_noapi" // Search command/bang to use for YouTube results (degoog only, check available bangs in admin interface or by searching !help)
    }
  ]
}
```
