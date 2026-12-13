# Phase 1.3 — Feature, UI Surface & Map Rendering Specification

*(Scope: Calculation, Ephemeris, Map Rendering, and Telescope features in `accu.exe`. Prayer alerts, Adhan playback, and `alert63.exe` are intentionally out of scope for now.)*

Every form and control below was extracted directly from `accu.exe`'s VB6 `VBObjectTable` / `VBControlInfo` metadata and cross-referenced with `help.txt`, `*.ode` state files, and `*.out` reports.

---

## 1. Navigation & Main Window (`frmmain` — 37 controls)

- **Live Today Dashboard (`fratoday`):**
  - Displays current location (`lbltloc`), live date/time (`lblmdate`, `lblmtime`, driven by `timertime`), and today's 6 prayer times (`lbltfaj`, `lbltshr`, `lbltdoh`, `lbltasr`, `lbltmag`, `lbltish`).
- **Module Launchers (`framain`):**
  - `cmdloc` → Location (`frmlocation`)
  - `cmddat` → Date / Range (`frmdate`)
  - `cmdpre` → Preferences (`frmpreferences`)
  - `cmdcom` → Compute Prayer / Sun Times (outputs `results.out`)
  - `cmdmoon` → Compute Moon Rise / Transit / Set (outputs `mresults.out`)
  - `cmdcoor` → Sun & Moon Ephemeris (`frmcoor`, outputs `ephemeris.out`)
  - `cmdpha` → Moon Phases (`frmphase`)
  - `cmdcresv` → Crescent Visibility (`frmcresv`, outputs `visib.out`) → Crescent Map (`frmmap`)
  - `cmdqib` → Qiblah Direction & Time (`frmqib`) → Qiblah World Map (`frmqmap`)
  - `cmdcon` → Hijri–Gregorian Converter (`frmhej`)
  - `cmdtele` → Telescope Crescent Pointing (`frmtele`)
  - `frmwait` (8 controls) → Modal progress dialog (`Pro1`, `lblpro1`, `lbllong`, `bcancel`) shown during multi-day or world-map calculations.

---

## 2. Calculation Configuration Forms

### 2.1 Location & Atmospheric Parameters (`frmlocation` — 49 controls)
- **City Database (`List1`):** Loaded from `loc.txt` (2,189 entries) with Add/Modify/Delete (`cmdadd`, `cmdmod`, `cmddel`).
- **Coordinates:**
  - Latitude DMS (`txtlatid`, `txtlatim`, `txtlatis`) + Hemisphere (`optn` / `opts`).
  - Longitude DMS (`txtlongid`, `txtlongim`, `txtlongis`) + Hemisphere (`opte` / `optw`).
  - Timezone UTC offset in hours (`txtzon`, supports fractional hours like `+4.5`).
  - Elevation above sea level in meters (`txtele`).
- **City Diameter (`txtcity`, km):**
  - Shifts Fajr & Shuroq eastward by `city_diameter` km and keeps Dhuhr, Asr, Maghrib, Isha at the western reference coordinate.
- **Atmospheric Refraction (`fraref` — Hohenkerk & Sinclair):**
  - Pressure in mbar (`txtpre`, default `1010`).
  - Temperature in °C (`txttem`, default `10`).
  - Relative Humidity in % (`txthum`, default `60`).
  - Tropospheric Temperature Lapse Rate in K/m (`txtalpha`, default `0.0065`).

### 2.2 Calculation Preferences (`frmpreferences` — 58 controls)
- **Twilight / Fajr & Isha Angles (`fratwi`):**
  - Preset selector (`cbotwi`) + custom angles (`txtfaj`, `txtisha`, default `18°`).
- **Summer Time / DST (`frasum`):**
  - Enable/Disable (`optsum` / `optnosum`) + custom start (`cbofmonth`, `cbofday`) and end (`cbotmonth`, `cbotday`) dates (supports both Northern and Southern Hemisphere date ranges).
- **Manual Minute Offsets (`fraadd`):**
  - Subtract from Fajr (`txtsubfaj`) & Shuroq (`txtsubsho`).
  - Add to Dhuhr (`txtadddoh`), Asr (`txtaddasr`), & Maghrib (`txtaddmag`).
- **Elevation Influence (`fraele`):**
  - `chkeleset` — Elevation affects sunrise/sunset (and moonrise/moonset).
  - `chkelefaj` — Elevation affects Fajr/Isha.
- **Asr Juristic Method (`fraasr`):** Standard / Shafi'i (`optsha`) vs. Hanafi (`opthan`).
- **High-Latitude Fallback (`frahl`):** `chkhl` — Enables 2009 Muslim World League (MWL) alternative prayer time method when Fajr/Isha disappear.
- **Display & Language:** 24h (`Opt24`) vs. 12h (`Opt12`); `hh:mm` (`optmin`) vs. `hh:mm:ss` (`optsec`); English (`opten`) vs. Arabic (`optar`).

### 2.3 Date / Range Selector (`frmdate` — 29 controls)
- Three modes: System Date (`optsystem`), Single Day (`optday`: `txtoyear`, `cboomonth`, `cbooday`), or Date Range (`optper`: `txtfyear/cbofmonth/cbofday` to `txttyear/cbotmonth/cbotday`).

---

## 3. Astronomical Calculation Modules & UI

### 3.1 Prayer Times, Sun Times & Moon Times
- **Prayer / Sun Times:** Fajr (Astronomical Twilight Start), Shuroq (Sunrise), Dhuhr (Sun Transit), Asr (Standard/Hanafi), Maghrib (Sunset), Isha (Astronomical Twilight End).
  - Special status strings: `----` (no event), `Up` / `Down` (polar sun), `Bright` / `Dark` (continuous twilight/darkness).
- **Moon Times:** Moonrise, Moon Transit, Moonset (using same location, elevation, city diameter, and refraction parameters).

### 3.2 Sun & Moon Ephemeris (`frmcoor` — 43 controls)
- **Target (`cboobj`):** Sun or Moon.
- **Observer Frame (`fraloc`):** Topocentric (`opttopo`) or Geocentric (`optgeo`).
- **Time Scale (`fratime`):** Local/UT (`optut`) or Dynamical Time TDT (`opttdt`), plus Summer Time toggle (`chksummer`).
- **Range & Step:** Start datetime (`txty`, `cbom`, `cbod`, `cboh`, `cbomn`, `cbos`) to End datetime (`txt2y`..`cbo2s`) with step value (`txti`) and unit (`cboi`).
- **Outputs:** `R.A.`, `Dec.`, `Altitude`, `Azimuth`, `Ecliptic Latitude`, `Ecliptic Longitude`, `Distance (km)`, `Semi-Diameter`, `Parallax`, `Delta T`, and for the Moon: **Moon House (*Manazil Al-Qamar*)** using actual non-uniform house widths.

### 3.3 Moon Phases (`frmphase` — 18 controls)
- Inputs: Year (`txtyear`), Frame (`optgeo` / `opttopo`), Time Scale (`optut` / `opttdt`), and auto/override Delta T (`txtdelta`).
- Outputs all lunation phases (New Moon / Conjunction, First Quarter, Full Moon, Last Quarter) for the selected year.

### 3.4 Crescent Visibility (`frmcresv` — 42 controls)
- **Crescent Type (`frawax`):** Waxing / New Evening Crescent (`optnew`) vs. Waning / Old Morning Crescent (`optold`).
- **Date Mode (`fradate`):** Gregorian (`optgre`: `cboday`, `cbomonth`, `txtyear`) or Hijri (`opthej`: `cbomh`, `txtyearh`).
- **Observation Day (`frawhend`):** Conjunction Day (`optconj`), Conjunction + 1 (`optone`), or Conjunction + 2 (`opttwo`).
- **Evaluation Instant (`frawhent`):**
  - Sunset / Sunrise (`optsun`)
  - Best Time (`optbest`: `Sunset + 4/9 * Lag` for waxing; `Sunrise - 4/9 * Lag` for waning)
  - Moonset / Moonrise (`optmoon`)
  - Specific Local Time (`optspe`: `cboh`, `cbom`)
- **Reference (`fraref`):** Geocentric (`optgeo`) vs. Topocentric (`opttopo`).
- **Outputs (from `visib.out`):** Conjunction time, JD, Sunset/Moonset, Moon Age, Lag Time, Sun & Moon RA/Dec, Ecliptic Lon/Lat, Alt/Az, Relative Alt/Az, Elongation, Phase Angle, Crescent Width, Semi-Diameter, Illumination %, Horizontal Parallax, Visual Magnitude, Distance (km), and visibility verdicts under **Odeh**, **Yallop**, and **SAAO** criteria.

### 3.5 Crescent Visibility World Map (`frmmap` — 17 controls)
- **Inputs:**
  - Criterion (`cbocri`): **Odeh**, **Yallop**, or **SAAO**.
  - Observation Day (`opt0`, `opt1`, `opt2` — Conjunction Day, +1, +2).
- **Rendering Architecture:**
  - Draws directly onto a base world map bitmap (`map.gif` inside `pic` PictureBox) pixel-by-pixel / grid-by-grid across `(longitude, latitude)` with live progress and cancel (`cmdstop`).
  - Interactive mouse hover (`lblmouse`) displays geographic coordinates under the cursor.
  - Color zones:
    - **Odeh:** Green (Easily Naked Eye), Magenta (Naked Eye / Optical Aid), Blue (Optical Aid Only).
    - **Yallop:** Green (Easily Naked Eye), Yellow (Naked Eye Perfect Conditions), Magenta (May Need Optical Aid), Blue (Need Optical Aid).
    - **SAAO:** Green (Possible Naked Eye), Blue (Improbable / Optical Aid).
    - **Universal:** Red (Impossible: Moonset < Sunset or Topocentric Conjunction > Sunset), Uncolored (Not Possible), Cyan (Unknown: high-latitude no moonset/moonrise).
  - Exports rendered map via `cmdsave` using `modBitBlt` + `GIF` encoder class (`PicFormat321`).
  - **Modern Rust UI Opportunity:** Replacing pixel-by-pixel single-threaded VB6 drawing with parallelized `rayon` grid evaluation in `astro-core` + vector/Canvas/WebGL overlay in the modern UI will make map rendering instantaneous and zoomable at arbitrary resolution.

### 3.6 Qiblah Direction, Time & World Map (`frmqib` — 15 controls, `frmqmap` — 4 controls)
- Computes great-circle bearing to Ka'bah (`lblang`) with visual compass (`lbln/s/e/w`).
- Computes **Qiblah Time** (`lblqibtim`): time when the Sun (`optsun`) or the Sun's shadow (`optsha`) aligns with the Qiblah azimuth.
- Displays **Qiblah World Map** (`frmqmap` / `imgqmap`) showing worldwide Qiblah bearing bands.

### 3.7 Hijri–Gregorian Converter (`frmhej` — 20 controls)
- Bidirectional arithmetical/tabular conversion (`optgth`: Gregorian → Hijri, `opthtg`: Hijri → Gregorian/Julian) displaying day of week (`lblday`) and converted date (`lblres`).

### 3.8 Telescope Crescent Pointing (`frmtele` — 55 controls)
- **Inputs:** Date/Time (`txtyear`, `cbomonth`, `cboday`, `cbohour`, `cbominutes`, `cmdnow`), Refraction (`optair` Airless vs. `optref` Refracted), Epoch (`optnow` JNow vs. `optj2000` J2000), and Eyepiece Orientation (`chkflph` Horizontal Flip, `chkflpv` Vertical Flip).
- **Outputs:**
  - Three coordinate blocks (`RA`, `Dec`, `Alt`, `Azm`): **Sun** (`frasun`), **Moon Center** (`framoon`), and **Crescent Limb** (`fracres`).
  - Visual crescent orientation preview (`pctcresimg`) selecting from 144 pre-rendered sprites in `images\00..350[h|v|hv].gif` (10° angle steps × 4 flip states). In our modern UI, this can be rendered dynamically as crisp SVG/Canvas geometry at exact continuous angle + phase!
