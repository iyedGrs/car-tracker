import { defineConfig, minimal2023Preset as base } from "@vite-pwa/assets-generator/config";

// PNG icons for Android/iOS install, generated from public/icon.svg:
//   npx pwa-assets-generator
// Maskable and Apple icons get the brand background so Android's adaptive mask shows no white ring.
const bg = { background: "#0e6b62", fit: "contain" } as const;

export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    ...base,
    maskable: { ...base.maskable, resizeOptions: bg },
    apple: { ...base.apple, resizeOptions: bg },
  },
  images: ["public/icon.svg"],
});
