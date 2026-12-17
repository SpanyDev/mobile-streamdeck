# Mobile Streamdeck user guide

[Türkçe](REHBER.md) · [Project page](../README.md)

## First connection

1. Connect the computer and the iPhone to the same Wi-Fi network, one you trust.
2. On Windows, double-click **Start.cmd**. The first run downloads dependencies with npm. Mobile Streamdeck then runs in the background with an icon in the system tray, and adds a **Mobile Streamdeck** shortcut to the Start menu.
3. The pairing page opens in your browser. Scan its QR code with the iPhone camera, or type the address into Safari. Click the tray icon to open the page again.
4. In Safari choose **Share → Add to Home Screen**, and turn on **Open as Web App** if it is offered. Open the icon and enter the six-digit code shown on the computer.

The interface follows your phone's language. Change it under **Settings → Dil / Language**. The tray icon and the pairing page follow the Windows language. Set the `STREAMDECK_LANG` environment variable to `en` or `tr` to override it.

## OBS Studio

1. In OBS Studio open **Tools → WebSocket Server Settings**.
2. Tick **Enable WebSocket server** and **Enable Authentication**, then apply. You never type the password on the phone.
3. Open the **Stream** tab on the phone. Scenes, sources and audio inputs are loaded from OBS automatically, and OBS can stay in the background.

## Deck

- **Deck → Keys → Edit** adds, duplicates, renames and deletes profiles. Choose 2 to 5 columns and drag keys to reorder them. A custom key image can be a PNG, JPG, GIF or WebP up to 250 KB. Profiles and images are stored in the phone's browser for this computer's address.
- **Add key** sets a name, icon and color. Pick an action and tap **Add step** for each command, up to 12 per key. Wait steps work as a countdown. Macros that start or end the stream, or stop a recording, ask for confirmation first.
- **Stop** cancels the remaining steps. Switching tabs, sending the app to the background, or a failed step also stops the macro. Completed steps are not undone. If you rename a source in OBS, edit the keys that use it.
- **Deck → PC mixer** lists Windows audio sessions by output device. An app that plays to two devices gets two sliders. **Audio profiles** saves the current levels and mute states, and restores them for matching apps that are running.
- **Deck → Effects** plays the four built-in sounds and your own MP3 or WAV files (8 MB max). Upload from the phone or copy files into the `effects` folder. A new effect stops the previous one. To put effects on stream, pick an output device that OBS captures.
- CPU and RAM usage appear at the top. GPU load and temperature appear on supported NVIDIA systems.

## While streaming

- **Stream** shows stream and recording time, FPS, CPU usage, free disk space and dropped frames. Starting or ending the stream and stopping a recording need confirmation. Pause, continue and split appear while recording, if your OBS format and encoder support them.
- **Scene buttons** switch the live program instantly when studio mode is off. In studio mode they change the preview, and **Send to program** applies it.
- **Scene** picks which scene to edit without changing the stream. Show, hide, lock and reorder sources, adjust position and scale, manage filters, refresh browser sources and control media sources. Editing a source that is on program can be visible to viewers at once.
- **Snapshot → Start live preview** refreshes the picture about once a second.
- **Mixer** sets OBS volume, mute, device, monitoring, tracks 1 to 6, balance, offset and filters. Changes apply when you release the slider. **Monitor only** removes a source from the program output.
- **Save clip** needs the replay buffer enabled in the OBS output settings. Start the buffer first.
- **Settings → Break scene** adds a button that switches straight to that scene and mutes the inputs OBS treats as microphones. Discord and system audio are not changed. Unmute the microphones yourself when you return.

Set your platform and recording folder in OBS. Make a short local test recording before going live.

## Discord

Mobile Streamdeck sends F13 for the microphone and F14 for deafen. In Discord open **Settings → Keybinds**, add **Toggle Mute** and **Toggle Deafen**, and press the matching button on the phone while Discord is recording the keybind.

## Spotify and other players

Start a track on the computer and open the **Computer** tab. Choose the player at the top to play, pause, skip, seek, shuffle and repeat. This uses Windows media sessions and needs no account. If one app has several sessions, the controls are disabled to avoid controlling the wrong one.

Search, playlists, queue and saving songs need a Spotify connection.

1. Create a Web API app in the [Spotify developer dashboard](https://developer.spotify.com/dashboard). Set the Redirect URI to exactly `http://127.0.0.1:8790/callback`.
2. Right-click the tray icon and choose **Connect account → Spotify**. The connection page opens at <http://127.0.0.1:8790>. Enter the Client ID and authorize. No Client Secret is needed. Tokens are protected with Windows DPAPI in `%LOCALAPPDATA%\MobileStreamdeck\spotify.dat`.
3. Select the computer as the playback device in Spotify. Spotify Premium may be required.

## Kick

To read chat, open **Kick → Enter channel name**. Sending messages, changing the title or category, and moderation need authorization.

1. Create an app in the [Kick developer settings](https://kick.com/settings/developer). Set the redirect URL to exactly `http://localhost:8789/callback`. You do not need a webhook or an open router port.
2. Right-click the tray icon and choose **Connect account → Kick**. The connection page opens at <http://localhost:8789> and stays available for 10 minutes.
3. Enter the Client ID and Client Secret, then approve access. The scopes are `channel:read`, `channel:write`, `chat:write`, `moderation:ban` and `moderation:chat_message:manage`. Credentials are protected with Windows DPAPI in `%LOCALAPPDATA%\MobileStreamdeck\kick.dat` and are never sent to the phone.
4. Choose **Restart** in the tray menu.

Moderation supports timeouts of 1, 5, 10 and 60 minutes, permanent bans and unbans. Deleting one message needs its Kick message ID (UUID).

## Connection and privacy

- The server listens on TCP 8787 on your computer's private IPv4 address and accepts requests from the same subnet only. The connection is plain HTTP and is **not encrypted**. Use it only on networks you trust, and never forward the port on your router.
- The pairing code works once and changes every 10 minutes. Keep the pairing page off your stream. It opens only on the computer that runs Mobile Streamdeck. Pairing a new device disconnects the previous one.
- A session lasts 24 hours or until the server stops. **Remember this device for 30 days** stores a hash of the session key on the computer, so the phone reconnects after a restart.
- **Settings → Unpair** on the phone, or **Unpair** on the pairing page, ends the session. To stop the server, right-click the tray icon and choose **Quit**.
- The OBS password is read from the local OBS settings of the signed-in Windows user and is used only for the local OBS connection.
- On first start, NAudio 1.10.0 is downloaded from NuGet and its SHA-256 hash is checked.

## Troubleshooting

- **The page does not open:** check the address on the pairing page, guest network isolation, and that Windows Firewall allows Node.js on private networks. Update the Home Screen shortcut if the computer's IP address changed.
- **OBS does not connect:** run OBS and Mobile Streamdeck under the same Windows account, and check the WebSocket server and its password. Restart OBS if needed.
- **Audio controls are missing:** the NAudio download may have failed. Run **Start.cmd** again with internet access.
