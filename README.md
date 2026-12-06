# OpenCal

OpenCal is a local-first, Bring Your Own Key (BYOK) calorie and macro tracker built with React, TypeScript, Tauri v2, and Capacitor 8. It runs in the browser, as a native desktop app, and on Android without accounts, subscriptions, or intermediate backend servers.

## Download / Install

Prebuilt installers are available on the [Releases](https://github.com/yvetzal16-oss/OpenCal/releases/latest) page:

- **Debian 13 (Trixie) `amd64` (`.deb`):** Download the `.deb` package and install it with `sudo apt install ./OpenCal_*.deb`.
- **Android (`.apk`):** Download `OpenCal-android.apk` and open it on your device to install.

> **Note:** iOS is not supported.

## Features

- **Local-first storage:** Persists data in SQLite on Desktop (Tauri v2) and Android (Capacitor 8), with a browser `localStorage` fallback for web use. API keys are stored separately from app data and excluded from JSON backup exports.
- **BYOK AI analysis:** Connect directly from the client to Google Gemini, OpenRouter, Groq, OpenAI, Anthropic Claude, or a local OpenAI-compatible server (such as Ollama or LM Studio). Responses are validated with Zod, and a local demo mode is available without configuring any key.
- **Multiple meal capture modes:**
  - Food photos via drag-and-drop, clipboard paste (`Ctrl+V`), file picker, or native mobile camera (images are resized and re-encoded via canvas to strip EXIF/GPS metadata).
  - Nutrition label scanning.
  - Barcode lookup via the Open Food Facts API (using `html5-qrcode` on desktop/web and ML Kit on Android).
  - Text meal descriptions, manual entry, and reusable saved foods.
- **Per-ingredient editing:** Adjust ingredient grams or serving multipliers locally with deterministic recalculation from per-100g baselines, ask the model to fix an existing analysis, or revert changes.
- **Metabolism and progress tracking:** Mifflin-St Jeor BMR/TDEE calculation, macro targets across multiple diet styles (balanced, high-protein, keto, pescatarian, vegetarian, vegan, or custom), calorie rollover, optional exercise calorie credit, water and weight logging, BMI indicator, charts, and an annual streak heatmap.
- **Nutrition coach:** Pre-aggregates 7-, 30-, or 365-day summaries locally before sending compact stats to your configured AI provider.
- **Bilingual UI and preferences:** Full English and Spanish interface, light/dark/system themes, metric and imperial units, and local daily reminders on Android.

## Prerequisites

- **Web:** Node.js 20+ and npm.
- **Desktop (Tauri v2):** Rust toolchain (`rustc`, `cargo`) and the [Tauri v2 system dependencies](https://v2.tauri.app/start/prerequisites/) for your OS.
- **Android (Capacitor 8):** JDK 21 and Android SDK (minSdk 24, compileSdk/targetSdk 36).

## Getting Started

Clone the repository first:

```bash
git clone https://github.com/yvetzal16-oss/OpenCal.git
cd OpenCal
```

### Web

```bash
npm install
npm run dev
```

Open `http://localhost:1420` in your browser. Complete the onboarding steps and optionally add an API key under **Settings -> AI Engine** (or try the built-in Demo mode without a key).

Useful scripts:

```bash
npm run typecheck   # TypeScript check (tsc --noEmit)
npm run build       # Production frontend build (dist/)
npm run preview     # Preview production build locally
```

### Desktop (Tauri v2)

```bash
npm install
npm run desktop:dev
```

To build desktop installers (configured for `.deb` and `.AppImage` on Linux in `src-tauri/tauri.conf.json`):

```bash
npm run desktop:build
```

### Android (Capacitor 8)

Build the web bundle and sync assets/plugins into the Android project:

```bash
npm run android:sync
```

Then open the `android/` directory in Android Studio, or build from the command line once your Android SDK path is configured (`ANDROID_HOME` or `android/local.properties`):

```bash
cd android
./gradlew assembleDebug
```

## Project Structure

```text
OpenCal/
├── src/
│   ├── components/         # UI modals, onboarding, tutorial, layout, shared inputs
│   ├── core/
│   │   ├── ai/             # Provider adapters (Gemini, OpenAI-compatible, Anthropic), prompts, Zod schemas, coach
│   │   ├── i18n/           # Bilingual (en/es) helpers
│   │   ├── metabolism/     # BMR/TDEE, macros, BMI, rollover, streaks, MET formulas
│   │   ├── nutrition/      # Open Food Facts barcode client
│   │   └── platform/       # PlatformBridge abstraction (Tauri SQLite, Capacitor SQLite, Web LocalStorage)
│   ├── pages/              # Dashboard, Progress, Saved Foods, Settings
│   ├── store/              # Zustand application state
│   └── types/              # Shared domain types
├── src-tauri/              # Tauri v2 Rust backend, SQLite migrations, desktop config
├── android/                # Capacitor 8 Android project
└── public/                 # Static assets (app icon)
```

## Contributing

OpenCal is created and maintained by a Spanish-speaking developer. Issues, bug reports, feedback, and pull requests are welcome in either English or Spanish.

## License

This project is licensed under the **GNU General Public License v3.0 (GPLv3)**. See [LICENSE](./LICENSE) for the full text.
