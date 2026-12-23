import { ExplorerModel, GetName, Path, GetParent, GetParentPath } from "./module/Explorer.module";
import init, { FileStorage } from "./storage/models/core/core.js";
import { GetPath, SetWindowType } from "./services/Window.service";
import { DomService } from "./services/Dom.service";
import { RecycleService } from "./services/Recycle.service";
import { TabModel } from "./module/Tab.module";
import { EditorModel, EditorSide } from "./module/Editor.module";
import { MenuModel } from "./module/Menu.module";
import { ProviderService } from "./services/Provider.service";
import { invoke } from "@tauri-apps/api/core";
import "./services/Backend.service";
import "./services/Dom.service";
import "./services/Memory.service";
import "./services/Window.service";
import "./module/Editor.module"
import "./module/Explorer.module"
import "./module/Tab.module"
import "./module/Menu.module"
import "../assets"
import { FileManager } from "./services/FileManger.service";
import { ExplorerSave } from "./storage/models/core/core";
import { RenderService } from "./services/Render.service";
import { NotificationService, Notification, InfoService } from "./services/Notification.service";
import { ToolsModel } from "./module/ToolsFrame.module";

import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { platform, version, arch } from "@tauri-apps/plugin-os";
import { getTauriVersion } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { BackendAPI } from "./services/Backend.service";
import { windowType } from "./services/Window.service";

const osNames: Record<string, string> = {
    windows: "Windows",
    macos: "macOS",
    linux: "Linux",
    android: "Android",
    ios: "iOS"
};

let dragOverlay: WebviewWindow | null = null;
const currentWindow = getCurrentWindow();


async function CreateDragOverlay(): Promise<void> {
    const existing = await WebviewWindow.getByLabel("drag-overlay");

    if (existing) { dragOverlay = existing; return; }

    dragOverlay = new WebviewWindow("drag-overlay", {
        url: "overlay.html",
        title: "Drag Overlay",
        width: window.screen.width,
        height: window.screen.height,
        x: 0,
        y: 0,
        decorations: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        shadow: false,
        resizable: false,
        focus: false
    });

    dragOverlay.once("tauri://created", async () => {
        try {
            await dragOverlay?.setIgnoreCursorEvents(true);
            await invoke("open_overlay_devtools");
        } catch (error) {
            console.error("Could not enable click-through:", error);
            await dragOverlay?.close();
            dragOverlay = null;
        }
    });
    dragOverlay.once("tauri://error", (error) => {
        console.error("Failed to create drag overlay:", error);
    });
}

async function main(window_path?: string): Promise<void> {
    const params = new URLSearchParams(window.location.search);
    const isEditorWindow = params.get("windowType") === "editor";
    const path = window_path || GetPath() || Path;

    if (!path && !isEditorWindow) {
        return;
    }

    const notification_container = document.getElementById("notification_container");
    const notification_popup = document.getElementById("notification_popup");
    const notification_container_outside = document.getElementById("outside_notification_container");
    const outside_notification = document.getElementById("outside_notification");
    const information_popup = document.getElementById("information_popup");
    
    
    if (!notification_container) {
        throw new Error('Element "#notification_container" not found')
    }

    if (!notification_popup) {
        throw new Error('Element "#notification_popup" not found')
    }

    if (!information_popup) {
        throw new Error('Element "#information_popup" not found')
    }

    if (!notification_container_outside) {
        throw new Error('Element "#notification_container_outside" not found')
    }

    if (!outside_notification) {
        throw new Error('Element "#outside_notification" not found')
    }

    await CreateDragOverlay();

    const storage = new FileStorage();
    const save = new ExplorerSave();
    const provider = new ProviderService();
    const render = new RenderService();
    const view = new DomService(provider);
    const notification = new NotificationService(view, notification_popup, outside_notification, notification_container, notification_container_outside);
    const info = new InfoService(information_popup, notification);
    const apis = new BackendAPI();

    const scroll_frame = document.getElementById("scroll_frame");
    const tree = document.getElementById("tree");
    const menu_element = document.getElementById("top_options");
    const tools_frame = document.getElementById("tools_frame");
    const runtimeInfo = document.getElementById("info-runtime");
    const windowId = document.getElementById("info-window-id");

    try {
        const currentPlatform = await platform();
        const os = osNames[currentPlatform] ?? currentPlatform;

        const osVersion = await version();
        const architecture = await arch();
        const tauriVersion = await getTauriVersion();

        const runtimeInfo = document.getElementById("info-runtime");
        const currentWindow = getCurrentWindow();

        if (runtimeInfo) { runtimeInfo.textContent = `OS: ${os} ${osVersion} (${architecture})\n` + `Runtime: Tauri ${tauriVersion}`; }
        if (windowId) { windowId.textContent = `Window ID: ${currentWindow.label}`; }
    } catch (error) {
        console.error("Unable to retrieve system information:", error);
    }

    if (!tree) {
        throw new Error('Element "#tree" not found');
    }

    if (!menu_element) {
        throw new Error('Element "#top_options" not found');
    }

    if (!scroll_frame) {
        throw new Error('Element "#menu_element" not found');
    }

    
    if (!tools_frame) {
        throw new Error('Element "#tools_frame" not found')
    }


    const model = new ExplorerModel(tree, scroll_frame, path, storage, provider, render, save, notification);
    const recycle = new RecycleService(view, model);
    const editor = new EditorModel();
    const fileManager = new FileManager(model, editor, storage, save, recycle, view, render, notification);
    const tab = new TabModel(view, fileManager, model, provider, notification);
    const tools = new ToolsModel(tools_frame, notification, info);
    const menu = new MenuModel(menu_element, model, tab, view, path, editor, provider, fileManager, notification);

    provider.SetModel(model);
    provider.SetNotification(notification);
    provider.SetManager(fileManager);

    fileManager.SetTab(tab);
    await editor.init(storage, view, notification, fileManager, tab, model);

    model.SetView(view);
    model.SetTab(tab);
    model.SetRecycle(recycle);
    model.SetManager(fileManager);
    model.SetEditor(editor);
    model.SetRender();

    view.SetRecycle(recycle);
    view.SetModel(model);
    tab.SetEditor(editor);

    await model.InitializeEvents();
    (window as any).editorModel = editor;

    if (isEditorWindow) {
        const params = new URLSearchParams(window.location.search);
        const rootPath = params.get("rootPath");
        const filePath = params.get("filePath");
        const contextId = params.get("contextId");
        const name = params.get("fileName");
        SetWindowType("Editor");

        let id = await model.addProject(path, {
            name: GetName(rootPath ?? ""),
            kind: "Directory",
            parent: null,
            path: "",
            is_open: false,
        });

        const context = await editor.NewEditorWindow(null, EditorSide.Full_Editor);

        if (!context) return;
    
        await fileManager.OpenFolder(id, true);
        await fileManager.CreateFile(id, name ?? "", false, false, null, Number(contextId));
        await fileManager.OpenFile(context, Number(contextId));
        await tab.OpenTab(context, Number(contextId));
        return;
    }

    await model.addProject(path, {
        name: GetName(path),
        kind: "Directory",
        parent: null,
        path: path,
        is_open: false,
    });

    model.UpdateExplorer();
    editor.NewEditorWindow(null, EditorSide.Full_Editor);

    let isShuttingDown = false;

    const cleanup = async (): Promise<void> => {
        const windowIds = [...editor.windows.keys()];

        for (const windowId of windowIds) {
            await tab.CloseAllTabs(windowId, false);
            await apis.docuement.ResetDocuemnt(windowId);
        }

        await apis.directory.ResetDirectory(currentWindow.label);
    };

    const closeWindow = async () => {
        if (isShuttingDown) return;

        isShuttingDown = true;

        try {
            await cleanup();
            await currentWindow.destroy();
        } catch (error) {
            isShuttingDown = false;

            notification.NewNotification({
                title: "Error when cleaning up the memory.",
                kind: "Error",
                message: `${error}. Are you sure you want to close the window?`,
                ignore: true,
                time: new Date(),
                options: [{ text: "Try Again", task: () => closeWindow() }, { text: "Close anyway", task: () => currentWindow.destroy() }]
            });
        }
    };
    

    await currentWindow.onCloseRequested(async (event) => {
        if (isShuttingDown) return;
        event.preventDefault();

        await closeWindow();
    });
}

const params = new URLSearchParams(window.location.search);
const path = params.get("path");

main(path ?? "");