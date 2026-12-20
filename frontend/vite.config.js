import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Pakai path relatif agar hasil build bisa ditaruh di subfolder hosting.
  base: "./",
});
