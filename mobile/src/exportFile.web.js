import { downloadJson } from "@/lib/accountExport";

// The preview downloads the file like the website does.
export async function saveJson(document, fileName) {
  return downloadJson(document, fileName, window);
}
