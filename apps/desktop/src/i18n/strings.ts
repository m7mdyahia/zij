import type { Locale, NavSection } from '../types/zij';

export interface UiStrings {
  appName: string;
  appSubtitle: string;
  nav: Record<NavSection, string>;
  liveEngine: string;
  previewMode: string;
  traceTitle: string;
  provenanceTitle: string;
  milestonePending: string;
}

export const STRINGS: Record<Locale, UiStrings> = {
  en: {
    appName: 'Zij',
    appSubtitle: 'Fundamental Islamic Astronomy',
    nav: {
      dashboard: 'Ephemeris & Time',
      salat: 'Prayer Times',
      hilal: 'Crescent & Map',
      hijri: 'Hijri Calendar & Converter',
      qiblah: 'Qiblah & Compass',
      sun_path_3d: '3D Sun Path',
      eclipse_telescope: 'Eclipses & Telescope',
      settings: 'Observer & Engine',
    },
    liveEngine: 'Rust zij-core Connected',
    previewMode: 'Web Preview Mode',
    traceTitle: 'Explainable Calculation Trace',
    provenanceTitle: 'Active Physical Models',
    milestonePending: 'UI shell ready — awaiting zij-core solver wiring in Milestone 2/3',
  },
  ar: {
    appName: 'زيج',
    appSubtitle: 'علم الفلك الإسلامي الدقيق',
    nav: {
      dashboard: 'الأزياج والزمن',
      salat: 'مواقيت الصلاة',
      hilal: 'رؤية الهلال والخريطة',
      hijri: 'التقويم الهجري والتحويل',
      qiblah: 'اتجاه القبلة والبوصلة',
      sun_path_3d: 'مسار الشمس ثلاثي الأبعاد',
      eclipse_telescope: 'الكسوف والتلسكوب',
      settings: 'الراصد والمحرك',
    },
    liveEngine: 'محرك zij-core متصل',
    previewMode: 'وضع معاينة الويب',
    traceTitle: 'تتبع الحسابات القابل للتفسير',
    provenanceTitle: 'النماذج الفيزيائية النشطة',
    milestonePending: 'واجهة جاهزة — بانتظار ربط محرك الحساب في المرحلة القادمة',
  },
};
