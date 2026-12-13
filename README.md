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

## Special Thanks & Acknowledgments

Many thanks to the **[Islamic Crescents' Observation Project (ICOP)](https://astronomycenter.net/icop.html)** and the **[International Astronomy Center (IAC)](https://astronomycenter.net/)** — led by **Eng. Mohammad Shawkat Odeh** — for their years of pioneering work in Islamic astronomy:

- **Inspiration & Pioneering Software:** **[Accurate Times](https://astronomycenter.net/accut.html)** has served as a true pioneer and benchmark for accurate prayer-time, crescent visibility, eclipse, and telescope-pointing calculations. Project Zij exists in gratitude to that legacy and aims to carry those ideals forward on a modern, open, cross-platform foundation.
- **Open Research & Papers:** Thank you for curating and sharing the rich archive of Islamic astronomy research papers and PDFs at [astronomycenter.net/paper.html](https://astronomycenter.net/paper.html).
- **Observational Datasets:** Thank you to ICOP and the worldwide community of volunteer crescent observers whose sighting records and reports ([astronomycenter.net/record.html](https://astronomycenter.net/record.html) / `icop-crescent-results/`) make empirical validation of visibility criteria possible.

---

## External Data Sources, Attributions & Scientific References

Project Zij builds on public astronomical data products, international standards, open cartography, and published scientific literature. All external datasets, specifications, and papers remain the property of their respective authors and organizations.

### Ephemeris, Earth Orientation & Geodesy Data
- **NASA JPL Planetary & Lunar Ephemerides (`DE421`, `DE440s` SPK `.bsp`):** Courtesy of NASA/JPL-Caltech Navigation and Ancillary Information Facility (NAIF) — [naif.jpl.nasa.gov](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/).
- **NASA JPL Horizons System API:** Used for optional live verification against JPL's observer ephemeris server (`ssd.jpl.nasa.gov/api/horizons.api`) — [ssd.jpl.nasa.gov/horizons](https://ssd.jpl.nasa.gov/horizons/).
- **IERS Bulletin A (`finals2000A.all`) & Bulletin C (Leap Seconds):** International Earth Rotation and Reference Systems Service / U.S. Naval Observatory — [iers.org](https://www.iers.org/) & [maia.usno.navy.mil](https://maia.usno.navy.mil/ser7/finals2000A.all).
- **ΔT Polynomial Expressions:** Espenak, F., & Meeus, J. (2006), *Five Millennium Canon of Solar Eclipses* — [eclipse.gsfc.nasa.gov](https://eclipse.gsfc.nasa.gov/SEcat5/deltatpoly.html).
- **WGS84 Reference Ellipsoid:** National Geospatial-Intelligence Agency (NGA) World Geodetic System 1984 standard.

### Standards & Fundamental Astronomy Models
- **IAU 2006 / 2000B Precession–Nutation, ERA/GAST & Atmospheric Refraction (`iauRefro`):** Standards of Fundamental Astronomy (SOFA) / International Astronomical Union — [iausofa.org](https://www.iausofa.org/).
- **Hohenkerk & Sinclair (1985):** *The Computation of Angular Atmospheric Refraction at Large Zenith Angles*, HM Nautical Almanac Office Technical Note No. 63 — [astro.ukho.gov.uk](https://astro.ukho.gov.uk/data/tn/naotn63.pdf).
- **Jean Meeus:** *Astronomical Algorithms* (2nd ed., Willmann-Bell) — used for the built-in analytic ephemeris fallback and verification references.

### Cartography & Map Data
- **World Coastlines (`apps/desktop/src/data/world-110m.json`):** Derived from **Natural Earth** 1:110m Land polygons (**Public Domain**) — [naturalearthdata.com](https://www.naturalearthdata.com/).

### Islamic Astronomy Criteria, Domain References & Research Papers
- **Accurate Times (Mohammad Shawkat Odeh / International Astronomy Center — IAC):** Used strictly as a domain specification and regression benchmark (`docs/spec/`, `tests/golden/accurate_times/`). Research papers and PDFs linked inside the in-app glossary are hosted by the [International Astronomy Center (`astronomycenter.net`)](https://astronomycenter.net/paper.html) — all copyrights remain with their respective authors and publishers.
- **Odeh, M. S. (2004/2006):** *New Criterion for Lunar Crescent Visibility*, *Experimental Astronomy* 18, 39–64.
- **Yallop, B. D. (1997):** *A Method for Predicting the First Sighting of the New Crescent Moon*, HM Nautical Almanac Office Technical Note No. 69.
- **Caldwell, J. A. R., & Laney, C. D. (2001):** *First Visibility of the Lunar Crescent*, South African Astronomical Observatory (SAAO).
- **MABIMS (2021) & Umm al-Qura:** Regional *Imkanur-Rukyat* and calendar rules as published by their respective authorities.
- **ICOP Crescent Observation Dataset (`icop-crescent-results/`):** Compiled by the Islamic Crescents' Observation Project / International Astronomy Center.

### Classical Astronomical Heritage
- Mathematical formulations draw upon the enduring scientific tradition of classical Islamic astronomers, including **Al-Biruni** (*Al-Qanun al-Mas'udi*, *Tahdid Nihayat al-Amakin*), **Ibn al-Shatir** (*Al-Zij al-Jadid*), **Al-Battani**, **Ibn al-Haytham** (*Kitab al-Manazir*), and **Nasir al-Din al-Tusi**.

---

## License

Unless otherwise noted above for third-party data, research papers, and specifications, **Project Zij's source code and original documentation** are licensed under the **Creative Commons Attribution 4.0 International (CC BY 4.0)** license.

[![License: CC BY 4.0](https://img.shields.io/badge/License-CC_BY_4.0-lightgrey.svg)](https://creativecommons.org/licenses/by/4.0/)

You are free to share and adapt the code for any purpose, even commercially, provided you give appropriate credit to **Project Zij**, provide a link to the license, and indicate if changes were made. See [creativecommons.org/licenses/by/4.0](https://creativecommons.org/licenses/by/4.0/) for the full legal text.

> *Note: External datasets (NASA JPL, IERS, Natural Earth), linked scientific papers, and third-party open-source dependencies (Rust crates / npm packages) are governed by their own respective licenses and copyright notices.*
