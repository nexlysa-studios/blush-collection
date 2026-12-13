import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import autoprefixer from "autoprefixer";
import tailwindcss from "tailwindcss";
import { fileURLToPath, URL } from "node:url";

const tailwindConfig = fileURLToPath(new URL("./tailwind.config.cjs", import.meta.url));

export default defineConfig({
  plugins: [react()],
  css: {
    postcss: { plugins: [tailwindcss(tailwindConfig), autoprefixer()] },
  },
  build: {
    rollupOptions: {
      output: { manualChunks: { supabase: ["@supabase/supabase-js"] } },
    },
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
