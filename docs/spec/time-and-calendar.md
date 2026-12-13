# Phase 1.4.1 — Time Scales, Delta T, Sidereal Time & Calendar Specification

All formulas and constants below were extracted directly from Ghidra-decompiled native x86 functions of `C:\Accurate Times\accu.exe` (`MSVBVM60.DLL`).

---

## 1. Calendar Date → Julian Day (`modjul` / `FUN_00491c10`)

Implements **Jean Meeus, *Astronomical Algorithms*, Chapter 7**:

Given `(year, month, day, hour)`:
1. $d = \text{day} + \text{hour} / 24.0$
2. If $\text{month} \in \{1, 2\}$:
   - $Y = \text{year} - 1$, $M = \text{month} + 12$
   - Else: $Y = \text{year}$, $M = \text{month}$
3. Gregorian calendar check (cutoff `1582-10-15`, hex `0x62e`, `10`, `0xf`):
   - If $(Y, M, d)$ is strictly after `1582-10-15` (i.e. $Y > 1582$, or $Y = 1582 \land M > 10$, or $Y = 1582 \land M = 10 \land d > 15$):
     $$A = \lfloor Y / 100 \rfloor, \quad B = 2 - A + \lfloor A / 4 \rfloor$$
   - Else (Julian calendar): $B = 0$
4. Julian Day:
   $$\text{JD} = \lfloor 365.25 (Y + 4716) \rfloor + \lfloor 30.6001 (M + 1) \rfloor + d + B - 1524.5$$

---

## 2. Julian Day → Calendar Date (`modjuc` / `FUN_00492170`)

Implements **Meeus, Chapter 7** inverse conversion:

Given $\text{JD}$:
1. $Z = \lfloor \text{JD} + 0.5 \rfloor$, $F = (\text{JD} + 0.5) - Z$
2. If $Z < 2299161$: $A = Z$
   Else:
   $$\alpha = \left\lfloor \frac{Z - 1867216.25}{36524.25} \right\rfloor, \quad A = Z + 1 + \alpha - \lfloor \alpha / 4 \rfloor$$
3. $B = A + 1524$
4. $C = \lfloor (B - 122.1) / 365.25 \rfloor$
5. $D = \lfloor 365.25 \cdot C \rfloor$
6. $E = \lfloor (B - D) / 30.6001 \rfloor$
7. $\text{day\_frac} = B - D - \lfloor 30.6001 \cdot E \rfloor + F$
8. $\text{month} = \text{if } E < 14 \text{ then } E - 1 \text{ else } E - 13$
9. $\text{year} = \text{if } \text{month} > 2 \text{ then } C - 4716 \text{ else } C - 4715$

---

## 3. Delta T ($\Delta T = \text{TDT} - \text{UT}$) (`moddeltat` / `FUN_004c9070`)

Implements **Espenak & Meeus (2006), *Five Millennium Canon of Solar Eclipses*** polynomial expressions verbatim, returning $\Delta T$ in **days** ($\Delta T_{\text{days}} = \Delta T_{\text{sec}} / 86400.0$).

### Decimal Year from JD
$$y = \frac{\text{JD} - 1721057}{365.2425}$$
*(Hex constant `0x1a42e1` = `1721057`.)*

### Piecewise Polynomials ($\Delta T$ in seconds)

| Year Range | Variable | Polynomial $\Delta T(y)$ (seconds) |
|---|---|---|
| $y < -500$ | $u = (y - 1820)/100$ | $-20 + 32 u^2$ |
| $-500 \le y < 500$ | $u = y / 100$ | $10583.6 - 1014.41 u + 33.78311 u^2 - 5.952053 u^3 - 0.1798452 u^4 + 0.022174192 u^5 + 0.0090316521 u^6$ |
| $500 \le y < 1600$ | $u = (y - 1000)/100$ | $1574.2 - 556.01 u + 71.23472 u^2 + 0.319781 u^3 - 0.8503463 u^4 - 0.005050998 u^5 + 0.0083572073 u^6$ |
| $1600 \le y < 1700$ | $t = y - 1600$ | $120 - 0.9808 t - 0.01532 t^2 + t^3 / 7129$ |
| $1700 \le y < 1800$ | $t = y - 1700$ | $8.83 + 0.1603 t - 0.0059285 t^2 + 0.00013336 t^3 - t^4 / 1174000$ |
| $1800 \le y < 1860$ | $t = y - 1800$ | $13.72 - 0.332447 t + 0.0068612 t^2 + 0.0041116 t^3 - 0.00037436 t^4 + 1.21272\times 10^{-5} t^5 - 1.699\times 10^{-7} t^6 + 8.75\times 10^{-10} t^7$ |
| $1860 \le y < 1900$ | $t = y - 1860$ | $7.62 + 0.5737 t - 0.251754 t^2 + 0.01680668 t^3 - 0.0004473624 t^4 + t^5 / 233174$ |
| $1900 \le y < 1920$ | $t = y - 1900$ | $-2.79 + 1.494119 t - 0.0598939 t^2 + 0.0061966 t^3 - 0.000197 t^4$ |
| $1920 \le y < 1941$ | $t = y - 1920$ | $21.20 + 0.84493 t - 0.076100 t^2 + 0.0020936 t^3$ |
| $1941 \le y < 1961$ | $t = y - 1950$ | $29.07 + 0.407 t - t^2 / 233 + t^3 / 2547$ |
| $1961 \le y < 1986$ | $t = y - 1975$ | $45.45 + 1.067 t - t^2 / 260 - t^3 / 718$ |
| $1986 \le y < 2005$ | $t = y - 2000$ | $63.86 + 0.3345 t - 0.060374 t^2 + 0.0017275 t^3 + 0.000651814 t^4 + 2.373599\times 10^{-5} t^5$ |
| $2005 \le y < 2050$ | $t = y - 2000$ | $62.92 + 0.32217 t + 0.005589 t^2$ |
| $2050 \le y < 2150$ | $u = (y - 1820)/100$ | $-20 + 32 u^2 - 0.5628 (2150 - y)$ |
| $y \ge 2150$ | $u = (y - 1820)/100$ | $-20 + 32 u^2$ |

### Cross-Check Against Golden `.out` Files
- `results.out` (`2026-12-13`, $y \approx 2026.956$): $75.67\text{ s} \to \mathbf{75.7\text{ s}}$ (exact match).
- `visib.out` (`2027-03-08`, $\text{JD} = 2461473.16650$): $\mathbf{75.81\text{ s}}$ (exact match to 0.01 s).
- `mresults.out` (`2022-07-11`, $y \approx 2022.52$): $\mathbf{73.0\text{ s}}$ (exact match).

---

## 4. Greenwich Apparent Sidereal Time (`modsiderial` / `FUN_004b96d0`)

Implements **Meeus, Chapter 12**:
1. Calls `modobliquity` (`FUN_004b9cb0`) for true obliquity $\varepsilon$ and nutation in longitude $\Delta\psi$.
2. Calls `moddeltat` (`FUN_004c9070`); when input is in Dynamical Time (TDT), subtracts $\Delta T_{\text{days}}$ to obtain $\text{JD}_{\text{UT}}$.
3. $T = (\text{JD}_{\text{UT}} - 2451545.0) / 36525.0$
4. Mean Sidereal Time at Greenwich (degrees):
   $$\theta_0 = 280.46061837 + 360.98564736629 \cdot (\text{JD}_{\text{UT}} - 2451545.0) + 0.000387933 \cdot T^2 - \frac{T^3}{38710000.0}$$
5. Apparent Sidereal Time (degrees):
   $$\theta = (\theta_0 + \Delta\psi \cdot \cos\varepsilon) \bmod 360^\circ \in [0^\circ, 360^\circ)$$

---

## 5. Hijri–Gregorian Tabular Conversion (`moddateconv` / `FUN_0050d8f0`)

Implements the **Fliegel & Van Flandern (1968) / Kuwaiti tabular Islamic calendar** algorithm (`GtoH` mode):

1. Compute integer Julian Day $J = \lfloor \text{JD}(\text{year}, \text{month}, \text{day}, 12\text{h}) \rfloor$.
2. $l = J - 1948440 + 10632$
3. $n = \lfloor (l - 1) / 10631 \rfloor$
4. $l = l - 10631 \cdot n + 354$
5. $j = \lfloor (10985 - l) / 5316 \rfloor \cdot \lfloor (50 \cdot l) / 17719 \rfloor + \lfloor l / 5670 \rfloor \cdot \lfloor (43 \cdot l) / 15238 \rfloor$
6. $l = l - \lfloor (30 - j) / 15 \rfloor \cdot \lfloor (17719 \cdot j) / 50 \rfloor - \lfloor j / 16 \rfloor \cdot \lfloor (15238 \cdot j) / 43 \rfloor + 29$
7. $m = \lfloor (24 \cdot l) / 709 \rfloor$
8. $d = l - \lfloor (709 \cdot m) / 24 \rfloor$
9. $y = 30 \cdot n + j - 30$

Month names (1–12):
- **English:** `Muharram`, `Safar`, `Rabeea' Awwal`, `Rabeea' Aakher`, `Jamada Aula`, `Jamada Aakherah`, `Rajab`, `Sha'ban`, `Ramadan`, `Shawwal`, `Dhul Kea'deh`, `Dhul Hejjah`.
- **Arabic:** `محرم`, `صفر`, `ربيع أول`, `ربيع الآخر`, `جمادى الأولى`, `جمادي الآخرة`, `رجب`, `شعبان`, `رمضان`, `شوال`, `ذو القعدة`, `ذو الحجة`.

---

## 6. Summer Time / DST Rule (`modsummer` / `FUN_00522090`)

Given current date $D = (\text{year}, m, d)$ and configured DST window $[S, E]$ for the same year:
- If DST is disabled → returns `0` hours.
- If $S \le E$ (Northern Hemisphere): active iff $S \le D \le E$ (`+1` hour).
- If $E < S$ (Southern Hemisphere, wrapping across New Year): active iff $D \ge S \lor D \le E$ (`+1` hour).
