# Setup

Here are some instructions to get esmBot up and running from source.

??? check "Recommended system requirements"

    - 64-bit CPU/operating system
    - Quad-core CPU or better
    - 512MB or more of RAM
    - Unix-like (e.g. Linux, macOS, FreeBSD) operating system or virtual machine ([Ubuntu](https://ubuntu.com/download/server) or [Fedora](https://getfedora.org/) are recommended)

!!! warning

    If you want to run the bot on Windows, [Windows Subsystem for Linux](https://learn.microsoft.com/windows/wsl/install) is recommended. This guide is somewhat centered around Unix-like systems, so for now you're mostly on your own if you decide not to use WSL.

!!! tip

    You can run the bot using Docker or Podman for a somewhat simpler setup experience. See the [container setup guide](containers.md).

### 1. Install the required native dependencies.

Choose the OS you're using below for installation instructions.

=== "Ubuntu"

    These instructions apply to Ubuntu version 24.04 (noble) or later.

    ```sh
    sudo apt-get install git curl build-essential cmake ninja-build ffmpeg sqlite3 ttf-mscorefonts-installer liblqr-1-0-dev libvips-dev libzxing-dev
    ```

=== "Ubuntu 20.04 and 22.04"

    The image libraries in these versions are missing or too old, so the build downloads its own copies. They only go in the bot's `build` folder. This works on 64-bit Intel/AMD and ARM.

    ```sh
    sudo apt-get install git curl build-essential cmake ninja-build pkg-config ffmpeg ttf-mscorefonts-installer
    ```

=== "Debian"

    These instructions apply to Debian version 12 (bookworm) or later.

    !!! note "Enable the `contrib` component first"

        On Debian, `ttf-mscorefonts-installer` is in the `contrib` component, which isn't enabled by default. To enable it:

        1. Open your APT sources file as root. If `/etc/apt/sources.list.d/debian.sources` exists, edit that one; otherwise, edit `/etc/apt/sources.list`. For example:
        ```sh
        sudo nano /etc/apt/sources.list.d/debian.sources
        ```
        2. Add `contrib` after `main` on each `Components:` or `deb` line that points to the Debian archive (see the [format reference](https://manpages.debian.org/stable/apt/sources.list.5.en.html#THE_DEB_AND_DEB-SRC_TYPES:_GENERAL_FORMAT)).
        3. Press Ctrl + X, then Y and Enter to save, then run `sudo apt-get update`.

    ```sh
    sudo apt-get install git curl build-essential cmake ninja-build ffmpeg sqlite3 ttf-mscorefonts-installer liblqr-1-0-dev libvips-dev libzxing-dev
    ```

=== "Fedora/RHEL"

    These instructions apply to Fedora 43/RHEL 9 or later.

    Some of these packages require that you add the RPM Fusion and/or EPEL repositories. You can find instructions in the [RPM Fusion configuration guide](https://rpmfusion.org/Configuration).
    ```sh
    sudo dnf install git curl cmake ninja-build ffmpeg sqlite gcc-c++ liblqr-1-devel vips-devel cabextract zxing-cpp-devel
    ```
    On RHEL-based distros like AlmaLinux and Rocky Linux, you may need to add [Remi's RPM Repository](https://rpms.remirepo.net) for the vips package.

    Some fonts used in the bot (e.g. Impact) require installing the MS Core Fonts package, which is unavailable through most RHEL repositories. You can install it using the following command (you're on your own regarding dependencies, each RHEL derivative handles them differently):
    ```sh
    sudo rpm -i https://downloads.sourceforge.net/project/mscorefonts2/rpms/msttcore-fonts-installer-2.6-1.noarch.rpm
    ```

=== "Alpine"

    These instructions should apply to version 3.21 or later.
    ```sh
    sudo apk add git curl msttcorefonts-installer python3 sqlite alpine-sdk cmake ninja ffmpeg vips-dev zxing-cpp-dev
    ```
    The `magik` command additionally requires liblqr, which Alpine doesn't package; the container image builds it from source.

=== "Arch/Manjaro"

    ```sh
    sudo pacman -S git curl cmake ninja ffmpeg npm liblqr libvips sqlite zxing-cpp
    ```
    You'll also need to install [`ttf-ms-win10-auto`](https://aur.archlinux.org/packages/ttf-ms-win10-auto/) from the AUR.

=== "macOS (Homebrew)"

    ```sh
    brew install cmake ninja ffmpeg liblqr libvips zxing-cpp
    ```

---

### 2. Install Node.js.

Node.js is the runtime that esmBot is built on top of. The bot requires version 22.22.2, 23.11.1, 24.15.0, or 26.0.0 and above to build and run.

We suggest using nvm to manage your Node.js install. Run the following command to install it:

```sh
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh | bash
```

Then run the following to install Node.js:

```sh
nvm install 26
nvm use 26
```

esmBot uses the pnpm package manager to manage dependencies and run build scripts. You can use Corepack to enable it, and once you attempt to run it for the first time it will ask you to install it:

```sh
npm install -g corepack
corepack enable
```

---

### 3. Set up the database.

esmBot officially supports two database systems: SQLite and PostgreSQL. While SQLite is smaller and requires no initial setup, PostgreSQL has better performance (especially in large environments).

!!! tip

    If you're new to databases and self-hosting, choose SQLite.

If you would like to use the SQLite database, no configuration is needed and you can move on to the next step.

If you would like to use the PostgreSQL database, view the [PostgreSQL setup instructions](postgresql.md) and come back here when you're finished.

---

### 4. Clone the repo and install the required Node modules.

```sh
cd ~
git clone --recursive https://github.com/dqfc/esmBot
cd esmBot
pnpm install
pnpm build
```

---

### 5. (Optional) Set up music.

The bot plays music by itself, so there's no separate audio server. It needs two programs: FFmpeg, which you installed in step 1, and [yt-dlp](https://github.com/yt-dlp/yt-dlp). If you do not plan on using this feature, you can safely skip this step.

YouTube changes often, so the yt-dlp in your system's package manager is usually too old. Install it with [pipx](https://pipx.pypa.io/stable/installation/) instead:

```sh
pipx install "yt-dlp[default]"
```

If music stops working at some point, updating it is the first thing to try:

```sh
pipx upgrade yt-dlp
```

??? note "Ubuntu 20.04"

    The Python in Ubuntu 20.04 is too old for current versions of yt-dlp. Use the standalone program instead, which doesn't need Python. On ARM, download `yt-dlp_linux_aarch64` rather than `yt-dlp_linux`.
    ```sh
    sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux -o /usr/local/bin/yt-dlp
    sudo chmod a+rx /usr/local/bin/yt-dlp
    ```
    Update it with `sudo yt-dlp -U`.

YouTube also tends to ask servers to "sign in to confirm you're not a bot". To get around that, yt-dlp uses the cookies from Firefox. Install Firefox on the computer the bot runs on, as the same user, and sign in to YouTube with it.

!!! warning

    Everyone who can use the bot plays music as that account. That includes its private playlists, and YouTube can block accounts that do this a lot. Make a new account for the bot instead of using your own.

To use a different browser or profile, see `YTDLP_COOKIES_FROM_BROWSER` in the [config reference](config.md). Run the bot's `soundreload` command after changing anything here.

---

### 6. Configure the bot.

Configuration is done via environment variables which can be specified through a `.env` file. Copy `.env.example` to get a starter config file:

```sh
cp .env.example .env
```

!!! tip

    If you can't see either of these files, don't worry - Linux and macOS treat files whose names start with a . as hidden files.

To edit this file in the terminal, run this command:

```sh
nano .env
```

This will launch a text editor with the file ready to go. In Bro app, open Settings, then Bots, and create a bot. Then fill in at least these:

- `BRO_URL`: The address you open Bro app at, such as `https://bro.example.com`.
- `BRO_TOKEN`: The token Bro app gave you for the bot. Never share it.
- `OWNER`: Your own username with an @ in front, such as `@olive`.

When you're finished editing the file, press Ctrl + X, then Y and Enter.

The [config reference](config.md) gives an overview of each of the variables in the `.env` file.

---

### 7. Run the bot.

Once everything else is set up, you can start the bot like so:

```sh
pnpm start
```

If the bot starts successfully, you're done! Add it to a server from Bro app, where you have to be the owner or an admin. Then type `/help` in one of its channels.

Make the bot an admin only if you want it to. It works fine as a member.

If you want the bot to run 24/7, you can use the [PM2](https://pm2.keymetrics.io) process manager. Install it using the following command:

```sh
pnpm add -g pm2
```

Once you've done that, you can start the bot using the following command:

```sh
pm2 start ecosystem.config.cjs
```

!!! tip

    If you wish to update the bot to the latest version/commit at any time, run the following commands:
    ```sh
    git pull
    pnpm install
    pnpm build
    ```

---

## Troubleshooting

??? faq "Error: Cannot find module './build/Release/esmbmedia.node'"

    The native media functions haven't been built. Run `pnpm build` to build them.

??? faq "`pnpm install` or `pnpm build` fails with error 'ELIFECYCLE  Command failed.'"

    You might need to install node-gyp. You can do this by running the following:
    ```sh
    pnpm i -g node-gyp
    rm -rf node_modules
    pnpm install
    ```

??? faq "Error: connect ECONNREFUSED 127.0.0.1:5432"

    PostgreSQL isn't running, you should be able to start it on most Linux systems with `sudo systemctl start postgresql`. If you don't intend to use PostgreSQL, you should take another look at your `DB` variable in the .env file.

??? faq "Gifs from Tenor and KLIPY result in a "no decode delegate for this image format" or "improper image header" error"

    Tenor and KLIPY GIFs are typically delivered as videos, which libvips can't decode most of the time. This should be handled for Tenor GIFs; if this happens, it is most likely a bug and should be reported on the [issue tracker](https://github.com/dqfc/esmBot/issues). For KLIPY, you'll need to get a KLIPY API key from the [KLIPY partner panel](https://partner.klipy.com) and put it in the `KLIPY` variable in .env.

??? faq "Bro app didn't accept the bot's token"

    The token in `BRO_TOKEN` is wrong, or was replaced. Get a new one in Bro app under Settings, then Bots, put it in `.env`, and start the bot again.

??? faq "Music says "Sign in to confirm you're not a bot""

    YouTube blocked the request. Follow [step 5](#5-optional-set-up-music) to let yt-dlp use your Firefox cookies.
