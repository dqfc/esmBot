# Custom Commands

esmBot has a powerful and flexible command handler, allowing you to create new commands and categories by creating new files. This page will provide a reference for creating new commands.

## Directory Structure

The bot loads commands from subdirectories inside of the `commands` directory, which looks something like this by default:

```
commands/
  - fun
    > cat.js
    > ...
  - general
    > help.js
    > ping.js
    > ...
  - image-editing
    > caption.js
    > speed.js
    > ...
```

As you can see, each command is grouped into categories, which are represented by subdirectories. To create a new category, you can create a new directory inside of the `commands` directory, and to create a new command, you can create a new JS file under one of those subdirectories.

!!! tip

    You can create commands using TypeScript instead of JavaScript. To do so, create a file with a `.ts` extension instead of `.js`; the command will be loaded and handled at runtime as if it were a regular JavaScript command.

## Command Structure

It's recommended to use the `Command` class located at `#cmd-classes/command.js` to create a new command in most cases. This class provides various parameters and fields that will likely be useful when creating a command. Here is a simple example of a working command file:

```js
import Command from "#cmd-classes/command.js";

class HelloCommand extends Command {
  async run() {
    return "Hello world!";
  }

  static description = "A simple command example";
  static aliases = ["helloworld"];
}

export default HelloCommand;
```

As you can see, the first thing we do is import the Command class. We then create a new class for the command that extends that class to provide the needed parameters. We then define the command function, which is named `run`. Some static parameters, including the command description and an alias for the command, `helloworld`, are also defined. Finally, once everything in the command class is defined, we export the new class to be loaded as a module by the command handler.

The default command name is the same as the filename that you save it as, excluding the `.js` file extension. If you ever want to change the name of the command, rename the file.

The parameters available to your command consist of the following:

- `this.client`: The [`BroClient`](https://github.com/dqfc/esmBot/blob/master/src/bro/client.ts), useful for sending messages and looking things up. Everything the bot knows about users, servers and calls is in `this.client.cache`.
- `this.database`: An instance of the database client. This is undefined if the bot is running in stateless mode.
- `this.message`: The message that the command was run from.
- `this.channel`: The channel that the command was run in.
- `this.server`: The server that the command was run in. This is null in direct messages and group chats.
- `this.author`: The user who ran the command.
- `this.member`: The author's place in the server, with their `role`: `owner`, `admin` or `member`. This is null outside of a server.
- `this.isAdmin`: Whether the author is the owner or an admin of the server. Always false outside of a server.
- `this.isOwner`: Whether the author is in the `OWNER` environment variable.
- `this.locale`: The language/locale being used. This is always the value of the `LOCALE` environment variable (or "en-US" if it hasn't been set).
- `this.prefix`: What to put in front of a command when telling people about it.
- `this.cmdName`: The name of the running command. If this is a subcommand, it should have the full name of the subcommand (e.g. `base64 decode`). Otherwise, it should always be the same as the running command's filename without the .js extension.
- `this.args`: An array of the words after the command, without options. Something in quotes counts as one word.
- `this.text`: Everything after the command as one string, without options.
- `this.options`: An object of the options passed to the command (e.g. `--argument=true`). It's recommended to use the `this.getOption*` helper functions instead.
- `this.origOptions`: The raw options object provided to the command by the command handler.
- `this.success`: Set this to `false` when the command couldn't do what was asked. The reply then always goes to the channel, even if the command is ephemeral.

Some static fields are also available and can be set depending on your command. These fields are listed below:

- `description`: Your command's description, which is shown in the help command.
- `aliases`: An array of command aliases. People will be able to run the command using these as well as the normal command name.
- `flags`: An array of objects specifying what the command takes. Set `classic` to `true` on ones that can be written without their name. The bot checks everything against these before running the command, and replies with how to use it if something's wrong. Example:

```js
static flags = [{
  name: "argument",
  type: "string", // Or "integer", "number", "boolean", "user" or "attachment"
  description: "Does a thing",
  classic: true, // `/command something` works as well as `/command --argument=something`
  required: true,
  ...
}];
```

- `ephemeral`: Specifies whether or not the output should go to the author in a direct message.
- `directAllowed`: Specifies whether or not a command is available in direct messages.
- `dbRequired`: Specifies whether or not a command needs a database.
- `adminOnly`: Marks a command that's only for the bot owner(s), so it's never suggested in Bro app. Check `this.isOwner` in the command itself to limit who can run it.
- `rawArgs`: Set this to true to get everything after the command exactly as it was written, options and quotes included.

In addition, a few helper functions are available inside the `Command` class:

- `this.acknowledge()`: Shows a typing indicator.
- `this.reply(message, { ephemeral })`: Replies to the command, in case returning something from `run` isn't enough.
- `this.getString(key, { returnNull, params })`: Gets a localized string. If the string does not exist, the `key` string will be returned, or `undefined` if `returnNull` is set to true.
- `this.textAfter(count)`: Everything after the first `count` words, with its spacing and line breaks.
- `this.clean(text)`: Turns user mentions found in `text` into names, and prepares it for being put on an image

The below helper functions can be used for getting command options. The `key` parameter is the key of the option. With `defaultArg` set to true, everything after the command is used if the option isn't there:

- `this.getOption(key, type, defaultArg)`: A catch-all wrapper for the below functions. Use `type` to select which one to call.
- `this.getOptionString(key, defaultArg)`: Gets an option by name as a string.
- `this.getOptionBoolean(key)`: Gets an option by name as a boolean.
- `this.getOptionNumber(key)`: Gets an option by name as a number.
- `this.getOptionInteger(key)`: Gets an option by name as a whole number.
- `this.getOptionUser(key, defaultArg)`: Gets an option by name as a user. Accepts a @username, a name or an ID.
- `this.getOptionAttachment()`: Gets the first file uploaded with the message.

## The `run` Function

The main JS code of your command is specified in the `run` function. This function should return a [`Promise`](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Promise) of your command output, which is why the `run` function [is an async function by default](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Statements/async_function). The return value inside the `Promise` should be either a string or an object; you should return a string whenever you intend to reply with plain text, or an object if you intend to reply with something else, such as an embed or attachment.

Bro app has no buttons, menus or pop-ups. To let people flip through several pages, extend `PaginationMixin(Command)` from `#pagination` and return `this.paginator(pages)`, which uses reactions. For anything else, use the `ReactionCollector` from the same place.
