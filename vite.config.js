import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// "artifact" mode (npm run build:artifact): Phaser and fonts come from a CDN, the bundle holds only the game code
const PHASER_CDN = 'https://cdn.jsdelivr.net/npm/phaser@4.2.1/dist/phaser.min.js';
const FONTS_CSS = 'https://fonts.googleapis.com/css2?family=Exo+2:wght@500;700&family=Russo+One&display=swap';
const local = ( p ) => fileURLToPath( new URL( p, import.meta.url ));

export default defineConfig(({ mode }) => {
  const cdn = mode === 'artifact';
  return {
    // relative paths: the build opens from any folder, including inside Tauri / Electron as an .exe
    base: './',
    build: {
      outDir: cdn ? 'dist-artifact' : 'dist',
      minify: !cdn,
      chunkSizeWarningLimit: 2000,
    },
    resolve: cdn ? {
      alias: [
        { find: /^phaser$/, replacement: local( './src/cdn/phaser-global.js' ) },
        { find: /^@fontsource\/.+\.css$/, replacement: local( './src/cdn/empty.css' ) },
      ],
    } : undefined,
    plugins: cdn ? [{
      name: 'cdn-libs',
      transformIndexHtml: ( html ) => html
        .replace( '</head>', `  <link rel="stylesheet" href="${ FONTS_CSS }">\n</head>` )
        .replace( '</body>', `  <script src="${ PHASER_CDN }"></script>\n</body>` ),
    }] : [],
  };
});
