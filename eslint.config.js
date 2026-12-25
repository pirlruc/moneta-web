import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import react from "eslint-plugin-react";
import i18next from "eslint-plugin-i18next";

const noEnum = { selector: "TSEnumDeclaration", message: "Use a string union." };

// openapi-fetch keeps a refused body in `.error` and rejects when offline, so no
// call site reads its result: every call goes straight into `outcome`.
const rawResult = [
  {
    selector:
      "CallExpression[callee.property.name=/^(GET|PUT|POST|DELETE|OPTIONS|HEAD|PATCH|TRACE|request)$/]:not(CallExpression[callee.name='outcome'] > CallExpression)",
    message: "Pass the client call to outcome() from src/api/outcome.ts.",
  },
  {
    selector: "CallExpression[callee.name='fetch']",
    message: "Use the API client, so CSRF, 401, and outcome() apply.",
  },
];

/** A failed comparison prints both sides, and a node reaches the whole page. That took gigabytes of memory. */
const compares = "CallExpression[callee.object.name='assert'][callee.property.name=/^(?:deep)?(?:strict)?equal$/i]";
const nodeInAssert = ["CallExpression.arguments[callee.property.name=/^querySelector$|^closest$/]", "MemberExpression.arguments[property.name='activeElement']"]
  .map((argument) => ({
    selector: `${compares} > ${argument}`,
    message: "Compare nodes with assert.ok(a === b). A failure of assert.equal prints the whole page.",
  }));

export default tseslint.config(
  { ignores: ["dist/**", "dist-gallery/**", "coverage/**", "src/generated/**", "scripts/**", "eslint.config.js"] },
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      "react-hooks": reactHooks,
      react,
      i18next,
    },
    rules: {
      "react/no-danger": "error",
      "react/forbid-dom-props": ["error", { forbid: [{ propName: "style", message: "Use a class. A size that depends on data is an SVG attribute." }] }],
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      complexity: ["error", 8],
      "no-restricted-syntax": ["error", noEnum],
      "i18next/no-literal-string": [
        "error",
        {
          mode: "jsx-only",
          "jsx-attributes": {
            exclude: ["data-testid", "className", "id", "to", "href", "type", "name", "role", "key"],
          },
        },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/**/*.test.{ts,tsx}", "src/test/**"],
    rules: {
      "no-restricted-syntax": ["error", noEnum, ...rawResult],
    },
  },
  {
    files: ["src/**/*.test.{ts,tsx}"],
    rules: { "no-restricted-syntax": ["error", noEnum, ...nodeInAssert] },
  },
);
