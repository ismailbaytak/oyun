import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // alt klasörde (itch.io, GitHub Pages) çalışması için göreli yollar
  build: {
    chunkSizeWarningLimit: 1600, // Phaser tek başına büyük, uyarıyı kapatır
  },
});