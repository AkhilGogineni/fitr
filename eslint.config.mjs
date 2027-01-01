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
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Build-time Python toolchain for public/models/body.glb. PyTorch vendors
    // its own JavaScript (a bundled preact, among other things), which lint has
    // no business reading and which fails rules it was never written against.
    ".venv-body/**",
    "graphify-out/**",
  ]),
]);

export default eslintConfig;
