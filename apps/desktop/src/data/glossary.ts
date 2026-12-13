export type SourceKind = 'wikipedia' | 'paper' | 'standard' | 'classical';

export interface GlossarySource {
  label: string;
  url: string;
  kind: SourceKind;
}

export interface LocalizedGlossaryContent {
  title: string;
  subtitle?: string;
  explanation: string;
  formula?: string;
  sources: GlossarySource[];
}

export interface GlossaryEntry {
  id: GlossaryId;
  en: LocalizedGlossaryContent;
  ar: LocalizedGlossaryContent;
}

export type GlossaryId =
  | 'jd_utc'
  | 'jde_tt'
  | 'tai_minus_utc'
  | 'delta_t'
  | 'elongation'
  | 'ecliptic_longitude'
  | 'ecliptic_latitude'
  | 'astronomical_unit'
  | 'wgs84'
  | 'hohenkerk_sinclair'
  | 'lapse_rate'
  | 'refraction'
  | 'city_shift'
  | 'twilight_angle'
  | 'asr_shadow'
  | 'high_latitude'
  | 'arcv'
  | 'daz'
  | 'crescent_width'
  | 'odeh_criterion'
  | 'yallop_criterion'
  | 'saao_criterion'
  | 'mabims_criterion'
  | 'umm_al_qura_criterion'
  | 'qiblah_bearing'
  | 'qiblah_time'
  | 'besselian_elements'
  | 'j2000_jnow'
  | 'bright_limb'
  | 'analemma'
  | 'solstice'
  | 'equinox'
  | 'stereographic_projection'
  | 'gnomon'
  | 'equation_of_time'
  | 'topocentric_vs_geocentric'
  | 'sunset_moonset_lag'
  | 'moon_age'
  | 'lunar_semi_diameter'
  | 'salat_fajr'
  | 'salat_shurooq'
  | 'salat_dhuhr'
  | 'salat_asr'
  | 'salat_maghrib'
  | 'salat_isha';

export const GLOSSARY: Record<GlossaryId, GlossaryEntry> = {
  jd_utc: {
    id: 'jd_utc',
    en: {
      title: 'Julian Day (JD)',
      subtitle: 'Continuous Astronomical Day Count',
      explanation:
        'Julian Day is a continuous count of days and fractions of a day elapsed since noon Universal Time on January 1, 4713 BCE (proleptic Julian calendar). Astronomers use JD because it eliminates the irregularities of months, leap years, and calendar reforms when computing time intervals between celestial events.',
      formula: 'J2000.0 = JD 2451545.0 (2000-01-01 12:00 TT)',
      sources: [
        { label: 'Wikipedia: Julian Day', url: 'https://en.wikipedia.org/wiki/Julian_day', kind: 'wikipedia' },
        { label: 'IAU SOFA Time Scale & Calendar Tools', url: 'https://www.iausofa.org/', kind: 'standard' },
      ],
    },
    ar: {
      title: 'اليوم اليولياني (JD)',
      subtitle: 'عداد الأيام الفلكي المتصل',
      explanation:
        'اليوم اليولياني هو عداد مستمر للأيام وكسورها منذ ظهر الأول من يناير عام 4713 قبل الميلاد بالتقويم اليولياني. يعتمد عليه الفلكيون لتفادي تعقيدات الأشهر والسنوات الكبيسة وتعديلات التقاويم عند حساب الفوارق الزمنية بدقة بين الظواهر السماوية.',
      formula: 'J2000.0 = JD 2451545.0 (2000-01-01 12:00 TT)',
      sources: [
        { label: 'ويكيبيديا: يوم يولياني', url: 'https://ar.wikipedia.org/wiki/%D9%8A%D9%88%D9%85_%D9%8A%D9%88%D9%84%D9%8A%D8%A7%D9%86%D9%8A', kind: 'wikipedia' },
        { label: 'معيار الاتحاد الفلكي الدولي (IAU SOFA)', url: 'https://www.iausofa.org/', kind: 'standard' },
      ],
    },
  },

  jde_tt: {
    id: 'jde_tt',
    en: {
      title: 'Julian Ephemeris Day (JDE / TT)',
      subtitle: 'Terrestrial Time Scale',
      explanation:
        'Terrestrial Time (TT) is a uniform, atomic-clock-based time scale unaffected by the slight irregularities in Earth’s rotation rate. Fundamental ephemerides such as NASA JPL DE440 and ELP 2000-85 are evaluated in JDE (TT/TDB), which is offset from International Atomic Time (TAI) by exactly 32.184 seconds.',
      formula: 'TT = TAI + 32.184 s = UT1 + ΔT',
      sources: [
        { label: 'Wikipedia: Terrestrial Time', url: 'https://en.wikipedia.org/wiki/Terrestrial_Time', kind: 'wikipedia' },
        { label: 'IAU SOFA Standards (TT)', url: 'https://www.iausofa.org/', kind: 'standard' },
      ],
    },
    ar: {
      title: 'يوم الأزياج اليولياني (JDE / TT)',
      subtitle: 'التوقيت الأرضي المنتظم',
      explanation:
        'التوقيت الأرضي (TT) هو مقياس زمني منتظم يعتمد على الساعات الذرية ولا يتأثر بالتغيرات الطفيفة في سرعة دوران الأرض. تُحسب الأزياج الفلكية الدقيقة مثل NASA JPL DE440 بدلالة هذا المقياس، ويزيد عن التوقيت الذري الدولي (TAI) بمقدار ثابت تماماً هو 32.184 ثانية.',
      formula: 'TT = TAI + 32.184 s = UT1 + ΔT',
      sources: [
        { label: 'Wikipedia: Terrestrial Time', url: 'https://en.wikipedia.org/wiki/Terrestrial_Time', kind: 'wikipedia' },
        { label: 'معيار IAU SOFA', url: 'https://www.iausofa.org/', kind: 'standard' },
      ],
    },
  },

  tai_minus_utc: {
    id: 'tai_minus_utc',
    en: {
      title: 'Leap Seconds (TAI − UTC)',
      subtitle: 'Atomic vs. Civil Time Offset',
      explanation:
        'International Atomic Time (TAI) ticks continuously without interruption, whereas Coordinated Universal Time (UTC) occasionally inserts integer leap seconds to stay within 0.9 seconds of Earth’s solar rotation (UT1). Since January 1, 2017, TAI has led UTC by 37 seconds.',
      formula: 'TAI − UTC = 37 s (since 2017-01-01)',
      sources: [
        { label: 'Wikipedia: Leap Second', url: 'https://en.wikipedia.org/wiki/Leap_second', kind: 'wikipedia' },
        { label: 'IERS Bulletin C (Leap Seconds)', url: 'https://www.iers.org/IERS/EN/Publications/Bulletins/bulletins.html', kind: 'standard' },
      ],
    },
    ar: {
      title: 'الثواني الكبيسة (TAI − UTC)',
      subtitle: 'الفرق بين التوقيت الذري والمدني',
      explanation:
        'يتقدم التوقيت الذري الدولي (TAI) بانتظام تام دون توقف، بينما تُضاف ثوانٍ كبيسة صحيحة إلى التوقيت العالمي المنسق (UTC) لإبقائه ضمن 0.9 ثانية من دوران الأرض الفعلي (UT1). ومنذ الأول من يناير 2017 يسبق التوقيت الذري التوقيت العالمي بمقدار 37 ثانية.',
      formula: 'TAI − UTC = 37 s (since 2017-01-01)',
      sources: [
        { label: 'ويكيبيديا: ثانية كبيسة', url: 'https://ar.wikipedia.org/wiki/%D8%AB%D8%A7%D9%86%D9%8A%D8%A9_%D9%83%D8%A8%D9%8A%D8%B3%D8%A9', kind: 'wikipedia' },
        { label: 'نشرة IERS Bulletin C', url: 'https://www.iers.org/IERS/EN/Publications/Bulletins/bulletins.html', kind: 'standard' },
      ],
    },
  },

  delta_t: {
    id: 'delta_t',
    en: {
      title: 'Delta T (ΔT = TT − UT1)',
      subtitle: 'Earth Rotation Irregularity Offset',
      explanation:
        'Delta T is the difference between uniform dynamical time (TT) and Earth’s actual rotational time (UT1). Because tidal friction, ocean currents, and core-mantle coupling slowly vary Earth’s spin, ΔT must be measured by IERS Bulletin A for modern dates and estimated via historical polynomials (Espenak & Meeus) for distant centuries.',
      formula: 'ΔT = TT − UT1 = 32.184 + (TAI − UTC) − (UT1 − UTC)',
      sources: [
        { label: 'Wikipedia: ΔT (Timekeeping)', url: 'https://en.wikipedia.org/wiki/%CE%94T_(timekeeping)', kind: 'wikipedia' },
        { label: 'IERS Bulletin A (finals2000A)', url: 'https://www.iers.org/IERS/EN/DataProducts/EarthOrientationData/eop.html', kind: 'standard' },
        { label: 'Espenak & Meeus (2006) Polynomial Expressions for ΔT', url: 'https://eclipse.gsfc.nasa.gov/SEcat5/deltatpoly.html', kind: 'paper' },
      ],
    },
    ar: {
      title: 'فارق التوقيت (ΔT = TT − UT1)',
      subtitle: 'تصحيح عدم انتظام دوران الأرض',
      explanation:
        'يمثل ΔT الفرق بين التوقيت الديناميكي المنتظم (TT) والتوقيت العالمي المعتمد على دوران الأرض الفعلي (UT1). وبسبب تباطؤ دوران الأرض وتغيراته الطفيفة الناتجة عن المد والجزر والتيارات، يُقاس هذا الفارق بدقة عبر نشرة IERS Bulletin A للعصر الحديث، ويُقدَّر بكثيرات حدود تاريخية (إسبيناك وميوس) للقرون البعيدة.',
      formula: 'ΔT = TT − UT1 = 32.184 + (TAI − UTC) − (UT1 − UTC)',
      sources: [
        { label: 'Wikipedia: ΔT (Timekeeping)', url: 'https://en.wikipedia.org/wiki/%CE%94T_(timekeeping)', kind: 'wikipedia' },
        { label: 'بيانات IERS Bulletin A', url: 'https://www.iers.org/IERS/EN/DataProducts/EarthOrientationData/eop.html', kind: 'standard' },
        { label: 'ورقة إسبيناك وميوس (2006) لقيم ΔT', url: 'https://eclipse.gsfc.nasa.gov/SEcat5/deltatpoly.html', kind: 'paper' },
      ],
    },
  },

  elongation: {
    id: 'elongation',
    en: {
      title: 'Elongation (ARCL / ψ)',
      subtitle: 'Sun–Moon Angular Separation',
      explanation:
        'Elongation (often denoted ARCL, Arc of Light) is the angular distance between the centers of the Sun and the Moon as seen by the observer. At conjunction (New Moon) elongation approaches 0°; crescent visibility generally requires a minimum topocentric elongation near 7°–8° (the Danjon limit).',
      formula: 'cos(ψ) = sin(δ☉)sin(δ☾) + cos(δ☉)cos(δ☾)cos(α☉ − α☾)',
      sources: [
        { label: 'Wikipedia: Elongation (Astronomy)', url: 'https://en.wikipedia.org/wiki/Elongation_(astronomy)', kind: 'wikipedia' },
        { label: 'Odeh (2004): New Criterion for Lunar Crescent Visibility', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
        { label: 'Fatoohi, Stephenson & Al-Dargazelli (1998): The Danjon Limit', url: 'https://astronomycenter.net/pdf/danjon_1998.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'الاستطالة (ARCL / ψ)',
      subtitle: 'البعد الزاوي بين الشمس والقمر',
      explanation:
        'الاستطالة (وتُعرف بقوس النور ARCL) هي المسافة الزاوية بين مركزي الشمس والقمر كما يراهما الراصد. تقترب الاستطالة من 0° لحظة الاقتران (المحاق)، ولا تمكن رؤية الهلال عادةً إلا إذا تجاوزت الاستطالة السطحية حد دانجون القريب من 7°–8°.',
      formula: 'cos(ψ) = sin(δ☉)sin(δ☾) + cos(δ☉)cos(δ☾)cos(α☉ − α☾)',
      sources: [
        { label: 'Wikipedia: Elongation (Astronomy)', url: 'https://en.wikipedia.org/wiki/Elongation_(astronomy)', kind: 'wikipedia' },
        { label: 'دراسة محمد عودة: معيار جديد لرؤية الهلال', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
        { label: 'فتوحي وستيفنسون (1998): حد دانجون لرؤية الهلال', url: 'https://astronomycenter.net/pdf/danjon_1998.pdf', kind: 'paper' },
      ],
    },
  },

  ecliptic_longitude: {
    id: 'ecliptic_longitude',
    en: {
      title: 'Ecliptic Longitude (λ)',
      subtitle: 'Celestial Longitude along the Ecliptic',
      explanation:
        'Ecliptic longitude measures a body’s angular position eastward along the plane of Earth’s orbit (the ecliptic), starting from the vernal equinox (0°). Conjunction (New Moon) occurs when the Sun and Moon share the exact same ecliptic longitude (λ☾ = λ☉).',
      formula: 'λ ∈ [0°, 360°)',
      sources: [
        { label: 'Wikipedia: Ecliptic Coordinate System', url: 'https://en.wikipedia.org/wiki/Ecliptic_coordinate_system', kind: 'wikipedia' },
        { label: 'Al-Biruni — Al-Qanun al-Mas’udi (Classical Zij)', url: 'https://en.wikipedia.org/wiki/Al-Biruni', kind: 'classical' },
      ],
    },
    ar: {
      title: 'الطول البروجي (λ)',
      subtitle: 'الإحداثي الطولي على دائرة البروج',
      explanation:
        'يقيس الطول البروجي موضع الجرم السماوي شرقاً على طول دائرة البروج (مستوى مدار الأرض حول الشمس) بدءاً من نقطة الاعتدال الربيعي (0°). ويحدث الاقتران المركزي (ولادة الهلال) عندما يتساوى الطول البروجي للقمر مع الطول البروجي للشمس تماماً.',
      formula: 'λ ∈ [0°, 360°)',
      sources: [
        { label: 'ويكيبيديا: دائرة البروج', url: 'https://ar.wikipedia.org/wiki/%D8%AF%D8%A7%D8%A6%D8%B1%D8%A9_%D8%A7%D9%84%D8%A8%D8%B1%D9%88%D8%AC', kind: 'wikipedia' },
        { label: 'البيروني — القانون المسعودي', url: 'https://ar.wikipedia.org/wiki/%D8%A3%D8%A8%D9%88_%D8%A7%D9%84%D8%B1%D9%8A%D8%AD%D8%A7%D9%86_%D8%A7%D9%84%D8%A8%D9%8A%D8%B1%D9%88%D9%86%D9%8A', kind: 'classical' },
      ],
    },
  },

  ecliptic_latitude: {
    id: 'ecliptic_latitude',
    en: {
      title: 'Ecliptic Latitude (β)',
      subtitle: 'Angular Distance North/South of Ecliptic',
      explanation:
        'Ecliptic latitude measures how far north (+) or south (−) a celestial body lies from the ecliptic plane. The Sun stays within ~1 arcsecond of β = 0°, while the Moon’s orbit is inclined by ~5.14°, which is why solar and lunar eclipses only occur when New or Full Moon happens near a lunar node (β ≈ 0°).',
      formula: 'β ∈ [−90°, +90°], |β☾| ≤ 5.3°',
      sources: [
        { label: 'Wikipedia: Ecliptic Coordinate System', url: 'https://en.wikipedia.org/wiki/Ecliptic_coordinate_system', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'العرض البروجي (β)',
      subtitle: 'البعد الزاوي شمال أو جنوب دائرة البروج',
      explanation:
        'يقيس العرض البروجي بُعد الجرم السماوي شمالاً (+) أو جنوباً (−) عن مستوى دائرة البروج. تبقى الشمس قريبة جداً من β = 0°، بينما يميل مدار القمر بنحو 5.14°، ولهذا لا يحدث الكسوف أو الخسوف إلا عند الاقتران أو الاستقبال قرب إحدى العقدتين القمريتين.',
      formula: 'β ∈ [−90°, +90°], |β☾| ≤ 5.3°',
      sources: [
        { label: 'ويكيبيديا: دائرة البروج', url: 'https://ar.wikipedia.org/wiki/%D8%AF%D8%A7%D8%A6%D8%B1%D8%A9_%D8%A7%D9%84%D8%A8%D8%B1%D9%88%D8%AC', kind: 'wikipedia' },
      ],
    },
  },

  astronomical_unit: {
    id: 'astronomical_unit',
    en: {
      title: 'Astronomical Unit (AU)',
      subtitle: 'Exact IAU 2012 Distance Standard',
      explanation:
        'The Astronomical Unit is the standard unit of distance within the Solar System, roughly equal to the mean Earth–Sun distance. In 2012, the IAU defined it as an exact constant: 149,597,870.7 kilometers.',
      formula: '1 AU = 149,597,870.7 km (exact)',
      sources: [
        { label: 'Wikipedia: Astronomical Unit', url: 'https://en.wikipedia.org/wiki/Astronomical_unit', kind: 'wikipedia' },
        { label: 'IAU SOFA Astronomical Constants', url: 'https://www.iausofa.org/', kind: 'standard' },
      ],
    },
    ar: {
      title: 'الوحدة الفلكية (AU)',
      subtitle: 'معيار المسافة في المجموعة الشمسية',
      explanation:
        'الوحدة الفلكية هي وحدة قياس المسافات داخل المجموعة الشمسية وتساوي تقريباً متوسط المسافة بين الأرض والشمس. وقد حددها الاتحاد الفلكي الدولي عام 2012 بقيمة دقيقة ثابتة تساوي 149,597,870.7 كيلومتر.',
      formula: '1 AU = 149,597,870.7 km (exact)',
      sources: [
        { label: 'ويكيبيديا: وحدة فلكية', url: 'https://ar.wikipedia.org/wiki/%D9%88%D8%AD%D8%AF%D8%A9_%D9%81%D9%84%D9%83%D9%8A%D8%A9', kind: 'wikipedia' },
        { label: 'ثوابت الاتحاد الفلكي الدولي (IAU SOFA)', url: 'https://www.iausofa.org/', kind: 'standard' },
      ],
    },
  },

  wgs84: {
    id: 'wgs84',
    en: {
      title: 'WGS84 Reference Ellipsoid',
      subtitle: 'Geodetic Earth Shape Model',
      explanation:
        'Earth is an oblate spheroid slightly flattened at the poles. WGS84 defines the standard equatorial radius (6,378.137 km) and flattening (1/298.257223563) used by GPS and modern astronomy to convert geographic latitude and elevation into accurate geocentric coordinates for topocentric parallax and Qiblah calculations.',
      formula: 'a = 6378.137 km, 1/f = 298.257223563',
      sources: [
        { label: 'Wikipedia: World Geodetic System (WGS84)', url: 'https://en.wikipedia.org/wiki/World_Geodetic_System', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'مجسم الأرض المرجعي (WGS84)',
      subtitle: 'نموذج شكل الأرض الجيوديسي',
      explanation:
        'الأرض ليست كرة تامة بل مفلطحة قليلاً عند القطبين. يحدد نظام WGS84 نصف القطر الاستوائي القياسي (6,378.137 كم) ومعامل التفلطح المستخدم في أنظمة GPS والفلك الحديث لتحويل خطوط العرض والارتفاع إلى إحداثيات مركزية دقيقة لحساب اختلاف المنظر والقبلة.',
      formula: 'a = 6378.137 km, 1/f = 298.257223563',
      sources: [
        { label: 'ويكيبيديا: النظام الجيوديسي العالمي', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D9%86%D8%B8%D8%A7%D9%85_%D8%A7%D9%84%D8%AC%D9%8A%D9%88%D8%AF%D9%8A%D8%B3%D9%8A_%D8%A7%D9%84%D8%B9%D8%A7%D9%84%D9%85%D9%8A', kind: 'wikipedia' },
      ],
    },
  },

  hohenkerk_sinclair: {
    id: 'hohenkerk_sinclair',
    en: {
      title: 'Hohenkerk & Sinclair Refraction',
      subtitle: 'Two-Layer Atmospheric Ray Integration (iauRefro)',
      explanation:
        'Rather than relying on a fixed 34′ horizon refraction constant, Hohenkerk & Sinclair (1985) numerically integrate light bending through a physical two-layer atmosphere (troposphere up to 11 km plus stratosphere), accounting for local barometric pressure, temperature, relative humidity, lapse rate, and optical wavelength. Adopted by the Explanatory Supplement to the Astronomical Almanac and IAU SOFA.',
      formula: 'R = ∫ (r·dn/dr) / (n·√((nr/n₀r₀)² − sin²z)) dr',
      sources: [
        { label: 'Wikipedia: Atmospheric Refraction', url: 'https://en.wikipedia.org/wiki/Atmospheric_refraction', kind: 'wikipedia' },
        { label: 'Hohenkerk & Sinclair (1985), NAO Technical Note 63', url: 'https://astro.ukho.gov.uk/data/tn/naotn63.pdf', kind: 'paper' },
        { label: 'IAU SOFA iauRefro Reference', url: 'https://www.iausofa.org/', kind: 'standard' },
      ],
    },
    ar: {
      title: 'انكسار هوهنكيرك وسنكلير الجوي',
      subtitle: 'التكامل العددي للغلاف الجوي ذي الطبقتين',
      explanation:
        'بدلاً من افتراض قيمة ثابتة للانكسار عند الأفق (34 دقيقة قوسية)، يقوم نموذج هوهنكيرك وسنكلير (1985) بحساب انحناء الضوء عددياً عبر طبقتي التروبوسفير والستراتوسفير بدلالة الضغط الجوي ودرجة الحرارة والرطوبة النسبية ومعدل تناقص الحرارة والطول الموجي. وهو النموذج المعتمد في التقويم الفلكي ومكتبة IAU SOFA.',
      formula: 'R = f(z, P, T, RH, α, λ, H)',
      sources: [
        { label: 'ويكيبيديا: انكسار جوي', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D9%86%D9%83%D8%B3%D8%A7%D8%B1_%D8%AC%D9%88%D9%8A', kind: 'wikipedia' },
        { label: 'مذكرة المرصد الملكي NAO TN 63 (1985)', url: 'https://astro.ukho.gov.uk/data/tn/naotn63.pdf', kind: 'paper' },
      ],
    },
  },

  lapse_rate: {
    id: 'lapse_rate',
    en: {
      title: 'Tropospheric Lapse Rate (α)',
      subtitle: 'Vertical Temperature Gradient',
      explanation:
        'The lapse rate describes how rapidly air temperature decreases with altitude in the lower atmosphere (troposphere). The International Standard Atmosphere value is 0.0065 K/m (6.5 °C per km), directly affecting air density gradients and horizon refraction.',
      formula: 'α = −dT/dh ≈ 0.0065 K/m',
      sources: [
        { label: 'Wikipedia: Lapse Rate', url: 'https://en.wikipedia.org/wiki/Lapse_rate', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'معدل تناقص الحرارة (α)',
      subtitle: 'التدرج الرأسي لدرجة الحرارة في التروبوسفير',
      explanation:
        'يصف معدل تناقص الحرارة مقدار انخفاض درجة حرارة الهواء مع الارتفاع في طبقة التروبوسفير. القيمة القياسية الدولية هي 0.0065 كلفن لكل متر (6.5 درجة مئوية لكل كيلومتر)، وتؤثر مباشرة على كثافة الهواء وقيمة الانكسار الجوي قرب الأفق.',
      formula: 'α = −dT/dh ≈ 0.0065 K/m',
      sources: [
        { label: 'Wikipedia: Lapse rate', url: 'https://en.wikipedia.org/wiki/Lapse_rate', kind: 'wikipedia' },
      ],
    },
  },

  refraction: {
    id: 'refraction',
    en: {
      title: 'Atmospheric Refraction (Airless vs. Refracted)',
      subtitle: 'Apparent Lifting of Low-Altitude Bodies',
      explanation:
        'Earth’s atmosphere bends incoming starlight and sunlight downward, making celestial objects appear higher above the horizon than their geometric (airless) position—by roughly 34′ at the horizon. Some GoTo telescopes compute refraction internally (use Airless), while others slew directly to the given coordinates (use Refracted).',
      formula: 'h_apparent = h_geometric + R(h, P, T)',
      sources: [
        { label: 'Wikipedia: Atmospheric Refraction', url: 'https://en.wikipedia.org/wiki/Atmospheric_refraction', kind: 'wikipedia' },
        { label: 'Saifee (2016): Accuracy of Sunrise & Sunset Timings', url: 'https://astronomycenter.net/pdf/saifee_2106.pdf', kind: 'paper' },
        { label: 'Ibn al-Haytham — Kitab al-Manazir (Optics & Refraction)', url: 'https://en.wikipedia.org/wiki/Ibn_al-Haytham', kind: 'classical' },
      ],
    },
    ar: {
      title: 'الانكسار الجوي (مصحح مقابل هندسي)',
      subtitle: 'الرفع الظاهري للأجرام قرب الأفق',
      explanation:
        'يعمل الغلاف الجوي للأرض على حني أشعة الضوء القادمة من الأجرام السماوية، مما يجعلها تبدو أعلى من موقعها الهندسي الحقيقي بنحو 34 دقيقة قوسية عند الأفق. بعض التلسكوبات المحوسبة تحسب الانكسار داخلياً (فتختار Airless)، بينما يتجه بعضها مباشرة إلى الإحداثيات المُدخلة (فتختار Refracted).',
      formula: 'h_apparent = h_geometric + R(h, P, T)',
      sources: [
        { label: 'ويكيبيديا: انكسار جوي', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D9%86%D9%83%D8%B3%D8%A7%D8%B1_%D8%AC%D9%88%D9%8A', kind: 'wikipedia' },
        { label: 'أكبر سيفي (2016): مدى دقة حساب الشروق والغروب', url: 'https://astronomycenter.net/pdf/saifee_2106.pdf', kind: 'paper' },
        { label: 'ابن الهيثم — كتاب المناظر', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D8%A8%D9%86_%D8%A7%D9%84%D9%87%D9%8A%D8%AB%D9%85', kind: 'classical' },
      ],
    },
  },

  city_shift: {
    id: 'city_shift',
    en: {
      title: 'East–West City Diameter Shift',
      subtitle: 'Conservative Prayer Timetable Margin Across Wide Cities',
      explanation:
        'Large metropolitan areas can span 15–50 km east to west, causing sunrise and sunset to differ by 1–3 minutes across the city. To keep a single unified timetable safe for all residents, morning prayers (Fajr & Shurooq) are evaluated at the eastern edge while Dhuhr, Asr, Maghrib, and Isha are evaluated at the western edge.',
      formula: 'Δλ = ± D_km / (2 · R⊕ · cos φ)',
      sources: [
        { label: 'Odeh (2010): Astronomical & Juristic Problems in Prayer Times', url: 'https://astronomycenter.net/pdf/Salat_Problems_2010.pdf', kind: 'paper' },
        { label: 'Odeh (2012): Ensuring Accuracy of Salat Times in Calendars', url: 'https://astronomycenter.net/pdf/2012_Salat_Observation.pdf', kind: 'paper' },
        { label: 'Accurate Times Documentation (IAC)', url: 'https://astronomycenter.net/accut.html', kind: 'standard' },
      ],
    },
    ar: {
      title: 'إزاحة قطر المدينة (شرق–غرب)',
      subtitle: 'توحيد مواقيت الصلاة للمدن الواسعة',
      explanation:
        'تمتد المدن الكبرى أحياناً لعشرات الكيلومترات شرقاً وغرباً مما يسبب فرقاً قدره دقيقة إلى ثلاث دقائق في الشروق والغروب بين أطرافها. ولإخراج تقويم موحد وآمن لجميع سكان المدينة، يُحسب الفجر والشروق عند الطرف الشرقي ويُحسب الظهر والعصر والمغرب والعشاء عند الطرف الغربي.',
      formula: 'Δλ = ± D_km / (2 · R⊕ · cos φ)',
      sources: [
        { label: 'عودة (2010): إشكاليات فلكية وفقهية حول مواقيت الصلاة', url: 'https://astronomycenter.net/pdf/Salat_Problems_2010.pdf', kind: 'paper' },
        { label: 'عودة (2012): كيفية التحقق من صحة مواقيت الصلاة في التقاويم', url: 'https://astronomycenter.net/pdf/2012_Salat_Observation.pdf', kind: 'paper' },
        { label: 'توثيق برنامج المواقيت الدقيقة (مركز الفلك الدولي)', url: 'https://astronomycenter.net/accut.html', kind: 'standard' },
      ],
    },
  },

  twilight_angle: {
    id: 'twilight_angle',
    en: {
      title: 'Fajr & Isha Depression Angles',
      subtitle: 'Solar Altitude Below Horizon',
      explanation:
        'Fajr begins at true dawn (al-Fajr al-Sadiq) when the Sun reaches a specific depression angle below the eastern horizon (commonly 18°–19.5°), and Isha begins when evening twilight disappears (commonly 15°–18°). Different Islamic authorities adopt slightly different angles based on local sky-brightness studies and juristic tradition.',
      formula: 'h☉ = −α_Fajr (morning), h☉ = −α_Isha (evening)',
      sources: [
        { label: 'Yallop (1996): Sunrise, Sunset & Twilight Illumination', url: 'https://astronomycenter.net/pdf/yallop_1996.pdf', kind: 'paper' },
        { label: 'Odeh (2010): Astronomical & Juristic Problems in Prayer Times', url: 'https://astronomycenter.net/pdf/Salat_Problems_2010.pdf', kind: 'paper' },
        { label: 'Wikipedia: Salah Times', url: 'https://en.wikipedia.org/wiki/Salah_times', kind: 'wikipedia' },
        { label: 'Al-Biruni — On Twilight Depression (~18°)', url: 'https://en.wikipedia.org/wiki/Al-Biruni', kind: 'classical' },
      ],
    },
    ar: {
      title: 'زوايا انخفاض الشمس للفجر والعشاء',
      subtitle: 'انحطاط الشمس تحت الأفق',
      explanation:
        'يدخل وقت الفجر الصادق عندما تصل الشمس إلى زاوية انخفاض محددة تحت الأفق الشرقي (غالباً بين 18° و19.5°)، ويدخل العشاء بغياب الشفق الأحمر أو الأبيض (غالباً بين 15° و18°). وتختلف الهيئات الشرعية والفلكية قليلاً في الزاوية المعتمدة تبعاً للرصد المحلي والمذهب.',
      formula: 'h☉ = −α_Fajr (morning), h☉ = −α_Isha (evening)',
      sources: [
        { label: 'الأندلسي الفاسي (1975): مقدار انحطاط الشمس للفجر والشفق', url: 'https://astronomycenter.net/pdf/fajer.pdf', kind: 'paper' },
        { label: 'عودة (2010): إشكاليات فلكية وفقهية حول مواقيت الصلاة', url: 'https://astronomycenter.net/pdf/Salat_Problems_2010.pdf', kind: 'paper' },
        { label: 'ويكيبيديا: مواقيت الصلاة', url: 'https://ar.wikipedia.org/wiki/%D9%85%D9%88%D8%A7%D9%82%D9%8A%D8%AA_%D8%A7%D9%84%D8%B5%D9%84%D8%A7%D8%A9', kind: 'wikipedia' },
        { label: 'البيروني — تقدير زاوية الفجر (18°)', url: 'https://ar.wikipedia.org/wiki/%D8%A3%D8%A8%D9%88_%D8%A7%D9%84%D8%B1%D9%8A%D8%AD%D8%A7%D9%86_%D8%A7%D9%84%D8%A8%D9%8A%D8%B1%D9%88%D9%86%D9%8A', kind: 'classical' },
      ],
    },
  },

  asr_shadow: {
    id: 'asr_shadow',
    en: {
      title: 'Asr Shadow Ratio (1× Standard vs. 2× Hanafi)',
      subtitle: 'Gnomon Shadow Length Formula',
      explanation:
        'Asr begins when the shadow of a vertical gnomon equals its noon shadow plus either once its length (Shafi’i, Maliki, Hanbali — Standard) or twice its length (Hanafi). Geometrically this defines the exact solar altitude from the noon zenith distance |φ − δ|.',
      formula: 'h_Asr = arccot(k + tan|φ − δ|), k ∈ {1, 2}',
      sources: [
        { label: 'Özlem (2016): Impact of Atmospheric Refraction on Asr Time', url: 'https://astronomycenter.net/pdf/ozlem_2016.pdf', kind: 'paper' },
        { label: 'Mohamoud (2017): Tracing the Shadow — Spherical Trigonometry', url: 'https://astronomycenter.net/pdf/mohamoud_2017.pdf', kind: 'paper' },
        { label: 'Wikipedia: Asr Prayer', url: 'https://en.wikipedia.org/wiki/Asr_prayer', kind: 'wikipedia' },
        { label: 'Ibn al-Shatir — Al-Zij al-Jadid (Timekeeping)', url: 'https://en.wikipedia.org/wiki/Ibn_al-Shatir', kind: 'classical' },
      ],
    },
    ar: {
      title: 'ظل صلاة العصر (المثل والمثلين)',
      subtitle: 'معادلة طول ظل الشاخص',
      explanation:
        'يدخل وقت العصر عندما يصبح طول ظل الشاخص مساوياً لظل الزوال مضافاً إليه مثل طوله (جمهور الفقهاء: الشافعية والمالكية والحنابلة) أو مثلي طوله (المذهب الحنفي). وتُحسب منه زاوية ارتفاع الشمس الدقيقة بدلالة خط العرض وميل الشمس.',
      formula: 'h_Asr = arccot(k + tan|φ − δ|), k ∈ {1, 2}',
      sources: [
        { label: 'بلفقيه (2007): دخول وقت صلاة العصر من التقريب إلى التحقيق', url: 'https://astronomycenter.net/pdf/balfaqeh_2007.pdf', kind: 'paper' },
        { label: 'خانجي (2006): أول وقت صلاة العصر — نقد ومعيار بديل', url: 'https://astronomycenter.net/pdf/khanji_2006.pdf', kind: 'paper' },
        { label: 'ويكيبيديا: صلاة العصر', url: 'https://ar.wikipedia.org/wiki/%D8%B5%D9%84%D8%A7%D8%A9_%D8%A7%D9%84%D8%B9%D8%B5%D8%B1', kind: 'wikipedia' },
        { label: 'ابن الشاطر — الزيج الجديد وعلم الميقات', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D8%A8%D9%86_%D8%A7%D9%84%D8%B4%D8%A7%D8%B7%D8%B1', kind: 'classical' },
      ],
    },
  },

  high_latitude: {
    id: 'high_latitude',
    en: {
      title: 'High-Latitude Prayer Fallback Methods',
      subtitle: 'When Twilight Persists All Night (|φ| > 48°)',
      explanation:
        'During summer at latitudes above ~48°, the Sun never dips 18° below the horizon, causing astronomical twilight (Fajr and Isha) to merge continuously. Juristic councils provide estimation methods such as Nearest Latitude (MWL 2009), Middle of the Night, One-Seventh of the Night, or Angle-Based proportioning.',
      formula: 'Applicable when min(h☉) > −α_Fajr / −α_Isha',
      sources: [
        { label: 'Odeh (2009): Estimating Fajr & Isha (Lat 48.6°–66.6°)', url: 'https://astronomycenter.net/pdf/2009_High_Latitude.pdf', kind: 'paper' },
        { label: 'Tarabishy (2014): Salat / Fasting Time in Northern Regions', url: 'https://astronomycenter.net/pdf/tarabishyshigh_2014.pdf', kind: 'paper' },
        { label: 'Wikipedia: Salah Times (High Latitudes)', url: 'https://en.wikipedia.org/wiki/Salah_times', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'طرق تقدير المواقيت في خطوط العرض العليا',
      subtitle: 'عند عدم غياب الشفق صيفاً (|φ| > 48°)',
      explanation:
        'في فصل الصيف عند خطوط العرض التي تتجاوز 48° تقريباً، لا تنخفض الشمس بمقدار 18° تحت الأفق فتندمج علامتا العشاء والفجر. وتعتمد المجامع الفقهية طرق تقدير مثل أقرب خط عرض معتدل (رابطة العالم الإسلامي 2009) أو منتصف الليل أو سُبع الليل أو النسبة الزاوية.',
      formula: 'min(h☉) > −α_Fajr / −α_Isha',
      sources: [
        { label: 'عودة (2009): تقدير الفجر والعشاء بين خطي عرض 48.6° و66.6°', url: 'https://astronomycenter.net/pdf/2009_High_Latitude.pdf', kind: 'paper' },
        { label: 'خانجي (2010): مواقيت العبادات في خطوط العرض الكبيرة', url: 'https://astronomycenter.net/pdf/khanji_2010.pdf', kind: 'paper' },
        { label: 'ويكيبيديا: مواقيت الصلاة', url: 'https://ar.wikipedia.org/wiki/%D9%85%D9%88%D8%A7%D9%82%D9%8A%D8%AA_%D8%A7%D9%84%D8%B5%D9%84%D8%A7%D8%A9', kind: 'wikipedia' },
      ],
    },
  },

  arcv: {
    id: 'arcv',
    en: {
      title: 'Arc of Vision (ARCV)',
      subtitle: 'Moon–Sun Relative Altitude',
      explanation:
        'ARCV is the difference in altitude between the center of the Moon and the center of the Sun at the time of observation (typically sunset or Best Time). Higher ARCV lifts the thin lunar crescent above the bright horizon glow, strongly improving visibility.',
      formula: 'ARCV = h☾ − h☉',
      sources: [
        { label: 'Odeh (2004): New Criterion for Lunar Crescent Visibility', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
        { label: 'Yallop (1997): Predicting First Sighting of New Crescent', url: 'https://astronomycenter.net/pdf/yallop_1997.pdf', kind: 'paper' },
        { label: 'Caldwell & Laney (2001): First Visibility of Lunar Crescent (SAAO)', url: 'https://astronomycenter.net/pdf/saao_2001.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'قوس الرؤية (ARCV)',
      subtitle: 'فرق الارتفاع بين القمر والشمس',
      explanation:
        'يمثل قوس الرؤية الفرق بين ارتفاع مركز القمر وارتفاع مركز الشمس عند وقت الرصد (عادةً عند الغروب أو أفضل وقت للرصد). كلما زاد قوس الرؤية ارتفع الهلال فوق وهج الأفق الساطع فازدادت فرص رؤيته.',
      formula: 'ARCV = h☾ − h☉',
      sources: [
        { label: 'دراسة محمد عودة: معيار جديد لرؤية الهلال', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
        { label: 'مذكرة برنارد يالوب (1997) للتنبؤ برؤية الهلال', url: 'https://astronomycenter.net/pdf/yallop_1997.pdf', kind: 'paper' },
        { label: 'كالدويل ولاني (2001): معيار مرصد جنوب أفريقيا (SAAO)', url: 'https://astronomycenter.net/pdf/saao_2001.pdf', kind: 'paper' },
      ],
    },
  },

  daz: {
    id: 'daz',
    en: {
      title: 'Relative Azimuth (DAZ)',
      subtitle: 'Horizontal Separation Along Horizon',
      explanation:
        'DAZ is the absolute difference in azimuth between the Sun and the Moon along the horizon. Together with ARCV, it forms the right spherical triangle yielding the Arc of Light (ARCL / elongation).',
      formula: 'DAZ = |A☾ − A☉|',
      sources: [
        { label: 'Yallop (1997): Predicting First Sighting of New Crescent', url: 'https://astronomycenter.net/pdf/yallop_1997.pdf', kind: 'paper' },
        { label: 'Caldwell & Laney (2001): SAAO Crescent Visibility', url: 'https://astronomycenter.net/pdf/saao_2001.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'فرق السمت (DAZ)',
      subtitle: 'البعد الأفقي بين الشمس والقمر على الأفق',
      explanation:
        'يمثل فرق السمت القيمة المطلقة للفرق بين زاوية سمت القمر وسمت الشمس على دائرة الأفق. ويشكل مع قوس الرؤية (ARCV) المثلث الكروي الذي يحدد الاستطالة (قوس النور ARCL).',
      formula: 'DAZ = |A☾ − A☉|',
      sources: [
        { label: 'مذكرة برنارد يالوب (1997) للتنبؤ برؤية الهلال', url: 'https://astronomycenter.net/pdf/yallop_1997.pdf', kind: 'paper' },
        { label: 'كالدويل ولاني (2001): معيار مرصد جنوب أفريقيا (SAAO)', url: 'https://astronomycenter.net/pdf/saao_2001.pdf', kind: 'paper' },
      ],
    },
  },

  crescent_width: {
    id: 'crescent_width',
    en: {
      title: 'Topocentric Crescent Width (W)',
      subtitle: 'Apparent Thickness of the Illuminated Limb',
      explanation:
        'Crescent width W is the angular thickness (in arcminutes) of the widest part of the Moon’s illuminated crescent as seen from the observer’s surface location. Both Odeh (2004) and Yallop (1997) criteria use W alongside ARCV to model human visual contrast thresholds.',
      formula: 'W = SD_topo · (1 − cos ψ)  [arcmin]',
      sources: [
        { label: 'Odeh (2004): New Criterion for Lunar Crescent Visibility', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
        { label: 'Sultan (2005): Explaining & Calculating Crescent Length', url: 'https://astronomycenter.net/pdf/sultan_2005.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'سمك الهلال السطحي (W)',
      subtitle: 'عرض الجزء المضاء من قرص القمر',
      explanation:
        'سمك الهلال W هو العرض الزاوي (بالدقائق القوسية) لأوسع جزء مضاء في الهلال كما يراه الراصد من سطح الأرض. ويُعد مع قوس الرؤية (ARCV) المتغيرين الأساسيين في معياري عودة (2004) ويالوب (1997) لتقدير عتبة تباين العين البشرية.',
      formula: 'W = SD_topo · (1 − cos ψ)  [arcmin]',
      sources: [
        { label: 'دراسة محمد عودة: معيار جديد لرؤية الهلال', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
        { label: 'عبد الحق سلطان (2005): شرح وحساب طول الهلال القمري', url: 'https://astronomycenter.net/pdf/sultan_2005.pdf', kind: 'paper' },
      ],
    },
  },

  odeh_criterion: {
    id: 'odeh_criterion',
    en: {
      title: 'Odeh Crescent Visibility Criterion (2004)',
      subtitle: 'Empirical V-Value Model (737 Observations)',
      explanation:
        'Developed by Mohammad Odeh (IAC) from 737 historical and modern crescent sightings, the Odeh criterion computes a V-value at Best Time (Sunset + 4/9 Lag) from topocentric ARCV and crescent width W. Zones: V ≥ 5.65 (easily naked eye), 2.0 ≤ V < 5.65 (optical aid / possible naked eye), −0.97 ≤ V < 2.0 (optical aid only), V < −0.97 (not visible).',
      formula: 'V = ARCV − (−0.1018 W³ + 0.7319 W² − 6.3226 W + 7.1651)',
      sources: [
        { label: 'Odeh (2004/2006): New Criterion for Lunar Crescent Visibility', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
        { label: 'Sultan (2006): "Best Time" for First Visibility of Crescent', url: 'https://astronomycenter.net/pdf/sultan_2006.pdf', kind: 'paper' },
        { label: 'NASA ADS Record (Exp. Astron. 18, 39–64)', url: 'https://ui.adsabs.harvard.edu/abs/2004ExA....18...39O', kind: 'standard' },
      ],
    },
    ar: {
      title: 'معيار عودة لرؤية الهلال (2004)',
      subtitle: 'نموذج قيمة V المبني على 737 رصداً',
      explanation:
        'طوره محمد عودة (مركز الفلك الدولي) استناداً إلى 737 رصداً تاريخياً وحديثاً للهلال، ويحسب قيمة V عند أفضل وقت للرصد بدلالة قوس الرؤية السطحي وسمك الهلال W: إذا كانت V ≥ 5.65 يُرى بسهولة بالعين المجردة، وبين 2.0 و5.65 ممكن بالعين وبالتلسكوب، وبين −0.97 و2.0 بالتلسكوب فقط، وأقل من −0.97 مستحيل الرؤية.',
      formula: 'V = ARCV − (−0.1018 W³ + 0.7319 W² − 6.3226 W + 7.1651)',
      sources: [
        { label: 'الورقة العلمية لمعيار عودة (النص الكامل)', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
        { label: 'عودة (2004): الهلال بين الحسابات الفلكية والرؤية', url: 'https://astronomycenter.net/pdf/2004_crescent.pdf', kind: 'paper' },
        { label: 'سلطان (2006): أفضل وقت لأول رؤية للهلال القمري', url: 'https://astronomycenter.net/pdf/sultan_2006.pdf', kind: 'paper' },
      ],
    },
  },

  yallop_criterion: {
    id: 'yallop_criterion',
    en: {
      title: 'Yallop Crescent Criterion (1997)',
      subtitle: 'HMNAO q-Value Visibility Classification',
      explanation:
        'Published by Dr. Bernard Yallop of HM Nautical Almanac Office (NAO Technical Note 69), this criterion classifies lunar crescent visibility into zones A through F using the q-parameter evaluated at Best Time from topocentric ARCV and crescent width W.',
      formula: 'q = [ARCV − (11.8371 − 6.3226 W + 0.7319 W² − 0.1018 W³)] / 10',
      sources: [
        { label: 'Yallop (1997): Predicting First Sighting of New Crescent (IAC)', url: 'https://astronomycenter.net/pdf/yallop_1997.pdf', kind: 'paper' },
        { label: 'HMNAO Technical Note 69 (Official Mirror)', url: 'https://astro.ukho.gov.uk/data/tn/naotn69.pdf', kind: 'standard' },
      ],
    },
    ar: {
      title: 'معيار يالوب لرؤية الهلال (1997)',
      subtitle: 'تصنيف معامل q من مكتب التقويم البحري البريطاني',
      explanation:
        'نشره الدكتور برنارد يالوب في المذكرة التقنية NAO TN 69، ويصنف إمكانية رؤية الهلال إلى فئات من A إلى F باستخدام المعامل q المحسوب عند أفضل وقت للرصد من قوس الرؤية وسمك الهلال W.',
      formula: 'q = [ARCV − (11.8371 − 6.3226 W + 0.7319 W² − 0.1018 W³)] / 10',
      sources: [
        { label: 'مذكرة برنارد يالوب (1997) — النص الكامل', url: 'https://astronomycenter.net/pdf/yallop_1997.pdf', kind: 'paper' },
        { label: 'مذكرة المرصد الملكي NAO TN 69', url: 'https://astro.ukho.gov.uk/data/tn/naotn69.pdf', kind: 'standard' },
      ],
    },
  },

  saao_criterion: {
    id: 'saao_criterion',
    en: {
      title: 'SAAO Crescent Criterion (Caldwell & Laney 2001)',
      subtitle: 'South African Astronomical Observatory Lower-Limb DALT–DAZ Model',
      explanation:
        'Derived by John Caldwell and David Laney (2001) at the South African Astronomical Observatory from global sighting records. At sunset (or sunrise), it compares the apparent refracted altitude of the Moon’s lower limb (DALT = h_app − SD) against Table 1 thresholds of Relative Azimuth (DAZ = |Az☾ − Az☉|); optical aid lowers the naked-eye curve by 1.90°.',
      formula: 'DALT_naked(DAZ): 8.19° (@0°) → 4.33° (@21°);  DALT_opt = DALT_naked − 1.90°',
      sources: [
        { label: 'Caldwell & Laney (2001): First Visibility of the Lunar Crescent', url: 'https://astronomycenter.net/pdf/saao_2001.pdf', kind: 'paper' },
        { label: 'Caldwell (2012): Moonset Lag with Arc of Light', url: 'https://astronomycenter.net/pdf/caldwell_2012.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'معيار مرصد جنوب أفريقيا (كالدويل ولاني — SAAO 2001)',
      subtitle: 'نموذج كالدويل ولاني للارتفاع الظاهري للحافة السفلى وفرق السمت',
      explanation:
        'طوره جون كالدويل وديفيد لاني (2001) في مرصد جنوب أفريقيا الفلكي اعتماداً على سجلات الرصد العالمية. يقارن الارتفاع الظاهري للحافة السفلى للقمر عند الغروب بعد تصحيح الانكسار (DALT = h_app − SD) بجدول عتبات فرق السمت (DAZ)؛ ويخفض الرصد بالتلسكوب العتبة بمقدار 1.90°.',
      formula: 'DALT_naked(DAZ): 8.19° (@0°) → 4.33° (@21°);  DALT_opt = DALT_naked − 1.90°',
      sources: [
        { label: 'كالدويل ولاني (2001): الرؤية الأولى لهلال القمر (SAAO)', url: 'https://astronomycenter.net/pdf/saao_2001.pdf', kind: 'paper' },
        { label: 'كالدويل (2012): مكث الهلال والاستطالة للتنبؤ بالرؤية', url: 'https://astronomycenter.net/pdf/caldwell_2012.pdf', kind: 'paper' },
      ],
    },
  },

  mabims_criterion: {
    id: 'mabims_criterion',
    en: {
      title: 'Neo-MABIMS Criterion (2021)',
      subtitle: 'Southeast Asian Regional Imkanur-Rukyat Standard',
      explanation:
        'Adopted in 2021 by the Ministers of Religious Affairs of Brunei, Indonesia, Malaysia, and Singapore (MABIMS). A new lunar month begins if, at sunset, the Moon’s topocentric altitude is at least 3.0° and the Sun–Moon elongation (ARCL) is at least 6.4°.',
      formula: 'Pass ⇔ (h☾ ≥ 3.0°) AND (ARCL ≥ 6.4°)',
      sources: [
        { label: 'Djamaluddin (2001): Re-evaluation of Hilaal Visibility in Indonesia', url: 'https://astronomycenter.net/pdf/djamaluddin_2001_in.pdf', kind: 'paper' },
        { label: 'Ilyas (1994): Lunar Crescent Visibility & Islamic Calendar', url: 'https://astronomycenter.net/pdf/ilyas_1994.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'معيار مابيمس الجديد (Neo-MABIMS 2021)',
      subtitle: 'معيار إمكانية الرؤية في جنوب شرق آسيا',
      explanation:
        'اعتمدته وزارات الشؤون الدينية في بروناي وإندونيسيا وماليزيا وسنغافورة (مابيمس) عام 2021. يثبت دخول الشهر القمري الجديد إذا بلغ ارتفاع القمر عند غروب الشمس 3.0° على الأقل وكانت الاستطالة (ARCL) لا تقل عن 6.4°.',
      formula: 'Pass ⇔ (h☾ ≥ 3.0°) AND (ARCL ≥ 6.4°)',
      sources: [
        { label: 'توماس جمال الدين (2001): إعادة تقييم رؤية الهلال في إندونيسيا', url: 'https://astronomycenter.net/pdf/djamaluddin_2001_in.pdf', kind: 'paper' },
        { label: 'محمد إلياس (1994): معيار رؤية الهلال والتقويم الإسلامي', url: 'https://astronomycenter.net/pdf/ilyas_1994.pdf', kind: 'paper' },
      ],
    },
  },

  umm_al_qura_criterion: {
    id: 'umm_al_qura_criterion',
    en: {
      title: 'Umm al-Qura Calendar Rule',
      subtitle: 'Official Civil Lunar Calendar Criterion of Saudi Arabia',
      explanation:
        'A deterministic astronomical calendar rule rather than a visual sighting model: the new Hijri month begins on the evening when geocentric New Moon conjunction occurs before sunset AND the Moon sets after the Sun (positive lag time > 0 min).',
      formula: 'Pass ⇔ (t_conj < t_sunset) AND (t_moonset − t_sunset > 0)',
      sources: [
        { label: 'Khan (2001): Crescent Sighting & Umm al-Qura Calendar', url: 'https://astronomycenter.net/pdf/khan_2001.pdf', kind: 'paper' },
        { label: 'Odeh (2004): Difference Between Crescent & New Moon', url: 'https://astronomycenter.net/pdf/2004_newmoon.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'قاعدة تقويم أم القرى',
      subtitle: 'المعيار الفلكي للتقويم الهجري الرسمي',
      explanation:
        'قاعدة فلكية تقويمية (وليست معياراً لإمكانية الرؤية البصرية): يبدأ الشهر الهجري الجديد إذا حدث الاقتران المركزي (ولادة الهلال) قبل غروب الشمس وغرب القمر بعد غروب الشمس (مكث موجب أكبر من صفر).',
      formula: 'Pass ⇔ (t_conj < t_sunset) AND (t_moonset − t_sunset > 0)',
      sources: [
        { label: 'خان (2001): رؤية الهلال وتقويم أم القرى (عربي)', url: 'https://astronomycenter.net/pdf/khan_2001_arabic.pdf', kind: 'paper' },
        { label: 'عودة (2004): الفرق بين الهلال وتولد الهلال', url: 'https://astronomycenter.net/pdf/2004_newmoon.pdf', kind: 'paper' },
      ],
    },
  },

  qiblah_bearing: {
    id: 'qiblah_bearing',
    en: {
      title: 'Qiblah Great-Circle Bearing',
      subtitle: 'Shortest Geodesic Azimuth to the Ka’bah',
      explanation:
        'The Qiblah direction is the initial azimuth along the shortest great-circle (or WGS84 geodesic) path on Earth’s surface connecting the observer to the Ka’bah in Makkah. Classical Islamic mathematicians such as Al-Biruni and Al-Khwarizmi pioneered spherical trigonometry specifically to solve this problem accurately.',
      formula: 'tan(q) = sin(Δλ) / (cos φ · tan φ_K − sin φ · cos Δλ)',
      sources: [
        { label: 'Tarabishy (2014): Jurisprudence of Qibla', url: 'https://astronomycenter.net/pdf/tarabishyqiblah_2014.pdf', kind: 'paper' },
        { label: 'Wikipedia: Qibla', url: 'https://en.wikipedia.org/wiki/Qibla', kind: 'wikipedia' },
        { label: 'Al-Biruni — Determination of the Coordinates of Cities', url: 'https://en.wikipedia.org/wiki/Al-Biruni', kind: 'classical' },
      ],
    },
    ar: {
      title: 'زاوية اتجاه القبلة (الدائرة العظمى)',
      subtitle: 'أقصر مسار جيوديسي نحو الكعبة المشرفة',
      explanation:
        'اتجاه القبلة هو زاوية السمت على طول أقصر قوس دائرة عظمى (أو مسار جيوديسي على WGS84) يصل بين موقع الراصد والكعبة المشرفة في مكة المكرمة. وقد طوّر علماء الفلك المسلمون كالبيروني والخوارزمي حساب المثلثات الكروية خصيصاً لحل هذه المسألة بدقة فائقة.',
      formula: 'tan(q) = sin(Δλ) / (cos φ · tan φ_K − sin φ · cos Δλ)',
      sources: [
        { label: 'بيلاني (2003): دراسة جيوديزية لتحديد اتجاه القبلة', url: 'https://astronomycenter.net/pdf/bilani_2003.pdf', kind: 'paper' },
        { label: 'خانجي (2003): القبلة بين الفقه والفلك والهندسة', url: 'https://astronomycenter.net/pdf/khanji_2003.pdf', kind: 'paper' },
        { label: 'ويكيبيديا: القبلة', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D9%82%D8%A8%D9%84%D8%A9', kind: 'wikipedia' },
        { label: 'البيروني — تحديد نهايات الأماكن', url: 'https://ar.wikipedia.org/wiki/%D8%A3%D8%A8%D9%88_%D8%A7%D9%84%D8%B1%D9%8A%D8%AD%D8%A7%D9%86_%D8%A7%D9%84%D8%A8%D9%8A%D8%B1%D9%88%D9%86%D9%8A', kind: 'classical' },
      ],
    },
  },

  qiblah_time: {
    id: 'qiblah_time',
    en: {
      title: 'Qiblah Alignment Time (Sun & Shadow)',
      subtitle: 'Astronomical Verification Without a Magnetic Compass',
      explanation:
        'Each day (where solar declination permits), there is an exact instant when the Sun’s azimuth equals the Qiblah bearing—or the opposite bearing (+180°), causing the shadow of a vertical pole to point straight toward the Ka’bah. This method is completely immune to magnetic declination and local iron interference.',
      formula: 'Az☉(t) = q  or  Az☉(t) = (q + 180°) mod 360°',
      sources: [
        { label: 'Wikipedia: Qibla Observation by Shadows', url: 'https://en.wikipedia.org/wiki/Qibla#Using_the_Sun', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'وقت رصد القبلة بالشمس والظل',
      subtitle: 'تحديد القبلة بدقة دون بوصلة مغناطيسية',
      explanation:
        'في كل يوم تسمح فيه زاوية ميل الشمس، توجد لحظة دقيقة يطابق فيها سمت الشمس اتجاه القبلة تماماً، أو يعاكسه بـ 180° فيشير ظل أي شاخص عمودي مباشرة نحو الكعبة المشرفة. وتتميز هذه الطريقة باستقلالها التام عن الانحراف المغناطيسي وتشويش المعادن.',
      formula: 'Az☉(t) = q  or  Az☉(t) = (q + 180°) mod 360°',
      sources: [
        { label: 'ويكيبيديا: تحديد القبلة بالشمس', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D9%82%D8%A8%D9%84%D8%A9', kind: 'wikipedia' },
      ],
    },
  },

  besselian_elements: {
    id: 'besselian_elements',
    en: {
      title: 'Besselian Elements (Eclipses)',
      subtitle: 'Fundamental Shadow-Plane Coordinates',
      explanation:
        'Introduced by Friedrich Bessel, Besselian elements project the Moon’s umbral and penumbral shadow cones onto a fundamental plane passing through Earth’s center perpendicular to the shadow axis. From these smoothly varying parameters (x, y, d, l₁, l₂, μ), local contact times (C₁–C₄), magnitude, and obscuration can be computed anywhere on Earth.',
      formula: 'ξ, η, ζ (observer) vs. x, y, l₁, l₂ (shadow cone)',
      sources: [
        { label: 'Wikipedia: Besselian Elements', url: 'https://en.wikipedia.org/wiki/Besselian_elements', kind: 'wikipedia' },
        { label: 'NASA Five Millennium Canon of Solar Eclipses', url: 'https://eclipse.gsfc.nasa.gov/SEcat5/SE2001-2100.html', kind: 'standard' },
      ],
    },
    ar: {
      title: 'عناصر بيسل للكسوف والخسوف',
      subtitle: 'إحداثيات مستوى الظل الأساسي',
      explanation:
        'ابتكرها فريدريش بيسل لإسقاط مخروطي ظل وشبه ظل القمر على مستوى عمودي يمر بمركز الأرض. ومن هذه المعاملات المتغيرة بسلاسة (x, y, d, l₁, l₂, μ) يمكن حساب أوقات الملامسات المحلية (C₁–C₄) ومقدار الكسوف ونسبة الاحتجاب في أي نقطة على سطح الأرض.',
      formula: 'ξ, η, ζ (observer) vs. x, y, l₁, l₂ (shadow cone)',
      sources: [
        { label: 'Wikipedia: Besselian Elements', url: 'https://en.wikipedia.org/wiki/Besselian_elements', kind: 'wikipedia' },
        { label: 'كتالوج ناسا للكسوفات الشمسية', url: 'https://eclipse.gsfc.nasa.gov/SEcat5/SE2001-2100.html', kind: 'standard' },
      ],
    },
  },

  j2000_jnow: {
    id: 'j2000_jnow',
    en: {
      title: 'Reference Epoch (J2000.0 vs. JNow)',
      subtitle: 'Axial Precession of Equatorial Coordinates',
      explanation:
        'Earth’s rotational axis slowly wobbles over a ~25,772-year cycle (precession), shifting celestial Right Ascension and Declination over time. J2000.0 fixes coordinates to the standard equator and equinox of January 1, 2000, whereas JNow gives coordinates for the true equator and equinox of the observing date.',
      formula: 'JNow = Precess(IAU 2006) · J2000.0',
      sources: [
        { label: 'Wikipedia: Epoch (Astronomy — J2000)', url: 'https://en.wikipedia.org/wiki/Epoch_(astronomy)#Julian_years_and_J2000', kind: 'wikipedia' },
        { label: 'Al-Battani & Al-Tusi — Classical Precession Studies', url: 'https://en.wikipedia.org/wiki/Al-Battani', kind: 'classical' },
      ],
    },
    ar: {
      title: 'حقبة الإحداثيات (J2000.0 مقابل JNow)',
      subtitle: 'مبادرة محور دوران الأرض',
      explanation:
        'يدور محور الأرض ببطء في حركة ترنح (المبادرة) تستغرق نحو 25,772 عاماً، مما يغير المطلع المستقيم والميل بمرور الزمن. تثبت حقبة J2000.0 الإحداثيات على استواء واعتدال عام 2000، بينما تعطي JNow الإحداثيات الحقيقية ليوم الرصد نفسه.',
      formula: 'JNow = Precess(IAU 2006) · J2000.0',
      sources: [
        { label: 'ويكيبيديا: حقبة (فلك)', url: 'https://ar.wikipedia.org/wiki/%D8%AD%D9%82%D8%A8%D8%A9_(%D9%81%D9%84%D9%83)', kind: 'wikipedia' },
        { label: 'البتاني — رصد المبادرة والأوج الشمسي', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D8%A8%D8%AA%D8%A7%D9%86%D9%8A', kind: 'classical' },
      ],
    },
  },

  bright_limb: {
    id: 'bright_limb',
    en: {
      title: 'Bright-Limb Position & Crescent Pointing',
      subtitle: 'Aiming Narrow-FOV Telescopes at the Thin Crescent',
      explanation:
        'When imaging an ultra-young crescent with a narrow field-of-view telescope, slewing to the Moon’s center can place the illuminated limb outside the sensor. Computing the bright-limb position angle (χ) minus the parallactic angle (q) shifts telescope coordinates by the lunar semi-diameter directly onto the crescent edge.',
      formula: 'γ = χ − q,  offset = SD_topo along γ',
      sources: [
        { label: 'Wikipedia: Parallactic Angle', url: 'https://en.wikipedia.org/wiki/Parallactic_angle', kind: 'wikipedia' },
        { label: 'Accurate Times Telescope Crescent Pointing (IAC)', url: 'https://astronomycenter.net/accut.html', kind: 'paper' },
      ],
    },
    ar: {
      title: 'زاوية الحافة المضاءة وتوجيه التلسكوب',
      subtitle: 'توجيه التلسكوب ذي المجال الضيق نحو الهلال النحيل',
      explanation:
        'عند تصوير هلال رقيق جداً بتلسكوب ذي مجال رؤية ضيق، قد يؤدي التوجيه إلى مركز القمر إلى خروج حافة الهلال خارج الكادر. وبحساب زاوية موضع الحافة المضاءة (χ) مطروحاً منها زاوية اختلاف المنظر السمتي (q)، تُزاح الإحداثيات بمقدار نصف قطر القمر الزاوي مباشرة نحو حافة الهلال.',
      formula: 'γ = χ − q,  offset = SD_topo along γ',
      sources: [
        { label: 'Wikipedia: Parallactic Angle', url: 'https://en.wikipedia.org/wiki/Parallactic_angle', kind: 'wikipedia' },
        { label: 'ميزة توجيه التلسكوب للهلال (مركز الفلك الدولي)', url: 'https://astronomycenter.net/accut.html', kind: 'paper' },
      ],
    },
  },

  analemma: {
    id: 'analemma',
    en: {
      title: 'Solar Analemma',
      subtitle: 'Figure-8 Annual Curve at Fixed Clock Time',
      explanation:
        'An analemma is the figure-8 curve traced by the Sun in the sky when observed at the exact same mean clock time every day over a full year. Its vertical extent is driven by Earth’s axial tilt (solar declination ±23.44°), while its horizontal width reflects the Equation of Time caused by orbital eccentricity and obliquity.',
      formula: 'x = EoT(t),  y = δ(t)',
      sources: [
        { label: 'Wikipedia: Analemma', url: 'https://en.wikipedia.org/wiki/Analemma', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'الأناليما الشمسية (مخطط الثمانية)',
      subtitle: 'المسار السنوي للشمس عند ساعة ثابتة كل يوم',
      explanation:
        'الأناليما هي المنحنى الشبيه بالرقم 8 الذي ترسمه الشمس في السماء عند رصدها في نفس التوقيت الوسطي كل يوم طوال العام. ينتج امتدادها الرأسي عن ميل محور الأرض (±23.44°)، بينما ينتج عرضها الأفقي عن معادلة الزمن الناتجة عن استطالة مدار الأرض وميل دائرة البروج.',
      formula: 'x = EoT(t),  y = δ(t)',
      sources: [
        { label: 'Wikipedia: Analemma', url: 'https://en.wikipedia.org/wiki/Analemma', kind: 'wikipedia' },
      ],
    },
  },

  solstice: {
    id: 'solstice',
    en: {
      title: 'Solstice (Summer & Winter)',
      subtitle: 'Extreme Solar Declination Bounds (±23.44°)',
      explanation:
        'The two instants each year when the Sun reaches its maximum northern (+23.44°, around June 21) or southern (−23.44°, around December 21) declination. Together, the Summer and Winter Solstice arcs bound the entire annual band of positions the Sun can ever occupy in the local sky.',
      formula: 'δ_max ≈ ±ε ≈ ±23.44°',
      sources: [
        { label: 'Wikipedia: Solstice', url: 'https://en.wikipedia.org/wiki/Solstice', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'الانقلاب الشمسي (الصيفي والشتوي)',
      subtitle: 'أقصى ميل شمالي وجنوبي للشمس (±23.44°)',
      explanation:
        'اللحظتان اللتان تبلغ فيهما الشمس أقصى ميل لها شمال خط الاستواء السماوي (+23.44° قرب 21 يونيو) أو جنوبه (−23.44° قرب 21 ديسمبر). ويحدد قوسا الانقلابين الصيفي والشتوي النطاق الكامل لحركة الشمس السنوية في القبة السماوية.',
      formula: 'δ_max ≈ ±ε ≈ ±23.44°',
      sources: [
        { label: 'ويكيبيديا: انقلاب شمسي', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D9%86%D9%82%D9%84%D8%A7%D8%A8_%D8%B4%D9%85%D8%B3%D9%8A', kind: 'wikipedia' },
      ],
    },
  },

  equinox: {
    id: 'equinox',
    en: {
      title: 'Equinox (Vernal & Autumnal)',
      subtitle: 'Sun Crossing the Celestial Equator (δ = 0°)',
      explanation:
        'The two instants each year (around March 20 and September 22) when the Sun crosses the celestial equator (declination 0°). At the equinoxes, the Sun rises nearly due East, sets nearly due West, and day and night are approximately equal worldwide.',
      formula: 'δ = 0°,  Az_rise ≈ 90°,  Az_set ≈ 270°',
      sources: [
        { label: 'Wikipedia: Equinox', url: 'https://en.wikipedia.org/wiki/Equinox', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'الاعتدال (الربيعي والخريفي)',
      subtitle: 'عبور الشمس لخط الاستواء السماوي (δ = 0°)',
      explanation:
        'اللحظتان اللتان تعبر فيهما الشمس خط الاستواء السماوي (ميل 0°) قرب 20 مارس و22 سبتمبر. في الاعتدالين تشرق الشمس من الشرق الحقيقي تقريباً وتغرب في الغرب الحقيقي، ويتساوى الليل والنهار تقريباً في جميع أنحاء الأرض.',
      formula: 'δ = 0°,  Az_rise ≈ 90°,  Az_set ≈ 270°',
      sources: [
        { label: 'ويكيبيديا: اعتدال ربيعي', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D8%B9%D8%AA%D8%AF%D8%A7%D9%84_%D8%B1%D8%A8%D9%8A%D8%B9%D9%8A', kind: 'wikipedia' },
      ],
    },
  },

  stereographic_projection: {
    id: 'stereographic_projection',
    en: {
      title: 'Stereographic Projection',
      subtitle: 'Conformal 2D Polar Projection of the Celestial Dome',
      explanation:
        'A conformal projection mapping the 3D celestial hemisphere onto a 2D circular chart from the nadir point. Circles on the sky remain circles on the plane, and local angles are preserved—the same mathematical principle that powers the classical Islamic astrolabe (الأصطرلاب).',
      formula: 'r = R · tan((90° − h) / 2)',
      sources: [
        { label: 'Wikipedia: Stereographic Projection', url: 'https://en.wikipedia.org/wiki/Stereographic_projection', kind: 'wikipedia' },
        { label: 'Al-Farghani & Al-Biruni — Astrolabe Projection Theory', url: 'https://en.wikipedia.org/wiki/Astrolabe', kind: 'classical' },
      ],
    },
    ar: {
      title: 'الإسقاط المجسم (الستيريوغرافي)',
      subtitle: 'إسقاط ثنائي الأبعاد للقبة السماوية — أساس الأصطرلاب',
      explanation:
        'إسقاط هندسي محافظ على الزوايا ينقل القبة السماوية ثلاثية الأبعاد إلى قرص مستوٍ انطلاقاً من نقطة النظير. تبقى دوائر السماء دوائر على المستوي مع الحفاظ على الزوايا المحلية، وهو المبدأ الرياضي ذاته الذي بُني عليه الأصطرلاب في الحضارة الإسلامية.',
      formula: 'r = R · tan((90° − h) / 2)',
      sources: [
        { label: 'Wikipedia: Stereographic Projection', url: 'https://en.wikipedia.org/wiki/Stereographic_projection', kind: 'wikipedia' },
        { label: 'البيروني والفرغاني — نظرية تسطيح الكرة والأصطرلاب', url: 'https://ar.wikipedia.org/wiki/%D8%A3%D8%B3%D8%B7%D8%B1%D9%84%D8%A7%D8%A8', kind: 'classical' },
      ],
    },
  },

  gnomon: {
    id: 'gnomon',
    en: {
      title: 'Gnomon (المقياس / الشاخص)',
      subtitle: 'Vertical Shadow Rod for Noon, Asr & Qiblah',
      explanation:
        'A vertical rod (al-miqyas or al-shakhis) placed on level ground whose shadow length and direction directly reveal solar altitude and azimuth. Classical Islamic timekeeping (ʿIlm al-Miqat) defines Asr when the gnomon shadow reaches 1× (Shafiʿi) or 2× (Hanafi) the rod height plus its minimum solar-noon shadow.',
      formula: 's(h) = H / tan(h),  s_Asr = s_noon + k · H  (k ∈ {1, 2})',
      sources: [
        { label: 'Wikipedia: Gnomon', url: 'https://en.wikipedia.org/wiki/Gnomon', kind: 'wikipedia' },
        { label: 'Al-Biruni — Kitab Ifrad al-Maqal fi Amr al-Zilal (Exhaustive Treatise on Shadows)', url: 'https://en.wikipedia.org/wiki/Al-Biruni', kind: 'classical' },
      ],
    },
    ar: {
      title: 'المقياس / الشاخص (Gnomon)',
      subtitle: 'عمود الظل لتحديد الزوال والعصر والقبلة',
      explanation:
        'عمود رأسي يُنصب على سطح مستوٍ فيكشف طول ظله واتجاهه عن ارتفاع الشمس وسمتها بدقة. ويعتمد علم الميقات الإسلامي على الشاخص لتحديد وقت العصر حين يصير ظل الشيء مثله (عند الجمهور) أو مثليه (عند الحنفية) مضافاً إليه ظل الزوال (الفيء).',
      formula: 's(h) = H / tan(h),  s_Asr = s_noon + k · H  (k ∈ {1, 2})',
      sources: [
        { label: 'البيروني — إفراد المقال في أمر الظلال', url: 'https://ar.wikipedia.org/wiki/%D8%A3%D8%A8%D9%88_%D8%A7%D9%84%D8%B1%D9%8A%D8%AD%D8%A7%D9%86_%D8%A7%D9%84%D8%A8%D9%8A%D8%B1%D9%88%D9%86%D9%8A', kind: 'classical' },
      ],
    },
  },

  equation_of_time: {
    id: 'equation_of_time',
    en: {
      title: 'Equation of Time (تعديل الأيام / معادلة الزمن)',
      subtitle: 'Apparent Solar Time minus Mean Solar Time',
      explanation:
        'The difference between true sundial (apparent solar) time and uniform clock (mean solar) time, ranging from about −14.2 minutes in February to +16.4 minutes in November. It arises from the combined effects of Earth’s elliptical orbit and the 23.44° obliquity of the ecliptic.',
      formula: 'EoT = Apparent Solar Time − Mean Solar Time',
      sources: [
        { label: 'Wikipedia: Equation of Time', url: 'https://en.wikipedia.org/wiki/Equation_of_time', kind: 'wikipedia' },
        { label: 'Ibn Yunus & Al-Battani — Taʿdil al-Ayyam', url: 'https://en.wikipedia.org/wiki/Equation_of_time', kind: 'classical' },
      ],
    },
    ar: {
      title: 'معادلة الزمن (تعديل الأيام)',
      subtitle: 'الفرق بين الزمن الشمسي الحقيقي والوسطي',
      explanation:
        'الفرق بين التوقيت الشمسي الحقيقي (المزولة) والتوقيت الشمسي الوسطي (الساعة المنتظمة)، ويتراوح بين نحو −14.2 دقيقة في فبراير و+16.4 دقيقة في نوفمبر نتيجة لاجتماع استطالة مدار الأرض وميل دائرة البروج بزاوية 23.44°.',
      formula: 'EoT = Apparent Solar Time − Mean Solar Time',
      sources: [
        { label: 'ويكيبيديا: معادلة الزمن', url: 'https://ar.wikipedia.org/wiki/%D9%85%D8%B9%D8%A7%D8%AF%D9%84%D8%A9_%D8%A7%D9%84%D8%B2%D9%85%D9%86', kind: 'wikipedia' },
      ],
    },
  },

  topocentric_vs_geocentric: {
    id: 'topocentric_vs_geocentric',
    en: {
      title: 'Topocentric vs. Geocentric Coordinates',
      subtitle: 'Surface Observer (with Lunar Parallax) vs. Center of Earth',
      explanation:
        'Topocentric coordinates are measured from the observer’s actual position on Earth’s surface (WGS84), accounting for lunar diurnal parallax—which lowers the Moon’s apparent altitude near the horizon by ~0.9° to 1.0° compared to Earth’s center. Geocentric coordinates are measured from Earth’s center (parallax-free). Physical visibility criteria (Odeh 2004, Yallop 1997, SAAO) are calibrated in the Topocentric frame, whereas some calendar rules (such as Umm al-Qura conjunction time) cite Geocentric values.',
      formula: 'h_topo ≈ h_geo − HP · cos(h_geo),  HP ≈ 54′–61′',
      sources: [
        { label: 'Odeh (2004/2006) — New Criterion for Lunar Crescent Visibility', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
        { label: 'Wikipedia: Parallax (Lunar Diurnal Parallax)', url: 'https://en.wikipedia.org/wiki/Parallax#Lunar_parallax', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'الإحداثيات السطحية مقابل المركزية (Topocentric vs. Geocentric)',
      subtitle: 'من سطح الأرض (مع اختلاف المنظر القمري) مقابل مركز الأرض',
      explanation:
        'تُقاس الإحداثيات السطحية (Topocentric) من موقع الراصد الفعلي على سطح الأرض وتأخذ في الاعتبار اختلاف المنظر القمري الذي يخفض ارتفاع القمر الظاهري قرب الأفق بنحو 0.9° إلى 1.0° مقارنةً بمركز الأرض. أما الإحداثيات المركزية (Geocentric) فتُقاس من مركز الأرض دون اختلاف منظر. تعتمد معايير الرؤية البصرية (عودة، يالوب، SAAO) على القيم السطحية، بينما تُذكر القيم المركزية في بعض قواعد التقاويم مثل لحظة الاقتران المركزي.',
      formula: 'h_topo ≈ h_geo − HP · cos(h_geo),  HP ≈ 54′–61′',
      sources: [
        { label: 'ورقة محمد عودة (2004/2006)', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
        { label: 'ويكيبيديا: اختلاف المنظر', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D8%AE%D8%AA%D9%84%D8%A7%D9%81_%D8%A7%D9%84%D9%85%D9%86%D8%B8%D8%B1', kind: 'wikipedia' },
      ],
    },
  },

  sunset_moonset_lag: {
    id: 'sunset_moonset_lag',
    en: {
      title: 'Sunset, Moonset & Lag Time (المكث)',
      subtitle: 'Time Difference Between Sunset and Moonset',
      explanation:
        'For a waxing (new evening) crescent, Lag Time is the interval that the Moon remains above the western horizon after Sunset (Moonset − Sunset). For a waning (old morning) crescent, it is Sunrise − Moonrise. If Lag ≤ 0, the Moon sets before the Sun and sighting is physically impossible. Optimal observation (“Best Time”) occurs at Sunset + (4/9)·Lag, when twilight sky brightness drops enough while the Moon is still high enough above horizon extinction.',
      formula: 'Lag = t_Moonset − t_Sunset,  Best Time = t_Sunset + (4/9) · Lag',
      sources: [
        { label: 'Yallop (1997) — HMNAO Technical Note 69', url: 'https://astronomycenter.net/pdf/yallop_1997.pdf', kind: 'paper' },
        { label: 'Odeh (2004/2006) — Crescent Visibility Criterion', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'غروب الشمس وغروب القمر ومدة المكث (Lag Time)',
      subtitle: 'الفرق الزمني بين غروب القمر وغروب الشمس',
      explanation:
        'مدة المكث لهلال أول الشهر هي المدة التي يبقى فيها القمر فوق الأفق الغربي بعد غروب الشمس (غروب القمر − غروب الشمس)، وللهلال الأخير هي الفرق بين شروق الشمس وشروق القمر. إذا كان المكث ≤ 0 دقيقة فإن القمر يغرب قبل الشمس وتستحيل الرؤية. ويُحسب «أفضل وقت للرصد» عند غروب الشمس + (4/9) × المكث، حيث يخفت وهج الشفق مع بقاء الهلال مرتفعاً عن كدرة الأفق.',
      formula: 'Lag = t_Moonset − t_Sunset,  Best Time = t_Sunset + (4/9) · Lag',
      sources: [
        { label: 'ورقة يالوب (1997)', url: 'https://astronomycenter.net/pdf/yallop_1997.pdf', kind: 'paper' },
        { label: 'ورقة محمد عودة (2004/2006)', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
      ],
    },
  },

  moon_age: {
    id: 'moon_age',
    en: {
      title: 'Moon Age (عمر الهلال)',
      subtitle: 'Elapsed Hours Since New Moon Conjunction',
      explanation:
        'The time elapsed between New Moon conjunction (when Moon and Sun share the same ecliptic longitude) and local Sunset (for waxing crescents) or before conjunction at Sunrise (for waning crescents). If Moon Age ≤ 0, conjunction has not yet occurred at sunset. Moon Age differs slightly between Geocentric and Topocentric conjunctions due to lunar parallax.',
      formula: 'Age = t_Sunset − t_Conjunction (hours)',
      sources: [
        { label: 'Odeh (2004/2006) — Crescent Visibility Criterion', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'عمر الهلال (Moon Age)',
      subtitle: 'الساعات المنقضية منذ لحظة الاقتران (المحاق)',
      explanation:
        'المدة الزمنية بالساعات بين لحظة الاقتران الفلكي (تساوي الطول البروجي للشمس والقمر) ولحظة غروب الشمس المحلي (لهلال أول الشهر). إذا كان عمر الهلال ≤ 0 ساعة فهذا يعني أن الاقتران لم يحدث بعد عند الغروب. يختلف العمر قليلاً بين الاقتران المركزي والاقتران السطحي بسبب اختلاف المنظر القمري.',
      formula: 'Age = t_Sunset − t_Conjunction (hours)',
      sources: [
        { label: 'ورقة محمد عودة (2004/2006)', url: 'https://astronomycenter.net/pdf/2006_cri.pdf', kind: 'paper' },
      ],
    },
  },

  lunar_semi_diameter: {
    id: 'lunar_semi_diameter',
    en: {
      title: 'Lunar Semi-Diameter (SD — نصف القطر الزاوي)',
      subtitle: 'Apparent Angular Radius of the Moon',
      explanation:
        'Half of the Moon’s apparent angular diameter in the sky, measured in arcminutes (′). Because the Moon’s orbit is elliptical, SD varies from ~14.7′ at apogee (farthest) to ~16.7′ at perigee (closest), with an additional ~0.3′ topocentric augmentation when high in the sky. Larger SD directly increases crescent width W = SD · (1 − cos ψ), making a perigee crescent easier to see.',
      formula: 'SD = arcsin(R_Moon / Δ_Moon) ≈ 14.7′–16.7′',
      sources: [
        { label: 'Meeus — Astronomical Algorithms (Lunar Semi-Diameter)', url: 'https://en.wikipedia.org/wiki/Angular_diameter', kind: 'standard' },
      ],
    },
    ar: {
      title: 'نصف القطر الزاوي للقمر (SD)',
      subtitle: 'نصف القطر الظاهري لقرص القمر بالدقائق القوسية',
      explanation:
        'نصف القطر الزاوي الظاهري لقرص القمر في السماء ويُقاس بالدقائق القوسية (′). وبسبب إهليلجية مدار القمر يتراوح بين نحو 14.7′ في الأوج (أبعد نقطة) و16.7′ في الحضيض (أقرب نقطة). وزيادة نصف القطر الزاوي تزيد مباشرة من سمك الهلال W = SD · (1 − cos ψ)، مما يسهل رؤية الهلال القريب من الحضيض.',
      formula: 'SD = arcsin(R_Moon / Δ_Moon) ≈ 14.7′–16.7′',
      sources: [
        { label: 'ويكيبيديا: القطر الزاوي', url: 'https://ar.wikipedia.org/wiki/%D9%82%D8%B7%D8%B1_%D8%B2%D8%A7%D9%88%D9%8A', kind: 'wikipedia' },
      ],
    },
  },

  salat_fajr: {
    id: 'salat_fajr',
    en: {
      title: 'Fajr — Astronomical Morning Twilight (الفجر الصادق)',
      subtitle: 'Sun Center at Configured Depression Angle −α_Fajr Before Dawn',
      explanation:
        'Fajr begins when the true morning twilight (al-Fajr al-Sadiq) spreads horizontally along the eastern horizon. Astronomically, this is defined as the Sun’s geometric center reaching a depression angle of −α_Fajr below the horizon (commonly −18°, −18.5°, −19.5°, or −15° depending on regional authority) while the Sun is ascending toward sunrise. Atmospheric scattering of sunlight at high upper-atmosphere altitudes governs the onset of twilight.',
      formula: 'h_Sun = −α_Fajr  (e.g. −18°),  dh/dt > 0',
      sources: [
        { label: 'Wikipedia: Twilight (Astronomical Dawn)', url: 'https://en.wikipedia.org/wiki/Twilight', kind: 'wikipedia' },
        { label: 'Wikipedia: Salah times', url: 'https://en.wikipedia.org/wiki/Salah_times', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'الفجر — بداية الشفق الصباحي الصادق',
      subtitle: 'وصول مركز الشمس إلى زاوية الانخفاض −α_Fajr تحت الأفق الشرقي',
      explanation:
        'يدخل وقت الفجر الصادق عندما يبدأ الضوء الأبيض بالانتشار عرضياً على طول الأفق الشرقي. وفلكياً يُعرّف بلحظة وصول مركز الشمس (وهي صاعدة) إلى زاوية انخفاض محددة تحت الأفق مثل −18° أو −19.5° أو −15° بحسب الهيئة المعتمدة، نتيجة تشتت ضوء الشمس في طبقات الجو العليا.',
      formula: 'h_Sun = −α_Fajr  (مثلاً −18°),  dh/dt > 0',
      sources: [
        { label: 'Wikipedia: Twilight', url: 'https://en.wikipedia.org/wiki/Twilight', kind: 'wikipedia' },
        { label: 'Wikipedia: Salah times', url: 'https://en.wikipedia.org/wiki/Salah_times', kind: 'wikipedia' },
      ],
    },
  },

  salat_shurooq: {
    id: 'salat_shurooq',
    en: {
      title: 'Shurooq — Apparent Sunrise (الشروق)',
      subtitle: 'First Appearance of the Sun’s Upper Limb on the Horizon',
      explanation:
        'Shurooq marks the end of the Fajr window and the exact instant the top edge (upper limb) of the solar disk appears above the eastern horizon. With Atmospheric Effect enabled, refraction bends light by ~34′ at the horizon and the Sun’s semi-diameter is ~16′, so apparent sunrise occurs when the Sun’s geometric center is near −50′ (−0.833°), plus optional elevation horizon dip. Disabling Atmospheric Effect computes the airless upper-limb crossing (−16′).',
      formula: 'h_geom = −SD_Sun − R_horizon − dip(H)  (≈ −50′ with atmosphere)',
      sources: [
        { label: 'Wikipedia: Sunrise', url: 'https://en.wikipedia.org/wiki/Sunrise', kind: 'wikipedia' },
        { label: 'Hohenkerk & Sinclair (1985): NAO Tech Note 63', url: 'https://astro.ukho.gov.uk/data/tn/naotn63.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'الشروق — بزوغ الحافة العليا لقرص الشمس',
      subtitle: 'أول ظهور للحافة العليا للشمس فوق الأفق الشرقي',
      explanation:
        'يمثل الشروق انتهاء وقت الفجر ولحظة ظهور الحافة العليا لقرص الشمس على الأفق الشرقي. عند تفعيل الأثر الجوي يرفع الانكسار صورة الشمس بنحو 34′ إضافةً إلى نصف قطرها (~16′)، فيقع الشروق عندما يكون مركز الشمس الهندسي عند −50′ تقريباً (مع إمكانية إضافة انخفاض الأفق للارتفاع). وعند تعطيل الأثر الجوي يُحسب العبور الهندسي للحافة العليا (−16′).',
      formula: 'h_geom = −SD_Sun − R_horizon − dip(H)  (≈ −50′ مع الجو)',
      sources: [
        { label: 'Wikipedia: Sunrise', url: 'https://en.wikipedia.org/wiki/Sunrise', kind: 'wikipedia' },
        { label: 'Hohenkerk & Sinclair (1985): NAO Tech Note 63', url: 'https://astro.ukho.gov.uk/data/tn/naotn63.pdf', kind: 'paper' },
      ],
    },
  },

  salat_dhuhr: {
    id: 'salat_dhuhr',
    en: {
      title: 'Dhuhr — Solar Meridian Transit / Zawal (الظهر)',
      subtitle: 'Sun’s Highest Altitude & Shortest Gnomon Shadow (s₀)',
      explanation:
        'Dhuhr begins right after Zawal — the instant the Sun’s center crosses the observer’s local celestial meridian (Local Hour Angle H = 0°, due South in the Northern Hemisphere or due North in the Southern Hemisphere) and reaches its maximum daily altitude h_max. At this exact moment a vertical gnomon stick casts its shortest shadow of the day, s₀ = L · tan(|φ − δ|), which serves as the baseline for Asr.',
      formula: 'LHA_Sun = 0°  ⇒  h_max ≈ 90° − |φ − δ|,  s₀ = L · tan(|φ − δ|)',
      sources: [
        { label: 'Wikipedia: Culmination (Solar Transit)', url: 'https://en.wikipedia.org/wiki/Culmination', kind: 'wikipedia' },
        { label: 'Wikipedia: Salah times', url: 'https://en.wikipedia.org/wiki/Salah_times', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'الظهر — الزوال وعبور دائرة الزوال (الظهر)',
      subtitle: 'أعلى ارتفاع للشمس وأقصر ظل للشاخص في اليوم (s₀)',
      explanation:
        'يدخل وقت الظهر بعد الزوال مباشرة، أي لحظة عبور مركز الشمس لدائرة زوال الراصد المحلية (زاوية الساعة H = 0°، باتجاه الجنوب في نصف الكرة الشمالي) حيث تبلغ الشمس أعلى ارتفاع لها وتلقي أقصر ظل في اليوم s₀ = L · tan(|φ − δ|)، وهو الظل المرجعي الذي يُقاس عليه وقت العصر.',
      formula: 'LHA_Sun = 0°  ⇒  h_max ≈ 90° − |φ − δ|,  s₀ = L · tan(|φ − δ|)',
      sources: [
        { label: 'Wikipedia: Culmination', url: 'https://en.wikipedia.org/wiki/Culmination', kind: 'wikipedia' },
        { label: 'Wikipedia: Salah times', url: 'https://en.wikipedia.org/wiki/Salah_times', kind: 'wikipedia' },
      ],
    },
  },

  salat_asr: {
    id: 'salat_asr',
    en: {
      title: 'Asr — Gnomon Shadow Elongation (العصر)',
      subtitle: 'Afternoon Shadow Equals Noon Shadow s₀ Plus k × Stick Length',
      explanation:
        'Asr enters in the afternoon when the shadow cast on level ground by a vertical stick (gnomon) of height L reaches its solar-noon length s₀ plus k times the stick’s height (k = 1 for Standard/Majority schools: Shafiʿi, Maliki, Hanbali; k = 2 for the Hanafi school). Zij solves this against the Sun’s apparent altitude h_app (with atmospheric refraction when enabled, or geometric altitude when disabled).',
      formula: 'Shadow = s₀ + k·L  ⇔  cot(h_Asr) = k + tan(|φ − δ_noon|),  k ∈ {1, 2}',
      sources: [
        { label: 'Wikipedia: Salah times (Asr)', url: 'https://en.wikipedia.org/wiki/Salah_times', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'العصر — زيادة ظل كل شيء مثله أو مثليه بعد الزوال',
      subtitle: 'طول الظل = ظل الزوال (s₀) + مثل أو مثلي طول الشاخص (k·L)',
      explanation:
        'يدخل وقت العصر بعد الظهر عندما يصير ظل الشاخص العمودي (بطول L) مساوياً لطول ظله عند الزوال s₀ مضافاً إليه مثل طوله (k = 1 عند الجمهور: الشافعية والمالكية والحنابلة) أو مثليه (k = 2 عند الحنفية). ويحسب زيج اللحظة الدقيقة التي يبلغ فيها الارتفاع الظاهري للشمس القيمة المقابلة لهذا الظل (مع الانكسار الجوي أو دونه).',
      formula: 'الظل = s₀ + k·L  ⇔  cot(h_Asr) = k + tan(|φ − δ_noon|),  k ∈ {1, 2}',
      sources: [
        { label: 'Wikipedia: Salah times', url: 'https://en.wikipedia.org/wiki/Salah_times', kind: 'wikipedia' },
      ],
    },
  },

  salat_maghrib: {
    id: 'salat_maghrib',
    en: {
      title: 'Maghrib — Apparent Sunset (المغرب)',
      subtitle: 'Complete Disappearance of the Sun’s Upper Limb Below the Horizon',
      explanation:
        'Maghrib begins the moment the Sun’s upper limb completely disappears below the western horizon (or at −4.5° depression under the Tehran convention). With Atmospheric Effect enabled, atmospheric bending (~34′) keeps the upper limb (~16′) visible until the Sun’s geometric center sinks to approximately −50′ (−0.833°). Disabling Atmospheric Effect computes the airless geometric setting (−16′).',
      formula: 'h_geom = −SD_Sun − R_horizon − dip(H)  (≈ −50′ with atmosphere),  dh/dt < 0',
      sources: [
        { label: 'Wikipedia: Sunset', url: 'https://en.wikipedia.org/wiki/Sunset', kind: 'wikipedia' },
        { label: 'Hohenkerk & Sinclair (1985): NAO Tech Note 63', url: 'https://astro.ukho.gov.uk/data/tn/naotn63.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'المغرب — غروب الحافة العليا لقرص الشمس',
      subtitle: 'الاختفاء الكامل لقرص الشمس تحت الأفق الغربي',
      explanation:
        'يدخل وقت المغرب لحظة غياب الحافة العليا لقرص الشمس تماماً تحت الأفق الغربي (أو عند انخفاض −4.5° في طريقة طهران). عند تفعيل الأثر الجوي يؤخر الانكسار (~34′) ونصف القطر (~16′) غروب الحافة العليا حتى يبلغ مركز الشمس −50′ تقريباً. وعند تعطيل الأثر الجوي يُحسب الغروب الهندسي الخالي من الجو (−16′).',
      formula: 'h_geom = −SD_Sun − R_horizon − dip(H)  (≈ −50′ مع الجو),  dh/dt < 0',
      sources: [
        { label: 'Wikipedia: Sunset', url: 'https://en.wikipedia.org/wiki/Sunset', kind: 'wikipedia' },
        { label: 'Hohenkerk & Sinclair (1985): NAO Tech Note 63', url: 'https://astro.ukho.gov.uk/data/tn/naotn63.pdf', kind: 'paper' },
      ],
    },
  },

  salat_isha: {
    id: 'salat_isha',
    en: {
      title: 'Isha — Evening Twilight End (العشاء)',
      subtitle: 'Disappearance of Red/White Twilight Glow (−α_Isha or Fixed Offset)',
      explanation:
        'Isha begins when the evening twilight disappears from the western sky and true night darkness settles. Astronomically, most conventions define this as the descending Sun’s geometric center reaching depression angle −α_Isha (such as −18°, −17.5°, −17°, −15°, or −14°), whereas Umm al-Qura defines it as +90 minutes after Maghrib (+120 minutes in Ramadan).',
      formula: 'h_Sun = −α_Isha  (dh/dt < 0)  or  t_Maghrib + 90m / 120m',
      sources: [
        { label: 'Wikipedia: Twilight (Astronomical Dusk)', url: 'https://en.wikipedia.org/wiki/Twilight', kind: 'wikipedia' },
        { label: 'Wikipedia: Salah times', url: 'https://en.wikipedia.org/wiki/Salah_times', kind: 'wikipedia' },
      ],
    },
    ar: {
      title: 'العشاء — غياب الشفق المسائي (الأحمر والأبيض)',
      subtitle: 'وصول مركز الشمس الهابطة إلى زاوية −α_Isha أو المدة المحددة',
      explanation:
        'يدخل وقت العشاء عند غياب الشفق من الأفق الغربي وحلول الظلام الليلي التام. وتحدده أغلب المدارس الفلكية بوصول مركز الشمس الهابطة إلى زاوية انخفاض تحت الأفق مثل −18° أو −17.5° أو −17° أو −15°، بينما يعتمده تقويم أم القرى بمدة ثابتة قدرها +90 دقيقة بعد المغرب (+120 دقيقة في رمضان).',
      formula: 'h_Sun = −α_Isha  (dh/dt < 0)  أو  t_Maghrib + 90/120 دقيقة',
      sources: [
        { label: 'Wikipedia: Twilight', url: 'https://en.wikipedia.org/wiki/Twilight', kind: 'wikipedia' },
        { label: 'Wikipedia: Salah times', url: 'https://en.wikipedia.org/wiki/Salah_times', kind: 'wikipedia' },
      ],
    },
  },
};
