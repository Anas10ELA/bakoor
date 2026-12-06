import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import { directedSheet } from "@/lib/mirrorStyle";
import { clockIn } from "@/lib/timeWheel";
import { storage } from "./prayerTimes";
import { themeName } from "./theme";

// The app's language (letter S): Arabic (the default, drawn right to left)
// or English (drawn left to right). Kept on this phone, like the website
// keeps it in the browser, so the sign-in screen and the notifications use it
// too. Changing it redraws the whole app (App.js keys the tree by it).
const KEY = "bakoor-language-v1";
let current = storage.getString(KEY) === "en" ? "en" : "ar";
const listeners = new Set();

export const lang = () => current;
export const isEnglish = () => current === "en";

export function setLang(next) {
  const value = next === "en" ? "en" : "ar";
  if (value === current) return;
  current = value;
  storage.set(KEY, value);
  listeners.forEach((listener) => listener(value));
}

// The language, re-rendering when it changes.
export function useLang() {
  const [value, setValue] = useState(current);
  useEffect(() => {
    listeners.add(setValue);
    return () => { listeners.delete(setValue); };
  }, []);
  return value;
}

// Every screen's styles: written right to left, mirrored for English when
// read, and built for the current theme (day or night) the first time they
// are read in it. `definition` is a function, so its colours are the theme's.
export function styleSheet(definition) {
  const sheets = {};
  const sheet = () => {
    const name = themeName();
    if (!sheets[name]) sheets[name] = directedSheet(StyleSheet.create(typeof definition === "function" ? definition() : definition), isEnglish);
    return sheets[name];
  };
  return new Proxy({}, { get: (target, key) => sheet()[key] });
}

// "5:05 ص" or "5:05 AM".
export const clockText = (minute) => clockIn(minute, current);

// The icon that points forward (toward the end of a line) or back.
export const forward = (Left, Right) => (current === "en" ? Right : Left);
