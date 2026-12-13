# Phase 1.4.3e — Telescope Crescent Pointing & Precession Specification

Extracted directly from `frmtele` (`FUN_0051e340`, `FUN_005216c0`), `modaltazmequa` (`FUN_00522630`), and `modequinox2000` (`FUN_00523390`).

---

## 1. Crescent Limb Offset Calculation (`FUN_0051e340`)

1. Compute topocentric Sun and Moon equatorial $(\alpha, \delta)$ and horizontal $(h, A)$ coordinates (`modcorsh`, `modcormh`, `modaltazm`).
2. Guard checks:
   - If Moon altitude $h_m < 0^\circ$ → `"Moon is Below Horizon"` / `"Moon is Invisible"`.
3. **Position Angle of the Moon's Bright Limb ($\chi$, Meeus eq. 48.5):**
   $$\chi = \operatorname{atan2}\!\Big(\cos\delta_\odot \sin(\alpha_\odot - \alpha_m),\; \sin\delta_\odot \cos\delta_m - \cos\delta_\odot \sin\delta_m \cos(\alpha_\odot - \alpha_m)\Big)$$
4. **Parallactic Angle ($q$, Meeus eq. 14.1):**
   $$q = \operatorname{atan2}\!\Big(\sin H_m,\; \tan\phi \cos\delta_m - \sin\delta_m \cos H_m\Big)$$
   where $H_m$ is the Moon's local hour angle from `modsiderial`.
5. **Bright-Limb Zenith Angle:** $\gamma = \chi - q$ (angle of the illuminated crescent midpoint relative to the observer's zenith).
6. **Crescent Edge Coordinates:**
   - Shifts from the Moon's center $(h_m, A_m)$ by the Moon's topocentric semi-diameter $s_m$ along $\gamma$ to yield the exact crescent altitude and azimuth $(h_{\text{cres}}, A_{\text{cres}})$.
7. **Refraction Option (`optref` vs. `optair`):**
   - **Refracted (`optref`):** Adds atmospheric refraction (`modrefraction` / `FUN_00523150`) to Sun, Moon, and Crescent altitudes before converting back to equatorial coordinates via `modaltazmequa` (`FUN_00522630`).
   - **Airless (`optair`):** Leaves geometric/airless coordinates untouched (for GoTo telescopes that apply their own internal refraction model).

---

## 2. Precession JNow → J2000 (`modequinox2000` / `FUN_00523390`)

When `optj2000` is selected, precesses equatorial coordinates $(\alpha, \delta)$ from epoch of date (`JNow`) to `J2000.0` using **Meeus, Chapter 21 (rigorous IAU 1976 equatorial precession)**:

With $t = (2451545.0 - \text{JD}) / 36525.0$ (or $T$ from J2000.0):
$$\zeta = 2306.2181''\,t + 0.30188''\,t^2 + 0.017998''\,t^3$$
$$z = 2306.2181''\,t + 1.09468''\,t^2 + 0.018203''\,t^3$$
$$\theta = 2004.3109''\,t - 0.42665''\,t^2 - 0.041833''\,t^3$$
*(All 9 coefficients verified verbatim in `0x00523390.c` lines 132–219!)*

$$A = \cos\delta \sin(\alpha + \zeta)$$
$$B = \cos\theta \cos\delta \cos(\alpha + \zeta) - \sin\theta \sin\delta$$
$$C = \sin\theta \cos\delta \cos(\alpha + \zeta) + \cos\theta \sin\delta$$
$$\alpha_{2000} = \operatorname{atan2}(A, B) + z, \quad \delta_{2000} = \arcsin(C)$$

---

## 3. Crescent Orientation Preview (`FUN_005216c0`)

- Quantizes bright-limb orientation angle to 10° steps (`>= 355°` wraps to `"00"`).
- Appends `"h"` if Horizontal Flip (`chkflph`) is checked and `"v"` if Vertical Flip (`chkflpv`) is checked, loading `images\<deg>[h][v].gif`.
- In our modern UI, this preview will be rendered dynamically at the exact continuous angle and illuminated fraction using vector SVG/Canvas graphics.
