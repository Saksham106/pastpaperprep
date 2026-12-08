import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".worktrees/**",
    ".claude/worktrees/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Vendored, minified copy of pdfjs-dist's worker.
    "public/pdfjs/**",
    // Vendored, minified Mermaid for Pepper's diagrams.
    "public/helper-libs/**",
    // Generated JSON type declarations (scripts/generate-json-types.mjs).
    "**/*.d.json.ts",
  ]),
]);

export default eslintConfig;
