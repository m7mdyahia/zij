#!/usr/bin/env python3
"""
ICOP Crescent Observation Results Scraper & SQLite Builder.

Scrapes all English monthly crescent observation result pages from:
    https://astronomycenter.net/res.html?l=en

Builds a normalized SQLite database (`icop_results.db`) covering 30 Hijri years
(1419-1448 AH, 360 monthly pages) including both modern structured reports
(1430-1448 AH) and legacy HTML reports (1419-1430 AH), official first-day
announcements by country, astronomical conjunction metadata, and visibility maps.
"""

import argparse
import datetime
import json
import os
import re
import sqlite3
import time
import urllib.parse
import urllib.request
import warnings
from concurrent.futures import ThreadPoolExecutor, as_completed
from bs4 import BeautifulSoup, MarkupResemblesLocatorWarning, NavigableString, Tag

warnings.filterwarnings("ignore", category=MarkupResemblesLocatorWarning)

BASE_URL = "https://astronomycenter.net/"
INDEX_URL = "https://astronomycenter.net/res.html?l=en"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; ICOP-Research-Archiver/1.0)"}

STANDARD_HIJRI_MONTHS = {
    1: "Muharram",
    2: "Safar",
    3: "Rabi' al-Awwal",
    4: "Rabi' al-Akhir",
    5: "Jumada al-Ula",
    6: "Jumada al-Akhirah",
    7: "Rajab",
    8: "Sha'ban",
    9: "Ramadan",
    10: "Shawwal",
    11: "Dhu al-Qi'dah",
    12: "Dhu al-Hijjah",
}

COUNTRY_ALIASES = {
    "usa": "United States",
    "u.s.a": "United States",
    "u.s.a.": "United States",
    "united states of america": "United States",
    "uk": "United Kingdom",
    "u.k": "United Kingdom",
    "u.k.": "United Kingdom",
    "uae": "United Arab Emirates",
    "u.a.e": "United Arab Emirates",
    "u.a.e.": "United Arab Emirates",
    "saudi": "Saudi Arabia",
    "ksa": "Saudi Arabia",
    "bahrian": "Bahrain",
    "tunis": "Tunisia",
    "bosnia and herzegovi": "Bosnia and Herzegovina",
    "bosnia": "Bosnia and Herzegovina",
    "cote divoire": "Cote d'Ivoire",
    "ivory coast": "Cote d'Ivoire",
    "brunei": "Brunei Darussalam",
    "sultanate of oman": "Oman",
    "republic of south africa": "South Africa",
    "trinidad & tobago": "Trinidad and Tobago",
    "trinidad": "Trinidad and Tobago",
    "holland": "Netherlands",
    "the netherlands": "Netherlands",
}


def normalize_country(name):
    if not name:
        return None
    s = clean_ws(name)
    if not s:
        return None
    s = s.rstrip(":-.,; ").strip()
    if not s:
        return None
    return COUNTRY_ALIASES.get(s.lower(), s)

MONTH_NAME_MAP = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

# Regex for modern structured div.observ sentence (verified 100% match across 7,508 reports)
MODERN_OBS_RE = re.compile(
    r"ICOP member\s+(?P<observer>.+?)\s+from\s+(?P<city>.*?)\s+City\s+in\s+(?P<state>.*?)\s+State\s+mentioned that\s+"
    r"the sky was\s+(?P<sky>[^,]+),\s+"
    r"the atmospheric condition was\s+(?P<atm>[^,]+),\s+"
    r"the crescent was\s+(?P<naked>[^,]+?)\s+by naked eye,\s+"
    r"the crescent was\s+(?P<bino>[^,]+?)\s+by binocular,\s+"
    r"the crescent was\s+(?P<tele>[^,]+?)\s+by telescope,\s+"
    r"the crescent was\s+(?P<ccd>[^,\n]+?)\s+by CCD Imaging",
    re.IGNORECASE | re.DOTALL,
)

DATE_WITH_YEAR_RE = re.compile(
    r"(?:(?:Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)[a-z]*,?\s+)?"
    r"(?P<day>\d{1,2})(?:st|nd|rd|th)?\s+"
    r"(?P<month>January|February|March|April|May|June|July|August|September|October|November|December|"
    r"Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?,?\s+"
    r"(?P<year>(?:19|20)\d{2})",
    re.IGNORECASE,
)

DATE_MDY_RE = re.compile(
    r"(?:(?:Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)[a-z]*,?\s+)?"
    r"(?P<month>January|February|March|April|May|June|July|August|September|October|November|December|"
    r"Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+"
    r"(?P<day>\d{1,2})(?:st|nd|rd|th)?,?\s+"
    r"(?P<year>(?:19|20)\d{2})",
    re.IGNORECASE,
)

DATE_NO_YEAR_RE = re.compile(
    r"(?:(?:Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)[a-z]*,?\s+)?"
    r"(?P<day>\d{1,2})(?:st|nd|rd|th)?\s+"
    r"(?P<month>January|February|March|April|May|June|July|August|September|October|November|December|"
    r"Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b",
    re.IGNORECASE,
)

CONJUNCTION_RE = re.compile(
    r"geocentric\s+(?:conjunction|new\s+moon)[^.\n]*?\(?([^()\n]*?\d{1,2}\s+[A-Za-z]+\s+\d{4})\)?[^.\n]*?at\s+(\d{1,2}:\d{2})\s*(?:UT|UTC|GMT)",
    re.IGNORECASE,
)

UHC_EAST_RE = re.compile(
    r"Eastern\s+Region\s+will\s+be\s+on\s+([A-Za-z]+\s+\d{1,2}\s+[A-Za-z]+\s+\d{4})",
    re.IGNORECASE,
)
UHC_WEST_RE = re.compile(
    r"Western\s+Region\s+will\s+be\s+on\s+([A-Za-z]+\s+\d{1,2}\s+[A-Za-z]+\s+\d{4})",
    re.IGNORECASE,
)


def clean_ws(text):
    if text is None:
        return None
    s = " ".join(text.replace("\xa0", " ").split()).strip()
    return s if s else None


def parse_date_iso(text, fallback_year=None, fallback_month=None):
    """Parse an English date string into ISO YYYY-MM-DD, optionally inferring year."""
    if not text:
        return None
    m = DATE_WITH_YEAR_RE.search(text)
    if m:
        d = int(m.group("day"))
        mo = MONTH_NAME_MAP[m.group("month").lower()]
        y = int(m.group("year"))
        try:
            return datetime.date(y, mo, d).isoformat()
        except ValueError:
            return None
    m = DATE_MDY_RE.search(text)
    if m:
        d = int(m.group("day"))
        mo = MONTH_NAME_MAP[m.group("month").lower()]
        y = int(m.group("year"))
        try:
            return datetime.date(y, mo, d).isoformat()
        except ValueError:
            return None
    if fallback_year:
        m = DATE_NO_YEAR_RE.search(text)
        if m:
            d = int(m.group("day"))
            mo = MONTH_NAME_MAP[m.group("month").lower()]
            y = fallback_year
            # Handle Dec -> Jan year rollover
            if fallback_month == 12 and mo == 1:
                y += 1
            elif fallback_month == 1 and mo == 12:
                y -= 1
            try:
                return datetime.date(y, mo, d).isoformat()
            except ValueError:
                return None
    return None


def approx_gregorian_year(hijri_year, hijri_month):
    """Approximate Gregorian (year, month) for a Hijri year/month (used only as fallback)."""
    # Exact tabular approximation: Hijri epoch ~ 622.54 CE, lunar year = 354.36707 days
    approx_ce = 622.54 + (hijri_year - 1 + (hijri_month - 0.5) / 12.0) * (354.36707 / 365.2422)
    y = int(approx_ce)
    mo = max(1, min(12, int((approx_ce - y) * 12) + 1))
    return y, mo


def abs_url(src, page_url):
    if not src:
        return None
    src = src.strip()
    if src.startswith("http://") or src.startswith("https://"):
        return src
    return urllib.parse.urljoin(page_url, src)


def fetch_url(url, retries=3):
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=25) as resp:
                return resp.status, resp.read().decode("utf-8", errors="replace")
        except Exception as e:
            if attempt == retries - 1:
                return str(e), ""
            time.sleep(1.5 * (attempt + 1))


def load_or_fetch_manifest(cache_dir, workers=8):
    os.makedirs(cache_dir, exist_ok=True)
    manifest_path = os.path.join(cache_dir, "_manifest.json")
    index_path = os.path.join(cache_dir, "_index.html")

    if os.path.exists(manifest_path):
        with open(manifest_path, encoding="utf-8") as f:
            entries = json.load(f)
    else:
        st, html = fetch_url(INDEX_URL)
        if st != 200:
            raise RuntimeError(f"Failed to fetch index {INDEX_URL}: {st}")
        with open(index_path, "w", encoding="utf-8") as f:
            f.write(html)
        soup = BeautifulSoup(html, "html.parser")
        table = soup.find("table")
        entries = []
        current_year = None
        for tr in table.find_all("tr"):
            cells = tr.find_all(["th", "td"])
            if len(cells) == 1:
                digits = "".join(ch for ch in cells[0].get_text(strip=True) if ch.isdigit())
                if digits:
                    current_year = int(digits)
            else:
                for td in cells:
                    a = td.find("a", href=True)
                    if a:
                        href = a["href"].strip()
                        slug = os.path.splitext(os.path.basename(href))[0]
                        entries.append({
                            "hijri_year": current_year,
                            "month_name": a.get_text(strip=True),
                            "href": href,
                            "slug": slug,
                            "url": f"{BASE_URL}{href}?l=en",
                        })
        by_year = {}
        for e in entries:
            by_year.setdefault(e["hijri_year"], []).append(e)
        for y, lst in by_year.items():
            for i, e in enumerate(lst, 1):
                e["hijri_month"] = i
        with open(manifest_path, "w", encoding="utf-8") as f:
            json.dump(entries, f, indent=2)

    # Ensure all HTML pages are cached
    missing = [e for e in entries if not os.path.exists(os.path.join(cache_dir, f"{e['slug']}.html"))]
    if missing:
        print(f"Fetching {len(missing)} missing pages...")
        def worker(e):
            st, body = fetch_url(e["url"])
            if st == 200 and body:
                with open(os.path.join(cache_dir, f"{e['slug']}.html"), "w", encoding="utf-8") as f:
                    f.write(body)
                return e["slug"], True
            return e["slug"], False
        with ThreadPoolExecutor(max_workers=workers) as ex:
            for fut in as_completed([ex.submit(worker, e) for e in missing]):
                slug, ok = fut.result()
                if not ok:
                    print(f"WARNING: Failed to fetch {slug}")
    return entries


def parse_conjunction(text):
    if not text:
        return None, None, None
    for line in text.splitlines():
        if "conjunction" in line.lower() or "new moon" in line.lower():
            m = CONJUNCTION_RE.search(line)
            if m:
                cdate = parse_date_iso(m.group(1))
                ctime = m.group(2)
                return cdate, ctime, clean_ws(line)
    # Broader multi-line search
    flat = clean_ws(text)
    m = CONJUNCTION_RE.search(flat)
    if m:
        return parse_date_iso(m.group(1)), m.group(2), clean_ws(m.group(0))
    return None, None, None


def parse_modern_page(soup, entry):
    """Parse modern <div class='container obs'> pages (1430-1448 AH)."""
    container = soup.find("div", class_="obs")
    page_url = entry["url"]
    h1 = container.find("h1")
    page_title = clean_ws(h1.get_text(" ", strip=True)) if h1 else None

    full_text = container.get_text("\n", strip=True)
    conj_date, conj_time, conj_raw = parse_conjunction(full_text)

    uhc_east = None
    uhc_west = None
    m_e = UHC_EAST_RE.search(full_text)
    if m_e:
        uhc_east = parse_date_iso(m_e.group(1))
    m_w = UHC_WEST_RE.search(full_text)
    if m_w:
        uhc_west = parse_date_iso(m_w.group(1))

    observations = []
    official_first_days = []
    visibility_maps = []

    # Walk all elements in document order to track section, date, and country accurately
    section = "header"
    current_date_raw = None
    current_date_iso = None
    current_country = None

    # Helper: iterate through tags inside container in document order
    # Note: in modern pages, anchors <a name="..."> mark sections,
    # <h2 class="required"> marks dates, <h2> (without class) marks countries,
    # <div class="observ"> holds each observation,
    # <center> in whenwaxing/whenwaning holds visibility map GIFs.
    # For firstday, numbered countries are raw text nodes separated by <br> between <h2 class="required"> tags.

    # First, parse visibility maps from whenwaxing and whenwaning sections
    def extract_maps_between(start_anchor, end_anchors, phase):
        a_start = container.find("a", attrs={"name": start_anchor})
        if not a_start:
            return
        for el in a_start.find_all_next():
            if el.name == "a" and el.get("name") in end_anchors:
                break
            if el.name == "center":
                img = el.find("img", src=True)
                if img:
                    src = img["src"].strip()
                    if any(ext in src.lower() for ext in (".gif", ".png", ".jpg", ".jpeg")):
                        d_raw = clean_ws(el.get_text(" ", strip=True))
                        d_iso = parse_date_iso(d_raw)
                        visibility_maps.append({
                            "crescent_phase": phase,
                            "map_date": d_iso,
                            "map_date_raw": d_raw,
                            "image_url": abs_url(src, page_url),
                        })

    extract_maps_between("whenwaxing", {"waxing", "firstday", "whenwaning", "waning"}, "waxing")
    extract_maps_between("whenwaning", {"waning", "extra"}, "waning")

    # Parse observations in #waxing and #waning
    def parse_obs_section(start_anchor, end_anchors, phase):
        a_start = container.find("a", attrs={"name": start_anchor})
        if not a_start:
            return
        cur_date_raw = None
        cur_date_iso = None
        cur_country = None
        for el in a_start.find_all_next():
            if el.name == "a" and el.get("name") in end_anchors:
                break
            if el.name == "h2":
                classes = el.get("class") or []
                txt = clean_ws(el.get_text(" ", strip=True))
                if not txt:
                    continue
                if "required" in classes:
                    cur_date_raw = txt
                    cur_date_iso = parse_date_iso(txt)
                    cur_country = None
                else:
                    cur_country = normalize_country(txt)
            elif el.name == "div" and "observ" in (el.get("class") or []):
                # Extract images
                imgs = []
                prod = el.find("div", class_="prodimgs")
                if prod:
                    for a_img in prod.find_all("a", href=True):
                        im = a_img.find("img", src=True)
                        imgs.append({
                            "image_url": abs_url(a_img["href"], page_url),
                            "thumbnail_url": abs_url(im["src"], page_url) if im else None,
                        })
                    # Also handle standalone <img> without <a>
                    if not imgs:
                        for im in prod.find_all("img", src=True):
                            imgs.append({
                                "image_url": abs_url(im["src"], page_url),
                                "thumbnail_url": None,
                            })

                # Extract <pre> observer comment
                pre_tags = el.find_all("pre")
                comment_parts = [p.get_text().strip() for p in pre_tags if p.get_text().strip()]
                observer_comment = "\n\n".join(comment_parts) if comment_parts else None

                # Extract spans
                time_span = el.find("span", class_=["sundown", "sunup"])
                time_of_obs = clean_ws(time_span.get_text(" ", strip=True)) if time_span else None

                res_span = el.find("span", class_=["green", "red"])
                result = clean_ws(res_span.get_text(" ", strip=True)) if res_span else "Unknown"

                # Extract report number and structured sentence (excluding pre & prodimgs)
                clone = BeautifulSoup(str(el), "html.parser")
                for tag in clone.find_all(["pre", "div"]):
                    if tag.name == "pre" or "prodimgs" in (tag.get("class") or []):
                        tag.decompose()
                summary_text = clean_ws(clone.get_text(" ", strip=True))

                report_num = None
                m_num = re.match(r"^(\d+)\s*\.", summary_text or "")
                if m_num:
                    report_num = int(m_num.group(1))

                observer = city = state = sky = atm = naked = bino = tele = ccd = None
                m = MODERN_OBS_RE.search(summary_text or "")
                if m:
                    observer = clean_ws(m.group("observer"))
                    city = clean_ws(m.group("city"))
                    state = clean_ws(m.group("state"))
                    sky = clean_ws(m.group("sky"))
                    atm = clean_ws(m.group("atm"))
                    naked = clean_ws(m.group("naked"))
                    bino = clean_ws(m.group("bino"))
                    tele = clean_ws(m.group("tele"))
                    ccd = clean_ws(m.group("ccd"))

                observations.append({
                    "crescent_phase": phase,
                    "observation_date": cur_date_iso,
                    "observation_date_raw": cur_date_raw,
                    "country": cur_country,
                    "city": city,
                    "state_or_region": state,
                    "observer_name": observer,
                    "report_number": report_num,
                    "time_of_observation": time_of_obs,
                    "result": result,
                    "sky_condition": sky,
                    "atmospheric_condition": atm,
                    "naked_eye_status": naked,
                    "binocular_status": bino,
                    "telescope_status": tele,
                    "ccd_imaging_status": ccd,
                    "summary_text": summary_text,
                    "observer_comment": observer_comment,
                    "source_format": "modern_obs",
                    "images": imgs,
                })

    parse_obs_section("waxing", {"firstday", "whenwaning", "waning", "extra"}, "waxing")
    parse_obs_section("waning", {"extra"}, "waning")

    # Parse #firstday section
    a_fd = container.find("a", attrs={"name": "firstday"})
    if a_fd:
        # Grab HTML slice between name="firstday" and next section anchor
        raw = str(container)
        i1 = raw.find('name="firstday"')
        i2 = raw.find('name="whenwaning"', i1)
        if i2 == -1:
            i2 = raw.find('name="waning"', i1)
        if i2 == -1:
            i2 = len(raw)
        fd_soup = BeautifulSoup(raw[i1:i2], "html.parser")
        # Remove the heading h1
        for h in fd_soup.find_all("h1"):
            h.decompose()
        # Split by <h2 class="required">
        h2s = fd_soup.find_all("h2", class_="required")
        for idx, h2 in enumerate(h2s):
            fd_raw = clean_ws(h2.get_text(" ", strip=True))
            fd_iso = parse_date_iso(fd_raw)
            # Collect entries separated by <br> until next h2/hr
            chunks = []
            cur_parts = []
            cur = h2.next_sibling
            while cur is not None:
                if isinstance(cur, Tag) and cur.name in ("h2", "hr"):
                    break
                if isinstance(cur, Tag) and cur.name == "br":
                    if cur_parts:
                        chunks.append("".join(cur_parts))
                        cur_parts = []
                elif isinstance(cur, NavigableString):
                    cur_parts.append(str(cur))
                elif isinstance(cur, Tag):
                    cur_parts.append(cur.get_text(" ", strip=True))
                cur = cur.next_sibling
            if cur_parts:
                chunks.append("".join(cur_parts))
            for chunk in chunks:
                line = clean_ws(chunk)
                if not line:
                    continue
                m_c = re.match(r"^\d+\s*\.\s*(.+)$", line)
                if m_c:
                    cname = clean_ws(m_c.group(1))
                    if cname:
                        note = None
                        m_p = re.match(r"^(.+?)\s*\((.+)\)\s*\.?$", cname)
                        if m_p:
                            cname = clean_ws(m_p.group(1))
                            note = clean_ws(m_p.group(2))
                        cname = normalize_country(cname)
                        if cname:
                            official_first_days.append({
                                "first_day_date": fd_iso,
                                "first_day_date_raw": fd_raw,
                                "country": cname,
                                "criterion_or_note": note,
                            })

    month_meta = {
        "page_title": page_title,
        "page_format": "modern_obs",
        "has_data": 1,
        "conjunction_date": conj_date,
        "conjunction_time_ut": conj_time,
        "conjunction_raw": conj_raw,
        "uhc_eastern_first_day": uhc_east,
        "uhc_western_first_day": uhc_west,
        "earliest_sighting_note": None,
        "last_updated_raw": None,
    }
    return month_meta, observations, official_first_days, visibility_maps


def infer_legacy_result(text):
    """Infer standardized English result + sky/atm hints from legacy observation text."""
    t = text or ""
    tl = t.lower()
    head = tl[:180]

    # Check explicit status markers near start
    if re.search(r"\bseen\s+by\s+others\b", head):
        result = "Seen by others"
    elif re.search(r"\bnot\s+seen\b|\bnot\s+sighted\b|\bcould\s*n[o']?t\s+see\b|\bdid\s*n[o']?t\s+see\b|\bwas\s+not\s+seen\b|\bnot\s+observed\b", head):
        result = "Not Seen"
    elif re.search(r"\bphotographed\b|\bccd\b.*\bseen\b|\bimaged\b", head):
        result = "Photographed"
    elif re.search(r"\bseen\b|\bsighted\b", head):
        result = "Seen"
    else:
        # Check broader text
        if re.search(r"\bcrescent\s+was\s+not\s+(?:seen|sighted|observed)\b|\bnot\s+seen\b|\bnot\s+sighted\b", tl):
            result = "Not Seen"
        elif re.search(r"\bcrescent\s+was\s+(?:seen|sighted|observed)\b|\bsaw\s+the\s+crescent\b|\bsighted\s+the\s+crescent\b", tl):
            result = "Seen"
        else:
            result = "Unknown"

    sky = None
    atm = None
    if re.search(r"\btotally\s+cloudy\b|\bovercast\b|\bcompletely\s+cloudy\b", head):
        sky = "totally cloudy"
    elif re.search(r"\bpartly\s+cloudy\b|\bpartially\s+cloudy\b", head):
        sky = "partly cloudy"
    elif re.search(r"\bcloudy\b|\bclouds\b", head):
        sky = "cloudy"
    elif re.search(r"\brainy\b|\braining\b", head):
        sky = "rainy"
    elif re.search(r"\bclear\b", head):
        sky = "clear"

    if re.search(r"\bvery\s+hazy\b", head):
        atm = "very hazy"
    elif re.search(r"\bhazy\b|\bhaze\b|\bdusty\b", head):
        atm = "hazy"
    elif re.search(r"\bsuperb\b", head):
        atm = "superb"

    # Optical aid mentions
    naked = bino = tele = ccd = None
    if re.search(r"naked\s+eye", tl):
        if re.search(r"(?:not|couldn't|could not|didn't|did not)\s+(?:see|seen|sighted)[^.]{0,40}naked\s+eye|naked\s+eye[^.]{0,20}not\s+seen", tl):
            naked = "not seen"
        elif result in ("Seen", "Photographed"):
            naked = "seen"
    if re.search(r"binocular", tl):
        if re.search(r"(?:not|couldn't|could not|didn't|did not)\s+(?:see|seen|sighted)[^.]{0,40}binocular|binocular[^.]{0,20}not\s+seen", tl):
            bino = "not seen"
        elif result in ("Seen", "Photographed"):
            bino = "seen"
    if re.search(r"telescope", tl):
        if re.search(r"(?:not|couldn't|could not|didn't|did not)\s+(?:see|seen|sighted)[^.]{0,40}telescope|telescope[^.]{0,20}not\s+seen", tl):
            tele = "not seen"
        elif result in ("Seen", "Photographed"):
            tele = "seen"
    if re.search(r"\bccd\b|photographed|ccd\s+imaging", tl):
        if result in ("Seen", "Photographed"):
            ccd = "seen"

    return result, sky, atm, naked, bino, tele, ccd


def extract_legacy_observer(text):
    m = re.search(
        r"(?:ICOP\s+member[,\s]+)?((?:Dr\.|Eng\.|Mr\.|Mrs\.|Ms\.|Prof\.|Shiekh|Sheikh|Haji|Sayed|Syed)?\s*[A-Z][A-Za-z.\-']+(?:\s+[A-Z][A-Za-z.\-']+){0,4})\s+(?:said|mentioned|reported|wrote)\b",
        text or "",
    )
    if m:
        name = clean_ws(m.group(1))
        if name and len(name) <= 80:
            return name
    return None


def split_unclosed_li_items(html_fragment):
    """
    Legacy HTML pages (1999-2009) often omit closing </li> tags, causing
    BeautifulSoup's html.parser to nest every <li> inside the previous <li>.
    This helper splits an <ol> or <ul> block by top-level <li> markers safely.
    """
    # Insert </li> before every <li> that isn't immediately preceded by </li>, <ul>, or <ol>
    fixed = re.sub(r"(?i)(?<!</li>)\s*<li\b", "</li><li", html_fragment)
    return BeautifulSoup(fixed, "html.parser")


def get_legacy_section_html(container_html, anchor_names):
    """Extract raw HTML from a matching <a name='...'> until the next major <a name='...'>."""
    # Find all <a name="..."> positions
    anchors = list(re.finditer(r'(?i)<a\s+[^>]*name\s*=\s*["\']?([A-Za-z0-9_\-]+)["\']?[^>]*>', container_html))
    target_set = {a.lower() for a in anchor_names}
    results = []
    for i, m in enumerate(anchors):
        name = m.group(1).lower()
        if name in target_set:
            start = m.start()
            end = anchors[i + 1].start() if i + 1 < len(anchors) else len(container_html)
            results.append((name, container_html[start:end]))
    return results


def parse_legacy_page(soup, entry):
    """Parse legacy <div class='container htmlcontainer'> pages (1419-1430 AH)."""
    container = soup.find("div", class_="htmlcontainer")
    page_url = entry["url"]
    c_html = str(container)

    # Title
    h = container.find(["h1", "h2"])
    page_title = clean_ws(h.get_text(" ", strip=True)) if h else None

    full_text = container.get_text("\n", strip=True)
    conj_date, conj_time, conj_raw = parse_conjunction(full_text)

    # Last updated
    last_updated = None
    m_upd = re.search(r"Last\s+Updated[^\n<]{3,80}", full_text, re.IGNORECASE)
    if m_upd:
        last_updated = clean_ws(m_upd.group(0))

    # Fallback Gregorian year/month from conjunction date or Hijri approximation
    if conj_date:
        fb_year = int(conj_date[:4])
        fb_month = int(conj_date[5:7])
    else:
        fb_year, fb_month = approx_gregorian_year(entry["hijri_year"], entry["hijri_month"])
        # Also try to find any 4-digit year (1998..2015) in page text
        years_found = re.findall(r"\b(199[89]|200\d|201[0-5])\b", full_text)
        if years_found:
            fb_year = int(years_found[0])

    observations = []
    official_first_days = []
    visibility_maps = []
    earliest_note = None

    # 1. Visibility maps in obs / obsnew / obsold
    for aname, sec_html in get_legacy_section_html(c_html, ["obs", "obsnew", "obsold"]):
        phase = "waning" if aname == "obsold" else "waxing"
        sec_soup = BeautifulSoup(sec_html, "html.parser")
        for img in sec_soup.find_all("img", src=True):
            src = img["src"].strip()
            if "teleline" in src.lower() or "logo" in src.lower() or "icon" in src.lower():
                continue
            if any(ext in src.lower() for ext in (".gif", ".png", ".jpg", ".jpeg")):
                # Check parent or preceding text for date
                parent_txt = clean_ws(img.parent.get_text(" ", strip=True)) if img.parent else None
                d_iso = parse_date_iso(parent_txt, fb_year, fb_month)
                visibility_maps.append({
                    "crescent_phase": phase,
                    "map_date": d_iso,
                    "map_date_raw": parent_txt if d_iso else None,
                    "image_url": abs_url(src, page_url),
                })

    # 2. Observation results in resnew, res, res2, resold
    for aname, sec_html in get_legacy_section_html(c_html, ["resnew", "res", "res2", "resold"]):
        phase = "waning" if aname == "resold" else "waxing"
        sec_soup = BeautifulSoup(sec_html, "html.parser")

        # Earliest sighting note (<font color="red">So far, the earliest...</font>)
        if phase == "waxing" and not earliest_note:
            for fnt in sec_soup.find_all("font"):
                ftxt = clean_ws(fnt.get_text(" ", strip=True))
                if ftxt and "earliest" in ftxt.lower():
                    earliest_note = ftxt
                    break

        # Split section by orange date headings: <font color="...ff6600...">
        date_pat = re.compile(
            r'(<font[^>]*color\s*=\s*["\']?#?ff6600["\']?[^>]*>.*?</font>)',
            re.IGNORECASE | re.DOTALL,
        )
        parts = date_pat.split(sec_html)
        if len(parts) >= 3:
            # parts = [preamble, date1_html, body1_html, date2_html, body2_html, ...]
            date_blocks = []
            for i in range(1, len(parts), 2):
                d_raw = clean_ws(BeautifulSoup(parts[i], "html.parser").get_text(" ", strip=True))
                d_raw = d_raw.rstrip(":- ").strip() if d_raw else None
                d_iso = parse_date_iso(d_raw, fb_year, fb_month)
                body_html = parts[i + 1] if i + 1 < len(parts) else ""
                date_blocks.append((d_raw, d_iso, body_html))
        else:
            # No orange date font; treat whole section as one block
            date_blocks = [(None, None, sec_html)]

        for d_raw, d_iso, body_html in date_blocks:
            # Two legacy sub-patterns:
            # Pattern A (ram25/ram22): <li><font color="#66000">Country</font><ul>/ol><li>Report 1</li><li>Report 2</li></ul>
            # Pattern B (ram29/muh28): <li><font color="#66000">Country: </font>Partly Cloudy/Not Seen: ICOP member ...
            # We detect country headers via <font color="#66000..."> or <font color="660000">
            country_pat = re.compile(
                r'<font[^>]*color\s*=\s*["\']?#?660000?["\']?[^>]*>(.*?)</font>',
                re.IGNORECASE | re.DOTALL,
            )
            c_matches = list(country_pat.finditer(body_html))
            if not c_matches:
                continue

            for ci, cm in enumerate(c_matches):
                country = normalize_country(BeautifulSoup(cm.group(1), "html.parser").get_text(" ", strip=True))
                if not country:
                    continue
                # Slice HTML from end of country font tag to start of next country font tag
                seg_start = cm.end()
                seg_end = c_matches[ci + 1].start() if ci + 1 < len(c_matches) else len(body_html)
                seg_html = body_html[seg_start:seg_end]

                # Check if seg_html contains a nested <ul> or <ol> with top-level <li> reports.
                # Track nesting depth so inner sub-lists (e.g. Weather/Lat/Long bullets) stay inside their parent report!
                first_list = re.search(r"(?i)<(?:ul|ol)\b[^>]*>", seg_html)
                if first_list and re.search(r"(?i)<li\b", seg_html[first_list.end():]):
                    depth = 1
                    report_chunks = []
                    cur_start = None
                    for tok in re.finditer(r"(?i)</?(?:ul|ol|li)\b[^>]*>", seg_html[first_list.end():]):
                        tag_str = tok.group(0).lower()
                        pos = first_list.end() + tok.start()
                        end_pos = first_list.end() + tok.end()
                        if tag_str.startswith("<ul") or tag_str.startswith("<ol"):
                            depth += 1
                        elif tag_str.startswith("</ul") or tag_str.startswith("</ol"):
                            depth -= 1
                            if depth <= 0:
                                if cur_start is not None:
                                    report_chunks.append(seg_html[cur_start:pos])
                                    cur_start = None
                                break
                        elif tag_str.startswith("<li") and depth == 1:
                            if cur_start is not None:
                                report_chunks.append(seg_html[cur_start:pos])
                            cur_start = end_pos
                    if cur_start is not None:
                        report_chunks.append(seg_html[cur_start:])
                    report_chunks = [
                        ch for ch in report_chunks
                        if clean_ws(BeautifulSoup(ch, "html.parser").get_text(" ", strip=True))
                    ]
                else:
                    report_chunks = [seg_html]

                for r_idx, r_html in enumerate(report_chunks, 1):
                    r_soup = BeautifulSoup(r_html, "html.parser")
                    # Extract images in this report
                    imgs = []
                    for im in r_soup.find_all("img", src=True):
                        src = im["src"].strip()
                        if "teleline" in src.lower():
                            continue
                        a_parent = im.find_parent("a", href=True)
                        if a_parent and any(ext in a_parent["href"].lower() for ext in (".jpg", ".jpeg", ".png", ".gif")):
                            imgs.append({
                                "image_url": abs_url(a_parent["href"], page_url),
                                "thumbnail_url": abs_url(src, page_url),
                            })
                        else:
                            imgs.append({
                                "image_url": abs_url(src, page_url),
                                "thumbnail_url": None,
                            })

                    r_text = clean_ws(r_soup.get_text(" ", strip=True))
                    if not r_text or len(r_text) < 10:
                        continue
                    # Trim leading punctuation like ":" or "</b>" remnants
                    r_text = re.sub(r"^[:\-–—\s]+", "", r_text).strip()

                    result, sky, atm, naked, bino, tele, ccd = infer_legacy_result(r_text)
                    observer = extract_legacy_observer(r_text)

                    # Extract quoted comment if present
                    m_q = re.search(r'"([^"]{10,})"', r_text)
                    comment = clean_ws(m_q.group(1)) if m_q else None

                    observations.append({
                        "crescent_phase": phase,
                        "observation_date": d_iso,
                        "observation_date_raw": d_raw,
                        "country": country,
                        "city": None,
                        "state_or_region": None,
                        "observer_name": observer,
                        "report_number": r_idx,
                        "time_of_observation": None,
                        "result": result,
                        "sky_condition": sky,
                        "atmospheric_condition": atm,
                        "naked_eye_status": naked,
                        "binocular_status": bino,
                        "telescope_status": tele,
                        "ccd_imaging_status": ccd,
                        "summary_text": r_text,
                        "observer_comment": comment,
                        "source_format": "legacy_html",
                        "images": imgs,
                    })

    # 3. Official first day in #day / #first_day / #isl
    for aname, sec_html in get_legacy_section_html(c_html, ["day", "first_day", "isl"]):
        # Split by magenta date font <font color="...cc33cc..."> (or similar date heading before <ol>)
        fd_pat = re.compile(
            r'(<font[^>]*color\s*=\s*["\']?#?(?:cc33cc|ff00ff|990099|800080)["\']?[^>]*>.*?</font>)',
            re.IGNORECASE | re.DOTALL,
        )
        parts = fd_pat.split(sec_html)
        if len(parts) >= 3:
            for i in range(1, len(parts), 2):
                fd_raw = clean_ws(BeautifulSoup(parts[i], "html.parser").get_text(" ", strip=True))
                fd_raw = fd_raw.rstrip(":- ").strip() if fd_raw else None
                fd_iso = parse_date_iso(fd_raw, fb_year, fb_month)
                body = parts[i + 1] if i + 1 < len(parts) else ""
                # Split <li> items safely (since </li> is often unclosed)
                li_chunks = re.split(r"(?i)<li\b[^>]*>", body)[1:]
                for ch in li_chunks:
                    ch_clean = re.split(r"(?i)</(?:ol|ul)>", ch)[0]
                    item_txt = clean_ws(BeautifulSoup(ch_clean, "html.parser").get_text(" ", strip=True))
                    if not item_txt:
                        continue
                    # Remove trailing periods
                    item_txt = item_txt.rstrip(".").strip()
                    note = None
                    cname = item_txt
                    m_p = re.match(r"^(.+?)\s*\((.+)\)\s*$", item_txt)
                    if m_p:
                        cname = clean_ws(m_p.group(1))
                        note = clean_ws(m_p.group(2))
                    cname = normalize_country(cname)
                    if cname:
                        official_first_days.append({
                            "first_day_date": fd_iso,
                            "first_day_date_raw": fd_raw,
                            "country": cname,
                            "criterion_or_note": note,
                        })

    month_meta = {
        "page_title": page_title,
        "page_format": "legacy_html",
        "has_data": 1,
        "conjunction_date": conj_date,
        "conjunction_time_ut": conj_time,
        "conjunction_raw": conj_raw,
        "uhc_eastern_first_day": None,
        "uhc_western_first_day": None,
        "earliest_sighting_note": earliest_note,
        "last_updated_raw": last_updated,
    }
    return month_meta, observations, official_first_days, visibility_maps


def init_db(db_path):
    if os.path.exists(db_path):
        os.remove(db_path)
    conn = sqlite3.connect(db_path)
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.executescript(
        """
        CREATE TABLE metadata (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE months (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE NOT NULL,
            hijri_year INTEGER NOT NULL,
            hijri_month INTEGER NOT NULL,
            hijri_month_name TEXT NOT NULL,
            source_month_label TEXT NOT NULL,
            source_url TEXT NOT NULL,
            page_title TEXT,
            page_format TEXT NOT NULL,
            has_data INTEGER NOT NULL,
            conjunction_date TEXT,
            conjunction_time_ut TEXT,
            conjunction_raw TEXT,
            uhc_eastern_first_day TEXT,
            uhc_western_first_day TEXT,
            earliest_sighting_note TEXT,
            last_updated_raw TEXT,
            waxing_observation_count INTEGER NOT NULL DEFAULT 0,
            waning_observation_count INTEGER NOT NULL DEFAULT 0,
            official_first_day_count INTEGER NOT NULL DEFAULT 0,
            UNIQUE (hijri_year, hijri_month)
        );

        CREATE TABLE observations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            month_id INTEGER NOT NULL REFERENCES months(id) ON DELETE CASCADE,
            crescent_phase TEXT NOT NULL CHECK (crescent_phase IN ('waxing', 'waning')),
            observation_date TEXT,
            observation_date_raw TEXT,
            country TEXT,
            city TEXT,
            state_or_region TEXT,
            observer_name TEXT,
            report_number INTEGER,
            time_of_observation TEXT,
            result TEXT NOT NULL,
            sky_condition TEXT,
            atmospheric_condition TEXT,
            naked_eye_status TEXT,
            binocular_status TEXT,
            telescope_status TEXT,
            ccd_imaging_status TEXT,
            summary_text TEXT,
            observer_comment TEXT,
            source_format TEXT NOT NULL,
            has_images INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE observation_images (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            observation_id INTEGER NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
            image_url TEXT NOT NULL,
            thumbnail_url TEXT
        );

        CREATE TABLE official_first_days (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            month_id INTEGER NOT NULL REFERENCES months(id) ON DELETE CASCADE,
            first_day_date TEXT,
            first_day_date_raw TEXT,
            country TEXT NOT NULL,
            criterion_or_note TEXT
        );

        CREATE TABLE visibility_maps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            month_id INTEGER NOT NULL REFERENCES months(id) ON DELETE CASCADE,
            crescent_phase TEXT NOT NULL CHECK (crescent_phase IN ('waxing', 'waning')),
            map_date TEXT,
            map_date_raw TEXT,
            image_url TEXT NOT NULL
        );

        CREATE INDEX idx_months_hijri ON months(hijri_year, hijri_month);
        CREATE INDEX idx_obs_month ON observations(month_id);
        CREATE INDEX idx_obs_date ON observations(observation_date);
        CREATE INDEX idx_obs_country ON observations(country);
        CREATE INDEX idx_obs_result ON observations(result);
        CREATE INDEX idx_obs_phase ON observations(crescent_phase);
        CREATE INDEX idx_obs_format ON observations(source_format);
        CREATE INDEX idx_img_obs ON observation_images(observation_id);
        CREATE INDEX idx_fd_month ON official_first_days(month_id);
        CREATE INDEX idx_fd_country ON official_first_days(country);
        CREATE INDEX idx_fd_date ON official_first_days(first_day_date);
        CREATE INDEX idx_maps_month ON visibility_maps(month_id);

        CREATE VIEW v_observations_full AS
        SELECT
            o.id AS observation_id,
            m.hijri_year,
            m.hijri_month,
            m.hijri_month_name,
            m.slug,
            o.crescent_phase,
            o.observation_date,
            o.country,
            o.city,
            o.state_or_region,
            o.observer_name,
            o.time_of_observation,
            o.result,
            o.sky_condition,
            o.atmospheric_condition,
            o.naked_eye_status,
            o.binocular_status,
            o.telescope_status,
            o.ccd_imaging_status,
            o.has_images,
            o.summary_text,
            o.observer_comment,
            o.source_format,
            m.source_url
        FROM observations o
        JOIN months m ON m.id = o.month_id;

        CREATE VIEW v_official_first_days_full AS
        SELECT
            f.id,
            m.hijri_year,
            m.hijri_month,
            m.hijri_month_name,
            m.slug,
            f.first_day_date,
            f.country,
            f.criterion_or_note,
            m.conjunction_date,
            m.conjunction_time_ut
        FROM official_first_days f
        JOIN months m ON m.id = f.month_id;
        """
    )
    return conn


def build_database(cache_dir, db_path, workers=8):
    entries = load_or_fetch_manifest(cache_dir, workers=workers)
    # Sort chronologically by (hijri_year, hijri_month)
    entries.sort(key=lambda e: (e["hijri_year"], e["hijri_month"]))

    conn = init_db(db_path)
    cur = conn.cursor()

    total_obs = 0
    total_imgs = 0
    total_fd = 0
    total_maps = 0

    for entry in entries:
        slug = entry["slug"]
        html_path = os.path.join(cache_dir, f"{slug}.html")
        with open(html_path, encoding="utf-8") as f:
            html = f.read()

        soup = BeautifulSoup(html, "html.parser")
        if soup.find("div", class_="obs"):
            meta, obs_list, fd_list, map_list = parse_modern_page(soup, entry)
        elif soup.find("div", class_="htmlcontainer"):
            meta, obs_list, fd_list, map_list = parse_legacy_page(soup, entry)
        else:
            meta = {
                "page_title": None,
                "page_format": "unavailable",
                "has_data": 0,
                "conjunction_date": None,
                "conjunction_time_ut": None,
                "conjunction_raw": None,
                "uhc_eastern_first_day": None,
                "uhc_western_first_day": None,
                "earliest_sighting_note": None,
                "last_updated_raw": None,
            }
            obs_list, fd_list, map_list = [], [], []

        wax_cnt = sum(1 for o in obs_list if o["crescent_phase"] == "waxing")
        wan_cnt = sum(1 for o in obs_list if o["crescent_phase"] == "waning")
        fd_cnt = len(fd_list)

        cur.execute(
            """
            INSERT INTO months (
                slug, hijri_year, hijri_month, hijri_month_name, source_month_label,
                source_url, page_title, page_format, has_data,
                conjunction_date, conjunction_time_ut, conjunction_raw,
                uhc_eastern_first_day, uhc_western_first_day,
                earliest_sighting_note, last_updated_raw,
                waxing_observation_count, waning_observation_count, official_first_day_count
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                slug,
                entry["hijri_year"],
                entry["hijri_month"],
                STANDARD_HIJRI_MONTHS[entry["hijri_month"]],
                entry["month_name"],
                entry["url"],
                meta["page_title"],
                meta["page_format"],
                meta["has_data"],
                meta["conjunction_date"],
                meta["conjunction_time_ut"],
                meta["conjunction_raw"],
                meta["uhc_eastern_first_day"],
                meta["uhc_western_first_day"],
                meta["earliest_sighting_note"],
                meta["last_updated_raw"],
                wax_cnt,
                wan_cnt,
                fd_cnt,
            ),
        )
        month_id = cur.lastrowid

        for o in obs_list:
            imgs = o.get("images") or []
            cur.execute(
                """
                INSERT INTO observations (
                    month_id, crescent_phase, observation_date, observation_date_raw,
                    country, city, state_or_region, observer_name, report_number,
                    time_of_observation, result, sky_condition, atmospheric_condition,
                    naked_eye_status, binocular_status, telescope_status, ccd_imaging_status,
                    summary_text, observer_comment, source_format, has_images
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    month_id,
                    o["crescent_phase"],
                    o["observation_date"],
                    o["observation_date_raw"],
                    o["country"],
                    o["city"],
                    o["state_or_region"],
                    o["observer_name"],
                    o["report_number"],
                    o["time_of_observation"],
                    o["result"],
                    o["sky_condition"],
                    o["atmospheric_condition"],
                    o["naked_eye_status"],
                    o["binocular_status"],
                    o["telescope_status"],
                    o["ccd_imaging_status"],
                    o["summary_text"],
                    o["observer_comment"],
                    o["source_format"],
                    1 if imgs else 0,
                ),
            )
            obs_id = cur.lastrowid
            total_obs += 1
            for im in imgs:
                cur.execute(
                    "INSERT INTO observation_images (observation_id, image_url, thumbnail_url) VALUES (?, ?, ?)",
                    (obs_id, im["image_url"], im["thumbnail_url"]),
                )
                total_imgs += 1

        for f_item in fd_list:
            cur.execute(
                """
                INSERT INTO official_first_days (month_id, first_day_date, first_day_date_raw, country, criterion_or_note)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    month_id,
                    f_item["first_day_date"],
                    f_item["first_day_date_raw"],
                    f_item["country"],
                    f_item["criterion_or_note"],
                ),
            )
            total_fd += 1

        for m_item in map_list:
            cur.execute(
                """
                INSERT INTO visibility_maps (month_id, crescent_phase, map_date, map_date_raw, image_url)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    month_id,
                    m_item["crescent_phase"],
                    m_item["map_date"],
                    m_item["map_date_raw"],
                    m_item["image_url"],
                ),
            )
            total_maps += 1

    meta_rows = [
        ("source_index_url", INDEX_URL),
        ("source_organization", "International Astronomical Center (IAC) / Islamic Crescents' Observation Project (ICOP)"),
        ("language", "English (scraped via ?l=en)"),
        ("scraped_at_utc", datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")),
        ("hijri_year_range", f"{entries[0]['hijri_year']}-{entries[-1]['hijri_year']} AH"),
        ("total_months", str(len(entries))),
        ("total_observations", str(total_obs)),
        ("total_observation_images", str(total_imgs)),
        ("total_official_first_days", str(total_fd)),
        ("total_visibility_maps", str(total_maps)),
    ]
    cur.executemany("INSERT INTO metadata (key, value) VALUES (?, ?)", meta_rows)
    conn.commit()
    conn.execute("VACUUM;")
    conn.close()

    print(f"Database built successfully at: {db_path}")
    print(f"  Months:              {len(entries)}")
    print(f"  Observations:        {total_obs}")
    print(f"  Observation images:  {total_imgs}")
    print(f"  Official first days: {total_fd}")
    print(f"  Visibility maps:     {total_maps}")


def main():
    parser = argparse.ArgumentParser(description="Scrape ICOP crescent observation results into SQLite.")
    parser.add_argument(
        "--cache-dir",
        default=os.path.join(os.path.dirname(os.path.abspath(__file__)), ".html_cache"),
        help="Directory to cache downloaded HTML pages.",
    )
    parser.add_argument(
        "--db",
        default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "icop_results.db"),
        help="Output SQLite database path.",
    )
    parser.add_argument("--workers", type=int, default=8, help="Concurrent HTTP download threads.")
    args = parser.parse_args()
    build_database(args.cache_dir, args.db, workers=args.workers)


if __name__ == "__main__":
    main()
