import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: { port: 3000, strictPort: true },
  preview: { port: 4173 },
  build: {
    assetsInlineLimit: (file) => file.endsWith("evidence.bin"),
    rolldownOptions: {
      onLog(level, entry, forward) {
        // This is an entirely client-side application without React Server Components.
        if (entry.code === "MODULE_LEVEL_DIRECTIVE" && entry.id?.includes("lucide-react/")) return;
        forward(level, entry);
      },
    },
  },
});
