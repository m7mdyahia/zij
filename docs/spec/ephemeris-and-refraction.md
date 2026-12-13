# Phase 1.4.2 — Solar & Lunar Ephemeris, Nutation, Parallax & Refraction Specification

Extracted directly from Ghidra-decompiled native x86 functions of `C:\Accurate Times\accu.exe`.

---

## 1. Earth Ellipsoid & Geocentric Coordinates (`modearthglobe` / `FUN_004b93a0`)

Implements **Meeus, Chapter 11** (IAU 1976 / WGS72-style flattening $b/a = 0.99664719$, $a = 6378140\text{ m}$):

Given geographic latitude $\phi$ (degrees) and elevation $H$ (meters):
$$u = \arctan(0.99664719 \cdot \tan\phi)$$
$$\rho \sin\phi' = 0.99664719 \sin u + \frac{H}{6378140.0} \sin\phi$$
$$\rho \cos\phi' = \cos u + \frac{H}{6378140.0} \cos\phi$$

---

## 2. Nutation & Obliquity of the Ecliptic (`modobliquity` / `FUN_004b9cb0`)

Implements **Meeus, Chapter 22** (IAU 1980 Nutation + Laskar's 10th-order Mean Obliquity):

1. $T = (\text{JDE} - 2451545.0) / 36525.0$
2. Fundamental Delaunay arguments (degrees):
   - $D = 297.85036 + 445267.111480\,T - 0.0019142\,T^2 + T^3 / 189474$
   - $M = 357.52772 + 35999.050340\,T - 0.0001603\,T^2 - T^3 / 300000$
   - $M' = 134.96298 + 477198.867398\,T + 0.0086972\,T^2 + T^3 / 56250$
   - $F = 93.27191 + 483202.017538\,T - 0.0036825\,T^2 + T^3 / 327270$
   - $\Omega = 125.04452 - 1934.136261\,T + 0.0020708\,T^2 + T^3 / 450000$
3. Sum the **63 terms** in `mterm.ode` (lines 1–63, Meeus Table 22.A), dividing by $36{,}000{,}000$ ($0.0001'' \to \text{degrees}$) to obtain $\Delta\psi$ and $\Delta\varepsilon$.
4. Mean obliquity $\varepsilon_0$ with $U = (\text{JDE} - 2451545.0) / 3652500.0$:
   $$\varepsilon_0 = \frac{1}{3600}\Big(84381.448 - 4680.93 U - 1.55 U^2 + 1999.25 U^3 - 51.38 U^4 - 249.67 U^5 - 39.05 U^6 + 7.12 U^7 + 27.87 U^8 + 5.79 U^9 + 2.45 U^{10}\Big)$$
5. True obliquity: $\varepsilon = \varepsilon_0 + \Delta\varepsilon$.

---

## 3. Solar Ephemeris (`modcorsh` / `FUN_004dc580` — High Precision)

Implements **Full VSOP87D Earth** (`termfull.ode`, 2,425 terms) + **Meeus Chapter 25 & 32**:

1. $\tau = (\text{JDE} - 2451545.0) / 365250.0$, $T = 10\tau$.
2. Evaluate all 15 blocks of `termfull.ode`:
   $$L = \sum_{k=0}^{5} L_k \tau^k, \quad B = \sum_{k=0}^{2} B_k \tau^k, \quad R = \sum_{k=0}^{5} R_k \tau^k$$
   where each block sums $A \cos(B_{\text{phase}} + C\tau)$.
3. Geocentric solar longitude and latitude:
   $$\odot = L_{\text{deg}} + 180^\circ \pmod{360^\circ}, \quad \beta = -B_{\text{deg}}$$
4. **FK5 conversion** (Meeus eq. 25.9):
   $$\lambda' = \odot - 1.397\,T - 0.00031\,T^2$$
   $$\Delta\odot = -0.09033'' / 3600, \quad \Delta\beta = +0.03916'' / 3600 \cdot (\cos\lambda' - \sin\lambda')$$
   *(Confirmed literal constant `1.0877777777e-05` $= 0.03916 / 3600$ at line 1160.)*
5. **Aberration & Light-Time:** Applies aberration (`moddabb` / `FUN_004e1050`) and light-time correction (`-0.005775518 * R` days, Meeus eq. 25.10), plus nutation $\Delta\psi$ from `modobliquity`.
6. **Precision Tiers in `accu.exe`:**
   - `modcorsh` (`FUN_004dc580`) — Full VSOP87D (`termfull.ode`) — used for Ephemeris, Prayer Times, Crescent Visibility.
   - `modcorsm` — Truncated VSOP87D (`term.ode`, 248 terms).
   - `modcorsl` (`FUN_004c7590`) / `modcorsvl` — Low-precision Meeus Chapter 25 series (`280.46646`, `357.5291`, `0.016708617`, `1.9146`) — used for fast initial iterations and world-map pre-screening.

---

## 4. Lunar Ephemeris (`modcormh` / `FUN_004d99a0` — High Precision ELP 2000-85)

Implements **Chapront-Touzé & Chapront (1988) ELP 2000-85** using `elp.ode` (1,324 terms):

1. $T = (\text{JDE} - 2451545.0) / 36525.0$.
2. Evaluate all 12 blocks of `elp.ode` (4 each for Longitude $\lambda$, Latitude $\beta$, Distance $r$):
   - **Main blocks (7 columns):** Phase argument
     $$\theta = c_0 + c_1 T + c_2 \cdot 10^{-4} T^2 + c_3 \cdot 10^{-6} T^3 + c_4 \cdot 10^{-8} T^4 \quad (\text{degrees})$$
     summed with $\sin\theta$ for $\lambda, \beta$ and $\cos\theta$ for $r$.
   - **Perturbation blocks (4 columns):** Phase $\theta = c_0 + c_1 T$, summed for $T^0$, $T^1$, and $T^2$ perturbation tiers.
3. Add mean lunar longitude $W_1$ (degrees) and mean distance (km):
   $$W_1 = 218.31665 + 481267.88134\,T - 13.268\times 10^{-4}\,T^2 + 1.8561\times 10^{-6}\,T^3 - 1.534\times 10^{-8}\,T^4$$
   $$r_0 = 385000.57\text{ km}$$
4. Apply ELP 2000-85 planetary/secular/precession corrections (`-0.00019524`, `-1.059e-05`, `-1.754e-05`, `+0.0708` with `477198.9` and `183.3`), then add nutation $\Delta\psi$ (`modobliquity`).
5. **Precision Tiers:** `modcormh` (`elp.ode`), `modcormm` / `modcorml` (`FUN_004a5960`, Meeus Chap. 47 using `mterm.ode` lines 64–183), and `modcormvl` (very-low precision for fast world-map sweeps).

---

## 5. Topocentric Parallax, Semi-Diameter & Equatorial Conversion (`modecltopo` / `FUN_004df7f0`)

Implements **Meeus, Chapter 40**:
- **Equatorial Horizontal Parallax:**
  - General / Moon: $\sin\pi = 6378.137 / \Delta_{\text{km}}$ (WGS84 equatorial radius `6378.137` km).
  - Sun: $\pi_\odot = 8.794'' / R_{\text{AU}}$ (`0.0024427778°` at 1 AU).
- **Semi-Diameter:**
  - Moon: $\sin s = 0.2725076 \cdot \sin\pi$ (IAU 1976 lunar radius ratio $k = 0.2725076$).
  - Sun: $s = 0.26656389^\circ / R_{\text{AU}}$ ($959.63''$ at 1 AU).
- **Topocentric Correction:** Uses $\rho\sin\phi', \rho\cos\phi'$ from `modearthglobe` and Apparent Sidereal Time from `modsiderial` to shift geocentric $(\alpha, \delta, \Delta)$ to topocentric $(\alpha', \delta', \Delta')$.

---

## 6. Atmospheric Refraction

### 6.1 Primary Model: Hohenkerk & Sinclair (`ModRefractionNew` / `FUN_00524010` + 5 helpers)
Exact implementation of **Hohenkerk & Sinclair (1985), NAO Technical Notes 59 & 63 / *Explanatory Supplement to the Astronomical Almanac* (1992) §3.281** (equivalent to SLALIB `slaRefro`):
- **Inputs:** Observed zenith distance (or altitude), observer latitude $\phi$, elevation $H$ (m), temperature $T$ (°C, default `10`), pressure $P$ (mbar, default `1010`), relative humidity (`60%`), tropospheric lapse rate $\alpha$ (`0.0065` K/m), optical wavelength.
- **Physical Constants Verified in Binary:**
  - Universal gas constant $R = 8314.32\text{ J/(kmol}\cdot\text{K)}$
  - Molecular weight of dry air $M_d = 28.9644$
  - Surface gravity $g = 9.784 \cdot (1 - 0.0026\cos 2\phi - 2.8\times 10^{-7} H)\text{ m/s}^2$
  - Optical refractivity constants: $287.6155$, $1.62887$, $0.00027315$, $1013.25\text{ mbar}$, $273.15\text{ K}$
  - Adaptive Simpson integration across troposphere (`FUN_00526eb0`) and stratosphere (`FUN_00527350`) to tolerance $10^{-8}/2$ rad.

### 6.2 Legacy / Fast Model (`modrefraction` / `FUN_00523150`)
Standard **Bennett (1982)** formula (Meeus eq. 16.4), used where fast approximate refraction is sufficient:
$$R = \frac{1}{\tan\!\left(\left(h + \frac{7.31}{h + 4.4}\right)\frac{\pi}{180}\right)} \quad (\text{arcminutes})$$
