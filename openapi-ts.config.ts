import { defineConfig } from "@hey-api/openapi-ts";

// Reads the pinned copy only. Update it with `npm run api:pull`, never from a running backend.
export default defineConfig({
  input: "./openapi/openapi.json",
  output: "lib/api/generated",
  plugins: ["@hey-api/client-fetch", "@hey-api/typescript", "@hey-api/sdk"],
});
