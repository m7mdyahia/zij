# Prayer Times, Rise/Transit/Set & High-Latitude Domain Specification

Formulated from Meeus *Astronomical Algorithms*, Montenbruck & Pfleger *Astronomy on the Personal Computer*, Hohenkerk & Sinclair (1985), and regional Islamic jurisprudence standards, benchmarked against *Accurate Times 5.7*.

---

## 1. Event Altitude Thresholds ($h_0$)

| Event | Target Altitude $h_0$ | Notes |
|---|---|---|
| **Fajr** (Astronomical Twilight Start) | $-\alpha_{\text{Fajr}}$ (default $-18^\circ$) | Optionally subtracts elevation dip if `chkelefaj` is checked |
| **Shuroq** (Sunrise) & **Maghrib** (Sunset) | $-s_\odot - R(0) - \text{dip}(H)$ | $s_\odot$ = solar semi-diameter ($\approx 0.26656389^\circ / R_{\text{AU}}$); $R(0)$ = atmospheric refraction at horizon via `ModRefractionNew` (Hohenkerk & Sinclair) |
| **Dhuhr** (Solar Transit) | Local Hour Angle $H = 0^\circ$ | Upper culmination; highest precision ($\le 0.03\text{ s}$) |
| **Asr** (Standard / Shafi'i) | $\arctan\!\left(\frac{1}{1 + \tan|\phi - \delta|}\right) - R(h_{\text{Asr}})$ | Refraction $R(h_{\text{Asr}}) = \frac{1.02}{\tan\!\left((h + \frac{10.3}{h + 5.11})\frac{\pi}{180}\right)} / 60^\circ$ (Saemundsson) |
| **Asr** (Hanafi) | $\arctan\!\left(\frac{1}{2 + \tan|\phi - \delta|}\right) - R(h_{\text{Asr}})$ | Same refraction correction |
| **Isha** (Astronomical Twilight End) | $-\alpha_{\text{Isha}}$ (default $-18^\circ$) | Optionally subtracts elevation dip if `chkelefaj` is checked |
| **Moonrise / Moonset** | $\pi_{\text{Moon}} - s_{\text{Moon}} - R(0) - \text{dip}(H)$ | Uses topocentric lunar parallax & semi-diameter |

### Legacy Elevation Dip Formula (*Accurate Times 5.7* Parity)
$$\text{dip}(H) = 0.02916666 \cdot \sqrt{H_{\text{meters}}} \quad (\text{degrees}, \text{ i.e. } 1.75'\sqrt{H})$$
Applied to rise/set when `chkeleset` is enabled, and to Fajr/Isha when `chkelefaj` is enabled.

---

## 2. Root-Finding & Quadratic Interpolation

1. Scans the local 24-hour day in discrete time steps ($\Delta t = 1/24\text{ day}$ or finer).
2. Evaluates apparent altitude $y(t) = h(t) - h_0$ over consecutive 3-point windows $(y_{-1}, y_0, y_{+1})$.
3. Refines brackets via Montenbruck & Pfleger (*Astronomy on the Personal Computer*) quadratic interpolation / Brent root-finding:
   - Fits parabola $y(x) = a x^2 + b x + c$ with $a = \frac{1}{2}(y_{-1} + y_{+1}) - y_0$, $b = \frac{1}{2}(y_{+1} - y_{-1})$, $c = y_0$.
   - Finds zero crossings $x \in [-1, +1]$ and extremum $x_e = -b / (2a)$.
4. Refines each candidate event time iteratively using `ModRefractionNew` (Hohenkerk & Sinclair) and high-precision Sun/Moon coordinates.
5. **Status markers when no crossing occurs:**
   - `Up` / `Down`: Body remains continuously above / below horizon.
   - `Bright` / `Dark`: Sky remains continuously above / below twilight angle (no Fajr/Isha).
   - `----`: No event occurs on that calendar day (e.g., Moonrise/Moonset skipping a day).

---

## 3. City Diameter, Offsets, Rounding & High-Latitude Fallback

- **City Diameter ($D_{\text{km}}$):**
  - User enters the **western** edge longitude of the city and its east–west diameter $D_{\text{km}}$.
  - **Fajr & Shuroq** are shifted eastward by $\Delta\lambda = \frac{D_{\text{km}}}{111.32 \cos\phi}$ degrees (eastern edge of city).
  - **Dhuhr, Asr, Maghrib & Isha** use the western edge longitude.
- **Manual Minute Adjustments:**
  - `Fajr -= sub_fajr`, `Shuroq -= sub_shuroq`
  - `Dhuhr += add_dhuhr`, `Asr += add_asr`, `Maghrib += add_maghrib`
- **Rounding (*Accurate Times 5.7* Rule):**
  - In `hh:mm` mode, rounds up to the next minute when seconds $\ge 29.5\text{ s}$.
- **High-Latitude Alternative Prayer Times (`chkhl`):**
  - When Fajr or Isha disappears at high latitudes ($|\phi| > 48^\circ$), falls back to the **2009 Muslim World League (MWL)** method (nearest-latitude / `48°` equivalent ratio scaling documented in `help.txt` / ICOP 2009 paper).
