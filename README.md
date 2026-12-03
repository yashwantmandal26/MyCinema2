<div align="center">
  <img src="build/icon.png" width="96" height="96" alt="MyCinema logo">
  <h1>MyCinema</h1>
  <p><strong>A Windows media library and player for your own movies, shows, and videos.</strong></p>
  <p><a href="#quick-start">Quick start</a> · <a href="#features">Features</a> · <a href="#build-for-windows">Build for Windows</a></p>
</div>

MyCinema scans the folders you choose, groups episodes into seasons, and keeps your library and playback progress in a local SQLite database. Add optional online services for posters, movie details, subtitles, and YouTube subscriptions.

## Features

| Feature | What you can do |
| --- | --- |
| **Local library** | Scan folders recursively, browse movies and series, and resume playback from Continue Watching. |
| **Playback** | Use fullscreen, picture-in-picture, subtitle and audio track controls, and seek previews. The native mpv engine supports formats such as HEVC and provides optional video enhancements. |
| **Discovery and organization** | Browse TMDB artwork and title details, keep a watchlist, and group titles into collections. |
| **Watch Together** | Share a room and synchronize playback with another MyCinema instance. |
| **Focus Tube** | Follow selected YouTube channels, organize them into categories, and optionally import subscriptions from your Google account. |

## Quick start

Use Windows x64 with Git, Node.js, and npm. Run these commands in PowerShell.

```powershell
git clone https://github.com/yashwantmandal26/MyCinema2.git
cd MyCinema2
npm ci
npm run dev
```

Open **Settings → Watched Folders → Add Folder** and select a folder with your own media. A filename such as `Example Show S01E01.mkv` helps MyCinema identify the season and episode.

### Optional services

Copy `.env.example` to `.env`, fill in the settings you need, and restart the app. Keep your local `.env` out of Git.

```powershell
Copy-Item .env.example .env
```

| Variable | Enables |
| --- | --- |
| `MAIN_VITE_TMDB_API_KEY` | TMDB metadata and artwork using a TMDB v3 API key |
| `MAIN_VITE_OPENSUBTITLES_API_KEY` | OpenSubtitles search |
| `MAIN_VITE_FOCUS_TUBE_GOOGLE_CLIENT_ID` | YouTube subscription import using a Google Desktop OAuth client ID |

See [Focus Tube OAuth setup](docs/FOCUS_TUBE_GOOGLE_OAUTH.md) for the Google configuration.

## Build for Windows

For native playback and Windows packaging, place a Windows x64 `mpv.exe` at `resources/mpv/mpv.exe`. Use a build with VapourSynth support if you want motion interpolation. Windows builds are listed on the [mpv installation page](https://mpv.io/installation/).

```powershell
npm run typecheck
npm test
npm run build
```

| Command | Output |
| --- | --- |
| `npm run pack` | Unpacked Windows app in `dist/win-unpacked/` |
| `npm run dist:local` | Unsigned Windows installer in `dist/` |
| `npm run setup:memc` | Downloads and verifies the motion interpolation runtime for local use. Packaging runs this step automatically. |

The packaging configuration references the upstream GitHub release feed. See [Windows code signing](docs/WINDOWS_CODE_SIGNING.md) for the signed release workflow.

## Project layout

| Path | Role |
| --- | --- |
| [`src/main`](src/main) | Electron main process, SQLite library, folder scanning, and playback services |
| [`src/preload`](src/preload) | Bridge between the renderer and main process |
| [`src/renderer`](src/renderer) | React and Tailwind CSS interface |
| [`src/shared`](src/shared) | Shared types, parsing, and playback assets |
| [`docs`](docs) | Development and release documentation |

MyCinema2 builds on [Rajveer's MyCinema project](https://github.com/raj-Dcoder/MyCinema). See the [release notes](RELEASE_NOTES.md) for the upstream changelog.
