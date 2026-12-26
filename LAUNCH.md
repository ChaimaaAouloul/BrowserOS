# Launch notes

Drafts for the person who launches BrowserOS. Nothing here has been posted. Post it yourself, from your own account, and answer the comments yourself: that matters more than the text.

## Before posting

- [ ] Open the [live demo](https://chaimaaaouloul.github.io/BrowserOS/app/) on your own computer and phone, and use it for ten minutes
- [ ] Try Screen Recorder and Voice Recorder with a real screen and microphone: automated tests cannot
- [ ] Decide on the name. An unrelated open-source AI browser is also called BrowserOS and has many stars, so people will mix them up in searches and comments. Renaming is easy now and hard later
- [ ] Set the social picture of the repository: Settings, General, Social preview, upload `site/social.png`
- [ ] Pick a weekday, early afternoon in Europe, and keep three hours free for replies

## GitHub release

> **BrowserOS 1.0**
>
> A desktop in a browser tab. 91 apps, 16 themes, offline, no account, no server.
>
> Everything you make stays in your browser's storage, and a content security policy blocks connections to any other address. Backup puts everything in one ZIP.
>
> Demo: https://chaimaaaouloul.github.io/BrowserOS/app/

## Hacker News

Title: `Show HN: A desktop environment in one browser tab, offline and without a server`

Link: the live demo.

First comment:

> I wanted to see how far a static page can go as a personal computer: files, windows, and apps that are really finished, with no backend at all.
>
> Files live in IndexedDB behind a small virtual file system, metadata in memory and contents loaded on demand. Every app is a separate chunk. The build adds a CSP that only allows the page's own address, so "your data does not leave" is something the browser enforces and you can check in the network tab.
>
> Some parts that were fun: the wallpapers and sounds are generated in code, the GIF writer and the synths have no dependencies, and Safari's private windows refuse Blobs in IndexedDB, which I only found by running the tests in WebKit.
>
> Known limits: data is as durable as your browser's storage, so there is a one-file backup. The interface is English only. Built with a lot of help from an AI coding assistant; the code and tests are in the repository to judge for yourself.

## Reddit

Read each community's rules on self-promotion first, and post in one place at a time.

**r/InternetIsBeautiful** (link post): `A whole desktop in a browser tab: paint, chess, a synth, a virtual aquarium and a cozy room with a fireplace`

**r/selfhosted**: `BrowserOS: a static, offline desktop you can host in any folder`

> It is one folder of static files: no database, no container needed, no configuration. All data stays in each visitor's browser, so there are no user accounts and also no sync between devices. MIT.

**r/reactjs**: `I built a desktop with 91 lazy-loaded apps in React 19. Here is how the app SDK works`

> Apps import from one module for files, saved state, windows and dialogs. App windows are CSS containers, so the same component works in a small window and on a phone. The tutorial builds an app in about fifty lines.

## X, Mastodon, Bluesky

1. > A desktop that lives in one browser tab. Files, windows, 91 apps, 16 themes. Works offline, no account, open source. (desktop.gif)
2. > You can share your whole desktop as a link. It carries the look and never your files. (themes.gif)
3. > My favourite corner: a room to furnish, with rain on the window and a fire you can hear. (screen recording of Cozy Room, with sound)

## Short videos (15 to 30 seconds, vertical)

1. **"This is a website."** Start on what looks like a retro computer, open Paint, draw, then pull back to show the browser's address bar.
2. **Turn off the Wi-Fi.** Disconnect on screen, reload, keep working.
3. **One heart, four ways.** Draw it in Pixel Art, animate it, export the GIF, set it as the wallpaper.
4. **Evening.** Cozy Room at night, rain, light the fire, open a book.

## Good answers to have ready

- _Is it an operating system?_ No. It is a desktop made of web pages, and it says so in About.
- _Where is my data?_ In this browser, on this device. Clearing the site's data deletes it. Make a backup.
- _Can it open my real files?_ You bring them in and download them again. It never reads your disk by itself.
- _Why so many apps?_ Each one is small, loads when opened, and has to be complete to be listed.
- _How do you make money?_ It does not.
