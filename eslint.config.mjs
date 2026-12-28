import js from "@eslint/js";
import globals from "globals";
import prettier from "eslint-plugin-prettier/recommended";

export default [
  {
    // Lint every JS/MJS file except node_modules, protected assets and vendor code.
    ignores: ["node_modules/**", "build_inputs/**", "src/assets/**", "src/vendor/**"],
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.es2021,
        Chart: "readonly",
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": "warn",
      "no-useless-assignment": "warn",
    },
  },
  {
    files: ["tests/**/*.mjs", "tools/**/*.js", "tools/**/*.mjs"],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  prettier,
  {
    files: ["**/*.js", "**/*.mjs"],
    rules: {
      curly: ["error", "all"],
    },
  },
];
