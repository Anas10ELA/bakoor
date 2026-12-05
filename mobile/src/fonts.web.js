// The in-browser preview only: the phone app embeds these fonts at build
// time, the browser needs them declared (same family names as on the phone).
const files = {
  IBMPlexSansArabic_400Regular: require("../assets/fonts/IBMPlexSansArabic_400Regular.ttf"),
  IBMPlexSansArabic_600SemiBold: require("../assets/fonts/IBMPlexSansArabic_600SemiBold.ttf"),
  IBMPlexSansArabic_700Bold: require("../assets/fonts/IBMPlexSansArabic_700Bold.ttf"),
};
const source = (file) => (typeof file === "string" ? file : file?.uri || file?.default || "");
if (typeof document !== "undefined" && !document.getElementById("bakoor-fonts")) {
  const style = document.createElement("style");
  style.id = "bakoor-fonts";
  style.textContent = Object.entries(files).map(([family, file]) => `@font-face{font-family:"${family}";src:url("${source(file)}") format("truetype");font-display:block}`).join("\n");
  document.head.appendChild(style);
}
export {};
