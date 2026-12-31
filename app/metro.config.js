// Default Expo Metro setup. The app is a shell around the pocnote web app, so there is no shared code folder.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
