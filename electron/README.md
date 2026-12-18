# Redline City — Windows Desktop Build

The browser build (`npm run build`) remains unchanged and works independently.

## Build Windows Installer Locally
1. Install desktop packaging tools (kept out of the web bundle):
   ```bash
   npm install -D electron electron-builder
   ```
2. Build the offline web bundle (`dist/` uses relative `./` paths):
   ```bash
   npm run build
   ```
3. Launch locally in Electron:
   ```bash
   npm run electron:start
   ```
4. Build the Windows NSIS installer into `release/`:
   ```bash
   npm run electron:build:win
   ```

## Features
- Offline loading from `dist/index.html` and `./assets/manifest.json`
- Fullscreen toggle with **F11** or **Alt+Enter**
- Atomic saves stored in the user's app-data folder (`<userData>/saves/*.json`)
- Automatic one-time import of existing browser `localStorage` saves (`rc4`, `rc3`, `rc_settings_v1`)
