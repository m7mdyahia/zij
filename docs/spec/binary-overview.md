# Phase 1.1 — Binary Triage & Toolchain Overview

## 1. Summary

Both executables in `C:\Accurate Times` are **32-bit x86 Visual Basic 6.0 (VB6) Native-Code PE32 binaries** linked dynamically only against `MSVBVM60.DLL` (plus late-bound Win32 API calls declared in VB6 `ExternalTable` entries). Neither binary is packed, obfuscated, or .NET/managed, and both retain full VB6 project metadata (`VB5!` header, `VBProjectInfo`, `VBObjectTable`) exposing every form, module, and class name.

---

## 2. Executable Metadata

| Property | `accu.exe` | `alert63.exe` |
|---|---|---|
| **Path** | `C:\Accurate Times\accu.exe` | `C:\Accurate Times\alert63.exe` |
| **Size** | 1,228,800 bytes (~1.17 MiB) | 233,472 bytes (~228 KiB) |
| **SHA-256** | `8bf0a10c00a20ff9027b5132b9c9b2c660ec31396c0eb8535d95670571285ae0` | `7fdd7348daa94e4a3bd25f2a224c0822eca1be949a7993d22d837a8fa01171ce` |
| **Format / Arch** | PE32 (`0x010b`) / x86 (`0x014c`), Windows GUI (`Subsys=2`) | PE32 (`0x010b`) / x86 (`0x014c`), Windows GUI (`Subsys=2`) |
| **PE Timestamp (UTC)** | `2022-07-11T11:53:38Z` (Accurate Times 5.7) | `2019-02-20T16:59:47Z` |
| **Image Base / EP RVA** | `0x00400000` / `0x3ca8` | `0x00400000` / `0x2398` |
| **VB6 Project / Exe** | `AccurateTimes` / `AcTimes` (`accu`) | `Adan` / `Accurate Times (Adhan)` (`alert63`) |
| **VB6 Runtime Build** | `8176` (`MSVBVM60.DLL`) | `8176` (`MSVBVM60.DLL`) |
| **Compilation Mode** | **Native Code (x86)** (`lpNativeCode = 0x00529000`) | **Native Code (x86)** (`lpNativeCode = 0x00436000`) |
| **Compiled Objects** | **61** (14 Forms, 46 Standard Modules, 1 Class) | **28** (2 Forms, 26 Standard Modules) |
| **CLR / .NET Header** | None (`RVA = 0`, `Size = 0`) | None (`RVA = 0`, `Size = 0`) |

### PE Sections

#### `accu.exe`
| Section | Virtual Addr | Virtual Size | Raw Offset | Raw Size | Flags |
|---|---:|---:|---:|---:|---|
| `.text` | `0x00001000` | `0x12740c` | `0x001000` | `0x128000` | `0x60000020` (RX, Code) |
| `.data` | `0x00129000` | `0x008a30` | `0x129000` | `0x001000` | `0xc0000040` (RW, Data) |
| `.rsrc` | `0x00132000` | `0x001a8c` | `0x12a000` | `0x002000` | `0x40000040` (R, Resources) |

#### `alert63.exe`
| Section | Virtual Addr | Virtual Size | Raw Offset | Raw Size | Flags |
|---|---:|---:|---:|---:|---|
| `.text` | `0x00001000` | `0x034208` | `0x001000` | `0x035000` | `0x60000020` (RX, Code) |
| `.data` | `0x00036000` | `0x002488` | `0x036000` | `0x001000` | `0xc0000040` (RW, Data) |
| `.rsrc` | `0x00039000` | `0x001ab4` | `0x037000` | `0x002000` | `0x40000040` (R, Resources) |

> **Note on PE Resources:** REA's strict `inspect_pe_resources` check rejected both binaries due to a known VB6 `RT_GROUP_ICON` padding mismatch (`RT_GROUP_ICON length does not match its image count`). This is benign and expected for VB6 executables.

---

## 3. Complete VB6 Object Map (`accu.exe` — 61 Objects)

### 3.1 Forms (14)
| # | Form Name | Methods | `ObjInfo` VA | Likely Responsibility |
|---:|---|---:|---|---|
| 00 | `frmmain` | 18 | `0x0040c67c` | Main window, today's prayer times, top-level menus |
| 01 | `frmpreferences` | 14 | `0x00414798` | Fajr/Isha angles, Asr madhab, offsets, elevation, high-lat MWL, language |
| 07 | `frmwait` | 2 | `0x00407900` | Progress bar / waiting overlay |
| 08 | `frmalerts` | 13 | `0x0040a88c` | Prayer alert & Adhan settings |
| 09 | `frmhej` | 6 | `0x00409cc4` | Hijri–Gregorian/Julian converter |
| 11 | `frmdate` | 9 | `0x0040b574` | Date / range selection |
| 12 | `frmlocation` | 21 | `0x00410c40` | City selector (`loc.txt`), custom coords, temp/pressure, city diameter |
| 20 | `frmqib` | 8 | `0x00407e18` | Qiblah direction & Qiblah sun/shadow time |
| 26 | `frmphase` | 16 | `0x00409188` | Moon phases (Geocentric / Topocentric) |
| 33 | `frmcresv` | 27 | `0x0040f36c` | Crescent visibility calculator (Odeh, Yallop, SAAO) |
| 36 | `frmcoor` | 3 | `0x0040db68` | Sun & Moon ephemeris + Moon Houses (*Manazil Al-Qamar*) |
| 39 | `frmmap` | 16 | `0x00408734` | Crescent Visibility World Map |
| 48 | `frmqmap` | 5 | `0x00406d8c` | Qiblah World Map |
| 54 | `frmtele` | 11 | `0x00412944` | Telescope crescent pointing (Refracted/Airless, J2000/JNow) |

### 3.2 Standard Modules (46) & Class (1), Grouped by Domain

- **Time, Calendar & Delta T (12):**
  - `modjul`, `modjuc`, `modctim`, `modday`, `modmonth`, `moddateconv`
  - `moddeltat`, `moddeltat_old`, `moddeltatbefore1600`, `modlasttdt`
  - `modsiderial`, `modsummer`
- **Solar Coordinates — 4 Precision Tiers (4):**
  - `modcorsh` (High), `modcorsm` (Medium), `modcorsl` (Low), `modcorsvl` (Very Low)
- **Lunar Coordinates — 4 Precision Tiers (4):**
  - `modcormh` (High — ELP 2000-85), `modcormm` (Medium), `modcorml` (Low), `modcormvl` (Very Low)
- **Coordinate Transforms, Obliquity & Geometry (11):**
  - `modobliquity`, `modearthglobe`, `modeclequa`, `modecltopo`, `modaltazm`, `modlowaltazm`, `modaltazmequa`, `modhourangle`, `moddabb`, `modrotate`, `modequinox2000`
- **Atmospheric Refraction (2):**
  - `ModRefractionNew` (6 methods — Hohenkerk & Sinclair, added in v5.5)
  - `modrefraction` (legacy refraction)
- **Rise/Set, Interpolation & Prayer Times (5):**
  - `modriseset`, `modlowriseset`, `modvlowriseset`, `modquad`, `modprayertimes`
- **Crescent Brightness / Visibility Helper (1):**
  - `modbri`
- **Formatting, Validation & Utilities (5):**
  - `moddegree`, `moddegree2`, `moddegree3`, `modcrc`, `modgeneral`
- **Windows UI, Tray & Graphics (3):**
  - `modtray`, `modBitBlt`, `GIF` (Class, 19 methods — GIF map exporter)

### 3.3 `alert63.exe` Relationship (28 Objects)
`alert63.exe` contains only 2 UI forms (`frmmain2`, `frmadan`) plus a 26-module subset of the exact same calculation modules from `accu.exe` (prayer times, sun/moon coords, Delta T, `ModRefractionNew`, `modtray`, `modgeneral`). Reverse-engineering `accu.exe` therefore covers the entirety of `alert63.exe`'s calculation logic.

### 3.4 Declared Win32 External APIs (`accu.exe`)
- **System Tray / Shell / Files:** `shell32!Shell_NotifyIconA`, `shell32.dll!ShellExecuteA`, `shell32.dll!SHGetSpecialFolderPathA`, `kernel32!GetFileAttributesA`, `kernel32!GetWindowsDirectoryA`
- **Window Management:** `user32!SetForegroundWindow`, `user32!SetWindowPos`, `user32!FindWindowA`, `user32!GetWindowRect`, `user32!GetClientRect`, `user32!GetDC`, `user32!ReleaseDC`
- **Map Image Capture / Rendering (GDI):** `gdi32!CreateDCA`, `gdi32!CreateCompatibleDC`, `gdi32!CreateDIBSection`, `gdi32!GetDIBits`, `gdi32!BitBlt`, `gdi32!SelectObject`, `gdi32!GetObjectA`, `gdi32!DeleteDC`, `gdi32!DeleteObject`

---

## 4. Tooling & Decompiler Readiness for Next Phases

| Phase | Tooling Needed | Current Status |
|---|---|---|
| **Phase 1.2** (File Formats & Static Data) | Direct file inspection + Python/REA | **Ready now** — no external engine needed |
| **Phase 1.3** (UI Surface, Forms & Strings) | VB6 Form/GUI table & string extraction + live app inspection | **Ready now** — no external engine needed |
| **Phase 1.4** (Native x86 Algorithm Extraction) | Native disassembler/decompiler for REA (**Ghidra 12.1.x** + JDK 21) | **Not yet installed** (`GHIDRA_INSTALL_DIR` unset; no `rizin`/`objdump`/`java` on PATH) |
| **Phase 1.5** (Golden Reference Capture) | Running `C:\Accurate Times\accu.exe` on Windows | **Ready now** |

### Recommendation
1. Proceed directly with **Phase 1.2 (Data Formats)** and **Phase 1.3 (Feature & UI Surface Mapping)** right away, since neither requires Ghidra.
2. Before **Phase 1.4 (Algorithm Extraction)**, install **Ghidra 12.1.x** (and JDK 21) and set `GHIDRA_INSTALL_DIR` so REA can decompile each of the 46 native x86 VB6 modules into readable pseudo-C (`analyze_function`, `procedure_pseudo_code`, `xrefs`).
