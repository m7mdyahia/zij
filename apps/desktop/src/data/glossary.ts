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
  | 'qiblah_bearing'
  | 'qiblah_time'
  | 'besselian_elements'
  | 'j2000_jnow'
  | 'bright_limb';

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
        { label: 'IAU 2000 Resolution B1.9 (TT)', url: 'https://www.iau.org/static/resolutions/IAU2000_French.pdf', kind: 'standard' },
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
        { label: 'Odeh (2004): New Criterion for Lunar Crescent Visibility', url: 'https://ui.adsabs.harvard.edu/abs/2004ExA....18...39O', kind: 'paper' },
      ],
    },
    ar: {
      title: 'الاستطالة (ARCL / ψ)',
      subtitle: 'البعد الزاوي بين الشمس والقمر',
      explanation:
        'الاستطالة (وتُعرف بقوس النور ARCL) هي المسافة الزاوية بين مركزي الشمس والقمر كما يراهما الراصد. تقترب الاستطالة من 0° لحظة الاقتران (المحاق)، ولا تمكن رؤية الهلال عادةً إلا إذا تجاوزت الاستطالة السطحية حد دانجون القريب من 7°–8°.',
      formula: 'cos(ψ) = sin(δ☉)sin(δ☾) + cos(δ☉)cos(δ☾)cos(α☉ − α☾)',
      sources: [
        { label: 'ويكيبيديا: استطالة (فلك)', url: 'https://ar.wikipedia.org/wiki/%D8%A7%D8%B3%D8%AA%D8%B7%D8%A7%D9%84%D8%A9_(%D9%81%D9%84%D9%83)', kind: 'wikipedia' },
        { label: 'دراسة محمد عودة (2004) لمعيار رؤية الهلال', url: 'https://ui.adsabs.harvard.edu/abs/2004ExA....18...39O', kind: 'paper' },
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
        { label: 'ويكيبيديا: نظام إحداثيات بروجي', url: 'https://ar.wikipedia.org/wiki/%D9%86%D8%B8%D8%A7%D9%85_%D8%A5%D8%AD%D8%AF%D8%A7%D8%AB%D9%8A%D8%A7%D8%AA_%D8%A8%D8%B1%D9%88%D8%AC%D9%8A', kind: 'wikipedia' },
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
        { label: 'ويكيبيديا: نظام إحداثيات بروجي', url: 'https://ar.wikipedia.org/wiki/%D9%86%D8%B8%D8%A7%D9%85_%D8%A5%D8%AD%D8%AF%D8%A7%D8%AB%D9%8A%D8%A7%D8%AA_%D8%A8%D8%B1%D9%88%D8%AC%D9%8A', kind: 'wikipedia' },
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
        { label: 'IAU 2012 Resolution B2', url: 'https://www.iau.org/static/resolutions/IAU2012_English.pdf', kind: 'standard' },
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
        { label: 'قرار الاتحاد الفلكي الدولي 2012 B2', url: 'https://www.iau.org/static/resolutions/IAU2012_English.pdf', kind: 'standard' },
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
        { label: 'ويكيبيديا: معدل السقوط الحراري', url: 'https://ar.wikipedia.org/wiki/%D9%85%D8%B9%D8%AF%D9%84_%D8%A7%D9%84%D8%B3%D9%82%D9%88%D8%B7_%D8%A7%D9%84%D8%AD%D8%B1%D8%A7%D8%B1%D9%8A', kind: 'wikipedia' },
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
        { label: 'Accurate Times Documentation (Mohammad Odeh / IAC)', url: 'https://astronomycenter.net/accut.html', kind: 'paper' },
      ],
    },
    ar: {
      title: 'إزاحة قطر المدينة (شرق–غرب)',
      subtitle: 'توحيد مواقيت الصلاة للمدن الواسعة',
      explanation:
        'تمتد المدن الكبرى أحياناً لعشرات الكيلومترات شرقاً وغرباً مما يسبب فرقاً قدره دقيقة إلى ثلاث دقائق في الشروق والغروب بين أطرافها. ولإخراج تقويم موحد وآمن لجميع سكان المدينة، يُحسب الفجر والشروق عند الطرف الشرقي ويُحسب الظهر والعصر والمغرب والعشاء عند الطرف الغربي.',
      formula: 'Δλ = ± D_km / (2 · R⊕ · cos φ)',
      sources: [
        { label: 'توثيق برنامج المواقيت الدقيقة (مركز الفلك الدولي)', url: 'https://astronomycenter.net/accut.html', kind: 'paper' },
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
        { label: 'Wikipedia: Salah Times (High Latitudes)', url: 'https://en.wikipedia.org/wiki/Salah_times', kind: 'wikipedia' },
        { label: 'ICOP / MWL 2009 High-Latitude Paper', url: 'https://astronomycenter.net/paper.html', kind: 'paper' },
      ],
    },
    ar: {
      title: 'طرق تقدير المواقيت في خطوط العرض العليا',
      subtitle: 'عند عدم غياب الشفق صيفاً (|φ| > 48°)',
      explanation:
        'في فصل الصيف عند خطوط العرض التي تتجاوز 48° تقريباً، لا تنخفض الشمس بمقدار 18° تحت الأفق فتندمج علامتا العشاء والفجر. وتعتمد المجامع الفقهية طرق تقدير مثل أقرب خط عرض معتدل (رابطة العالم الإسلامي 2009) أو منتصف الليل أو سُبع الليل أو النسبة الزاوية.',
      formula: 'min(h☉) > −α_Fajr / −α_Isha',
      sources: [
        { label: 'ويكيبيديا: مواقيت الصلاة', url: 'https://ar.wikipedia.org/wiki/%D9%85%D9%88%D8%A7%D9%82%D9%8A%D8%AA_%D8%A7%D9%84%D8%B5%D9%84%D8%A7%D8%A9', kind: 'wikipedia' },
        { label: 'ورقة مركز الفلك الدولي (مواقيت المناطق العليا 2009)', url: 'https://astronomycenter.net/paper.html', kind: 'paper' },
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
        { label: 'Odeh (2004): New Criterion for Lunar Crescent Visibility', url: 'https://ui.adsabs.harvard.edu/abs/2004ExA....18...39O', kind: 'paper' },
        { label: 'Yallop (1997): NAO Technical Note 69', url: 'https://astro.ukho.gov.uk/data/tn/naotn69.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'قوس الرؤية (ARCV)',
      subtitle: 'فرق الارتفاع بين القمر والشمس',
      explanation:
        'يمثل قوس الرؤية الفرق بين ارتفاع مركز القمر وارتفاع مركز الشمس عند وقت الرصد (عادةً عند الغروب أو أفضل وقت للرصد). كلما زاد قوس الرؤية ارتفع الهلال فوق وهج الأفق الساطع فازدادت فرص رؤيته.',
      formula: 'ARCV = h☾ − h☉',
      sources: [
        { label: 'دراسة محمد عودة (2004) لمعيار رؤية الهلال', url: 'https://ui.adsabs.harvard.edu/abs/2004ExA....18...39O', kind: 'paper' },
        { label: 'مذكرة يالوب NAO TN 69 (1997)', url: 'https://astro.ukho.gov.uk/data/tn/naotn69.pdf', kind: 'paper' },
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
        { label: 'Yallop (1997): NAO Technical Note 69', url: 'https://astro.ukho.gov.uk/data/tn/naotn69.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'فرق السمت (DAZ)',
      subtitle: 'البعد الأفقي بين الشمس والقمر على الأفق',
      explanation:
        'يمثل فرق السمت القيمة المطلقة للفرق بين زاوية سمت القمر وسمت الشمس على دائرة الأفق. ويشكل مع قوس الرؤية (ARCV) المثلث الكروي الذي يحدد الاستطالة (قوس النور ARCL).',
      formula: 'DAZ = |A☾ − A☉|',
      sources: [
        { label: 'مذكرة يالوب NAO TN 69 (1997)', url: 'https://astro.ukho.gov.uk/data/tn/naotn69.pdf', kind: 'paper' },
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
        { label: 'Odeh (2004): Experimental Astronomy 18, 39–64', url: 'https://ui.adsabs.harvard.edu/abs/2004ExA....18...39O', kind: 'paper' },
      ],
    },
    ar: {
      title: 'سمك الهلال السطحي (W)',
      subtitle: 'عرض الجزء المضاء من قرص القمر',
      explanation:
        'سمك الهلال W هو العرض الزاوي (بالدقائق القوسية) لأوسع جزء مضاء في الهلال كما يراه الراصد من سطح الأرض. ويُعد مع قوس الرؤية (ARCV) المتغيرين الأساسيين في معياري عودة (2004) ويالوب (1997) لتقدير عتبة تباين العين البشرية.',
      formula: 'W = SD_topo · (1 − cos ψ)  [arcmin]',
      sources: [
        { label: 'دراسة محمد عودة (2004)', url: 'https://ui.adsabs.harvard.edu/abs/2004ExA....18...39O', kind: 'paper' },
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
        { label: 'Odeh (2004): New Criterion for Lunar Crescent Visibility', url: 'https://ui.adsabs.harvard.edu/abs/2004ExA....18...39O', kind: 'paper' },
      ],
    },
    ar: {
      title: 'معيار عودة لرؤية الهلال (2004)',
      subtitle: 'نموذج قيمة V المبني على 737 رصداً',
      explanation:
        'طوره محمد عودة (مركز الفلك الدولي) استناداً إلى 737 رصداً تاريخياً وحديثاً للهلال، ويحسب قيمة V عند أفضل وقت للرصد بدلالة قوس الرؤية السطحي وسمك الهلال W: إذا كانت V ≥ 5.65 يُرى بسهولة بالعين المجردة، وبين 2.0 و5.65 ممكن بالعين وبالتلسكوب، وبين −0.97 و2.0 بالتلسكوب فقط، وأقل من −0.97 مستحيل الرؤية.',
      formula: 'V = ARCV − (−0.1018 W³ + 0.7319 W² − 6.3226 W + 7.1651)',
      sources: [
        { label: 'الورقة العلمية لمعيار عودة (2004)', url: 'https://ui.adsabs.harvard.edu/abs/2004ExA....18...39O', kind: 'paper' },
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
        { label: 'Yallop (1997): NAO Technical Note 69', url: 'https://astro.ukho.gov.uk/data/tn/naotn69.pdf', kind: 'paper' },
      ],
    },
    ar: {
      title: 'معيار يالوب لرؤية الهلال (1997)',
      subtitle: 'تصنيف معامل q من مكتب التقويم البحري البريطاني',
      explanation:
        'نشره الدكتور برنارد يالوب في المذكرة التقنية NAO TN 69، ويصنف إمكانية رؤية الهلال إلى فئات من A إلى F باستخدام المعامل q المحسوب عند أفضل وقت للرصد من قوس الرؤية وسمك الهلال W.',
      formula: 'q = [ARCV − (11.8371 − 6.3226 W + 0.7319 W² − 0.1018 W³)] / 10',
      sources: [
        { label: 'مذكرة يالوب NAO TN 69 (1997)', url: 'https://astro.ukho.gov.uk/data/tn/naotn69.pdf', kind: 'paper' },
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
        { label: 'NASA Five Millennium Canon of Solar Eclipses', url: 'https://eclipse.gsfc.nasa.gov/SEcat5/SEcat5.html', kind: 'standard' },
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
        { label: 'كتالوج ناسا للكسوفات الشمسية', url: 'https://eclipse.gsfc.nasa.gov/SEcat5/SEcat5.html', kind: 'standard' },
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
};
