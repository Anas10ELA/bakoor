// Bakoor's own starter templates (DEVELOPMENT_PLAN.md → P1 Templates, step 1).
// A new person has no friend on Bakoor to receive a template from; these are
// shared as links first (docs/starter-templates.md) and can later fill a quiet
// «ابدأ بقالب» list. Curated only: plain everyday items, no rulings, no claims
// of reward; worship items are named as people already know them.
// Each item: title, minutes, anchor (after a prayer), category, minimum (the
// hard-day version, in minutes).

export const STARTER_AUTHOR = "بكور";

export const STARTER_TEMPLATES = [
  {
    id: "exams",
    name: "روتين الطالب أيام الامتحانات",
    blurb: "مذاكرة موزعة على اليوم بين الصلوات، مع مشي قصير ومراجعة قبل النوم.",
    items: [
      { title: "أذكار الصباح", minutes: 10, anchor: "after_fajr", category: "worship", minimum: 5 },
      { title: "مراجعة أصعب مادة", minutes: 60, anchor: "after_fajr", category: "knowledge", minimum: 15 },
      { title: "مذاكرة", minutes: 90, anchor: "after_dhuhr", category: "knowledge", minimum: 25 },
      { title: "مشي خفيف", minutes: 15, anchor: "after_asr", category: "health", minimum: 5 },
      { title: "حل أسئلة سابقة", minutes: 45, anchor: "after_maghrib", category: "knowledge", minimum: 15 },
      { title: "مراجعة سريعة لما ذاكرته", minutes: 15, anchor: "after_isha", category: "knowledge", minimum: 5 },
    ],
  },
  {
    id: "light-wird",
    name: "ورد يومي خفيف",
    blurb: "خمسة أوراد قصيرة، واحد بعد كل صلاة تقريباً. يكفيك في الأيام المزدحمة.",
    items: [
      { title: "أذكار الصباح", minutes: 10, anchor: "after_fajr", category: "worship", minimum: 5 },
      { title: "قراءة صفحتين من القرآن", minutes: 10, anchor: "after_fajr", category: "worship", minimum: 5 },
      { title: "أذكار المساء", minutes: 10, anchor: "after_asr", category: "worship", minimum: 5 },
      { title: "استغفار وتسبيح", minutes: 5, anchor: "after_maghrib", category: "worship", minimum: 5 },
      { title: "أذكار النوم", minutes: 5, anchor: "after_isha", category: "worship", minimum: 5 },
    ],
  },
  {
    id: "after-work",
    name: "روتين الموظف بعد العمل",
    blurb: "ما بعد الدوام: استراحة، حركة، وقت للأسرة، ومهارة واحدة تنمو بها.",
    items: [
      { title: "استراحة وكوب شاي", minutes: 15, anchor: "after_asr", category: "personal", minimum: 5 },
      { title: "مشي أو رياضة", minutes: 30, anchor: "after_asr", category: "health", minimum: 10 },
      { title: "وقت مع الأسرة", minutes: 45, anchor: "after_maghrib", category: "family", minimum: 15 },
      { title: "تعلّم مهارة جديدة", minutes: 30, anchor: "after_isha", category: "knowledge", minimum: 10 },
      { title: "تجهيز الغد", minutes: 10, anchor: "after_isha", category: "personal", minimum: 5 },
    ],
  },
  {
    id: "bukoor",
    name: "روتين البكور",
    blurb: "أن تبدأ يومك بعد الفجر: ورد، حركة، ثم أهم مهمة في يومك قبل أن يزدحم.",
    items: [
      { title: "أذكار الصباح", minutes: 10, anchor: "after_fajr", category: "worship", minimum: 5 },
      { title: "ورد القرآن", minutes: 15, anchor: "after_fajr", category: "worship", minimum: 5 },
      { title: "رياضة خفيفة", minutes: 20, anchor: "after_fajr", category: "health", minimum: 10 },
      { title: "أهم مهمة في يومك", minutes: 60, anchor: "morning", category: "personal", minimum: 25 },
    ],
  },
  {
    id: "reading",
    name: "روتين القراءة والتعلّم",
    blurb: "قراءة كل صباح، تعلّم بعد العصر، وتلخيص قصير قبل النوم.",
    items: [
      { title: "قراءة كتاب", minutes: 20, anchor: "after_fajr", category: "knowledge", minimum: 5 },
      { title: "درس أو دورة", minutes: 30, anchor: "after_asr", category: "knowledge", minimum: 10 },
      { title: "تلخيص ما تعلمته", minutes: 10, anchor: "after_isha", category: "knowledge", minimum: 5 },
    ],
  },
  {
    id: "health",
    name: "روتين الصحة والنشاط",
    blurb: "حركة كل يوم، وتهيئة مبكرة للنوم حتى تصحو للفجر بنشاط.",
    items: [
      { title: "تمارين إطالة", minutes: 10, anchor: "after_fajr", category: "health", minimum: 5 },
      { title: "مشي", minutes: 30, anchor: "after_asr", category: "health", minimum: 10 },
      { title: "تمارين قوة", minutes: 20, anchor: "after_maghrib", category: "health", minimum: 10 },
      { title: "تهيئة للنوم بلا شاشات", minutes: 15, anchor: "after_isha", category: "health", minimum: 5 },
    ],
  },
  {
    id: "friday",
    name: "روتين يوم الجمعة",
    day: 5,
    blurb: "يوم الجمعة كما يعرفه الناس: سورة الكهف، الاستعداد للجمعة، ووقت للأهل.",
    items: [
      { title: "قراءة سورة الكهف", minutes: 20, anchor: "after_fajr", category: "worship", minimum: 10 },
      { title: "الاستعداد لصلاة الجمعة", minutes: 30, anchor: "morning", category: "worship", minimum: 15 },
      { title: "الصلاة على النبي ﷺ", minutes: 10, anchor: "after_asr", category: "worship", minimum: 5 },
      { title: "زيارة الأهل", minutes: 60, anchor: "after_maghrib", category: "family", minimum: 20 },
    ],
  },
];
