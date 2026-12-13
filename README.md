# Project Zij (`زيج`)

**Zij (`زيج`)** — named after the classical Islamic astronomical handbooks — is a modern, cross-platform fundamental astronomy and Islamic astronomical calculation engine written in **pure Rust** (`zij-core`), paired with a **Tauri v2 + React/TypeScript** desktop application (`apps/desktop`) featuring explainable calculation traces, live geometric diagrams, and bilingual **English (LTR) / Arabic (RTL)** support.

> **Download Windows Installer:** Grab the latest Windows `.exe` / `.msi` installer from [GitHub Releases](https://github.com/m7mdyahia/zij/releases).

<p align="center">
  <img src="docs/media/zij-demo.gif" alt="Project Zij Desktop App Walkthrough" width="900" />
</p>

---

## Screenshots

| Crescent (*Hilal*) 1° World Map & Live Crosshair | Live Criterion Breakdown & Geometric Diagrams |
| :---: | :---: |
| ![Crescent Visibility World Map](docs/media/03-hilal-map.png) | ![Live Odeh Criterion Breakdown & Geometry](docs/media/04-hilal-explainer.png) |

| Ephemeris Dashboard & NASA Verification | Islamic Prayer Times (*Salat*) |
| :---: | :---: |
| ![Ephemeris Dashboard](docs/media/01-dashboard.png) | ![Prayer Times](docs/media/02-salat.png) |

| Interactive 3D Sun-Path & Celestial Dome | Solar/Lunar Eclipses & Telescope Pointing |
| :---: | :---: |
| ![3D Sun Path Simulator](docs/media/05-sunpath-3d.png) | ![Eclipses & Telescope Crescent Pointing](docs/media/06-eclipse-telescope.png) |

### Full Arabic (RTL) & Explainable Astronomy Glossary (with Direct PDF Papers)

<p align="center">
  <img src="docs/media/07-arabic-rtl.png" alt="Arabic RTL Interface & Explainable Astronomy Glossary" width="900" />
</p>

---

## Key Capabilities

- **Time Scales & Earth Rotation (`zij-core::time`):** Full $\text{UTC} \leftrightarrow \text{TAI} \leftrightarrow \text{TT} \leftrightarrow \text{UT1}$ conversions with leap-second table, extensible **IERS Bulletin A (`finals2000A.all`)** $\Delta T$ interpolator, offline 1973–2027 IERS anchor table, and **Espenak & Meeus (2006)** polynomial fallback.
- **Fundamental Ephemerides (`zij-core::ephemeris`):** Unified `EphemerisProvider` trait with:
  - **Pure-Rust NAIF DAF/SPK Type 2 Chebyshev reader** (`SpkEphemeris`) for official NASA JPL **DE440s / DE421** `.bsp` kernels (zero C FFI, accepts `&[u8]` / `Read + Seek`, WASM-compatible).
  - **Built-in zero-file analytic fallback** (`AnalyticEphemeris`, Meeus Ch. 25/47) for offline/WASM and deep historical epochs.
- **Reference Frames (`zij-core::frames`):** Pure-Rust **IAU 2006 (P03)** precession & mean obliquity, full 77-term **IAU 2000B** nutation (`iauNut00b`), **ERA 2000**, **GMST/GAST**, relativistic annual aberration (`iauAb`), solar gravitational light deflection (`iauLdsun`), and rigorous `J2000 <-> JNow` transforms.
- **Atmospheric Refraction (`zij-core::refraction`):** Full **Hohenkerk & Sinclair (1985) / `iauRefro`** two-layer numerical integration (troposphere + stratosphere, pressure, temperature, humidity, lapse rate, wavelength, elevation, horizon dip), plus P/T-scaled Bennett/Sæmundsson and Geometric (`R = 0`) models.
- **Islamic Prayer Times (`zij-core::salat`):** Fajr, Shurooq, Dhuhr, Asr (Shafi'i/Standard & Hanafi), Maghrib, Isha across 9 regional conventions (MWL, ISNA, Umm al-Qura, Egyptian, Karachi, Diyanet, Tehran, Moonsighting, Accurate Times, Custom), high-latitude fallbacks (MWL 2009 Nearest Latitude, Middle of Night, One-Seventh, Angle-Based), and east–west city diameter shift (`CenterSymmetric` and `WestEdgeLegacy`).
- **Crescent (*Hilal*) Visibility & World Maps (`zij-core::hilal`):** Waxing & waning crescent geometry (`ARCV`, `DAZ`, `ARCL`, `W`, `SD`, `HP`, illumination, magnitude, lag, Best Time), evaluated under **Odeh (2004)**, **Yallop (1997)**, **SAAO**, **MABIMS**, and **Umm al-Qura**, plus a `rayon`-parallelized global visibility heatmap.
- **Qiblah (`zij-core::qiblah`):** Great-circle bearing to Ka'bah, Sun & shadow Qiblah alignment times, and world-map bearing grid.
- **Solar & Lunar Eclipses (`zij-core::eclipse`):** Dynamic Besselian elements generated directly from `EphemerisProvider` for local solar eclipse contacts ($C_1$–$C_4$, max, magnitude, obscuration, totality duration, Alt/Az), global central-line paths, and lunar eclipses ($P_1$–$P_4$, $U_1$–$U_4$, Danjon 2% enlargement).
- **Telescope Crescent Pointing (`zij-core::topocentric::telescope`):** Bright-limb position angle $\chi$, parallactic angle $q$, and exact crescent-limb offset coordinates (`Airless` / `Refracted`, `JNow` / `J2000`).
- **Explainable Calculation Traces (`zij-core::trace`):** Every solver returns `ExplainableResult<T>` with `serde`-serializable `ModelProvenance` and step-by-step physical `TraceStep` citations surfaced in the desktop UI's **Trace Drawer** and interactive **Glossary**.

---

## Project Structure

```text
.
├── Cargo.toml                         # Rust workspace root (zij-core, zij-cli, zij-legacy-compat)
├── PLAN.md                            # Original modernization & reverse-engineering roadmap
├── project_zij_master_plan.md         # Master architectural plan for Project Zij
├── crates/
│   ├── zij-core/                      # Pure-Rust, zero-UI, WASM-clean calculation engine
│   │   └── src/
│   │       ├── units.rs               # Strong newtypes, WGS84 constants, ObserverLocation, CityShiftMode
│   │       ├── error.rs               # Typed domain errors (ZijError)
│   │       ├── trace.rs               # ExplainableResult<T>, ModelProvenance, TraceStep
│   │       ├── time/                  # Julian Day, UTC/TAI/TT/UT1 scales, IERS Bulletin A & Espenak-Meeus Delta T
│   │       ├── ephemeris/             # EphemerisProvider trait, pure-Rust DAF/SPK Type 2 reader, analytic fallback
│   │       ├── frames/                # IAU 2006 precession, IAU 2000B nutation, ERA/GAST, aberration, light deflection
│   │       ├── refraction/            # Hohenkerk & Sinclair (iauRefro), Bennett/Saemundsson, Geometric, dip
│   │       ├── topocentric/           # WGS84 ellipsoid, diurnal parallax, Alt/Az, telescope crescent-limb pointing
│   │       ├── events/                # Brent solver, Sun/Moon rise/transit/set, lunar phases, Manazil Al-Qamar
│   │       ├── salat/                 # Prayer times, regional presets, city diameter shift, high-latitude fallbacks
│   │       ├── qiblah/                # Qiblah bearing, Sun/shadow alignment times, world-map grid
│   │       ├── hilal/                 # Crescent visibility criteria (Odeh/Yallop/SAAO/MABIMS/Umm al-Qura) & world map
│   │       └── eclipse/               # Dynamic Besselian elements, local/global solar eclipses, lunar eclipses
│   ├── zij-cli/                       # CLI runner & Modern Zij vs. Legacy Accurate Times diff tool
│   └── zij-legacy-compat/             # Dev/test-only legacy Accurate Times (.ode) parser & Tier 1/Tier 2 tests
├── apps/
│   └── desktop/                       # Cross-platform Desktop App (Tauri v2 + React 18 + TypeScript + Tailwind v4)
│       ├── src/
│       │   ├── App.tsx                # Root shell & view router
│       │   ├── components/            # Sidebar, TraceDrawer, ExplainTerm, Num
│       │   ├── views/                 # Dashboard, Salat, Hilal, Qiblah, Eclipse & Telescope, Settings
│       │   ├── services/zijBridge.ts  # Typed Tauri IPC bridge to zij-core
│       │   ├── data/glossary.ts       # Bilingual astronomical glossary & scholarly citations
│       │   ├── i18n/                  # English (LTR) & Arabic (RTL) translations
│       │   └── types/zij.ts           # TypeScript types mirroring zij-core serde structs
│       └── src-tauri/                 # Thin Tauri v2 Rust backend wrapping zij-core
│           └── src/
│               ├── lib.rs             # Tauri IPC commands
│               ├── data_manager.rs    # Ephemeris (.bsp) & IERS Bulletin A data management
│               └── horizons.rs        # NASA JPL Horizons cross-check client
├── docs/
│   └── spec/                          # Reverse-engineered Accurate Times 5.7 domain & format specifications
├── tests/
│   └── golden/accurate_times/         # Archived Accurate Times 5.7 reference outputs (.out)
└── icop-crescent-results/             # ICOP crescent observation reference dataset
```

---

## Prerequisites

- **Rust** (`rustc` / `cargo` 1.80+, `edition = "2021"`)
  - On Windows: **Visual Studio C++ Build Tools** (*Desktop development with C++* workload) for `x86_64-pc-windows-msvc` and Tauri v2 WebView2.
- **Node.js** (18+ / 20+) and **npm** (for `apps/desktop`).
- **Optional (High-Precision JPL Ephemeris):** Download NASA JPL [`de421.bsp`](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/a_old_versions/de421.bsp) or `de440s.bsp` to use `SpkEphemeris` (otherwise `zij-core` automatically falls back to `AnalyticEphemeris`).

---

## How to Build, Test & Run

### 1. Run All Core Tests (Unit + Tier 1 Golden + Tier 2 SOFA/Eclipse)
```bash
cargo test --workspace
```

### 2. Verify WASM-Clean Core Build (Zero `rayon`, Zero Filesystem I/O)
```bash
cargo check -p zij-core --no-default-features
```

### 3. Run the CLI (`zij-cli`)
Compare **Modern Zij** (JPL DE421 + IERS Bulletin A $\Delta T$ + WGS84) side-by-side against **Legacy Accurate Times 5.7**:
```bash
cargo run -p zij-cli -- diff-legacy
```

### 4. Run the Desktop App (Tauri v2 + React)
```bash
cd apps/desktop
npm install

# Launch full native Tauri v2 desktop app (hot-reload frontend + Rust zij-core backend)
npm run tauri dev
```

To run the frontend UI standalone in a browser (Vite dev server) or build a production desktop installer:
```bash
# Frontend-only dev server
npm run dev

# Type-check & bundle frontend
npm run build

# Build native desktop installer (.msi/.exe on Windows, .dmg on macOS, .AppImage/.deb on Linux)
npm run tauri build
```

---

## Feature Flags (`zij-core`)

| Feature | Default | Description |
|---|---|---|
| `std-fs` | Enabled | Adds filesystem path helpers (`SpkEphemeris::from_file`, `IersBulletinADeltaT::from_finals2000a_file`). Disable for `wasm32-unknown-unknown`. |
| `parallel` | Enabled | Enables `rayon` multi-core parallelism for `hilal::compute_crescent_world_map`. Disable for single-threaded / WASM builds. |

---

## License

Dual-licensed under **MIT** or **Apache-2.0**.
