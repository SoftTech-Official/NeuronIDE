import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow, cursorPosition } from "@tauri-apps/api/window";
import { OpenEditorWindow } from "./frontend/services/Window.service";
import { PendingTransfer } from "./frontend/module/Tab.module";

const currentWindow = getCurrentWindow();
const preview = document.getElementById("drag-preview") as HTMLDivElement;

let externalDragActive = false;
let onFocus = false;

interface MousePosition {
    x: number;
    y: number;
}

listen("drag:start", async (event) => {
    externalDragActive = true;

    await invoke("set_drag_tracking", { active: true });

    const { html, x, y } = event.payload as {
        html: string;
        x: number;
        y: number;
    };

    const template = document.createElement("template");
    template.innerHTML = html;

    const clonedElement = template.content.firstElementChild as HTMLElement;

    if (!clonedElement) return;

    clonedElement.style.position = "relative";
    clonedElement.style.inset = "auto";
    clonedElement.style.transform = "none";
    clonedElement.style.display = "flex";

    preview.replaceChildren(clonedElement);

    const position = await currentWindow.outerPosition();
    const scale = await currentWindow.scaleFactor();

    preview.style.position = "fixed";
    preview.style.display = "flex";
    preview.style.left = `${(x - position.x) / scale + 12}px`;
    preview.style.top = `${(y - position.y) / scale + 12}px`;

    await currentWindow.setIgnoreCursorEvents(false);
});

const position = await currentWindow.outerPosition();
const scale = await currentWindow.scaleFactor();


listen<MousePosition>("drag:move", (event) => {
    const { x, y } = event.payload;

    preview.style.left = `${(x - position.x) / scale + 12}px`;
    preview.style.top = `${(y - position.y) / scale + 12}px`;
});

listen("drag:hide", () => {
    preview.replaceChildren();
});

listen("drag:end", async () => {
    externalDragActive = false;

    preview.replaceChildren();
    preview.style.display = "none";

    
    onFocus = false;
    await currentWindow.setIgnoreCursorEvents(true);
});

listen("drag:drop", async (event) => {
    const payload = event.payload as { outside: boolean };
    if (!payload.outside) { return; }

    let transfer: PendingTransfer | null;

    try {
        transfer = await invoke<PendingTransfer | null>("get_pending_transfer");
    } catch (error) {
        return;
    }

    if (!transfer) { return; }

    try {
        await OpenEditorWindow(transfer.root, transfer.id, transfer.name, transfer.path);
        await invoke<PendingTransfer>("transfer_established");
    } catch (error) {
        console.error("[Open Editor Window] Failed:", error);
    }
});