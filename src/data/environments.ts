import type { Lang } from '../lib/types';

export type EnvironmentId =
  | 'algiers' | 'constantine' | 'sahara' | 'oran' | 'tlemcen' | 'kabylie'
  | 'annaba' | 'aures';

export interface Environment {
  id: EnvironmentId;
  name: Record<Lang, string>;
  desc: Record<Lang, string>;
  /** CSS pattern class (defined in index.css) used by the themed backdrop. */
  patternClass: string;
  /** Flat scene colours consumed by EnvironmentArt (original SVG illustration). */
  scene: {
    skyTop: string;
    skyBottom: string;
    sun: string;
    far: string;
    mid: string;
    near: string;
    accent: string;
  };
}

/** The eight Algerian environment themes (Phase 2 + 3.6B). */
export const ENVIRONMENTS: Environment[] = [
  {
    id: 'algiers',
    name: { ar: 'الجزائر — القصبة', fr: 'Alger — la Casbah', en: 'Algiers — The Casbah' },
    desc: {
      ar: 'أزقة بيضاء متدرجة نحو البحر، أقواس حجرية ومآذن تطل على الخليج.',
      fr: 'Ruelles blanches en escalier vers la mer, voûtes de pierre et minarets face au golfe.',
      en: 'White stepped lanes tumbling toward the sea, stone arches and minarets over the bay.',
    },
    patternClass: 'dz-pattern-algiers',
    scene: { skyTop: '#0B2440', skyBottom: '#155E7A', sun: '#FFD98A', far: '#7FB2C9', mid: '#D9E4D8', near: '#FFF6E5', accent: '#C96A12' },
  },
  {
    id: 'constantine',
    name: { ar: 'قسنطينة — الجسور المعلقة', fr: 'Constantine — ponts suspendus', en: 'Constantine — Suspended Bridges' },
    desc: {
      ar: 'صخرة تعلو الوادي، جسور معلقة تمتد فوق الأخدود العميق.',
      fr: 'Un rocher surplombant l’oued, des ponts suspendus au-dessus du gouffre.',
      en: 'A rock above the river gorge, suspension bridges stretched across the chasm.',
    },
    patternClass: 'dz-pattern-constantine',
    scene: { skyTop: '#07272E', skyBottom: '#0E5A63', sun: '#FFE9A8', far: '#4E9AA3', mid: '#8A6F55', near: '#5C4632', accent: '#FFC857' },
  },
  {
    id: 'sahara',
    name: { ar: 'الصحراء — الكثبان والواحات', fr: 'Sahara — dunes et oasis', en: 'Sahara — Dunes & Oasis' },
    desc: {
      ar: 'كثبان ذهبية بلا نهاية، ونخلة وحيدة تحرس ماء الواحة.',
      fr: 'Des dunes dorées sans fin, et un palmier seul à garder l’eau de l’oasis.',
      en: 'Endless golden dunes, and a lone palm guarding the oasis water.',
    },
    patternClass: 'dz-pattern-sahara',
    scene: { skyTop: '#33180A', skyBottom: '#A85B14', sun: '#FFD23F', far: '#D98E32', mid: '#B96F1D', near: '#8A4E0E', accent: '#2EA44F' },
  },
  {
    id: 'oran',
    name: { ar: 'وهران — البحر الأبيض', fr: 'Oran — la Méditerranée', en: 'Oran — The Mediterranean' },
    desc: {
      ar: 'أمواج زرقاء، منارة على الصخر، وقلعة تطل على الخليج.',
      fr: 'Vagues bleues, phare sur le rocher et forteresse dominant le golfe.',
      en: 'Blue waves, a lighthouse on the rocks, and a fortress watching the gulf.',
    },
    patternClass: 'dz-pattern-oran',
    scene: { skyTop: '#06263F', skyBottom: '#0E7396', sun: '#FFE3A3', far: '#3FA7C4', mid: '#17789E', near: '#0B4F6E', accent: '#FF8A5B' },
  },
  {
    id: 'tlemcen',
    name: { ar: 'تلمسان — العمارة التقليدية', fr: 'Tlemcen — architecture traditionnelle', en: 'Tlemcen — Traditional Architecture' },
    desc: {
      ar: 'أقواس أندلسية، زليج ملوّن، وبوابات حجرية تحكي قروناً.',
      fr: 'Voûtes andalouses, zellige coloré et portes de pierre qui racontent des siècles.',
      en: 'Andalusian arches, coloured zellige tilework, and stone gates telling centuries.',
    },
    patternClass: 'dz-pattern-tlemcen',
    scene: { skyTop: '#2A1408', skyBottom: '#8A4B21', sun: '#FFCE8A', far: '#C08A5B', mid: '#9C6B43', near: '#6E4A2C', accent: '#2EC4B6' },
  },
  {
    id: 'kabylie',
    name: { ar: 'القبائل — الجبال والنسج', fr: 'Kabylie — montagnes et tissages', en: 'Kabylie — Mountains & Weaving' },
    desc: {
      ar: 'قمم خضراء، قرى حجرية، وزخارف منسوجة بألوان الأرض.',
      fr: 'Sommets verts, villages de pierre et motifs tissés aux couleurs de la terre.',
      en: 'Green peaks, stone villages, and woven motifs in the colours of the earth.',
    },
    patternClass: 'dz-pattern-kabylie',
    scene: { skyTop: '#0A2E22', skyBottom: '#1B6B4A', sun: '#FFF1B8', far: '#4E9A6E', mid: '#2E7D52', near: '#17452E', accent: '#E63B4E' },
  },
  {
    id: 'annaba',
    name: { ar: 'عنابة — الكورنيش والمرجان', fr: 'Annaba — la corniche et le corail', en: 'Annaba — The Corniche & Coral' },
    desc: {
      ar: 'جرف أبيض يطل على البحر، أمواج تداعب الصخور، ومرجان أحمر يختبئ في الأعماق.',
      fr: 'Une falaise blanche face à la mer, des vagues qui caressent les rochers et du corail rouge caché dans les profondeurs.',
      en: 'A white cliff overlooking the sea, waves caressing the rocks, and red coral hiding in the depths.',
    },
    patternClass: 'dz-pattern-annaba',
    scene: { skyTop: '#062A45', skyBottom: '#0E6E8C', sun: '#FFE3A3', far: '#3FA7B8', mid: '#17789E', near: '#0B4F6E', accent: '#E2543E' },
  },
  {
    id: 'aures',
    name: { ar: 'الأوراس — قمم الأرز', fr: 'Aurès — sommets de cèdre', en: 'Aurès — Cedar Peaks' },
    desc: {
      ar: 'جبال شامخة مكسوة بغابات الأرز، وقرى حجرية تتشبث بالسفوح منذ قرون.',
      fr: 'Des montagnes majestueuses couvertes de forêts de cèdres, et des villages de pierre accrochés aux pentes depuis des siècles.',
      en: 'Towering mountains cloaked in cedar forests, and stone villages clinging to the slopes for centuries.',
    },
    patternClass: 'dz-pattern-aures',
    scene: { skyTop: '#0A2E22', skyBottom: '#14532D', sun: '#FFD98A', far: '#5E9150', mid: '#2E6B34', near: '#173F1E', accent: '#C99327' },
  },
];

const BY_ID = new Map(ENVIRONMENTS.map((e) => [e.id, e]));

export function getEnvironment(id: EnvironmentId): Environment {
  return BY_ID.get(id) ?? ENVIRONMENTS[0];
}
