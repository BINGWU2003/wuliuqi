import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { wlq: "src/main.ts" },
  platform: "node",
  target: "node24",
  format: "esm",
  fixedExtension: false,
  dts: false,
  sourcemap: false,
  deps: {
    alwaysBundle: ["@wuliuqi/api-client"],
    onlyImport: [],
  },
});
