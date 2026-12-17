<div align="center">

<img src="docs/icon.svg" width="88" alt="">

# Mobile Streamdeck

**Turn your iPhone into a stream deck for OBS Studio and Windows.**

No App Store, no cloud, no subscription. It runs on your own Wi-Fi.

[![License: MIT](https://img.shields.io/badge/license-MIT-c1f875?labelColor=101113)](LICENSE)
![Node.js 22+](https://img.shields.io/badge/node-22%2B-c1f875?labelColor=101113)
![Windows](https://img.shields.io/badge/host-Windows-c1f875?labelColor=101113)

**English** · [Türkçe](README.tr.md)

<img src="docs/screens-en.png" alt="Stream, Deck, Scene and Mixer tabs of Mobile Streamdeck on a phone">

</div>

## Features

| | |
|---|---|
| **Stream** | Start and stop streaming and recording, pause, split files, save clips, see FPS, CPU and dropped frames |
| **Scenes** | Switch, preview, studio mode, transitions, source visibility, lock, order, position, scale and filters |
| **Mixer** | Live meters, volume, mute, devices, monitoring, tracks, balance and offset for every OBS input |
| **Deck** | Custom keys with colors, icons or GIFs, multiple profiles, and macros of up to 12 steps |
| **PC audio** | Separate volume for every Windows app, saved audio profiles, and a soundboard for your MP3 and WAV files |
| **Music** | Control Spotify and other players. Search, playlists and queue with a linked Spotify account |
| **Discord** | Toggle microphone and deafen |
| **Kick** | Read and send chat, moderate, change title and category, see viewers |
| **Windows** | Open windows, app shortcuts, CPU, RAM and GPU usage |

The whole interface is available in **English and Turkish**.

## Quick start

You need Windows, [Node.js 22 or newer](https://nodejs.org), OBS Studio 28 or newer, and an iPhone on the same Wi-Fi.

```powershell
git clone https://github.com/SpanyDev/mobile-streamdeck.git
cd mobile-streamdeck
.\Start.cmd
```

1. In OBS open **Tools → WebSocket Server Settings**. Enable the server and authentication.
2. Mobile Streamdeck starts in the background with an icon in the system tray, and the pairing page opens in your browser. Scan its QR code with your iPhone.
3. Enter the six-digit code shown on that page.
4. In Safari choose **Share → Add to Home Screen** to use it like an app.

Next time, open **Mobile Streamdeck** from the Start menu, or turn on **Start with Windows** in the tray menu. Run `Start.cmd console` if you prefer the old console window.

Spotify library features and Kick chat need a one-time account link: right-click the tray icon and choose **Connect account**. See the **[user guide](docs/GUIDE.md)**.

## Security

- The server accepts requests only from your local subnet and a paired device. Pairing codes work once and expire after 10 minutes.
- Spotify and Kick credentials stay on the computer, protected with Windows DPAPI. The OBS password is never sent to the phone.
- The connection uses plain HTTP. Use it only on networks you trust, and **do not forward port 8787** on your router.

## Development

A Node.js server, plain HTML, CSS and JavaScript on the phone, and PowerShell helpers for Windows audio and media. There is no build step.

```powershell
npm ci
npm start
npm test
npx playwright install webkit
npm run test:ui
```

Tests use mock OBS and Kick servers and never start a real stream.

Interface texts live in [`public/lang.js`](public/lang.js). In the code, wrap new Turkish text in `tr('…')` and add its English translation there. `npm test` fails if one is missing.

Issues and pull requests are welcome in English or Turkish.

## License

[MIT](LICENSE). Icons by [Lucide](https://lucide.dev), audio through [NAudio](https://github.com/naudio/NAudio).

Mobile Streamdeck is an independent project. It is not affiliated with Elgato, OBS, Spotify, Discord or Kick. Stream Deck is a trademark of Corsair (Elgato).
