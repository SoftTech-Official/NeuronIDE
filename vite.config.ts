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
                main: path.resolve(uiPath, "index.html"),
                editor: path.resolve(uiPath, "editor.html"),
                dragOverlay: path.resolve(uiPath, "overlay.html")
            }
        },
    },


    resolve: {
        alias: {
            "@": uiPath,
        },
    },
});
