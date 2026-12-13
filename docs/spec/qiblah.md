# Phase 1.4.3b — Qiblah Direction, Qiblah Time & Qiblah World Map Specification

Extracted directly from `frmqib` (`FUN_004c4560`) and `frmqmap`.

---

## 1. Ka'bah Reference Coordinates (`FUN_004c4560` lines 1134 & 1197)

- **Latitude:** $\phi_K = 21.42263^\circ\text{ N}$ ($21^\circ 25' 21.47''\text{ N}$)
- **Longitude:** $\lambda_K = 39.8261167^\circ\text{ E}$ ($39^\circ 49' 34.02''\text{ E}$)

---

## 2. Qiblah Bearing Formula

Given observer latitude $\phi$ and longitude $\lambda$ (East positive, in radians):
$$\Delta\lambda = \lambda_K - \lambda$$
$$q = \operatorname{atan2}\!\Big(\sin(\Delta\lambda),\; \cos\phi \tan\phi_K - \sin\phi \cos(\Delta\lambda)\Big)$$
Normalized to $[0^\circ, 360^\circ)$ clockwise from True North (displayed to `0.1°` via `###0.0`).

---

## 3. Qiblah Time (Sun Azimuth & Shadow Alignment)

- **Sun at Qiblah (`optsun`):** Finds the local time on the selected date when the Sun's topocentric azimuth equals the Qiblah bearing $q$ (while the Sun is above the horizon, $h > 0^\circ$).
- **Sun's Shadow at Qiblah (`optsha`):** Finds the local time when the Sun's azimuth equals the opposite bearing $(q + 180^\circ) \bmod 360^\circ$ (so the shadow of a vertical gnomon points directly toward the Ka'bah).
- Solved using hourly altitude/azimuth stepping + interpolation over the daylight interval.

---

## 4. Qiblah World Map (`frmqmap`)

Displays worldwide Qiblah bearing bands color-coded by azimuth sector on a world map projection. In our modern Rust core (`astro-core::qiblah`), this grid can be computed dynamically at arbitrary resolution for any `(lon, lat)` grid in milliseconds.
