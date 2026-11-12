import { defineConfig, mergeConfig } from "vitest/config"
import viteConfig from "./vite.config"

export default defineConfig((env) =>
  mergeConfig(viteConfig(env), {
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
      restoreMocks: true,
      // Theme token files are read raw by the contrast test (WP-028); other CSS stays stubbed.
      css: { include: [/src\/themes\/[\w-]+\.css/] },
    },
  })
)
