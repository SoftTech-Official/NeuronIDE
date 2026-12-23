import { getCurrentWindow } from "@tauri-apps/api/window";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
const appWindow = getCurrentWindow();

const closebtn = document.getElementById("close");
const minimizebtn = document.getElementById("minimize");
const maximizebtn = document.getElementById("maximize");

closebtn?.addEventListener("click", async () => {
    await appWindow.close();
});

minimizebtn?.addEventListener("click", async () => {
    await appWindow.minimize();
});

maximizebtn?.addEventListener("click", async () => {
    await appWindow.toggleMaximize();
});

export function SetPath(path: string) {
    sessionStorage.setItem("window_path", path);
}

export function GetPath() {
    return sessionStorage.getItem("window_path");
}

export async function OpenEditorWindow(rootPath: string, contextId: number, name: string, path: string): Promise<void> {
    const label = `editor-${Date.now()}`;

    const params = new URLSearchParams({
        windowType: "editor",
        rootPath,
        contextId: String(contextId),
        fileName: name,
        filePath: path,
    });

    const page = import.meta.env.DEV ? "http://localhost:5175/editor.html" : new URL("editor.html", window.location.href).href;
    const url = `${page}?${params.toString()}`;

    const editorWindow = new WebviewWindow(label, {
        url,
        title: "NeuronIDE Editor",
        width: 1200,
        height: 800,
        center: true,
        decorations: false
    });

    editorWindow.once("tauri://error", (error) => {
        console.error("Editor window error:", error);
    });
}

export let windowType: "App" | "Editor" = "App";

export function SetWindowType(type: "App" | "Editor") {
    windowType = type;
}