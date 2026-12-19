import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'

export default [
  js.configs.recommended,
  ...pluginVue.configs['flat/essential'],
  {
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      // Vuetify's data tables name their slots after columns, as in
      // v-slot:item.actions; the dot isn't a modifier
      'vue/valid-v-slot': ['error', { allowModifiers: true }],
    },
  },
  {
    // Node runs the specs, the UI suite's setup and drivers included
    files: ['spec/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      // Destructuring a property out, as in { cleanup, ...rest }, is how a copy leaves it behind
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    // vitest.config.js sets globals: true. The UI suite imports Playwright's test and expect instead
    files: ['spec/setup.js', 'spec/unit/**/*.js', 'spec/helpers/*.js'],
    languageOptions: {
      globals: {
        ...globals.vitest,
      },
    },
  },
]
