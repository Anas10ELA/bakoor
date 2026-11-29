// A first guess at where the person is, from the device's time zone alone
// (no permission, no network): country and city in the English form AlAdhan
// expects, and the calculation method most used there. Always editable.

// Country -> AlAdhan method id (https://api.aladhan.com/v1/methods).
const COUNTRY_METHOD = {
  Egypt: 5, Libya: 5, Sudan: 5, Syria: 5, Lebanon: 5, Iraq: 3, Palestine: 5,
  "Saudi Arabia": 4, Yemen: 4,
  "United Arab Emirates": 16, Oman: 8, Bahrain: 8, Kuwait: 9, Qatar: 10,
  Jordan: 23, Morocco: 21, Algeria: 19, Tunisia: 18, Mauritania: 3,
  Turkey: 13, Iran: 7, Pakistan: 1, India: 1, Bangladesh: 1, Afghanistan: 1,
  Indonesia: 20, Malaysia: 17, Singapore: 11, Brunei: 17,
  France: 12, Russia: 14, Portugal: 22,
  "United States": 2, Canada: 2,
  "United Kingdom": 15,
};

// Time zone -> [country, city]. The city is the zone's own city.
const ZONES = {
  "Africa/Cairo": ["Egypt", "Cairo"],
  "Asia/Riyadh": ["Saudi Arabia", "Riyadh"],
  "Asia/Dubai": ["United Arab Emirates", "Dubai"],
  "Asia/Muscat": ["Oman", "Muscat"],
  "Asia/Bahrain": ["Bahrain", "Manama"],
  "Asia/Kuwait": ["Kuwait", "Kuwait City"],
  "Asia/Qatar": ["Qatar", "Doha"],
  "Asia/Amman": ["Jordan", "Amman"],
  "Asia/Damascus": ["Syria", "Damascus"],
  "Asia/Beirut": ["Lebanon", "Beirut"],
  "Asia/Baghdad": ["Iraq", "Baghdad"],
  "Asia/Gaza": ["Palestine", "Gaza"],
  "Asia/Hebron": ["Palestine", "Hebron"],
  "Asia/Aden": ["Yemen", "Sanaa"],
  "Africa/Tripoli": ["Libya", "Tripoli"],
  "Africa/Khartoum": ["Sudan", "Khartoum"],
  "Africa/Tunis": ["Tunisia", "Tunis"],
  "Africa/Algiers": ["Algeria", "Algiers"],
  "Africa/Casablanca": ["Morocco", "Casablanca"],
  "Africa/El_Aaiun": ["Morocco", "Laayoune"],
  "Africa/Nouakchott": ["Mauritania", "Nouakchott"],
  "Europe/Istanbul": ["Turkey", "Istanbul"],
  "Asia/Tehran": ["Iran", "Tehran"],
  "Asia/Karachi": ["Pakistan", "Karachi"],
  "Asia/Kolkata": ["India", "New Delhi"],
  "Asia/Calcutta": ["India", "New Delhi"],
  "Asia/Dhaka": ["Bangladesh", "Dhaka"],
  "Asia/Kabul": ["Afghanistan", "Kabul"],
  "Asia/Jakarta": ["Indonesia", "Jakarta"],
  "Asia/Kuala_Lumpur": ["Malaysia", "Kuala Lumpur"],
  "Asia/Singapore": ["Singapore", "Singapore"],
  "Asia/Brunei": ["Brunei", "Bandar Seri Begawan"],
  "Europe/Paris": ["France", "Paris"],
  "Europe/Moscow": ["Russia", "Moscow"],
  "Europe/Lisbon": ["Portugal", "Lisbon"],
  "Europe/London": ["United Kingdom", "London"],
  "Europe/Berlin": ["Germany", "Berlin"],
  "Europe/Brussels": ["Belgium", "Brussels"],
  "Europe/Amsterdam": ["Netherlands", "Amsterdam"],
  "Europe/Madrid": ["Spain", "Madrid"],
  "Europe/Rome": ["Italy", "Rome"],
  "Europe/Stockholm": ["Sweden", "Stockholm"],
  "America/New_York": ["United States", "New York"],
  "America/Chicago": ["United States", "Chicago"],
  "America/Denver": ["United States", "Denver"],
  "America/Los_Angeles": ["United States", "Los Angeles"],
  "America/Toronto": ["Canada", "Toronto"],
  "America/Vancouver": ["Canada", "Vancouver"],
  "Australia/Sydney": ["Australia", "Sydney"],
};

export const FALLBACK_METHOD = 3; // Muslim World League

// Country names as people type them in Arabic (AUDIT.md A-19: «السعودية»
// found nothing and fell back to the Muslim World League method).
const ARABIC_COUNTRY = {
  "مصر": "Egypt", "ليبيا": "Libya", "السودان": "Sudan", "سوريا": "Syria", "سورية": "Syria", "لبنان": "Lebanon", "العراق": "Iraq", "فلسطين": "Palestine",
  "السعودية": "Saudi Arabia", "المملكة العربية السعودية": "Saudi Arabia", "اليمن": "Yemen",
  "الامارات": "United Arab Emirates", "الإمارات": "United Arab Emirates", "الإمارات العربية المتحدة": "United Arab Emirates",
  "عمان": "Oman", "عُمان": "Oman", "سلطنة عمان": "Oman", "البحرين": "Bahrain", "الكويت": "Kuwait", "قطر": "Qatar",
  "الأردن": "Jordan", "الاردن": "Jordan", "المغرب": "Morocco", "الجزائر": "Algeria", "تونس": "Tunisia", "موريتانيا": "Mauritania",
  "تركيا": "Turkey", "إيران": "Iran", "ايران": "Iran", "باكستان": "Pakistan", "الهند": "India", "بنغلاديش": "Bangladesh", "أفغانستان": "Afghanistan", "افغانستان": "Afghanistan",
  "إندونيسيا": "Indonesia", "اندونيسيا": "Indonesia", "ماليزيا": "Malaysia", "سنغافورة": "Singapore", "بروناي": "Brunei",
  "فرنسا": "France", "روسيا": "Russia", "البرتغال": "Portugal",
  "الولايات المتحدة": "United States", "أمريكا": "United States", "امريكا": "United States", "كندا": "Canada",
  "المملكة المتحدة": "United Kingdom", "بريطانيا": "United Kingdom",
};

// The usual method for a country this table knows, else null.
export function knownMethodForCountry(country) {
  const typed = String(country || "").trim();
  const english = ARABIC_COUNTRY[typed] || typed;
  const key = Object.keys(COUNTRY_METHOD).find((name) => name.toLowerCase() === english.toLowerCase());
  return key ? COUNTRY_METHOD[key] : null;
}

export function methodForCountry(country) {
  return knownMethodForCountry(country) ?? FALLBACK_METHOD;
}

function deviceTimeZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; }
}

// { country, city, method, timezone, known } — `known` is false when the zone
// is not in the table: then only the method fallback is offered.
export function guessRegion(timeZone = deviceTimeZone()) {
  const match = ZONES[timeZone];
  if (!match) return { country: "", city: "", method: FALLBACK_METHOD, timezone: timeZone, known: false };
  const [country, city] = match;
  return { country, city, method: methodForCountry(country), timezone: timeZone, known: true };
}
