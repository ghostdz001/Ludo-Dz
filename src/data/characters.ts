import type { EnvironmentId } from './environments';
import type { Lang } from '../lib/types';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export const RARITY_ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary'];

export type AccessoryType =
  | 'star-medal' | 'jasmine' | 'lantern' | 'palm-frond' | 'bridge-key' | 'shell'
  | 'star-circlet' | 'feather' | 'story-book' | 'woven-sash' | 'clay-jug' | 'date-cluster'
  | 'olive-branch' | 'coral-branch' | 'cedar-sprig';

export type HairStyle = 'turban' | 'braid' | 'hood' | 'short' | 'circlet' | 'cap' | 'scarf';

export interface CharacterPalette {
  /** Character artwork colours. */
  primary: string;
  secondary: string;
  garment: string;
  skin: string;
  hair: string;
  wrap: string;
}

export interface CharacterUiTheme {
  /** Dynamic UI theme tokens applied as CSS variables (see lib/theme.ts). */
  bg1: string;
  bg2: string;
  bg3: string;
  primary: string;
  primary2: string;
  accent: string;
  accent2: string;
  surface: string;
}

export interface CharacterArtSpec {
  hairStyle: HairStyle;
  facialHair: 'none' | 'mustache' | 'beard' | 'full';
  glasses: boolean;
}

export interface GameCharacter {
  id: string;
  rarity: Rarity;
  envId: EnvironmentId;
  /** Wilaya (Arabic name from data/wilayas.ts) that unlocks this character. */
  homeWilaya: string;
  wilayaLabel: Record<Lang, string>;
  name: Record<Lang, string>;
  desc: Record<Lang, string>;
  personality: Record<Lang, string>;
  accessory: AccessoryType;
  palette: CharacterPalette;
  art: CharacterArtSpec;
  ui: CharacterUiTheme;
}

export const ACCESSORY_NAMES: Record<AccessoryType, Record<Lang, string>> = {
  'star-medal': { ar: 'وسام النجمة', fr: 'Médaille étoile', en: 'Star medal' },
  'jasmine': { ar: 'ياسمينة بيضاء', fr: 'Jasmin blanc', en: 'White jasmine' },
  'lantern': { ar: 'فانوس القصبة', fr: 'Lanterne de la Casbah', en: 'Casbah lantern' },
  'palm-frond': { ar: 'سعفة نخلة', fr: 'Palme de dattier', en: 'Palm frond' },
  'bridge-key': { ar: 'مفتاح الجسور', fr: 'Clé des ponts', en: 'Bridge key' },
  'shell': { ar: 'صدفة البحر', fr: 'Coquillage', en: 'Sea shell' },
  'star-circlet': { ar: 'تاج النجمة', fr: 'Diadème étoilé', en: 'Star diadem' },
  'feather': { ar: 'ريشة الرحالة', fr: 'Plume du voyageur', en: 'Traveller’s feather' },
  'story-book': { ar: 'دفتر الحكايات', fr: 'Cahier de contes', en: 'Tales notebook' },
  'woven-sash': { ar: 'وشاح منسوج', fr: 'Écharpe tissée', en: 'Woven sash' },
  'clay-jug': { ar: 'جرة فخار', fr: 'Jarre en argile', en: 'Clay jug' },
  'date-cluster': { ar: 'عنقود تمر', fr: 'Régime de dattes', en: 'Date cluster' },
  'olive-branch': { ar: 'غصن زيتون', fr: 'Branche d’olivier', en: 'Olive branch' },
  'coral-branch': { ar: 'مرجان أحمر', fr: 'Corail rouge', en: 'Red coral' },
  'cedar-sprig': { ar: 'غصن أرز', fr: 'Brin de cèdre', en: 'Cedar sprig' },
};

const L = (ar: string, fr: string, en: string): Record<Lang, string> => ({ ar, fr, en });

/**
 * The 13 original Algerian-inspired characters (Phase 2 + Zighoud Youcef in 3.5A.1).
 * Every character has unique artwork (see CharacterArt), palette,
 * accessory, rarity and a real dynamic UI theme in `ui`.
 * Locked characters unlock by selecting their home wilaya in the profile.
 */
export const CHARACTERS: GameCharacter[] = [
  {
    id: 'fares-alger',
    rarity: 'legendary',
    envId: 'algiers',
    homeWilaya: 'الجزائر العاصمة',
    wilayaLabel: L('الجزائر العاصمة', 'Alger', 'Algiers'),
    name: L('فارس الجزائر', 'Fares d’Alger', 'Fares of Algiers'),
    desc: L(
      'حارس العاصمة الأول. يمشي في أزقة القصبة عند الفجر، وسامُه الذهبي لا يلمع إلا لمن يحارب بشرف.',
      'Premier gardien de la capitale. Il arpente les ruelles de la Casbah à l’aube ; sa médaille d’or ne brille que pour les cœurs loyaux.',
      'First guardian of the capital. He walks the Casbah lanes at dawn; his golden medal shines only for loyal hearts.',
    ),
    personality: L('شجاع · وفيّ · هادئ تحت الضغط', 'Courageux · loyal · calme sous pression', 'Brave · loyal · calm under pressure'),
    accessory: 'star-medal',
    palette: { primary: '#0B8A46', secondary: '#FFC857', garment: '#0B8A46', skin: '#E0AC69', hair: '#241611', wrap: '#FFF6E5' },
    art: { hairStyle: 'turban', facialHair: 'beard', glasses: false },
    ui: { bg1: '#06231A', bg2: '#0A3D2C', bg3: '#04150E', primary: '#0B8A46', primary2: '#006233', accent: '#FFC857', accent2: '#C99327', surface: '#082E21' },
  },
  {
    id: 'yasmin',
    rarity: 'rare',
    envId: 'oran',
    homeWilaya: 'وهران',
    wilayaLabel: L('وهران', 'Oran', 'Oran'),
    name: L('ياسمين', 'Yasmine', 'Yasmin'),
    desc: L(
      'رائحة البحر والياسمين في شوارع وهران. تضحك أولاً، ثم تفكّر — وعندما تتحرك، تكون قد فازت تقريباً.',
      'Parfum de mer et de jasmin dans les rues d’Oran. Elle rit d’abord, réfléchit ensuite — et quand elle bouge, la partie est presque gagnée.',
      'Sea breeze and jasmine in the streets of Oran. She laughs first, thinks second — and when she moves, the game is almost already won.',
    ),
    personality: L('ذكية · مرحة · سريعة القرار', 'Intelligente · joyeuse · rapide', 'Sharp · joyful · quick to decide'),
    accessory: 'jasmine',
    palette: { primary: '#E86A92', secondary: '#FFF3B0', garment: '#C94F74', skin: '#FFDBAC', hair: '#3B2314', wrap: '#F7E8C9' },
    art: { hairStyle: 'braid', facialHair: 'none', glasses: false },
    ui: { bg1: '#2A0E22', bg2: '#4A1530', bg3: '#180812', primary: '#D65C8C', primary2: '#A63D63', accent: '#FFF1B8', accent2: '#FFC857', surface: '#33101F' },
  },
  {
    id: 'fares-casbah',
    rarity: 'epic',
    envId: 'algiers',
    homeWilaya: 'الجزائر العاصمة',
    wilayaLabel: L('الجزائر العاصمة', 'Alger', 'Algiers'),
    name: L('فارس القصبة', 'Fares de la Casbah', 'Knight of the Casbah'),
    desc: L(
      'يعرف كل زقاق وكل درجة في القصبة. برنوسه الأزرق يختفي في الظل، وفانوسه يظهر فقط للأصدقاء.',
      'Il connaît chaque ruelle et chaque marche de la Casbah. Son burnous bleu disparaît dans l’ombre ; sa lanterne n’apparaît que pour les amis.',
      'He knows every lane and stair of the Casbah. His blue burnoose vanishes in shadow; his lantern appears only for friends.',
    ),
    personality: L('غامض · صبور · لا يُمسك', 'Mystérieux · patient · insaisissable', 'Mysterious · patient · impossible to catch'),
    accessory: 'lantern',
    palette: { primary: '#2E7DE9', secondary: '#FFC857', garment: '#1D4E89', skin: '#C68642', hair: '#17120E', wrap: '#33526E' },
    art: { hairStyle: 'hood', facialHair: 'beard', glasses: false },
    ui: { bg1: '#0A1626', bg2: '#132A44', bg3: '#060E1A', primary: '#2E7DE9', primary2: '#1D5FB8', accent: '#FFC857', accent2: '#E0AA3E', surface: '#0E2238' },
  },
  {
    id: 'ibn-sahara',
    rarity: 'common',
    envId: 'sahara',
    homeWilaya: 'ورقلة',
    wilayaLabel: L('ورقلة', 'Ouargla', 'Ouargla'),
    name: L('ابن الصحراء', 'Fils du Sahara', 'Son of the Sahara'),
    desc: L(
      'تربّى بين الكثبان ويقرأ طريقَ النجوم كما يقرأ كتاباً. يعرف أين يختبئ الماء، وأين يختفي الظل.',
      'Élevé entre les dunes, il lit la route des étoiles comme un livre. Il sait où l’eau se cache, et où l’ombre disparaît.',
      'Raised among the dunes, he reads the star-road like a book. He knows where water hides, and where shade vanishes.',
    ),
    personality: L('صبور · متواضع · لا يضل الطريق', 'Patient · humble · ne se perd jamais', 'Patient · humble · never loses the way'),
    accessory: 'palm-frond',
    palette: { primary: '#E08A2E', secondary: '#FFE3A3', garment: '#B96F1D', skin: '#8D5524', hair: '#1C130A', wrap: '#E8C98A' },
    art: { hairStyle: 'turban', facialHair: 'mustache', glasses: false },
    ui: { bg1: '#241203', bg2: '#3D2208', bg3: '#140A02', primary: '#E08A2E', primary2: '#B45F10', accent: '#FFD23F', accent2: '#E0AA3E', surface: '#2E1B06' },
  },
  {
    id: 'fares-constantine',
    rarity: 'epic',
    envId: 'constantine',
    homeWilaya: 'قسنطينة',
    wilayaLabel: L('قسنطينة', 'Constantine', 'Constantine'),
    name: L('الفارس القسنطيني', 'Le Chevalier de Constantine', 'The Constantine Knight'),
    desc: L(
      'وُلد على صخرة الجسور المعلقة. لا يخاف الارتفاع، ويحمل مفتاح المدينة معلقاً على صدره.',
      'Né sur le rocher des ponts suspendus. Il ne craint pas les hauteurs et porte la clé de la ville sur sa poitrine.',
      'Born on the rock of the suspended bridges. He fears no height and wears the city’s key on his chest.',
    ),
    personality: L('جريء · دقيق · يحب التحدي', 'Audacieux · précis · aime le défi', 'Bold · precise · loves a challenge'),
    accessory: 'bridge-key',
    palette: { primary: '#12B5A5', secondary: '#FFE9A8', garment: '#0E7C86', skin: '#F1C27D', hair: '#120E0A', wrap: '#0E7C86' },
    art: { hairStyle: 'short', facialHair: 'beard', glasses: false },
    ui: { bg1: '#04202B', bg2: '#0A3A44', bg3: '#02141B', primary: '#12B5A5', primary2: '#0B7C74', accent: '#FFC857', accent2: '#E0AA3E', surface: '#07303C' },
  },
  {
    id: 'fares-oran',
    rarity: 'rare',
    envId: 'oran',
    homeWilaya: 'وهران',
    wilayaLabel: L('وهران', 'Oran', 'Oran'),
    name: L('الفارس الوهراني', 'Le Chevalier d’Oran', 'The Oran Knight'),
    desc: L(
      'نسيم البحر رفيقه الدائم. يرقص على إيقاع الميناء، ويحمل صدفة تهمس له بحكايات الأمواج.',
      'La brise marine est son éternel compagnon. Il danse au rythme du port, un coquillage à l’oreille racontant les vagues.',
      'The sea breeze is his constant companion. He dances to the harbour’s rhythm, a shell at his ear whispering wave-tales.',
    ),
    personality: L('مبهج · اجتماعي · متفائل دائماً', 'Jubilant · sociable · toujours optimiste', 'Cheerful · sociable · always optimistic'),
    accessory: 'shell',
    palette: { primary: '#1899D6', secondary: '#FFD166', garment: '#0F6FA8', skin: '#FFDBAC', hair: '#4A2C17', wrap: '#1899D6' },
    art: { hairStyle: 'short', facialHair: 'mustache', glasses: false },
    ui: { bg1: '#041E33', bg2: '#07395E', bg3: '#021222', primary: '#1899D6', primary2: '#0E6FA8', accent: '#FFD166', accent2: '#E08A2E', surface: '#062A44' },
  },
  {
    id: 'najma-algeria',
    rarity: 'legendary',
    envId: 'constantine',
    homeWilaya: 'الجزائر العاصمة',
    wilayaLabel: L('الجزائر العاصمة', 'Alger', 'Algiers'),
    name: L('نجمة الجزائر', 'Étoile d’Algérie', 'Star of Algeria'),
    desc: L(
      'نجمة تنزل إلى الأرض مرة في العمر. تظهر فوق الجسور عند الغروب، ومن رآها يعرف أن الحظ ابتسم لبلدٍ بأكمله.',
      'Une étoile qui descend sur terre une fois par siècle. Elle paraît au-dessus des ponts au crépuscule ; qui la voit sait que la chance sourit à tout un pays.',
      'A star that descends to earth once in a century. She appears above the bridges at dusk; whoever sees her knows fortune smiles on a whole nation.',
    ),
    personality: L('مشعّة · حكيمة · نادرة الظهور', 'Rayonnante · sage · présence rare', 'Radiant · wise · rarely seen'),
    accessory: 'star-circlet',
    palette: { primary: '#B565D8', secondary: '#FFC21F', garment: '#6D28A8', skin: '#F5D7B0', hair: '#241031', wrap: '#FFC21F' },
    art: { hairStyle: 'circlet', facialHair: 'none', glasses: false },
    ui: { bg1: '#1D0A24', bg2: '#33103F', bg3: '#100614', primary: '#B565D8', primary2: '#8A3DB8', accent: '#FFC21F', accent2: '#E0AA3E', surface: '#28102F' },
  },
  {
    id: 'el-rahal',
    rarity: 'common',
    envId: 'kabylie',
    homeWilaya: 'بجاية',
    wilayaLabel: L('بجاية', 'Béjaïa', 'Béjaïa'),
    name: L('الرحالة الجزائري', 'Le Voyageur Algérien', 'The Algerian Traveller'),
    desc: L(
      'حقيبته خفيفة وقلبه مثقل بالطرق. يعبر جبال القبائل من قرية إلى قرية، وريشته شاهدة على كل قمة زارها.',
      'Sac léger, cœur lourd de routes. Il traverse les montagnes kabyles de village en village ; sa plume témoigne de chaque sommet.',
      'Light pack, heart heavy with roads. He crosses the Kabylie mountains village to village; his feather marks every summit.',
    ),
    personality: L('فضولي · مستقل · محب للطبيعة', 'Curieux · indépendant · amoureux de la nature', 'Curious · independent · nature-loving'),
    accessory: 'feather',
    palette: { primary: '#A3A847', secondary: '#FFE9A8', garment: '#5F6630', skin: '#C68642', hair: '#2E1B0E', wrap: '#6B7040' },
    art: { hairStyle: 'hood', facialHair: 'beard', glasses: false },
    ui: { bg1: '#1C1A0C', bg2: '#33300F', bg3: '#100F06', primary: '#9AA63C', primary2: '#6E7A24', accent: '#FFC857', accent2: '#E0AA3E', surface: '#25230F' },
  },
  {
    id: 'el-hakawati',
    rarity: 'rare',
    envId: 'tlemcen',
    homeWilaya: 'تلمسان',
    wilayaLabel: L('تلمسان', 'Tlemcen', 'Tlemcen'),
    name: L('الحكواتي', 'Le Conteur', 'The Storyteller'),
    desc: L(
      'في ليالي تلمسان، يجلس حوله الأطفال والكبار. دفتره ممتلئ، وصوته يحوّل كل حكاية إلى رحلة.',
      'Les nuits de Tlemcen, enfants et anciens s’asseyent autour de lui. Son cahier est plein, et sa voix transforme chaque conte en voyage.',
      'On Tlemcen nights, children and elders gather around him. His notebook is full, and his voice turns every tale into a journey.',
    ),
    personality: L('حكيم · ساخر برفق · ذاكرة حيّة', 'Sage · doucement ironique · mémoire vivante', 'Wise · gently witty · a living memory'),
    accessory: 'story-book',
    palette: { primary: '#C23B5A', secondary: '#FFC857', garment: '#7A2440', skin: '#E8B88A', hair: '#B9B0A4', wrap: '#7A2440' },
    art: { hairStyle: 'cap', facialHair: 'full', glasses: true },
    ui: { bg1: '#240A12', bg2: '#3F1020', bg3: '#14060B', primary: '#C23B5A', primary2: '#8F2742', accent: '#FFC857', accent2: '#E0AA3E', surface: '#2E0D18' },
  },
  {
    id: 'fares-tlemcen',
    rarity: 'common',
    envId: 'tlemcen',
    homeWilaya: 'تلمسان',
    wilayaLabel: L('تلمسان', 'Tlemcen', 'Tlemcen'),
    name: L('فارس تلمسان', 'Fares de Tlemcen', 'Knight of Tlemcen'),
    desc: L(
      'يحرس بوابات المدينة القديمة بوشاحه المنسوج. خطواته محسوبة مثل زخارف الزليج، ووعده لا يُكسر.',
      'Il garde les portes de la vieille ville dans son écharpe tissée. Ses pas sont comptés comme les motifs du zellige, et sa parole ne se brise pas.',
      'He guards the old city gates in his woven sash. His steps are counted like zellige patterns, and his word never breaks.',
    ),
    personality: L('منضبط · أنيق · كلمته واحدة', 'Discipliné · élégant · parole d’honneur', 'Disciplined · elegant · true to his word'),
    accessory: 'woven-sash',
    palette: { primary: '#D97742', secondary: '#2EC4B6', garment: '#A85A28', skin: '#F1C27D', hair: '#1D1208', wrap: '#C96A12' },
    art: { hairStyle: 'turban', facialHair: 'none', glasses: false },
    ui: { bg1: '#20100B', bg2: '#37200F', bg3: '#120806', primary: '#D97742', primary2: '#A85A28', accent: '#2EC4B6', accent2: '#1899A8', surface: '#2A1710' },
  },
  {
    id: 'daughter-kabylie',
    rarity: 'epic',
    envId: 'kabylie',
    homeWilaya: 'تيزي وزو',
    wilayaLabel: L('تيزي وزو', 'Tizi Ouzou', 'Tizi Ouzou'),
    name: L('ابنة القبائل', 'Fille de Kabylie', 'Daughter of Kabylie'),
    desc: L(
      'من جبال القبائل تحمل جرة الماء وزخارف الأجداد. صوتها يصل إلى القمم، وحضورها يملأ القرية.',
      'Des montagnes kabyles, elle porte la jarre d’eau et les motifs des ancêtres. Sa voix atteint les sommets, sa présence remplit le village.',
      'From the Kabylie mountains she carries the water jar and her ancestors’ patterns. Her voice reaches the peaks; her presence fills the village.',
    ),
    personality: L('قوية · فخورة · كريمة', 'Forte · fière · généreuse', 'Strong · proud · generous'),
    accessory: 'clay-jug',
    palette: { primary: '#E63B4E', secondary: '#FFC21F', garment: '#8F2432', skin: '#E8B88A', hair: '#241611', wrap: '#F2E3C9' },
    art: { hairStyle: 'scarf', facialHair: 'none', glasses: false },
    ui: { bg1: '#0A2418', bg2: '#123B26', bg3: '#05140D', primary: '#2EA44F', primary2: '#1E7A38', accent: '#E63B4E', accent2: '#C72A3C', surface: '#0E2E1F' },
  },
  {
    id: 'guardian-oasis',
    rarity: 'rare',
    envId: 'sahara',
    homeWilaya: 'غرداية',
    wilayaLabel: L('غرداية', 'Ghardaïa', 'Ghardaïa'),
    name: L('حارس الواحات', 'Gardien des Oasis', 'Guardian of the Oasis'),
    desc: L(
      'يحرس نخيل الوادي وثمار التمر. يعرف أن الماء أمانة، وأن الصحراء تعطي لمن يحترمها فقط.',
      'Il garde les palmiers de l’oued et les régimes de dattes. Il sait que l’eau est un dépôt sacré, et que le désert ne donne qu’à qui le respecte.',
      'He guards the valley palms and date harvests. He knows water is a trust, and the desert gives only to those who respect it.',
    ),
    personality: L('مسؤول · هادئ · حامٍ للطبيعة', 'Responsable · calme · protecteur de la nature', 'Responsible · calm · protector of nature'),
    accessory: 'date-cluster',
    palette: { primary: '#14B88A', secondary: '#FFD23F', garment: '#0B7A5C', skin: '#8D5524', hair: '#140E08', wrap: '#F2E3C9' },
    art: { hairStyle: 'turban', facialHair: 'beard', glasses: false },
    ui: { bg1: '#05231F', bg2: '#0B3D34', bg3: '#03140F', primary: '#14B88A', primary2: '#0B7A5C', accent: '#FFD23F', accent2: '#D9A62E', surface: '#08302A' },
  },
  {
    // Phase 3.5A.1: original respectful tribute character (no copied artwork).
    id: 'zighoud-youcef',
    rarity: 'legendary',
    envId: 'constantine',
    homeWilaya: 'سكيكدة',
    wilayaLabel: L('سكيكدة', 'Skikda', 'Skikda'),
    name: L('زيغود يوسف', 'Zighoud Youcef', 'Zighoud Youcef'),
    desc: L(
      'قائد من قادة الثورة في شرق البلاد، عُرف بشجاعته وحنكته في معارك الناحية الثانية. يحمل في حكايته دروس التضحية والانضباط لأجيال لودو القادمة.',
      'Commandant de la révolution dans l’Est du pays, connu pour son courage et sa maîtrise lors des batailles de la deuxième zone. Son histoire inspire les futures générations de joueurs.',
      'A revolutionary commander in the east of the country, known for courage and mastery in the battles of the second zone. His story inspires future generations of players.',
    ),
    personality: L('شجاع · منضبط · قائد بالقدوة', 'Courageux · discipliné · meneur par l’exemple', 'Brave · disciplined · a leader by example'),
    accessory: 'olive-branch',
    palette: { primary: '#0E7A4C', secondary: '#FFC857', garment: '#0B5C39', skin: '#C68642', hair: '#17120E', wrap: '#F2E3C9' },
    art: { hairStyle: 'short', facialHair: 'mustache', glasses: true },
    ui: { bg1: '#05231C', bg2: '#0B3D2E', bg3: '#03150F', primary: '#0E9A5F', primary2: '#0B7A4A', accent: '#FFC857', accent2: '#C99327', surface: '#07302A' },
  },
  {
    id: 'guardian-corniche',
    rarity: 'epic',
    envId: 'annaba',
    homeWilaya: 'عنابة',
    wilayaLabel: L('عنابة', 'Annaba', 'Annaba'),
    name: L('حارس الكورنيش', 'Gardien de la corniche', 'Guardian of the Corniche'),
    desc: L(
      'صيّاد عجوز من شواطئ عنابة، يعرف البحر كما يعرف بيته. يقرأ الرياح ويحفظ أسرار المرجان، ويعلّم الصغار أن البحر يُحترم قبل أن يُسبَح فيه.',
      'Vétéran pêcheur des rivages d’Annaba, il connaît la mer comme sa maison. Il lit les vents, garde les secrets du corail et apprend aux enfants à respecter la mer avant d’y nager.',
      'A veteran fisherman of the Annaba shores who knows the sea like his own home. He reads the winds, guards the coral’s secrets, and teaches children to respect the sea before swimming in it.',
    ),
    personality: L('صبور · حكيم · قارئ للبحر', 'Patient · sage · lecteur de la mer', 'Patient · wise · reader of the sea'),
    accessory: 'coral-branch',
    palette: { primary: '#0E6E8C', secondary: '#E2543E', garment: '#0B4F6E', skin: '#B97A4B', hair: '#E8E0D0', wrap: '#F2E3C9' },
    art: { hairStyle: 'cap', facialHair: 'full', glasses: false },
    ui: { bg1: '#04222E', bg2: '#083A4D', bg3: '#02141B', primary: '#1493B8', primary2: '#0E6E8C', accent: '#FF8A5B', accent2: '#E2543E', surface: '#062E3D' },
  },
  {
    id: 'daughter-aures',
    rarity: 'rare',
    envId: 'aures',
    homeWilaya: 'باتنة',
    wilayaLabel: L('باتنة', 'Batna', 'Batna'),
    name: L('ابنة الأوراس', 'Fille des Aurès', 'Daughter of the Aurès'),
    desc: L(
      'ناسجة شاوية من سفوح الأوراس، تنسج الصوف كما تنسج الحكايات. في بيتها الحجري رائحة الأرز والزعتر، وفي يديها ذاكرة الجبل كله.',
      'Tisserande chaouie des pentes des Aurès, elle tisse la laine comme elle tisse les récits. Sa maison de pierre sent le cèdre et le thym, et ses mains portent la mémoire de toute la montagne.',
      'A Chaoui weaver from the Aurès slopes who weaves wool the way she weaves stories. Her stone house smells of cedar and thyme, and her hands carry the memory of the whole mountain.',
    ),
    personality: L('وفية · صابرة · حارسة الجبل', 'Fidèle · patiente · gardienne de la montagne', 'Loyal · patient · keeper of the mountain'),
    accessory: 'cedar-sprig',
    palette: { primary: '#2E6B34', secondary: '#C99327', garment: '#173F1E', skin: '#C68642', hair: '#241A12', wrap: '#D9E4D8' },
    art: { hairStyle: 'scarf', facialHair: 'none', glasses: false },
    ui: { bg1: '#071F12', bg2: '#0E3A20', bg3: '#04120A', primary: '#3E9A4E', primary2: '#2E6B34', accent: '#FFC857', accent2: '#C99327', surface: '#0B2E18' },
  },
];

const BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]));

export function getCharacterById(id: string): GameCharacter {
  return BY_ID.get(id) ?? CHARACTERS[0];
}

export function isValidCharacterId(id: string): boolean {
  return BY_ID.has(id);
}

/** A character is permanently unlocked once its home wilaya was selected in the profile. */
export function isUnlockedByWilaya(character: GameCharacter, wilaya: string): boolean {
  return character.homeWilaya === wilaya;
}
