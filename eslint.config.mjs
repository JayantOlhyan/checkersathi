import next from "eslint-config-next";
import ts from "eslint-config-next/typescript";
const config = [{ ignores: [".next/**", "next-env.d.ts", "e2e/out/**"] }, ...next, ...ts];
export default config;
