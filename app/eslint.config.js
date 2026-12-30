// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'public/*'],
  },
  {
    // pocnote's store (../core/store.ts) changes notebook objects in place and then tells every
    // screen to redraw (store.touch). That is why the React Compiler is off in app.json, and why
    // these two compiler rules are off here.
    rules: { 'react-hooks/immutability': 'off', 'react-hooks/set-state-in-effect': 'off' },
  },
]);
