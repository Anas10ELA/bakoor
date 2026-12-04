// Bakoor's logic lives once, in ../src/lib (shared with the website and its
// tests). Metro watches that folder; jsconfig.json maps "@/lib/*" to it.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders || []), path.resolve(__dirname, "../src/lib")];

module.exports = config;
