import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import {
    getCurrentWindow,
    cursorPosition
} from "@tauri-apps/api/window";

const currentWindow = getCurrentWindow();
const preview = document.getElementById("drag-preview") as HTMLDivElement;

let externalDragActive = false;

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

listen("drag:move", (event) => {
    const { x, y } = event.payload as { x: number; y: number };

    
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

    await currentWindow.setIgnoreCursorEvents(true);
});