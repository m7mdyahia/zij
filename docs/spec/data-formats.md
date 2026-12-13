# Phase 1.2 — File Formats & Static Data Specification

All data, configuration, and output files in `C:\Accurate Times` are **plain-text** (ASCII / Windows-1252) files read/written via standard Visual Basic 6 `Input #` / `Write #` or whitespace-delimited parsing. No proprietary binary encoding or encryption is used.

---

## 1. Ephemeris Series Files

### 1.1 `termfull.ode` — Full VSOP87D Earth Heliocentric Series (High-Precision Sun)
- **Lines:** 2,425 non-empty lines (`A,B,C` CSV floats, no header or index column).
- **Format:** `A,B,C` where each term evaluates as $A \cdot \cos(B + C \cdot \tau)$ with $\tau = (\text{JDE} - 2451545.0) / 365250.0$ (Julian millennia from J2000.0).
- **Units:** $L$ (heliocentric longitude) in radians, $B$ (heliocentric latitude) in radians, $R$ (radius vector) in AU.
- **Exact Block Layout (standard VSOP87D Earth):**

| Series | Line Range (1-based) | Term Count | First Term (`A, B, C`) |
|---|---:|---:|---|
| `L0` | 1 – 559 | 559 | `1.75347045673, 0, 0` |
| `L1` | 560 – 900 | 341 | `6283.31966747491, 0, 0` |
| `L2` | 901 – 1042 | 142 | `0.00052918870, 0, 0` |
| `L3` | 1043 – 1064 | 22 | `0.00000289226, 5.84384198723, 6283.07584999140` |
| `L4` | 1065 – 1075 | 11 | `0.00000114084, 3.14159265359, 0` |
| `L5` | 1076 – 1080 | 5 | `0.00000000878, 3.14159265359, 0` |
| `B0` | 1081 – 1264 | 184 | `0.00000279620, 3.19870156017, 84334.66158130829` |
| `B1` | 1265 – 1363 | 99 | `0.00000009030, 3.89729061890, 5507.55323866740` |
| `B2` | 1364 – 1428 | 65 | `0.00000001662, 1.62703209173, 84334.66158130829` |
| `R0` | 1429 – 1954 | 526 | `1.00013988799, 0, 0` |
| `R1` | 1955 – 2246 | 292 | `0.00103018608, 1.10748969588, 6283.07584999140` |
| `R2` | 2247 – 2385 | 139 | `0.00004359385, 5.78455133738, 6283.07584999140` |
| `R3` | 2386 – 2412 | 27 | `0.00000144595, 4.27319435148, 6283.07584999140` |
| `R4` | 2413 – 2422 | 10 | `0.00000003858, 2.56384387339, 6283.07584999140` |
| `R5` | 2423 – 2425 | 3 | `0.00000000086, 1.21579741687, 6283.07584999140` |

### 1.2 `term.ode` — Truncated VSOP87D Earth Series (Medium-Precision Sun)
- **Lines:** 248 whitespace-delimited lines (`index  A_scaled  B  C`).
- **Structure:** Scaled integer/float amplitudes matching Meeus *Astronomical Algorithms* Appendix III (truncated Earth VSOP87D). Exact per-block scale divisors (`1e8`, `1e9`, `1e11`) will be confirmed from `modcorsm` in Phase 1.4.
- **Observed Blocks:**
  - `L0`: lines 1–78 (78 terms)
  - `L1`: lines 79–117 (39 terms)
  - `L2`: lines 118–144 (27 terms)
  - `L3`: lines 145–152 (8 terms)
  - `L4`–`L5`: lines 153–160 (8 terms)
  - `B0`: lines 161–167 (7 terms)
  - `B1`: lines 168–170 (3 terms)
  - `R0`: lines 171–220 (50 terms)
  - `R1`: lines 221–234 (14 terms)
  - `R2`: lines 235–242 (8 terms)
  - `R3`: lines 243–245 (3 terms)
  - `R4`–`R5`: lines 246–248 (3 terms)

### 1.3 `elp.ode` — ELP 2000-85 Lunar Series (High-Precision Moon)
- **Lines:** 1,324 whitespace-delimited lines organized into **12 sub-blocks** (4 per coordinate: Longitude, Latitude, Distance).
- **Columns:**
  - **Main-problem blocks (7 cols):** `idx, A, c0_deg, c1_deg_per_cy, c2, c3, c4` (polynomial phase argument in degrees / Julian centuries $T$; higher-order phase coefficients `c2, c3, c4` scaled by $10^{-6}$ or arcseconds — exact scaling to be confirmed from `modcormh`).
  - **Perturbation blocks (4 cols):** `idx, A, c0_deg, c1_deg_per_cy` (representing $T^0$, $T^1$, and $T^2$ perturbation series).

| Coordinate | Sub-block | Line Range | Count | Cols | First Term (`A`) |
|---|---|---:|---:|---:|---|
| **Longitude ($\lambda$, deg)** | Main (`sin`) | 1 – 218 | 218 | 7 | `6.28877383` |
| | Perturb $T^0$ | 219 – 462 | 244 | 4 | `3.95801` |
| | Perturb $T^1$ | 463 – 616 | 154 | 4 | `0.46578` |
| | Perturb $T^2$ | 617 – 641 | 25 | 4 | `13.53` |
| **Latitude ($\beta$, deg)** | Main (`sin`) | 642 – 829 | 188 | 7 | `5.12812186` |
| | Perturb $T^0$ | 830 – 893 | 64 | 4 | `-2.23474` |
| | Perturb $T^1$ | 894 – 957 | 64 | 4 | `-0.02064` |
| | Perturb $T^2$ | 958 – 969 | 12 | 4 | `-0.61` |
| **Distance ($r$, km)** | Main (`cos`) | 970 – 1123 | 154 | 7 | `-20905.3550` |
| | Perturb $T^0$ | 1124 – 1237 | 114 | 4 | `1.0587` |
| | Perturb $T^1$ | 1238 – 1305 | 68 | 4 | `0.5140` |
| | Perturb $T^2$ | 1306 – 1324 | 19 | 4 | `14.9` |

### 1.4 `mterm.ode` — IAU 1980 Nutation + Meeus Chap. 47 Lunar Series
- **Lines:** 183 CSV lines (10 columns each, 1-based global index `1..183`).
- **Exact Block Layout:**
  - **Lines 1 – 63 (63 terms):** **IAU 1980 Nutation** (Meeus Table 22.A):
    `idx, D, M, M', F, Ω, Δψ_sin (0.0001"), Δψ_t, Δε_cos (0.0001"), Δε_t`
  - **Lines 64 – 123 (60 terms):** **Lunar Longitude & Distance** (Meeus Table 47.A):
    `idx, D, M, M', F, Σl (1e-6 deg), Σr (1e-3 km), 0, 0, 0`
  - **Lines 124 – 183 (60 terms):** **Lunar Latitude** (Meeus Table 47.B):
    `idx, D, M, M', F, Σb (1e-6 deg), 0, 0, 0, 0`

---

## 2. Locations Database (`loc.txt`)

- **Records:** 2,189 CSV lines (VB6 `Write #` format).
- **Schema (16 fields per line):**
  ```text
  "COUNTRY City", LatDeg, LatMin, LatSec, LonDeg, LonMin, LonSec, NorthFlag, EastFlag, UtcOffset, ElevationM, CityDiameterKm, PressureMbar, TempC, HumidityPct, LapseRate
  ```
- **Example:**
  `"AFGHANISTAN Kabul",34,31,43,69,10,18,1,1,4.5,1800,0,1010,10,60,.0065`
  - `NorthFlag`: `1` = North, `0` = South
  - `EastFlag`: `1` = East, `0` = West
  - `UtcOffset`: Hours from UTC (may be fractional, e.g., `4.5`)
  - `ElevationM`: Meters above mean sea level
  - `CityDiameterKm`: City east–west diameter in km (splits Fajr/Shuroq east vs. Dhuhr/Asr/Maghrib/Isha west)
  - `PressureMbar`, `TempC`, `HumidityPct`, `LapseRate` (K/m): Atmospheric parameters for Hohenkerk & Sinclair refraction (defaults: `1010`, `10`, `60`, `0.0065`).

---

## 3. Persisted Application State Files (`*.ode`)

All state files use VB6 `Write #` format (`#TRUE#` / `#FALSE#` booleans, quoted strings, numeric literals). Exact field-to-control mappings will be finalized during Phase 1.3 (`frm*` form inspection):

- `pref.ode`: `18,18,2,24,10,26,0,0,0,0,"0","0","1","1",#TRUE#,"1","1",0,0,0` (Fajr/Isha angles, DST start/end, offsets, flags, high-lat, precision, language)
- `loc.ode`: `"EGYPT Cairo",31,13,22,30,3,25,50,2,#TRUE#,#TRUE#,#FALSE#,#FALSE#,0,1010,10,60,"0.0065"` (active location + atmospheric settings)
- `date.ode`: Date range / single-date selection state
- `coor.ode`: Ephemeris panel state (Sun/Moon, Topocentric/Geocentric, start/end datetime, step)
- `phase.ode`: Moon phases year & geocentric/topocentric flags
- `visib.ode`: Crescent visibility settings (date, Hijri month/year, criteria flags, sunset/best-time options)
- `tele.ode`: Telescope pointing date/time, Refracted/Airless, J2000/JNow flags

---

## 4. Existing Output Reports (`*.out`) — Initial Golden Samples

Four calculation reports are already present in `C:\Accurate Times` (Windows-1252 encoding due to `°` degree symbol) and reveal exact output formatting and intermediate metrics:

1. **`results.out`** — Prayer Times report (`EGYPT Cairo`, `13/12/2026`, `Delta T = 75.7 s`):
   - `Fajer 05:17 | Shuroq 06:41 | Dhohur 11:49 | Aser 14:38 | Maghreb 16:58 | Isha 18:22`
   - Edge-case markers documented: `----` (no event), `Up` / `Down` (polar day/night), `Bright` / `Dark` (continuous twilight/night).
2. **`mresults.out`** — Moon Times report (`JORDAN Amman`, `11/07/2022`, `Ele 1100m`, `City 16 Km`, `Delta T = 73.0 s`):
   - `Moon Rise 16:31 | Moon Transit 21:41 | Moon Set 01:53`
3. **`ephemeris.out`** — Full-year 2022 Topocentric Sun Ephemeris (`JORDAN Amman`, 365 daily rows):
   - Columns: `Time & Date`, `R.A.`, `Dec.`, `Altitude`, `Azimuth`, `Latitude`, `Longitude`, `Distance (km)`, `SD`, `Parallax`, `DT`.
4. **`visib.out`** — Waxing Crescent Visibility (`Shawwal 1448 AH`, `08/03/2027`, `EGYPT Cairo`, `Delta T = 75.81 s`):
   - Outputs full geocentric/topocentric breakdown: Conjunction time, JD, Sunset/Moonset, Moon Age, Lag Time, Best Time (`Sunset + 4/9 * Lag`), RA/Dec, Ecliptic Lon/Lat, Alt/Az, Relative Alt/Az, Elongation, Phase Angle, Crescent Width, Semi-Diameter, Illumination %, Horizontal Parallax, Magnitude, Distance (km), and Odeh criterion `q` value (`-4.44`).
