// @ts-check
import withNuxt from "./.nuxt/eslint.config.mjs";

export default withNuxt(
  {
    ignores: [
      "legacy/**",
      "build/fighter/**",
      "build/hand/**",
      "dist-single/**",
    ],
  },
  {
    rules: {
      // The code base keeps short elements on one line.
      "vue/html-self-closing": "off",
      "vue/singleline-html-element-content-newline": "off",
      "vue/multiline-html-element-content-newline": "off",
      "vue/max-attributes-per-line": "off",
      "vue/multi-word-component-names": "off",
      "vue/first-attribute-linebreak": "off",
      // Optional props are typed as possibly undefined, and the code handles that.
      "vue/require-default-prop": "off",
      // A component with a plain and a setup script has imports in both.
      "import/first": "off",
      // Settings keep open maps by device and by technique.
      "@typescript-eslint/no-dynamic-delete": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
);
