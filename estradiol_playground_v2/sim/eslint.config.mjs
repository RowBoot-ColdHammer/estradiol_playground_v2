import js from "@eslint/js";
import globals from "globals";

export default [
  {
    ignores: [
      "node_modules/**",
      "src/chart.umd.min.js",
    ],
  },
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.es2021,
        Chart: "readonly",
        module: "readonly",
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": "warn",
      "no-useless-assignment": "warn",
    },
  },
  {
    files: ["tools/**/*.js"],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
];
