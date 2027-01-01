# mindNest Desktop (Tauri)

Windows desktop shell for the existing mindNest workspace. It embeds `app/mindnest` directly, so the packaged client does not need a local web server or a JavaScript framework runtime.

## Requirements

- Windows 10/11, x64
- Node.js 22+
- Rust stable with the MSVC target
- Microsoft C++ Build Tools and WebView2 Runtime

## Develop and build

```powershell
Set-Location desktop
npm ci
npm run dev
```

Create Windows installers:

```powershell
npm run build
```

The output is under `desktop/src-tauri/target/release/bundle/` (NSIS installer and MSI). To use cross-device sync, run the local backend or set the API address from the app's Sync dialog to a reachable HTTPS staging/production endpoint. On first launch, the desktop shell defaults to `http://127.0.0.1:38701/api/v1`.

## Security and scope

- The Tauri shell enables no filesystem, shell, updater, or arbitrary IPC plugin permissions. It has one resizable main window and a restrictive Content Security Policy.
- Notes and preferences continue to use the current browser-compatible local persistence. API credentials stay in the existing sync client memory/cookie flow; the desktop shell does not add token storage.
- Existing dashboard modules and canvas/editor code remain shared with web. This is the first desktop packaging baseline; signed installers, auto-update, native notification integration, keychain storage, crash telemetry, and release signing are later tasks.
