import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // The site is isolated from the product (ADR 0003): it never talks to the API.
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@footconnect/api-client",
                "@footconnect/api-client/*",
                "@footconnect/shared",
                "@footconnect/shared/*",
              ],
              message: "The marketing site never calls the API (ADR 0003).",
            },
          ],
        },
      ],
    },
  },
);
