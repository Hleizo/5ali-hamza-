import ts from "typescript-eslint";
export default [
  ...ts.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { args: "none" }],
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
];
