// Provider IDs: https://api.aladhan.com/v1/methods
export const prayerMethods = [
  [3, "Muslim World League", "رابطة العالم الإسلامي"],
  [2, "ISNA", "الجمعية الإسلامية لأمريكا الشمالية"],
  [5, "Egyptian Survey Authority", "الهيئة المصرية العامة للمساحة"],
  [4, "Umm Al-Qura, Makkah", "أم القرى، مكة"],
  [1, "Karachi", "كراتشي"], [7, "Tehran", "طهران"], [0, "Leva Institute, Qum", "معهد ليفا، قم"],
  [8, "Gulf Region", "الخليج"], [9, "Kuwait", "الكويت"], [10, "Qatar", "قطر"],
  [11, "Singapore", "سنغافورة"], [12, "France (UOIF)", "فرنسا (UOIF)"],
  [13, "Turkey (experimental)", "تركيا (تجريبية)"], [14, "Russia", "روسيا"],
  [15, "Moonsighting Committee", "لجنة تحري الهلال"], [16, "Dubai (experimental)", "دبي (تجريبية)"],
  [17, "Malaysia (JAKIM)", "ماليزيا (JAKIM)"], [18, "Tunisia", "تونس"], [19, "Algeria", "الجزائر"],
  [20, "Indonesia", "إندونيسيا"], [21, "Morocco", "المغرب"], [22, "Lisbon", "لشبونة"], [23, "Jordan", "الأردن"],
];

export function validPrayerMethod(value) {
  return value !== "" && value !== null && value !== undefined && prayerMethods.some(([id]) => id === Number(value));
}
