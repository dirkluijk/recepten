import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(import.meta.dirname, "migrations"));

  return {
    test: {
      projects: [
        {
          plugins: [react()],
          define: {
            __APP_VERSION__: JSON.stringify("test123"),
            __BUILD_TIME__: JSON.stringify("2026-12-13T08:31:00.000Z"),
          },
          test: {
            name: "app",
            include: ["src/**/*.test.{ts,tsx}"],
            environment: "jsdom",
            setupFiles: ["./src/test/setup.ts"],
          },
        },
        {
          plugins: [
            cloudflareTest({
              wrangler: { configPath: "./wrangler.jsonc" },
              // Workers AI only runs remotely; tests replace env.AI with a fake.
              remoteBindings: false,
              miniflare: {
                bindings: {
                  TEST_MIGRATIONS: migrations,
                  BETTER_AUTH_SECRET: "test-secret-0123456789-0123456789-0123456789",
                  EDITOR_EMAILS: "editor@example.test, Partner@Example.test",
                  // The throwaway pair of .dev.vars.example.
                  VAPID_PUBLIC_KEY:
                    "BDPYzZ5rXP6brJLJbphYTe95k9ctX_Xu-luqc_NzcEq9IhSMpSRjeE6cTju4GCqhwOOEjmJfEXlSZkwK7Q9daAM",
                  VAPID_PRIVATE_KEY: "wR3vh-KddVSzUdhGx7u9nqQarEN0gpsQ-hh3zO7ZOYA",
                  PICNIC_ENABLED: "true",
                  PICNIC_KEY_SECRET: "test-picnic-secret-0123456789",
                },
              },
            }),
          ],
          test: {
            name: "worker",
            include: ["worker/**/*.test.ts"],
            setupFiles: ["./worker/test/apply-migrations.ts"],
          },
        },
      ],
    },
  };
});
