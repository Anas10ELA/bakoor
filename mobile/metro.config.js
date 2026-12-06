// Bakoor's logic lives once, in ../src/lib (shared with the website and its
// tests). Metro watches that folder; jsconfig.json maps "@/lib/*" to it.
// ../src/data holds the website's demo samples (the app's demo, letter Q).
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders || []), path.resolve(__dirname, "../src/lib"), path.resolve(__dirname, "../src/data")];

module.exports = config;
