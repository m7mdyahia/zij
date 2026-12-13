# Accurate Times Modernization — High-Level Plan

## 1. Vision & Strategy

Reverse-engineer the legacy Windows application **Accurate Times 5.7** (`C:\Accurate Times`) thoroughly before writing production code, then rebuild it in three clear stages:

1. **Stage 1 — Deep Investigation, Reverse Engineering & Feature Documentation (REA-Driven):** Inspect the binaries, data files, UI surface, and every astronomical formula, producing complete written specifications and a golden reference test suite.
2. **Stage 2 — Rust Core Calculations Library & Verification:** Build a portable, zero-UI Rust core library (`astro-core`) and verify every module against Accurate Times 5.7 golden outputs.
3. **Stage 3 — Modern Cross-Platform Desktop UI (Mobile-Ready):** Build a modern desktop application (Windows, macOS, Linux) with English (LTR) & Arabic (RTL) support on top of the verified Rust core, keeping the architecture ready for iOS/Android later.

---

## 2. Target Application Inventory (`C:\Accurate Times`)

- **Executables:**
  - `accu.exe` (~1.2 MB) — Main Windows application.
  - `alert63.exe` (~233 KB) — Background prayer alert / Adhan utility.
- **Astronomical & Location Data:**
  - `elp.ode` (~108 KB) — ELP 2000-85 lunar ephemeris terms.
  - `term.ode` (~14 KB), `termfull.ode` (~112 KB), `mterm.ode` (~5 KB) — Solar/lunar/planetary series terms.
  - `loc.txt` (~141 KB) — Cities & coordinates database.
  - `*.ode` (`pref.ode`, `loc.ode`, `date.ode`, `coor.ode`, `phase.ode`, `visib.ode`, `tele.ode`, `alert.ode`) — Persisted state/config files.
  - `*.out` (`results.out`, `mresults.out`, `ephemeris.out`, `visib.out`) — Output report files.
- **Docs & Media:**
  - `help.txt` (Accurate Times 5.7, July 2022), `egypt.wav`, `fajer.wav`, `haram.wav`, `map.gif`, `images/`.

---

## 3. Stage 1 — Investigation, Reverse Engineering & Documentation (REA)

Because Accurate Times is a large, high-precision astronomical application, discovery is split into five focused phases. Every phase produces durable documentation under `docs/spec/` before any library implementation begins.

### Phase 1.1: Binary Triage & Toolchain Identification
- Use **REA** to inspect `accu.exe` and `alert63.exe`:
  - PE structure, architecture (x86/x64), compiler/runtime (e.g., VB6, Delphi, C/C++), embedded resources, imports, strings, and entry points.
- Determine if an external native decompiler provider (e.g., **Ghidra**) is required for deeper disassembly/decompilation of calculation routines, and set it up if needed.
- **Deliverable:** `docs/spec/binary-overview.md`

### Phase 1.2: File Formats & Static Data Reverse Engineering
- Decode and document the exact binary/text structure, column meanings, units, and precision of:
  - Ephemeris tables: `elp.ode`, `term.ode`, `termfull.ode`, `mterm.ode`.
  - Locations database: `loc.txt` (encoding, coordinates, timezone/DST rules, city fields).
  - State & output files: `*.ode` and `*.out`.
- Cross-check how `accu.exe` loads and parses each file.
- **Deliverable:** `docs/spec/data-formats.md`

### Phase 1.3: Complete Feature & UI Surface Inventory
- Map every form, menu, tab, preference, input validation rule, error/edge-case message, and export format in `accu.exe` and `alert63.exe` (both English and Arabic modes).
- Separate **core calculation features** from **UI/OS features** (tray icon, Adhan alerts, map image export, printing/text export).
- **Deliverable:** `docs/spec/features.md`

### Phase 1.4: Calculation Engine & Algorithm Extraction (Module by Module)
Systematically reverse-engineer each calculation domain using REA and document exact formulas, constants, polynomial coefficients, iteration tolerances, and rounding/edge-case behavior:

1. **Time & Calendar (`docs/spec/time-and-calendar.md`)**
   - Julian Day / Julian Ephemeris Day, Delta T polynomials & date ranges, Sidereal Time, DST handling (Northern & Southern Hemispheres), Hijri–Gregorian/Julian conversion.
2. **Solar & Lunar Ephemeris + Refraction (`docs/spec/ephemeris-and-refraction.md`)**
   - Solar coordinates (`term.ode` / `termfull.ode`), Lunar coordinates (ELP 2000-85 via `elp.ode` / `mterm.ode`), nutation, obliquity, topocentric parallax, and Hohenkerk & Sinclair atmospheric refraction (temperature, pressure, altitude).
3. **Sun & Moon Events (`docs/spec/sun-moon-events.md`)**
   - Twilight start/end, sunrise/sunset/transit, moonrise/moonset/transit, geocentric & topocentric moon phases, and Moon Houses (*Manazil Al-Qamar*) non-uniform ecliptic boundaries.
4. **Islamic Prayer Times (`docs/spec/prayer-times.md`)**
   - Fajr, Shuroq, Dhuhr, Asr (Standard & Hanafi), Maghrib, Isha; custom Fajr/Isha angles; elevation dip; city diameter (east/west split); manual minute offsets; `hh:mm` vs. `hh:mm:ss` rounding; and **High-Latitude Alternative Times** (2009 Muslim World League method).
5. **Qiblah & Qiblah World Map (`docs/spec/qiblah.md`)**
   - Ka'bah coordinates & bearing formula, Qiblah time (Sun azimuth and Sun shadow alignment), and Qiblah world map band classification.
6. **Crescent Visibility & World Maps (`docs/spec/crescent-visibility.md`)**
   - Waxing (new) & waning (old) crescent criteria (**Odeh**, **Yallop**, **SAAO**), topocentric conjunction checks, impossible / not-possible / unknown zone rules, and world map grid sampling/projection.
7. **Telescope Crescent Pointing (`docs/spec/telescope.md`)**
   - Crescent limb offset calculation from Moon center, Refracted vs. Airless correction, and J2000 vs. JNow coordinate frame transformation.

### Phase 1.5: Golden Reference Dataset Capture
- Generate and archive verified input/output test cases from Accurate Times 5.7 in `tests/golden/`:
  - Diverse locations (equator, Amman/Mecca, high latitudes > 55°N, Southern Hemisphere with DST).
  - Sea level vs. elevated sites (e.g., 1000 m), custom temperature/pressure, non-zero city diameter.
  - Full year prayer tables, ephemeris tables, moon phases, waxing/waning crescent visibility points, Qiblah times, and telescope coordinates.
- **Deliverable:** `tests/golden/` + `docs/spec/verification-matrix.md`

---

## 4. Stage 2 — Rust Core Calculations Library & Verification

Once Stage 1 specs and golden references are in place, build the portable Rust engine without any UI coupling.

### Target Cargo Workspace (Core)
```text
astronomy/
├── docs/spec/             # Stage 1 reverse-engineering specifications
├── tests/golden/          # Stage 1 Accurate Times 5.7 reference outputs
└── crates/
    ├── astro-data/        # Ephemeris term loaders/tables & city database
    ├── astro-core/        # Pure Rust calculation engine (no UI / no OS dependencies)
    └── astro-cli/         # CLI tool for running calculations & diffing against golden files
```

### Phase 2.1: Workspace & Data Layer (`astro-data`)
- Set up the Cargo workspace and clean, typed representations for ephemeris terms and locations.
- Unit-test data parsing and integrity against the Stage 1 file format specs.

### Phase 2.2: Incremental Module Implementation (`astro-core`)
Implement modules in dependency order, matching `docs/spec/`:
1. `time` (JD, Delta T, Sidereal Time, Hijri–Gregorian)
2. `ephemeris` (Solar, Lunar ELP 2000-85, Nutation, Hohenkerk & Sinclair Refraction)
3. `events` (Sun/Moon rise/transit/set, Twilight, Phases, Manazil Al-Qamar)
4. `prayer` (Prayer times, elevation, city diameter, MWL 2009 high-latitude fallback)
5. `qiblah` (Bearing, Qiblah sun/shadow time, world map grid)
6. `crescent` (Odeh, Yallop, SAAO + parallelized world map grid generation)
7. `telescope` (Crescent limb coordinates, Refracted/Airless, J2000/JNow)

### Phase 2.3: Automated Parity Verification & Benchmarking
- Run `astro-cli` and integration tests against every case in `tests/golden/`.
- **Acceptance Criteria:**
  - Prayer times, rise/set/transit, and phase times within **≤ 1 second** of Accurate Times 5.7 (**≤ 0.03 seconds** for Dhuhr).
  - Exact categorical match on crescent visibility zones (Odeh/Yallop/SAAO) and Moon Houses.
  - Sub-second world map grid computation via Rust parallelism (`rayon`).

---

## 5. Stage 3 — Modern Cross-Platform Desktop UI (and Future Mobile)

Only after `astro-core` is verified and stable, build the user-facing application.

### Phase 3.1: UI Architecture & Design
- Choose the desktop UI stack (e.g., **Tauri v2 + React/TypeScript** for strong Arabic RTL typography, interactive world maps, and future Tauri Mobile path — or a pure-Rust UI like **Slint** / **Iced**).
- Design bilingual **English (LTR) & Arabic (RTL)** layouts and theming.

### Phase 3.2: Desktop Application (`apps/desktop`)
- Wire the UI directly to `astro-core` and `astro-data`.
- Build feature modules:
  - Prayer Times dashboard (today countdown, monthly/yearly tables, export).
  - Location & Preferences manager (searchable city DB, custom coords, elevation, temp/pressure, city diameter).
  - Sun & Moon Ephemeris, Phases, and Manazil Al-Qamar views.
  - Interactive **Crescent Visibility** & **Qiblah** world maps (pan/zoom, legend, PNG/SVG export).
  - Hijri–Gregorian converter & Telescope crescent pointing panel.
  - System tray, pre-prayer reminders, and Adhan audio playback.

### Phase 3.3: Packaging & Mobile Readiness
- Cross-platform desktop installers (Windows, macOS, Linux).
- Expose `astro-core` via `crates/astro-ffi` (UniFFI for native Swift/Kotlin, or Tauri Mobile) when ready to build iOS/Android apps.
