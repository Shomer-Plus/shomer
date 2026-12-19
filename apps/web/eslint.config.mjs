import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Strict code-hygiene rules across the entire control plane
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
      eqeqeq: ["error", "always"],
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
  // Domain Boundary 1: Pure Domain Layer (`lib/domain/**`) must stay 100% pure (no DB, no Next, no React)
  {
    files: ["lib/domain/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["pg", "pg/*", "next", "next/*", "react", "react/*"],
              message:
                "Pure domain modules in lib/domain/ must not import DB, Next.js, or React dependencies.",
            },
            {
              group: ["@/lib/server/*", "**/lib/server/*", "@/components/*", "@/app/*"],
              message:
                "Pure domain modules in lib/domain/ cannot depend on server adapters, UI components, or app routes.",
            },
          ],
        },
      ],
    },
  },
  // Domain Boundary 2: UI Components (`components/**`) must never import server runtime or DB
  {
    files: ["components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["pg", "pg/*"],
              message: "UI components must never import PostgreSQL directly.",
            },
            {
              group: [
                "@/lib/server/*",
                "!@/lib/server/household-types",
                "**/lib/server/*",
                "!**/lib/server/household-types",
              ],
              message:
                "UI components cannot import server runtime modules (only pure types are allowed).",
            },
          ],
        },
      ],
    },
  },
  // Domain Boundary 3: HTTP Route Handlers (`app/api/**`) must go through service seams, never raw DB/pg
  {
    files: ["app/api/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["pg", "pg/*"],
              message:
                "ADR-0006: API route handlers must never import 'pg' directly; call the persistence service seam instead.",
            },
            {
              group: [
                "@/lib/server/db",
                "@/lib/server/postgres-household-service",
                "**/lib/server/db",
                "**/lib/server/postgres-household-service",
              ],
              message:
                "ADR-0006: API routes must call the service seam (@/lib/server/household-service), not raw DB adapters.",
            },
          ],
        },
      ],
    },
  },
  // Domain Boundary 4: Shared Types Layer (`types/**`) must contain zero runtime imports & stay concise (ADR-0034)
  {
    files: ["types/**/*.{ts,tsx}"],
    rules: {
      "max-lines": ["warn", { max: 250, skipBlankLines: true, skipComments: true }],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "pg",
                "pg/*",
                "next",
                "next/*",
                "react",
                "react/*",
                "@/lib/server/*",
                "@/components/*",
                "@/app/*",
              ],
              message:
                "ADR-0034: Shared types in types/ must stay 100% pure with zero framework or runtime imports.",
            },
          ],
        },
      ],
    },
  },
  // Tests may use console output freely
  {
    files: ["tests/**/*.{ts,tsx}"],
    rules: {
      "no-console": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
