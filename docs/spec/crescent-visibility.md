# Crescent Visibility & World Map Domain Specification

Formulated from Odeh (2004), Yallop (1997), Caldwell & Laney (2001, SAAO), and Meeus *Astronomical Algorithms*, benchmarked against *Accurate Times 5.7*.

---

## 1. Fundamental Crescent Geometry

1. **Lag Time & Best Time:**
   - Waxing (New, Evening): $\text{Lag} = t_{\text{Moonset}} - t_{\text{Sunset}}$, $t_{\text{Best}} = t_{\text{Sunset}} + \frac{4}{9}\,\text{Lag}$.
   - Waning (Old, Morning): $\text{Lag} = t_{\text{Sunrise}} - t_{\text{Moonrise}}$, $t_{\text{Best}} = t_{\text{Sunrise}} - \frac{4}{9}\,\text{Lag}$.
2. **Elongation ($\psi$):**
   $$\cos\psi = \sin\delta_\odot \sin\delta_m + \cos\delta_\odot \cos\delta_m \cos(\alpha_\odot - \alpha_m)$$
3. **Phase Angle ($i$) & Illumination ($k$):**
   $$i = \operatorname{atan2}(R_{\text{km}} \sin\psi,\; \Delta_{\text{km}} - R_{\text{km}} \cos\psi), \quad 1\text{ AU} = 149{,}597{,}870.66\text{ km}$$
   $$k = \frac{1 + \cos i}{2}$$
4. **Topocentric Crescent Width ($W$, arcminutes):**
   $$W = \text{SD}_{\text{topo}}' \cdot (1 - \cos\psi)$$
   *(Evaluated at topocentric Best Time for Odeh/Yallop criteria.)*
5. **Relative Altitude ($\text{ARCV}$) & Relative Azimuth ($\text{DAZ}$):**
   $$\text{ARCV} = h_{\text{Moon}} - h_\odot, \quad \text{DAZ} = |A_{\text{Moon}} - A_\odot|$$
6. **Lunar Visual Magnitude (Meeus Ch. 48):**
   $$m = -12.73 + 0.026\,|i| + 4\times 10^{-9}\,i^4$$

---

## 2. Visibility Criteria

### 2.1 Universal Pre-Checks (All Criteria)
- **Red (Impossible):**
  - Waxing: $t_{\text{Moonset}} < t_{\text{Sunset}}$ OR topocentric conjunction occurs after $t_{\text{Sunset}}$.
  - Waning: $t_{\text{Moonrise}} > t_{\text{Sunrise}}$ OR topocentric conjunction occurs after $t_{\text{Sunrise}}$.
- **Cyan (Unknown):** High-latitude locations where no Moonset/Moonrise event occurs on the visibility day.

### 2.2 Odeh Criterion (2004)
Evaluated at topocentric **Best Time** with $\text{ARCV}$ (degrees) and $W$ (arcminutes):
$$V = \text{ARCV} - \Big(-0.1018\,W^3 + 0.7319\,W^2 - 6.3226\,W + 7.1651\Big)$$
- $V \ge 5.65$: **Green** — *Easily Visible by Naked Eye*
- $2.0 \le V < 5.65$: **Magenta** — *Visible With Optical Aid, Could Be Seen by Naked Eye*
- $-0.97 \le V < 2.0$: **Blue** — *Visible With Optical Aid Only*
- $V < -0.97$: **No Color** — *Not Visible Even With Optical Aid*

*(Cross-check against `visib.out` Shawwal 1448 AH, `08/03/2027`, Cairo: $\text{ARCV} = 2.555^\circ$, $W = 0.03'$, $V \approx -4.44$ → Not Visible Even With Optical Aid — exact match.)*

### 2.3 Yallop Criterion (1997)
Evaluated at topocentric **Best Time**:
$$q = \frac{\text{ARCV} - (11.8371 - 6.3226\,W + 0.7319\,W^2 - 0.1018\,W^3)}{10}$$
- $q > +0.216$: **Green** — *Easily Visible by Naked Eye*
- $+0.216 \ge q > -0.014$: **Yellow** — *Naked Eye at Perfect Conditions*
- $-0.014 \ge q > -0.160$: **Magenta** — *May Need Optical Aid*
- $-0.160 \ge q > -0.232$: **Blue** — *Need Optical Aid*
- $q \le -0.232$: **No Color** — *Not Possible*

### 2.4 SAAO Criterion (Caldwell & Laney 2001)
Evaluated at **Sunset (or Sunrise)** using the apparent refracted lower-limb Moon altitude $\text{DALT} = h_{\text{Moon, app}}(\text{sunset}) - \text{SD}$ vs. relative azimuth $\text{DAZ} = |A_{\text{Moon}} - A_\odot|$ (Caldwell & Laney 2001, *First Visibility of the Lunar Crescent*, Table 1, $\text{DAZ} \in [0^\circ, 21^\circ]$):
- $\text{DALT} \ge \text{DALT}_{\text{naked}}(\text{DAZ})$ (`8.19°` at `DAZ=0°` down to `4.33°` at `DAZ=21°`): **Green** — *Crescent Visibility is Possible (Naked Eye)*
- $\text{DALT}_{\text{naked}}(\text{DAZ}) - 1.90^\circ \le \text{DALT} < \text{DALT}_{\text{naked}}(\text{DAZ})$: **Blue** — *Crescent Visibility is Improbable (Optical Aid May Be Possible)*

---

## 3. World Map Rendering

- **Projection & Domain:** Equirectangular grid spanning Longitude $\lambda \in [-180^\circ, +180^\circ]$ and Latitude $\phi \in [-60^\circ, +60^\circ]$.
- **Modern Zij Implementation:** Computes the exact equirectangular visibility grid in parallel across CPU cores via `rayon` in `zij_core::hilal::world_map`, outputting a typed zone grid + continuous `V`/`q` heatmap for interactive canvas rendering in the desktop UI.
