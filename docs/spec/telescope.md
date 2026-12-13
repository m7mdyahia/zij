# Telescope Crescent Pointing & Precession Specification

Formulated from Meeus *Astronomical Algorithms* (Chapters 13, 14, 21, 48) and IAU 2006 / 2000A frame transformations.

---

## 1. Crescent Limb Offset Calculation

1. Compute topocentric Sun and Moon equatorial $(\alpha, \delta)$ and horizontal $(h, A)$ coordinates.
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
   - **Refracted:** Adds atmospheric refraction to Sun, Moon, and Crescent altitudes before converting back to equatorial coordinates.
   - **Airless:** Leaves geometric/airless coordinates untouched (for GoTo telescopes that apply their own internal refraction model).

---

## 2. Precession JNow → J2000

Project Zij uses full **IAU 2006 (P03) + IAU 2000B** GCRS ↔ True-of-Date transforms (`zij_core::frames::true_of_date_to_j2000_iau2006`). For reference, legacy IAU 1976 equatorial precession (Meeus, Chapter 21) uses:

With $t = (2451545.0 - \text{JD}) / 36525.0$ (or $T$ from J2000.0):
$$\zeta = 2306.2181''\,t + 0.30188''\,t^2 + 0.017998''\,t^3$$
$$z = 2306.2181''\,t + 1.09468''\,t^2 + 0.018203''\,t^3$$
$$\theta = 2004.3109''\,t - 0.42665''\,t^2 - 0.041833''\,t^3$$

$$A = \cos\delta \sin(\alpha + \zeta)$$
$$B = \cos\theta \cos\delta \cos(\alpha + \zeta) - \sin\theta \sin\delta$$
$$C = \sin\theta \cos\delta \cos(\alpha + \zeta) + \cos\theta \sin\delta$$
$$\alpha_{2000} = \operatorname{atan2}(A, B) + z, \quad \delta_{2000} = \arcsin(C)$$

---

## 3. Crescent Orientation Preview

- Renders the illuminated lunar disk and crescent bright-limb angle dynamically in SVG/Canvas at the exact continuous $\gamma = \chi - q$ orientation, with optional Horizontal/Vertical optical flip toggles.
