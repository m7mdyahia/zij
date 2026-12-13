# ICOP Crescent Observation Results — English SQLite Dataset

This directory contains a complete English SQLite archive of the **Islamic Crescents' Observation Project (ICOP)** monthly crescent sighting results scraped from the **International Astronomical Center (IAC)** at [`https://astronomycenter.net/res.html?l=en`](https://astronomycenter.net/res.html?l=en).

## Directory Contents

| File | Description |
| --- | --- |
| `icop_results.db` | Normalized SQLite 3 database (~12.7 MB) containing all scraped months, observation reports, image URLs, official first-day announcements, and Odeh visibility maps. |
| `scrape_icop.py` | Reproducible Python 3 scraper and parser used to build `icop_results.db` from `astronomycenter.net` (requires only `beautifulsoup4` and Python stdlib). |
| `README.md` | This explanatory guide covering schema, coverage, data caveats, and example SQL queries. |

---

## Dataset Coverage & Summary Statistics

- **Source Index:** `https://astronomycenter.net/res.html?l=en`
- **Hijri Range:** `1419 AH` – `1448 AH` (30 Hijri years, **360** monthly index entries)
- **Gregorian Observation Date Range:** `2000-10-27` to `2026-12-10`
- **Scraped:** `2026-12-13` (UTC)

### Record Counts

| Table | Rows | Notes |
| --- | ---: | --- |
| `months` | 360 | 218 modern structured pages, 134 legacy HTML pages, 8 pre-launch unavailable months (`1419 AH` months 1–8). |
| `observations` | 10,555 | **8,962** waxing (new) crescent + **1,593** waning (old) crescent reports across **92** countries and **737** distinct observers. |
| `observation_images` | 8,255 | Attached crescent and horizon photographs across **4,477** observation reports. |
| `official_first_days` | 6,496 | Official first-day-of-month announcements across **163** countries/regions (0 missing dates). |
| `visibility_maps` | 1,124 | Odeh criterion global visibility map GIFs embedded in the monthly prediction sections. |
| `metadata` | 10 | Key-value provenance and scrape summary metadata. |

### Two Historical Page Formats

The ICOP archive spans two distinct website eras, both parsed into the same unified schema (identified via `months.page_format` and `observations.source_format`):

1. **Modern Structured Era (`modern_obs`, `1430 AH` month 11 – `1448 AH` month 12; 218 months):**
   - **7,508 observations** (`6,077` waxing, `1,431` waning) and **4,201 official first-day records**.
   - 100% structured extraction with zero missing dates, countries, observers, times of observation, sky/atmospheric conditions, or optical-aid statuses.
   - Includes **Universal Hejric Calendar (UHC)** Eastern and Western region start dates (`213` months).

2. **Legacy HTML Era (`legacy_html`, `1419 AH` month 9 – `1430 AH` month 10; 134 months):**
   - **3,047 observations** (`2,885` waxing, `162` waning) and **2,295 official first-day records**.
   - The earliest 24 legacy months (`ram19`–`raj21`, Dec 1998 – Oct 2000) contain official first-day announcements and narrative commentary rather than individual country observation bullets; individual observation reports begin in `sha21` (Oct 2000).
   - Legacy reports are free-form English narratives; `result`, `observer_name`, `sky_condition`, `atmospheric_condition`, and optical-aid statuses are inferred where stated in the text (with full original text preserved in `summary_text`).

3. **Unavailable Pre-Launch Months (`unavailable`, `1419 AH` months 1–8; 8 months):**
   - `muh19` through `sha19` are listed in the `res.html` table but redirect to the IAC homepage because ICOP began publishing results in Ramadan `1419 AH`. They are retained in `months` with `has_data = 0`.

### Observation Breakdown (Modern Structured Era, `n = 7,508`)

- **Overall Result:** `Not Seen` (3,346), `Seen` (3,145), `Photographed` (644), `Seen by others` (373).
- **Time of Observation:** `After sunset` (5,511), `Before sunrise` (1,272), `Before sunset` (566), `After sunrise` (159).
- **Sky Condition:** `partly cloudy` (3,306), `clear` (3,116), `totally cloudy` (1,086).
- **Atmospheric Condition:** `clear` (3,060), `hazy` (2,803), `very hazy` (901), `superb` (744).
- **Optical Aid Status:**
  - Naked eye: `not seen` (3,514), `seen` (2,741), `not sought` (1,253)
  - Binocular: `not sought` (4,473), `not seen` (1,596), `seen` (1,439)
  - Telescope: `not sought` (5,762), `not seen` (948), `seen` (798)
  - CCD Imaging: `not sought` (5,774), `seen` (1,320), `not seen` (414)

### Top 10 Countries by Observation Count (All Eras)

Algeria (847), Indonesia (797), Saudi Arabia (773), Iran (754), United States (665), Nigeria (645), Morocco (577), United Kingdom (476), United Arab Emirates (437), Germany (414).

---

## Database Schema

### 1. `months`

One row per Hijri month listed on `res.html?l=en` (chronologically ordered).

| Column | Type | Description |
| --- | --- | --- |
| `id` | `INTEGER PK` | Surrogate primary key. |
| `slug` | `TEXT UNIQUE` | Source filename stem (e.g. `ram46`, `shw45`, `muh19`). |
| `hijri_year` | `INTEGER` | Hijri year (`1419`–`1448`). |
| `hijri_month` | `INTEGER` | Hijri month number (`1` = Muharram … `12` = Dhu al-Hijjah). |
| `hijri_month_name` | `TEXT` | Standardized English month name (e.g. `Rabi' al-Awwal`, `Ramadan`). |
| `source_month_label` | `TEXT` | Exact label from `res.html?l=en` (e.g. `Rabee' Al-Awwal`). |
| `source_url` | `TEXT` | Full English page URL (`https://astronomycenter.net/icop/<slug>.html?l=en`). |
| `page_title` | `TEXT` | Main heading on the monthly page. |
| `page_format` | `TEXT` | `modern_obs`, `legacy_html`, or `unavailable`. |
| `has_data` | `INTEGER` | `1` if the monthly page exists, `0` otherwise. |
| `conjunction_date` | `TEXT` | Geocentric conjunction (New Moon) date in ISO `YYYY-MM-DD` (351 months populated). |
| `conjunction_time_ut` | `TEXT` | Geocentric conjunction time in `HH:MM` UT. |
| `conjunction_raw` | `TEXT` | Raw conjunction sentence from the page. |
| `uhc_eastern_first_day` | `TEXT` | Universal Hejric Calendar first day (Eastern Region), ISO `YYYY-MM-DD`. |
| `uhc_western_first_day` | `TEXT` | Universal Hejric Calendar first day (Western Region), ISO `YYYY-MM-DD`. |
| `earliest_sighting_note` | `TEXT` | Earliest-sighting summary banner from legacy pages, if present. |
| `last_updated_raw` | `TEXT` | "Last Updated" timestamp string from legacy pages, if present. |
| `waxing_observation_count` | `INTEGER` | Count of waxing crescent observations for this month. |
| `waning_observation_count` | `INTEGER` | Count of waning crescent observations for this month. |
| `official_first_day_count` | `INTEGER` | Count of official first-day country records for this month. |

### 2. `observations`

Individual crescent sighting attempts (waxing and waning).

| Column | Type | Description |
| --- | --- | --- |
| `id` | `INTEGER PK` | Surrogate primary key. |
| `month_id` | `INTEGER FK` | References `months(id)`. |
| `crescent_phase` | `TEXT` | `'waxing'` (new crescent) or `'waning'` (old crescent). |
| `observation_date` | `TEXT` | Observation date in ISO `YYYY-MM-DD`. |
| `observation_date_raw` | `TEXT` | Original date heading text from HTML. |
| `country` | `TEXT` | Normalized English country name. |
| `city` | `TEXT` | City name (populated on modern pages; may be Arabic script if entered that way by the observer). |
| `state_or_region` | `TEXT` | State / governorate / province (populated on modern pages). |
| `observer_name` | `TEXT` | Observer name (with title, e.g. `Dr. ...`, `Eng. ...`, `Mr. ...`). |
| `report_number` | `INTEGER` | 1-based report index within date + country. |
| `time_of_observation` | `TEXT` | `After sunset`, `Before sunset`, `Before sunrise`, `After sunrise`, or `NULL` (legacy). |
| `result` | `TEXT` | `Seen`, `Not Seen`, `Photographed`, `Seen by others`, or `Unknown` (legacy narrative without explicit status). |
| `sky_condition` | `TEXT` | `clear`, `partly cloudy`, `totally cloudy`, `cloudy`, `rainy`, or `NULL`. |
| `atmospheric_condition` | `TEXT` | `superb`, `clear`, `hazy`, `very hazy`, or `NULL`. |
| `naked_eye_status` | `TEXT` | `seen`, `not seen`, `not sought`, or `NULL`. |
| `binocular_status` | `TEXT` | `seen`, `not seen`, `not sought`, or `NULL`. |
| `telescope_status` | `TEXT` | `seen`, `not seen`, `not sought`, or `NULL`. |
| `ccd_imaging_status` | `TEXT` | `seen`, `not seen`, `not sought`, or `NULL`. |
| `summary_text` | `TEXT` | Full English report sentence (modern) or full report text (legacy). |
| `observer_comment` | `TEXT` | Optional observer quote/comment (`<pre>` block on modern pages, quoted text on legacy pages). |
| `source_format` | `TEXT` | `modern_obs` or `legacy_html`. |
| `has_images` | `INTEGER` | `1` if one or more images are linked in `observation_images`, else `0`. |

### 3. `observation_images`

| Column | Type | Description |
| --- | --- | --- |
| `id` | `INTEGER PK` | Surrogate primary key. |
| `observation_id` | `INTEGER FK` | References `observations(id)`. |
| `image_url` | `TEXT` | Full-resolution image URL on `astronomycenter.net`. |
| `thumbnail_url` | `TEXT` | Optional thumbnail URL (`_100x100.png` on modern pages). |

### 4. `official_first_days`

| Column | Type | Description |
| --- | --- | --- |
| `id` | `INTEGER PK` | Surrogate primary key. |
| `month_id` | `INTEGER FK` | References `months(id)`. |
| `first_day_date` | `TEXT` | Announced first day of the Hijri month in ISO `YYYY-MM-DD`. |
| `first_day_date_raw` | `TEXT` | Original date heading text from HTML. |
| `country` | `TEXT` | Normalized English country name. |
| `criterion_or_note` | `TEXT` | Optional parenthetical reason/note (common in legacy pages, e.g. `After 30 Days of Shaban`, `Claim of sighting`, `Followed Saudi`). |

### 5. `visibility_maps`

| Column | Type | Description |
| --- | --- | --- |
| `id` | `INTEGER PK` | Surrogate primary key. |
| `month_id` | `INTEGER FK` | References `months(id)`. |
| `crescent_phase` | `TEXT` | `'waxing'` or `'waning'`. |
| `map_date` | `TEXT` | Date shown on the map in ISO `YYYY-MM-DD` (where labeled). |
| `map_date_raw` | `TEXT` | Raw label text next to the map. |
| `image_url` | `TEXT` | Full URL of the visibility map GIF/image. |

### 6. `metadata` & Convenience Views

- `metadata(key, value)` stores dataset provenance and totals.
- `v_observations_full` joins `observations` with `months` so you can filter directly by `hijri_year`, `hijri_month_name`, `country`, `result`, etc.
- `v_official_first_days_full` joins `official_first_days` with `months` (including conjunction date/time).

---

## Data Notes & Caveats

1. **Free-Text Observer Fields:** Every page was scraped using the official English interface (`?l=en`), so all headers, structured observation sentences, statuses, and country names are in English. However, in the modern ICOP submission form, some observers entered their `city`, `state_or_region`, or free-text `observer_comment` (`<pre>`) in Arabic (or French/Indonesian). Those fields are preserved verbatim without lossy machine translation.
2. **Country Name Normalization:** Common legacy abbreviations and typos (`USA`, `UK`, `UAE`, `Saudi`, `Bahrian`, `Tunis`, `Bosnia and Herzegovi`, `Cote dIvoire`, `Brunei`) are normalized to consistent English names (`United States`, `United Kingdom`, `United Arab Emirates`, `Saudi Arabia`, `Bahrain`, `Tunisia`, `Bosnia and Herzegovina`, `Cote d'Ivoire`, `Brunei Darussalam`).
3. **Legacy `Unknown` Results:** In `legacy_html` reports (1419–1430 AH), 781 older free-form reports do not contain a standard `Seen`/`Not Seen` status prefix and are marked `result = 'Unknown'` with their complete original English text preserved in `summary_text`. For strict quantitative analysis (e.g. validating Odeh/Yallop crescent visibility models), filter `WHERE source_format = 'modern_obs'`.

---

## Example SQL Queries

### 1. Positive naked-eye waxing crescent sightings under clear/superb skies (modern era)

```sql
SELECT
    hijri_year,
    hijri_month_name,
    observation_date,
    country,
    city,
    observer_name,
    sky_condition,
    atmospheric_condition
FROM v_observations_full
WHERE source_format = 'modern_obs'
  AND crescent_phase = 'waxing'
  AND time_of_observation = 'After sunset'
  AND naked_eye_status = 'seen'
  AND sky_condition = 'clear'
ORDER BY observation_date DESC
LIMIT 25;
```

### 2. Sighting success rate by optical aid (waxing crescent, after sunset, modern era)

```sql
SELECT
    COUNT(*) AS total_reports,
    SUM(CASE WHEN naked_eye_status = 'seen' THEN 1 ELSE 0 END) AS naked_eye_seen,
    SUM(CASE WHEN binocular_status = 'seen' THEN 1 ELSE 0 END) AS binocular_seen,
    SUM(CASE WHEN telescope_status = 'seen' THEN 1 ELSE 0 END) AS telescope_seen,
    SUM(CASE WHEN ccd_imaging_status = 'seen' THEN 1 ELSE 0 END) AS ccd_seen
FROM observations
WHERE source_format = 'modern_obs'
  AND crescent_phase = 'waxing'
  AND time_of_observation = 'After sunset';
```

### 3. Official first day of Ramadan across countries for 1446 AH

```sql
SELECT
    first_day_date,
    COUNT(*) AS country_count,
    GROUP_CONCAT(country, ', ') AS countries
FROM v_official_first_days_full
WHERE hijri_year = 1446
  AND hijri_month = 9
GROUP BY first_day_date
ORDER BY first_day_date;
```

### 4. Observations with attached crescent photos in a specific country

```sql
SELECT
    v.observation_date,
    v.hijri_year,
    v.hijri_month_name,
    v.result,
    v.observer_name,
    i.image_url
FROM v_observations_full v
JOIN observation_images i ON i.observation_id = v.observation_id
WHERE v.country = 'Jordan'
  AND v.result IN ('Seen', 'Photographed')
ORDER BY v.observation_date DESC
LIMIT 20;
```

---

## Re-running or Updating the Database

To re-scrape fresh months from `astronomycenter.net` and rebuild `icop_results.db`:

```bash
python scrape_icop.py --db icop_results.db
```

By default, downloaded HTML files are cached in `.html_cache` next to the script (or specify `--cache-dir <path>` to reuse an existing cache).
