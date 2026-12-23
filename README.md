# GM Companion

A Mac app for organizing and running tabletop RPG sessions. It opens three windows:

- **The Spiritual Realm** is for the game master only. Each dragon opens a set of notes: Plot, Sessions, Locations, NPCs, Players and Items.
- **The Physical Realm** and **The Cognitive Realm** are empty for now.

Notes save as you type, on your Mac only, in `~/Library/Application Support/io.github.maxxtus629.gm-companion`.

The dragon picture is by Esther Hi’ilani Candari. It isn't included in this repository or in the app, so the Spiritual window asks you to choose your own copy the first time.

## Install

1. Download [GM-Companion.dmg](https://github.com/maxxtus629/gm-companion/releases/latest/download/GM-Companion.dmg).
2. Open it and drag **GM Companion** into **Applications**.
3. Open the app. The first time, macOS blocks it because it isn't registered with Apple. Open **System Settings > Privacy & Security**, scroll down, and click **Open Anyway**.

It needs macOS 13 or later, on an Apple or Intel Mac.

## Update

The app looks for a new version each time it opens and offers to install it. You can also choose **GM Companion > Check for Updates…**.

## Develop

With [Node.js](https://nodejs.org) 22 and [Rust](https://rustup.rs) installed:

```sh
npm install
npm run tauri dev
```

The windows are listed in `src-tauri/tauri.conf.json`. The dragons, their tabs and their clickable areas are in `ui/spiritual/dragons.js`. Run the tests with `npm test`.

## Release

Run `npm version minor --no-git-tag-version` (or `patch`) and merge the change to `main`. GitHub then builds the app and publishes it.

Updates are signed with the `TAURI_SIGNING_PRIVATE_KEY` repository secret. Keep a backup: installed copies only accept updates signed with that key.
