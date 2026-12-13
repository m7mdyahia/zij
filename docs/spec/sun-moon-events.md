# Phase 1.4.3c — Moon Phases & Moon Houses (*Manazil Al-Qamar*) Specification

Extracted from `frmphase` (`FUN_004cb8d0`, `FUN_004cea80`–`FUN_004d46b0`) and `frmcoor` (`help.txt` + `accu.exe` strings).

---

## 1. Moon Phases (`frmphase` / `FUN_004cb8d0` – `FUN_004d46b0`)

Implements **Meeus, Chapter 49** for initial approximation, followed by exact high-precision iterative refinement:

1. **Lunation Number $k$:**
   $$k \approx (\text{year} - 2000) \times 12.3685$$
   (`1236.85 / 100`, verified in `0x004cb8d0.c`).
   - New Moon (Conjunction): $k \in \mathbb{Z}$
   - First Quarter: $k + 0.25$
   - Full Moon: $k + 0.50$
   - Last Quarter: $k + 0.75$
2. **Initial JDE Estimate (`FUN_004cea80`–`FUN_004d46b0`):**
   - Evaluates the exact Meeus Chapter 49 periodic correction series (`-0.40720`, `+0.17241`, `-0.62801`, `-0.40614`, `+0.17302`, planetary arguments `A1..A14` in `FUN_004cf370`).
3. **Iterative Refinement (`FUN_004cb8d0`):**
   - Solves $\Delta\lambda(t) = \lambda_{\text{Moon}}(t) - \lambda_{\odot}(t) \equiv \phi_{\text{target}} \pmod{360^\circ}$ ($\phi_{\text{target}} \in \{0^\circ, 90^\circ, 180^\circ, 270^\circ\}$) to convergence tolerance **`1.5e-7` days** ($\approx 0.013\text{ s}$) using high-precision Solar (`modcorsh`) and Lunar (`modcormh`) coordinates.
   - Supports **Geocentric** and **Topocentric** phase evaluation, and **UT** vs. **TDT** output time scales (with automatic or manual $\Delta T$).

---

## 2. Moon Houses (*Manazil Al-Qamar*)

As documented in `help.txt` (added in v5.3.3, displayed in Moon Ephemeris `frmcoor`):
- Uses the **28 traditional Arabic Lunar Mansions (*Manazil Al-Qamar*)** with their **actual non-uniform ecliptic longitudes** (rather than uniform $360^\circ / 28 \approx 12.857^\circ$ or $13^\circ$ bins).
- Evaluated from the Moon's apparent ecliptic longitude $\lambda_{\text{Moon}}$ at each ephemeris timestamp; because house spans vary, the Moon may remain in one house on two successive days or traverse two houses in one day.
- Exact boundary table will be verified against `accu.exe` Moon Ephemeris output during Phase 1.5 golden-test capture.
