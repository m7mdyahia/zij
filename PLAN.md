# Project Zij (زيج) — Master Architectural & Product Plan

## 1. Vision, Identity & Core Philosophy

* **Project & Application Name:** **Zij (`زيج`)** — named after the classical Islamic astronomical handbooks and mathematical tables (*Zij*, such as Ibn al-Shatir's *Al-Zij al-Jadid*) that unified mathematical precision with observational rigor.
* **Core Engine Name:** **`zij-core`** (pure Rust, zero-UI, zero C FFI, WASM- and mobile-ready).
* **Mission:** Rebuild and modernize the full domain scope of **Accurate Times 5.7** (`C:\Accurate Times`) on top of modern fundamental astronomy standards (NASA JPL DE440s, IAU 2006/2000A, IERS Bulletin A, Hohenkerk & Sinclair numerical refraction), extend it with **Solar & Lunar Eclipses**, and pair it with a modern offline-first UI and an **Explainable Astronomy** knowledge layer.
* **Core Ethos (Explainable Astronomy):** Demystify Islamic astronomical timings by turning every computed timestamp, angle, and crescent visibility verdict into a transparent, auditable calculation trace backed by live equations, primary scientific papers, and classical Islamic astronomical heritage.

---

## 2. Stage 0 — Legacy Reverse Engineering & Domain Specification *(Completed)*

The legacy Windows VB6 native-code application **Accurate Times 5.7** (`accu.exe` and `alert63.exe`) has been fully decompiled and documented under `docs/spec/` strictly as a **domain logic reference and Tier 1 regression benchmark** (not as legacy code to port verbatim):

* [x] **Phase 0.1 — Binary Triage (`docs/spec/binary-overview.md`):** Mapped all 61 VB6 objects in `accu.exe` (14 Forms, 46 Modules, 1 Class) and confirmed `alert63.exe` is a 28-object calculation subset.
* [x] **Phase 0.2 — Static Data Formats (`docs/spec/data-formats.md`):** Decoded `termfull.ode` (VSOP87D), `term.ode`, `elp.ode` (ELP 2000-85), `mterm.ode` (IAU 1980 Nutation + Meeus Ch. 47), `loc.txt` (2,189 cities), `*.ode` state files, and `*.out` reports.
* [x] **Phase 0.3 — Feature & UI Inventory (`docs/spec/features.md`):** Mapped all calculation forms, preferences, map rendering, and telescope controls.
* [x] **Phase 0.4 — Algorithm Extraction:** Extracted exact formulas and constants for Time/$\Delta T$/Hijri (`time-and-calendar.md`), Ephemeris/Parallax/Hohenkerk & Sinclair Refraction (`ephemeris-and-refraction.md`), Prayer Times & MWL 2009 High-Latitude fallback (`prayer-times.md`), Qiblah (`qiblah.md`), Moon Phases & 28 non-uniform *Manazil Al-Qamar* (`sun-moon-events.md`), Crescent Visibility (`crescent-visibility.md`), and Telescope Crescent Pointing (`telescope.md`).
* [ ] **Phase 0.5 — Expanded Golden Reference Capture (`tests/golden/accurate_times/`):** Archive additional edge-case runs from `accu.exe` (high latitudes > 55°N, elevated sites, Southern Hemisphere DST, waning crescents, telescope J2000/Refracted, and *Manazil* boundaries).

---

## 3. Phase 1 — Pure-Rust Core Engine (`zij-core`) *(In Progress)*

### 3.1 Cargo Workspace Layout
```text
astronomy/
├── Cargo.toml                     # Workspace root (resolver = "2", MSVC toolchain on Windows)
├── docs/spec/                     # Read-only Accurate Times 5.7 domain specifications
├── tests/
│   └── golden/
│       ├── accurate_times/        # Tier 1: Captured Accurate Times 5.7 .out & JSON vectors
│       └── reference/             # Tier 2: JPL Horizons, IAU SOFA/ERFA & NASA Eclipse Canon vectors
└── crates/
    ├── zij-core/                  # Pure Rust, zero-UI engine (WASM-clean via --no-default-features)
    │   └── src/
    │       ├── lib.rs
    │       ├── error.rs           # Typed errors (polar/no-event states modeled as data, not errors)
    │       ├── units.rs           # Strong newtypes (Radians, Degrees, Au, Km, JulianDay, ObserverLocation, Atmosphere)
    │       ├── trace.rs           # ExplainableResult<T>, ModelProvenance, TraceStep (serde-serializable)
    │       ├── time/              # scale.rs, delta_t.rs (IERS Bulletin A + fallback), julian.rs, hijri.rs
    │       ├── ephemeris/         # EphemerisProvider trait, spk.rs (DAF/SPK Type 2), analytic.rs (zero-file fallback)
    │       ├── frames/            # GCRS -> CIRS -> TIRS -> ITRS, IAU 2006 precession, IAU 2000A/B nutation, aberration
    │       ├── topocentric/       # WGS84 ellipsoid, diurnal parallax, Alt/Az, telescope.rs (bright-limb PA, J2000/JNow)
    │       ├── refraction/        # RefractionModel trait, hohenkerk.rs (iauRefro 2-layer), bennett.rs, geometric, horizon_dip
    │       ├── events/            # Brent/quadratic solver, rise/transit/set, lunar phases, 28 non-uniform Manazil Al-Qamar
    │       ├── salat/             # Prayer times, presets, high-latitude methods, city_shift (CenterSymmetric & WestEdgeLegacy)
    │       ├── qiblah/            # WGS84/great-circle bearing, Sun & shadow Qiblah times, world-map grid
    │       ├── hilal/             # Sunset/moonset, lag, Best Time, ARCV/DAZ/ARCL/W, Odeh/Yallop/SAAO/MABIMS/Umm al-Qura, rayon map
    │       └── eclipse/           # Dynamic Besselian elements, global & local solar (C1–C4) and lunar (P1–P4) eclipses
    ├── zij-cli/                   # CLI runner, JSON trace exporter, benchmarks, and diff-legacy tool
    └── zij-legacy-compat/         # Dev/test-only crate: LegacyOdeEphemeris (.ode) + Espenak-Meeus Delta T
```

### 3.2 Fundamental Astronomy Stack (Zero C FFI)
* **Primary Ephemeris (`ephemeris::spk`):** Compact pure-Rust **NAIF DAF/SPK Type 2** Chebyshev reader accepting `&[u8]` / `Read + Seek`. Loads official NASA JPL `DE440s`/`DE421` `.bsp` kernels directly (and supports ~2–3 MB Sun/Moon/Earth-sliced kernels for mobile/WASM).
* **Zero-File & Historical Backend (`ephemeris::analytic`):** Built-in pure-Rust analytic ephemeris (VSOP2013 / ELP-MPP02) behind the same `EphemerisProvider` trait for zero-file tests, lightweight WASM, and deep historical epochs (622–1550 CE).
* **WASM-Clean Feature Gating:** `parallel` (`rayon`) and `std-fs` are strictly gated behind Cargo features so `cargo check -p zij-core --no-default-features` always compiles cleanly for `wasm32-unknown-unknown`.

### 3.3 Implementation Milestones
* [x] **Milestone 1 — Workspace, Time Scales & Ephemeris Core:**
  * `units.rs` (including `CityShiftMode::CenterSymmetric` & `WestEdgeLegacy`), `error.rs`, `trace.rs`.
  * `time/` (`julian.rs`, `scale.rs` with full leap-second table, `delta_t.rs` with IERS Bulletin A parser + 1973–2027 offline anchor table + Espenak-Meeus fallback).
  * `ephemeris/` (`EphemerisProvider`, pure-Rust `SpkEphemeris` with EMB/SSB/Earth/Moon/Sun chaining, `analytic.rs` fallback).
  * `zij-legacy-compat` + Tier 1 initial golden tests passing (`9/9`, WASM-clean check passing).
* [ ] **Milestone 2 — Astrometry Frames, Topocentric Geometry & Refraction *(Next)*:**
  * `frames/` (IAU 2006/2000A precession-nutation, ERA/GAST, annual aberration, light-time & gravitational light deflection, J2000 $\leftrightarrow$ JNow).
  * `topocentric/` (WGS84 parallax, horizontal `Alt/Az`, semi-diameter, `telescope.rs` crescent-limb offset).
  * `refraction/` (full Hohenkerk & Sinclair / `iauRefro` numerical integration + Bennett/Sæmundsson + Geometric + horizon dip).
  * Validate `SpkEphemeris` against a real JPL `de421.bsp`/`de440s.bsp` kernel and tighten Tier 1 `ephemeris.out`/`visib.out` deltas to sub-arcsecond precision.
* [ ] **Milestone 3 — Domain Solvers (`events/`, `salat/`, `qiblah/`, `hilal/`, `eclipse/`):**
  * Rise/transit/set root finder, lunar phases, 28 non-uniform *Manazil Al-Qamar*.
  * Prayer times (all regional conventions, high-latitude methods, city diameter shifts, manual offsets, rounding).
  * Qiblah bearing, Sun/shadow alignment times, and world grid.
  * Crescent visibility (waxing/waning, Odeh/Yallop/SAAO/MABIMS/Umm al-Qura) + parallelized world map grid (`rayon`).
  * **New:** Solar & Lunar Eclipses (Besselian elements, local $C_1$–$C_4$ / $P_1$–$P_4$ contacts, magnitude, obscuration).
* [ ] **Milestone 4 — Two-Tier Verification & Benchmarking:**
  * **Tier 1 (Domain-Logic Parity via `zij-legacy-compat`):** Prayer & rise/set $\le 1.0\text{ s}$ (Dhuhr $\le 0.03\text{ s}$), $\Delta T \le 0.01\text{ s}$, Odeh $V$ / Yallop $q \le 0.02$, 100% exact category & *Manazil* match against `Accurate Times 5.7`.
  * **Tier 2 (Modern Ground Truth):** Validate default `zij-core` stack against IAU SOFA/ERFA vectors, NASA JPL Horizons, and NASA Five Millennium Eclipse Canon, plus `zij-cli diff-legacy` for transparent delta attribution.

---

## 4. Phase 2 — Modern Cross-Platform UI & Location Intelligence

Built with **Tauri v2 + TypeScript** (Windows, macOS, Linux, with clean path to iOS/Android & Web/WASM), designed **Offline-First** with full **English (LTR) & Arabic (RTL)** support.

### 4.1 Zero-Config Location, Timezone & Live Weather
* **Native OS Geolocation:** Direct location acquisition via Windows WinRT `Geolocator`, Android/iOS GPS (`tauri-plugin-geolocation`), and Browser Geolocation API.
* **Interactive Map Picker:** Pin-drop coordinate selection on OpenStreetMap/MapLibre down to arcsecond precision.
* **Embedded Offline Gazetteer:** Compact local SQLite/FTS5 database (derived from **GeoNames**) replacing `loc.txt` for instant offline global city search and elevation lookup.
* **Automatic Offline Timezones & DST:** Pure-Rust **`tzf-rs`** + IANA timezone rules resolving `(lat, lon)` to exact local timezones and historical/future DST automatically without manual date entry.
* **Live Atmospheric Feed for Refraction:** Optional **Open-Meteo API** integration (free, no API key) pulling real-time surface pressure ($P$), ambient temperature ($T$), relative humidity ($RH$), and elevation ($H$) directly into the Hohenkerk & Sinclair refraction solver.

### 4.2 Interactive Crescent Visibility World Maps
* **Vector Map Engine:** **MapLibre GL JS** replacing static `map.gif` bitmaps for smooth zooming down to street level.
* **Crisp Vector Contours & Heatmaps:** Parallel Rust `rayon` grid evaluation converted into smooth **GeoJSON iso-contours** (Marching Squares) and optional continuous $V$/$q$ heatmaps, with PNG/SVG export.
* **Live Cursor Inspector:** Hovering or clicking anywhere on the map displays local sunset/moonset, lag time, Moon age, $ARCV$, $DAZ$, $ARCL$, crescent width $W$, and criterion verdict in real time.

### 4.3 Satellite Qiblah & Solar Alignment
* **Geodesic Overlay:** Draw the exact WGS84 great-circle line from the user's building directly to the Ka'bah over high-resolution satellite imagery.
* **Live Sun/Shadow Vector:** Overlay real-time solar azimuth and gnomon shadow direction to visually verify Qiblah alignment during Qiblah Time.

### 4.4 Dynamic Telescope Pointing & Horizon Tools
* **Continuous Vector Crescent Preview:** Dynamic SVG/Canvas rendering of exact bright-limb orientation ($\gamma = \chi - q$), crescent thickness, illuminated fraction, and optical flip/mirror toggles (Refractor, Newtonian, SCT) replacing the 144 static 10°-step sprites.
* **GoTo Telescope Integration *(Future)*:** Native **ASCOM Alpaca** and **INDI** protocol support to slew compatible telescopes directly to airless crescent-limb coordinates.
* **Topographic Horizon Profile *(Future)*:** Support custom horizon profiles or DEM-derived terrain elevation angles so sunset, Maghrib, and moonset account for local mountains or obstructions.

### 4.5 Core App Utilities & Packaging
* Prayer Times dashboard (live countdown, monthly/yearly schedules, CSV/JSON/PDF export), Sun & Moon Ephemeris tables, Moon Phases, *Manazil Al-Qamar*, Eclipse Explorer, and Hijri–Gregorian converter.
* Optional system tray, pre-prayer reminders, and Adhan audio playback.
* Cross-platform desktop installers (Windows, macOS, Linux) + future mobile packaging via Tauri Mobile / UniFFI.

---

## 5. Phase 3 — Explainable Astronomy & Scholarly Knowledge Layer

* **Structured Citation Knowledge Base:** Local JSON/Markdown knowledge graph mapping every calculation parameter, refraction model, crescent threshold, and twilight depression angle ($18^\circ, 19^\circ, 19.5^\circ, 15^\circ$) to its authoritative source.
* **"How Was This Calculated?" Inspector:** Clicking any output (Fajr time, Odeh $V$-value, refraction offset, eclipse contact) opens an interactive side panel displaying:
  1. **Live Populated Equations:** The exact formula evaluated with the user's actual coordinates, weather, and date from `ExplainableResult<T>`.
  2. **Primary Scientific References:** Excerpts and links to primary papers (Odeh 2004, Yallop 1997, Hohenkerk & Sinclair 1985, IAU 2006).
  3. **Classical Islamic Astronomical Heritage:** Verified quotes and historical context from **Al-Biruni** (*Al-Qanun al-Mas'udi*), **Ibn al-Shatir** (*Al-Zij al-Jadid*), **Al-Tusi**, and other astronomers explaining the empirical and juristic basis of twilight angles, shadow ratios, and crescent sighting.

---

## 6. Phase 4 — Interactive Simulations, Historical Mode & Field Logbook

* **Apparent Motion Simulator:** Time-scrubbing 2D/3D horizon simulation powered by `zij-core`'s topocentric coordinate stream—visualizing diurnal Sun/Moon paths, atmospheric refraction lifting near the horizon, twilight progression (Zodiacal Light / False Dawn vs. True Dawn), crescent orientation, and eclipse shadow tracks.
* **Historical Epoch Mode (Educational):** Leverage `zij-core`'s analytic ephemeris to reconstruct historical sky events (700–1500 CE) and compare modern calculations against classical *Zij* records.
* **Field Observation Logbook (Hilal Sighting Journal):** Allow observers and sighting committees to log real-world crescent sightings (coordinates, optical aid, atmospheric conditions, naked-eye vs. telescope outcome) alongside `zij-core`'s predicted $V$/$q$ metrics for personal archives or community verification.