import { Directory } from "expo-file-system";

// «تنزيل بياناتي» on the phone (letter R): Android's own folder picker
// (Downloads, Drive, a memory card…), then the website's JSON file in it.
// No new package: expo-file-system is already in the app. Returns the file's
// name, or null when the person closes the picker.
export async function saveJson(document, fileName) {
  let folder;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (/cancel/i.test(String(error?.message || ""))) return null;
    throw error;
  }
  const file = folder.createFile(fileName, "application/json");
  await file.write(JSON.stringify(document, null, 2));
  return fileName;
}
