# Containers

You can run the bot and everything it needs in a container using Docker or Podman. This can allow for a slightly easier setup if you're able to run one of those two container runtimes; however, the manual setup is still recommended if you want more control over the bot.

To start, install [Docker](https://docs.docker.com/engine/install/#server) or [Podman](https://podman.io/docs/installation) on your system via the linked instructions. If using Podman, you'll also need to install [podman-compose](https://github.com/containers/podman-compose/blob/main/README.md#installation).

Once you've installed one of those, you should clone the esmBot repo:

```sh
cd ~
git clone --recurse-submodules https://github.com/dqfc/esmBot
cd esmBot
```

After this, [follow step 6 of the manual setup guide](setup.md#6-configure-the-bot). Make sure to leave the `DB` variable set to the default.

The container has FFmpeg and yt-dlp in it, but no browser to take cookies from. If YouTube blocks the bot, uncomment the two Firefox lines in `compose.yml`. They let the container read the Firefox profiles of the user you run it as. On Ubuntu, where Firefox is a snap, use `~/snap/firefox/common/.mozilla/firefox` instead of `~/.mozilla/firefox`.

Finally, start the bot by running the following command (click to select your container runtime):

=== "Podman"

    ```sh
    podman-compose up -d
    ```

=== "Docker"

    ```sh
    docker compose up -d
    ```

To get a newer yt-dlp, build the container again:

=== "Podman"

    ```sh
    podman-compose build --no-cache
    ```

=== "Docker"

    ```sh
    docker compose build --no-cache
    ```
