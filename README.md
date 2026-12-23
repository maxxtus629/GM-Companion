# GM Companion

A Mac app for organizing and running tabletop RPG sessions. This first version opens three empty windows: The Physical Realm, The Cognitive Realm and The Spiritual Realm.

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

The windows are listed in `src-tauri/tauri.conf.json`.

## Release

Run `npm version minor --no-git-tag-version` (or `patch`) and merge the change to `main`. GitHub then builds the app and publishes it.

Updates are signed with the `TAURI_SIGNING_PRIVATE_KEY` repository secret. Keep a backup: installed copies only accept updates signed with that key.
