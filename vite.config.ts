import { defineConfig } from "vite";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uiPath = path.resolve(__dirname, "src/ui");

export default defineConfig({
    root: uiPath,
    base: "./",

    server: {
        host: "localhost",
        port: 5175,
        strictPort: true,
    },

    build: {
        outDir: path.resolve(__dirname, "dist"),
        emptyOutDir: true,

        rollupOptions: {
            input: {
                main: path.resolve(__dirname, "index.html"),
                editor: path.resolve(__dirname, "editor.html"),
                dragOverlay: path.resolve(__dirname, "drag-overlay.html")
            }
        },
    },


    resolve: {
        alias: {
            "@": uiPath,
        },
    },
});

// Max DOM elements: High: 36K | Low: 1K | AVG: 1 - 6K |
// Memory usage ( Rendering | Fast scrolling ): High: 365MB~ | Avg: 110MB | Low: 108MB
// DOM ( Rendered | Fast scrolling ): High: 36K | Avg: 16K | Low: 6K
// DOM ( Rendered | Normal scrolling ): High 6K | Avg: 5K | Low: 4K  
// Memory usage ( Rendering | Normal scrolling ): High: 116MB | Avg: 110MB | Low: 108MB
// Memory used ( Recycling ): Elements: 163 | Memory: under 1MB~

// Typing: Rendering performance: Low: 0.1ms | Avg: 0.1 - 0.2ms | High: 0.5ms | File LOC: 1.2M
