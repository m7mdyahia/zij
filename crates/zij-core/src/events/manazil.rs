//! 28 Traditional Arabic Lunar Mansions (*Manazil Al-Qamar*) with actual non-uniform ecliptic longitudes.

use crate::units::Degrees;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct LunarMansion {
    pub index: u8,
    pub arabic_name: &'static str,
    pub transliteration: &'static str,
    pub fiducial_star: &'static str,
    /// Starting tropical ecliptic longitude (J2000 degrees, non-uniform).
    pub start_lon_deg: f64,
}

/// The 28 Arabic Lunar Mansions (*Manazil Al-Qamar*) ordered by ecliptic longitude (J2000).
pub const MANAZIL_AL_QAMAR: [LunarMansion; 28] = [
    LunarMansion { index: 1,  arabic_name: "الشرطان",   transliteration: "Al-Sharatain",  fiducial_star: "Beta Arietis",       start_lon_deg: 33.98 },
    LunarMansion { index: 2,  arabic_name: "البطين",    transliteration: "Al-Butain",     fiducial_star: "Delta Arietis",      start_lon_deg: 50.85 },
    LunarMansion { index: 3,  arabic_name: "الثريا",    transliteration: "Al-Thurayya",   fiducial_star: "Alcyone (Eta Tau)",  start_lon_deg: 60.00 },
    LunarMansion { index: 4,  arabic_name: "الدبران",   transliteration: "Al-Dabaran",    fiducial_star: "Aldebaran",          start_lon_deg: 69.79 },
    LunarMansion { index: 5,  arabic_name: "الهقعة",    transliteration: "Al-Haq'ah",     fiducial_star: "Meissa (Lambda Ori)",start_lon_deg: 83.71 },
    LunarMansion { index: 6,  arabic_name: "الهنعة",    transliteration: "Al-Han'ah",     fiducial_star: "Alhena (Gamma Gem)", start_lon_deg: 99.10 },
    LunarMansion { index: 7,  arabic_name: "الذراع",    transliteration: "Al-Dhira'",     fiducial_star: "Castor (Alpha Gem)", start_lon_deg: 110.25 },
    LunarMansion { index: 8,  arabic_name: "النثرة",    transliteration: "Al-Nathrah",    fiducial_star: "Praesepe (M44)",     start_lon_deg: 127.32 },
    LunarMansion { index: 9,  arabic_name: "الطرف",     transliteration: "Al-Tarf",       fiducial_star: "Alterf (Lambda Leo)",start_lon_deg: 137.88 },
    LunarMansion { index: 10, arabic_name: "الجبهة",    transliteration: "Al-Jabhah",     fiducial_star: "Regulus (Alpha Leo)",start_lon_deg: 149.83 },
    LunarMansion { index: 11, arabic_name: "الزبرة",    transliteration: "Al-Zubrah",     fiducial_star: "Zosma (Delta Leo)",  start_lon_deg: 161.32 },
    LunarMansion { index: 12, arabic_name: "الصرفة",    transliteration: "Al-Sarfah",     fiducial_star: "Denebola (Beta Leo)",start_lon_deg: 171.62 },
    LunarMansion { index: 13, arabic_name: "العواء",    transliteration: "Al-Awwa",       fiducial_star: "Zavijava (Beta Vir)",start_lon_deg: 177.17 },
    LunarMansion { index: 14, arabic_name: "السماك",    transliteration: "Al-Simak",      fiducial_star: "Spica (Alpha Vir)",  start_lon_deg: 203.84 },
    LunarMansion { index: 15, arabic_name: "الغفر",     transliteration: "Al-Ghafr",      fiducial_star: "Syrma (Iota Vir)",   start_lon_deg: 213.80 },
    LunarMansion { index: 16, arabic_name: "الزبانى",   transliteration: "Al-Zubana",     fiducial_star: "Zubenelgenubi",      start_lon_deg: 225.08 },
    LunarMansion { index: 17, arabic_name: "الإكليل",   transliteration: "Al-Iklil",      fiducial_star: "Dschubba (Delta Sco)",start_lon_deg: 242.57 },
    LunarMansion { index: 18, arabic_name: "القلب",     transliteration: "Al-Qalb",       fiducial_star: "Antares (Alpha Sco)",start_lon_deg: 249.76 },
    LunarMansion { index: 19, arabic_name: "الشولة",    transliteration: "Al-Shaulah",    fiducial_star: "Shaula (Lambda Sco)",start_lon_deg: 264.59 },
    LunarMansion { index: 20, arabic_name: "النعائم",   transliteration: "Al-Na'aim",     fiducial_star: "Kaus Australis",     start_lon_deg: 275.08 },
    LunarMansion { index: 21, arabic_name: "البلدة",    transliteration: "Al-Baldah",     fiducial_star: "Pi Sagittarii",      start_lon_deg: 286.25 },
    LunarMansion { index: 22, arabic_name: "سعد الذابح",transliteration: "Sa'd al-Dhabih",fiducial_star: "Dabih (Beta Cap)",   start_lon_deg: 304.05 },
    LunarMansion { index: 23, arabic_name: "سعد بلع",   transliteration: "Sa'd Bula'",    fiducial_star: "Albali (Epsilon Aqr)",start_lon_deg: 311.72 },
    LunarMansion { index: 24, arabic_name: "سعد السعود",transliteration: "Sa'd al-Su'ud", fiducial_star: "Sadalsuud (Beta Aqr)",start_lon_deg: 323.40 },
    LunarMansion { index: 25, arabic_name: "سعد الأخبية",transliteration: "Sa'd al-Akhbiyah",fiducial_star: "Sadachbia (Gamma Aqr)",start_lon_deg: 336.72 },
    LunarMansion { index: 26, arabic_name: "المقدم",    transliteration: "Al-Fargh al-Muqaddam", fiducial_star: "Markab (Alpha Peg)", start_lon_deg: 353.49 },
    LunarMansion { index: 27, arabic_name: "المؤخر",    transliteration: "Al-Fargh al-Mu'akhkhar", fiducial_star: "Algenib (Gamma Peg)", start_lon_deg: 9.16 },
    LunarMansion { index: 28, arabic_name: "الرشاء",    transliteration: "Batn al-Hut",   fiducial_star: "Mirach (Beta And)",  start_lon_deg: 30.41 },
];

/// Returns the Lunar Mansion (*Manzil*) containing the given ecliptic longitude (J2000 degrees).
pub fn manzil_for_ecliptic_lon(lon: Degrees) -> &'static LunarMansion {
    let l = lon.normalize_360().0;
    // Find the mansion with the largest start_lon <= l (accounting for wrap past 360° -> 0°)
    let mut best_idx = 0usize;
    let mut best_dist = f64::INFINITY;
    for (i, m) in MANAZIL_AL_QAMAR.iter().enumerate() {
        let dist = (l - m.start_lon_deg).rem_euclid(360.0);
        if dist < best_dist {
            best_dist = dist;
            best_idx = i;
        }
    }
    &MANAZIL_AL_QAMAR[best_idx]
}
