import { DomService } from "../services/Dom.service";
import { CreateButton, CreateSperator, ExplorerModel, GetExtension, GetName, GetParentPath } from "./Explorer.module";
import { EditorModel, EditorSide } from "./Editor.module";
import { FileManager } from "../services/FileManger.service";
import { ProviderService, MenuSides } from "../services/Provider.service";
import { event } from "@tauri-apps/api";
import { emitTo } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { cursorPosition } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { BackendAPI } from "../services/Backend.service";
import { FileType } from "./Explorer.module";
import { NotificationService } from "../services/Notification.service";
import { windowType } from "../services/Window.service";
export interface TabInfo {
    name: string,
    path?: string,
    id: number,
}

export interface PendingTransfer {
    id: number,
    windowId: number,
    path: string;
    name: string;
    sourceWindow: string;
    targetWindow?: string;
    selected: boolean;
    root: string,
}

interface TabWindow {
    scrollFrame: HTMLDivElement;
    tab: HTMLDivElement;
    actions: HTMLDivElement;
    moreBtn: HTMLElement;
    closeButton: HTMLElement;
}

interface MousePosition {
    x: number;
    y: number;
}

export class TabModel {
    private dom: DomService;
    private explorer: ExplorerModel;
    private editor!: EditorModel;
    private ProviderService: ProviderService;
    private NotificationService: NotificationService;
    private fileManager: FileManager;
    private popup: HTMLElement | null;
    private tabMenu: HTMLElement | null;
    private menuOpen = false;
    private dragOverlay: HTMLElement;
    private selectedTab: Map<number, HTMLElement | null> = new Map();
    private activeBorder: { element: HTMLElement; side: "left" | "right", id: number } | null = null;
    private mousePosition: MousePosition = { x: 0, y: 0 };
    private MovingElement: HTMLElement | null = null;
    private MovingFile: HTMLElement | null = null;
    private externalDragStarted = false;
    private onWindow = 0;
    private startUp: number | null = null; // This stores the window mouse was on top of when the mousedown event fired.
    private api: BackendAPI

    private selectedFile: Map<number, number | null> = new Map();
    private saveElements: Map<number, HTMLElement[]> = new Map();
    private openedTabs = new Map<number, number[]>();
    private tabWindows = new Map<number, TabWindow>();

    private dragOffsetX = 0;
    private dragOffsetY = 0;
    private readonly DRAG_THRESHOLD = 6;

    private holdTimer: ReturnType<typeof setTimeout> | null = null;
    private tab: HTMLElement | null = null;
    private scrollFrame: HTMLElement | null = null;
    private moreBtn: HTMLElement | null = null;
    private onHold: Date | null = null;
    private isDropping = false;

    constructor(dom: DomService, fileManager: FileManager, explorer: ExplorerModel, provider: ProviderService, notification: NotificationService) {
        this.dom = dom;
        this.explorer = explorer;
        this.popup = null;
        this.tabMenu = null;
        this.fileManager = fileManager;
        this.ProviderService = provider;
        this.NotificationService = notification;
        this.dragOverlay = document.createElement("div");
        this.dragOverlay.id = "drag-overlay";
        this.api = new BackendAPI();
        document.body.appendChild(this.dragOverlay);
    }

    public NewTab(windowId: number, closeButton: HTMLElement, moreBtn: HTMLElement, tabScroll: HTMLDivElement, tabContainer: HTMLDivElement, tabButtons: HTMLDivElement) {
        this.scrollFrame = tabScroll;
        this.tab = tabContainer;
        this.moreBtn = moreBtn;

        this.tabWindows.set(windowId, {
            scrollFrame: tabScroll,
            tab: tabContainer,
            actions: tabButtons,
            moreBtn: moreBtn,
            closeButton: closeButton,
        });

        this.EventInput(windowId);

    }
    
    public SwitchTabWindow(windowId: number, contextId: number) {
        const window = this.tabWindows.get(windowId);
        if (!window) return;

        this.scrollFrame = window.scrollFrame;
        this.tab = window.tab;
        this.moreBtn = window.moreBtn;
        this.fileManager.SetDisplayedPath(this.explorer.GetElement(contextId)?.name);
    }

    async StartExternalDrag(windowId: number): Promise<void> {
        if (!this.MovingElement) return;

        const clone = this.MovingElement.cloneNode(true) as HTMLElement;

        const originalElements = [ this.MovingElement, ...this.MovingElement.querySelectorAll("*") ];
        const clonedElements = [ clone, ...clone.querySelectorAll("*")];

        originalElements.forEach((element, index) => {
            const computed = getComputedStyle(element);
            const cloned = clonedElements[index] as HTMLElement;

            for (const property of computed) {
                cloned.style.setProperty(property, computed.getPropertyValue(property));
            }
        });

        const id = Number(this.MovingElement.dataset.id);

        try {
            await invoke("set_pending_transfer", {
                transfer: {
                    id: id,
                    windowId: windowId,
                    path: this.explorer.GetPath(id),
                    name: this.explorer.GetElement(id)?.name,
                    sourceWindow: getCurrentWindow().label,
                    selected: (this.selectedFile.get(windowId) ?? -1) === id,
                    root: this.explorer.GetPath(this.explorer.GetRootId())
                }
            });
        } catch (error) {
            console.log(`Failed to move: ${error}`);
        }

        const position = await cursorPosition();

        await emitTo("drag-overlay", "drag:start", {
            html: clone.outerHTML,
            x: position.x,
            y: position.y
        });
    }

    public SetEditor(editor: EditorModel) {
        this.editor = editor;
    }

    private SaveChange(id: number) {
        this.fileManager.SaveFile(this.onWindow, id);
    }

    private DiscardChange(id: number) {
        this.explorer.UnSelectElement(id); 
        this.editor.SetSaved(id);
        this.CloseTab(this.editor.GetOpenWindowId(), id, false);
        this.api.docuement.RemoveContext(this.onWindow, id);
    }

    private SaveFile(id: number) {
        if (this.tabWindows.size > 1) {
            this.CloseTab(this.onWindow, id, true);
            return;
        }

        this.ProviderService.ShowSaving(() => { this.SaveChange(id); }, () => { this.DiscardChange(id); });
    }

    private ExitFile(id: number) {
        this.explorer.UnSelectElement(id);
        this.CloseTab(this.onWindow, id);
    }

    private EventInput(windowId: number): void {
        const window = this.tabWindows.get(windowId);
        if (!window) return;
        if (!this.scrollFrame || !this.tab) { return; }

        window.tab.addEventListener("mousedown", (event: MouseEvent) => {
            if (event.button !== 0) return;

            this.startUp = this.onWindow;

            const target = event.target as HTMLElement;
            const tab = target.closest(".explorer_file") as HTMLElement | null;
            const id = Number(tab?.dataset.id);

            if (!Number.isFinite(id)) return;
            if (target.closest(".unsaved-indicator")) { this.SaveFile(id); return; }
            if (target.closest(".exit")) { this.ExitFile(id); return; }
            if (!tab) return;
    
            const selectedFile = this.selectedFile.get(this.onWindow);

            this.MovingFile = tab;
            this.onHold = new Date();

            if (id === selectedFile) return;

            tab.classList.add("selected_file");
            tab.style.backgroundColor = "#202020";

            const selectedTab = this.selectedTab.get(this.onWindow);

            if (selectedTab) {
                selectedTab.classList.remove("selected_file");
                selectedTab.style.backgroundColor = "";
            }

            this.selectedTab.set(this.onWindow, tab);
            this.selectedFile.set(this.onWindow, id);

            const fileName = this.explorer.GetElement(id)?.name ?? "";
            const extension = GetExtension(fileName);

            this.explorer.UnSelectAll();
            this.explorer.SelectElement(id);

            this.fileManager.SetDisplayedPath(fileName);
            this.editor.SwitchContext(this.onWindow, id, extension, this.dom.GetFileIcon(fileName), fileName);
        });

        window.tab.addEventListener("mouseout", (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            const id = Number(target.dataset.id);

            if (id === this.selectedFile.get(this.onWindow)) return;
            target.style.backgroundColor = "";
        });

        window.scrollFrame.addEventListener("wheel", (e) => {
            e.preventDefault();   
            if (!this.scrollFrame) { return; }
    
            this.scrollFrame.scrollLeft += e.deltaY;
        }, { passive: false });

        window.tab.addEventListener("contextmenu", async (event: MouseEvent) => {
            event.preventDefault();
            const target = event.target as HTMLElement;
            const id = target.dataset.id;
    
            if (id === undefined) { return; }
            await this.OpenMenu(windowId, Number(id), event.clientX, event.clientY);
        });

        window.moreBtn.addEventListener("mousedown", (event: MouseEvent) => {
            event.stopPropagation();

            if (this.IsMenuOpen(event) && this.tabMenu) {
                this.menuOpen = false;
                this.tabMenu.style.display = "none";
                return;
            }

            const rect = window.moreBtn.getBoundingClientRect();

            this.OpenMore(Number(window.moreBtn.dataset.id), rect.bottom, rect.left + 5);
        });

        window.closeButton.addEventListener("click", async (event: MouseEvent) => {
            event.stopPropagation();

            const id = Number(window.closeButton.dataset.windowId);
            if (!Number.isFinite(id) || !this.tabWindows.has(id)) { return; }

            await this.CloseAllTabs(id, false, false);
            await this.editor.RemoveEditorWindow(id);

            this.tabWindows.delete(id);
            this.openedTabs.delete(id);
            this.selectedFile.delete(id);
            this.selectedTab.delete(id);
        });
        
        document.addEventListener("mousedown", (event: MouseEvent) => {
            const target = event.target as HTMLElement;

            if (target.closest(".popup")) return;
            const explorerFile = target.closest<HTMLElement>(".explorer_file");
            const addMore = target.closest<HTMLElement>("#more_btn");

            if (addMore && event.button === 0) { return; }
            if (explorerFile && (event.buttons & 2) !== 0) { return; }
            if (this.tabMenu && this.tabMenu.style.display !== "none") this.tabMenu.style.display = "none";
            if (this.popup && this.popup.style.display !== "none") this.popup.style.display = "none";
        });

        document.addEventListener("mouseup", (event: MouseEvent) => {
            this.startUp = null;
            this.onHold = null;
        });

        document.addEventListener("mousemove", async (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            const file = target.closest<HTMLElement>(".explorer_file");

            if (file) this.onWindow = Number(file.dataset.windowId);
            if (!this.onHold) { 
                if (this.externalDragStarted) this.StopDrag(); // Preventing any bugs where drag may get stuck
                return; 
            }
        
            const deltaTime = Date.now() - this.onHold.getTime();

            if (deltaTime < 200) return;
            if (this.MovingElement) return;            
            if (this.externalDragStarted) return;
            if (!this.MovingFile) return;

            const rect = this.MovingFile.getBoundingClientRect();
            this.MovingElement = this.MovingFile.cloneNode(true) as HTMLElement;

            Object.assign(this.MovingElement.style, {
                position: "fixed",
                top: `${rect.top}px`,
                left: `${rect.left}px`,
                width: `${rect.width}px`,
                height: `${rect.height}px`,
                boxSizing: "border-box",
                pointerEvents: "none",
                zIndex: "999999",
                opacity: "0.8",
                margin: "0",
                transform: "none",
                display: "none",
                flex: "none"
            });

            this.dragOverlay.appendChild(this.MovingElement);
            this.externalDragStarted = true;
            
            if (!this.startUp) { return; }

            try {
                await this.StartExternalDrag(this.startUp);
                if (this.MovingElement) { this.MovingElement.style.opacity = "0"; }
            } catch (error) { await this.StopDrag();
                return;
            }

            this.MovingElement.style.top = `${event.clientY - this.dragOffsetY}px`;
            this.MovingElement.style.left = `${event.clientX - this.dragOffsetX}px`;
        });

        listen("drag:move", async (event) => {
            const { x, y } = event.payload as { x: number; y: number };
            const { x: localX, y: localY } = await this.GetLocalPosition(x, y);
            const element = document.elementFromPoint(localX, localY) as HTMLElement;

            this.mousePosition = { y: y, x: x };

            if (!element) { this.ClearActiveBorder(); return; }
            const file = element.closest<HTMLElement>(".explorer_file");
            const tab = element.closest<HTMLElement>(".file_pos");

            if (tab?.dataset.windowId) { this.onWindow = Number(tab.dataset.windowId); }
            if (!file) { this.ClearActiveBorder(); return; }

            this.UpdateDropBorder(file, localX);
        });

        listen("drag:transfer_established", async (event) => {
            const transfer = event.payload as PendingTransfer;

            await this.CloseTab(transfer.windowId, transfer.id, false);
            await this.StopDrag();
        });

        listen("drag:drop", async (event) => {
            if (this.isDropping) return; // This to prevent any duplication bug may occure.
            this.isDropping = true;

            const transfer = await invoke<PendingTransfer | null>("get_pending_transfer");
            if (!transfer) { this.isDropping = false; this.StopDrag(); return; };

            this.menuOpen = false;
            if (this.tabMenu) this.tabMenu.style.display = "none";
            if (this.popup) this.popup.style.display = "none";

            await this.editor.SyncChanges(); // Sync all the changes for all docuements to Rope at the backend.

            const { x: localX, y: localY } = await this.GetLocalPosition(this.mousePosition.x, this.mousePosition.y);
            const element = document.elementFromPoint(localX, localY) as HTMLElement;
    
            if (element) {
                const editorSide = element.closest<HTMLElement>(".editor-side");

                if (editorSide) {
                    const windowId = Number(editorSide.dataset.windowId);

                    if (transfer.windowId === windowId) return await this.StopDrag();

                    await this.MoveTab(windowId, transfer.windowId, transfer.id, null, null);
                    return await this.StopDrag();
                }
            }
    
            if (transfer.sourceWindow === transfer.targetWindow) {
                const side = this.activeBorder?.side ?? null;
                const fileId = this.activeBorder?.id;

                if (transfer.windowId === this.onWindow) { await this.MoveTab(this.onWindow, this.onWindow, transfer.id, side, fileId ?? null); await this.StopDrag(); return; } 
                if (transfer.windowId !== this.onWindow) { await this.MoveTab(this.onWindow, transfer.windowId, transfer.id, side, fileId ?? null); await this.StopDrag(); return; }
            }

            if (this.HasElementByPath(this.onWindow, transfer.path)) { await this.StopDrag(); return; }

            const parentId = await this.explorer.GetParentID(transfer.path, true);
            const kind = await this.api.GetType([transfer.path]);
            const FileExtension = GetExtension(transfer.name);
            let id: number | undefined = this.explorer.GetElementByName(transfer.name, parentId)?.id;

            // Transfer.id is used only for transfering a file from a window into a new window.
            switch (kind[0]) {
                case "File": id = await this.fileManager.CreateFile(parentId ?? -1, transfer.name, false, false, null, transfer.id); break;
                case "Directory": id = await this.fileManager.CreateFolder(parentId ?? -1, transfer.name, false, false, transfer.id); break;
            }

            if (!id) { this.StopDrag(); return; }
            if (transfer.selected) {
                const fileName = this.explorer.GetElement(id)?.name;
                if (!fileName) return;

                this.selectedFile.set(this.onWindow, id);
                this.editor.SwitchWindow(this.onWindow);
                this.fileManager.SetDisplayedPath(transfer.name);

                await this.editor.SwapContext(transfer.windowId, this.onWindow, transfer.id);
                await this.editor.SwitchContext(this.onWindow, transfer.id, FileExtension, this.dom.GetFileIcon(fileName), fileName);
            }

            await this.OpenTab(this.onWindow, id);
            await invoke<PendingTransfer>("transfer_established");
            await this.StopDrag();
        });

        this.editor.OnFileSave = (fileId: number) => {
            const elements = this.saveElements.get(fileId);
            if (!elements) return;

            this.saveElements.set(fileId, elements.map(element => this.dom.SetSaved(element, fileId)));
        };

        this.editor.OnFileUnsave = (fileId: number) => {
            const elements = this.saveElements.get(fileId);
            if (!elements) return;

            this.saveElements.set(fileId, elements.map(element => this.dom.SetUnsaved(element, fileId)));
        };
    }

    private async GetLocalPosition(x: number, y: number): Promise<{ x: number; y: number }> {
        const position = await getCurrentWindow().outerPosition();
        const scale = await getCurrentWindow().scaleFactor();

        return { x: (x - position.x) / scale, y: (y - position.y) / scale };
    }

    UpdateDropBorder(file: HTMLElement, mouseX: number) {
        const rect = file.getBoundingClientRect();
        const center = rect.left + rect.width / 2;

        this.ClearActiveBorder();

        if (mouseX < center) {
            file.style.borderLeft = "2px solid white";
            this.activeBorder = { element: file, side: "left", id: Number(file.dataset.id) };
        } else {
            file.style.borderRight = "2px solid white";
            this.activeBorder = { element: file, side: "right", id: Number(file.dataset.id) };
        }
    }

    ClearActiveBorder() {
        if (!this.activeBorder) return;

        this.activeBorder.element.style.borderLeft = "";
        this.activeBorder.element.style.borderRight = "";

        this.activeBorder = null;
    }

    public HasElementByPath(windowId: number, path: string): boolean {
        const list = this.openedTabs.get(windowId) ?? []
        return list.some(file => this.explorer.GetPath(file) === path);
    }

    private async StopDrag() {
        this.isDropping = false;

        if (this.holdTimer !== null) {
            clearTimeout(this.holdTimer);
            this.holdTimer = null;
        }

        this.onHold = null;

        try {
            await emitTo("drag-overlay", "drag:end");
        } catch (error) {
            console.error("Failed to end external drag:", error);
        }

        this.MovingElement?.remove();
        this.MovingElement = null;
        this.MovingFile = null;
        this.externalDragStarted = false;

        if (this.activeBorder) {
            this.activeBorder.element.style.borderLeft = "";
            this.activeBorder.element.style.borderRight = "";
            this.activeBorder = null;
        }
    }

    private MenuTask(task: () => void): () => void {
        return () => {
            if (this.popup) this.popup.remove();
            if (this.tabMenu) this.tabMenu.style.display = "none";
            task();
        };
    }
    

    private async OpenMenu(windowId: number, id: number, x: number, y: number) {
        this.popup?.remove();
        this.popup = await this.ProviderService.CreateMenu({ y: y, x: x, buttons: [
            CreateButton({ name: "Copy Path", id: "copy_path", icon: "./icons/copy.svg", task: this.MenuTask(() => this.fileManager.clipBoard?.SetText(this.explorer.GetPath(id))) }),
            CreateButton({ name: "Copy File", id: "copy_file", icon: "./icons/menu/copy_file.svg", task: this.MenuTask(() => this.fileManager.clipBoard?.CopyElementsByPath([this.explorer.GetPath(id)])) }),
            CreateSperator(),   
            CreateButton({ name: "Open in Explorer", id: "open_explorer", icon: "./icons/menu/explorer.svg", task: this.MenuTask(() => this.explorer.OpenExplorer(id)) }),
            CreateButton({ name: "Open in New Window", id: "open_window", icon: "./icons/menu/new_window.svg", task: this.MenuTask(() => this.NewWindow(windowId, id, true)) }),
            CreateButton({ name: "Copy in New Window", id: "copy_window", icon: "./icons/window/copy_to_window.svg", task: this.MenuTask(() => this.NewWindow(windowId, id, false)) }),
            CreateSperator(),
            CreateButton({ name: "Save", id: "save", icon: "./icons/menu/save.svg", shortcut: "Ctrl + S", disable: this.editor.IsSaved(id), task: this.MenuTask(() => this.fileManager.SaveFile(this.onWindow, id, false, false)) }),
            CreateButton({ name: "Save As", id: "save_as", icon: "./icons/menu/save_as.svg", shortcut: "Ctrl + Shift + S", disable: this.editor.IsSaved(id), task: this.MenuTask(() => this.fileManager.SaveFile(this.onWindow, id, true, false)) }),
            CreateSperator(),
            CreateButton({ name: "Close", id: "close", icon: "./icons/exit.svg", shortcut: "Ctrl + F4", task: this.MenuTask(() => this.CloseTab(windowId, id)) }),
            CreateButton({ name: "Save & Close", id: "save_close", icon: "./icons/menu/exit.svg", shortcut: "Ctrl + Shift + F4", disable: this.editor.IsSaved(id), task: this.MenuTask(() => { this.fileManager.SaveFile(this.onWindow, id); }) }),
            CreateSperator(),
            CreateButton({ name: "Save & Close All", id: "save_close_all", icon: "./icons/close_all.svg", shortcut: "Ctrl + Shift + Alt + F4", task: this.MenuTask(() => this.CloseAllTabs(windowId, true)) }),
            CreateButton({ name: "Close All", id: "close_all", icon: "./icons/close_all.svg", shortcut: "Ctrl + Alt + F4", task: this.MenuTask(() => this.CloseAllTabs(windowId, false)) }),
            CreateSperator(),
            CreateButton({ name: "Settings", id: "settings", icon: "./icons/tools.svg", shortcut: "", task: this.MenuTask(() => {})}),
        ]});
    }

    private IsMenuOpen(event: MouseEvent) {
        const target = event.target as HTMLElement;
        const addMore = target.closest<HTMLElement>("#more_btn");

        return addMore && this.tabMenu && this.menuOpen && event.button === 0
    }

    private async OpenMore(windowId: number, y: number, x: number) {
        if (this.tabMenu) {
            this.tabMenu.style.display = "flex";
            this.tabMenu.style.visibility = "hidden";

            const rect = this.tabMenu.getBoundingClientRect();

            if (x + rect.width > window.innerWidth) {
                x = x - rect.width;
            }

            this.tabMenu.style.left = `${Math.max(0, x + 15)}px`;
            this.tabMenu.style.top = `${Math.max(0, y + 5)}px`;

            this.tabMenu.style.visibility = "visible";
            this.menuOpen = true;

            return;
        }

        this.tabMenu = await this.ProviderService.CreateMenu({ y: y, x: x + 15, allowPosition: MenuSides.X_Side, buttons: [
            CreateButton({ name: "Opened Docuements", id: "opened_docs", icon: "./icons/menu/opened_files.svg", disable: true, task: this.MenuTask(() => {}) }),
            CreateSperator(),
            CreateButton({ name: "Split Editor Right", id: "split_right", icon: "./icons/menu/split_right.svg", task: this.MenuTask(() => this.editor.NewEditorWindow(Number(this.moreBtn?.dataset.id), EditorSide.Right_Editor)) }),
            CreateButton({ name: "Split Editor Down ", id: "split_down", icon: "./icons/menu/split_down.svg", disable: false, task: this.MenuTask(() => this.editor.NewEditorWindow(Number(this.moreBtn?.dataset.id), EditorSide.Bottom_Editor)) }),
            CreateSperator(),
            CreateButton({ name: "Save & Close All", id: "save_close_all", icon: "./icons/close_all.svg", shortcut: "Ctrl + Shift + Alt + F4", task: this.MenuTask(() => this.CloseAllTabs(Number(this.moreBtn?.dataset.id), true)) }),
            CreateButton({ name: "Close All", id: "close_all", icon: "./icons/close_all.svg", disable: false, task: this.MenuTask(() => this.CloseAllTabs(Number(this.moreBtn?.dataset.id), false)) }),
            CreateSperator(),
            CreateButton({ name: "Editor Settings", id: "settings", icon: "./icons/tools.svg", disable: true, shortcut: "", task: this.MenuTask(() => {})}),
        ]});

        this.menuOpen = true;
    }
    
    private async NewWindow(windowId: number, id: number, remove: boolean) {
        await this.editor.SyncChanges();
        this.editor.NewWindow(this.explorer.GetPath(this.explorer.GetRootId()), id, this.explorer.GetElement(id)?.name ?? "", this.explorer.GetPath(id));

        if (remove) this.CloseTab(windowId, id);
    }

    public async OpenTab(windowId: number, fileId: number): Promise<void> {
        if (!this.IsOpen(windowId, fileId)) {
            this.openedTabs.set(windowId, [ ...(this.openedTabs.get(windowId) ?? []), fileId ]);
        }

        this.selectedFile.set(windowId, fileId);
        this.RenderTabs(windowId);
    }

    public async MoveTab(windowId: number, originalWindow: number, fileId: number, side: "right" | "left" | null, afterFile: number | null) {
        const list = this.openedTabs.get(windowId) ?? [];
        this.openedTabs.set(windowId, list);

        const fileIndex = afterFile === null ? -1 : list.findIndex(id => id === afterFile);
        const targetIndex = fileIndex === 0 && side === "left" ? 0 : fileIndex + (side === "right" ? 1 : -1);

        if (originalWindow !== windowId) {
            if (list.includes(fileId)) return;

            const originalList = this.openedTabs.get(originalWindow) ?? [];
            this.openedTabs.set(originalWindow, originalList);

            const originalIndex = originalList.indexOf(fileId);
            if (originalIndex === -1) return;

            const nextFile = originalList.filter(id => id !== fileId)[0] ?? null;
            
            if (this.selectedFile.get(originalWindow) === fileId) {
                const fileName = this.explorer.GetElement(fileId)?.name ?? "";
                const newEx = GetExtension(fileName);
                
                this.selectedFile.set(windowId, fileId);

                await this.editor.SwitchContext(windowId, fileId, newEx, this.dom.GetFileIcon(fileName), fileName);
                await this.editor.SwitchWindow(windowId);
            }

            if (nextFile) {
                const fileName = this.explorer.GetElement(nextFile)?.name ?? "";
                const nextEx = GetExtension(fileName);
                await this.editor.SwitchContext(originalWindow, nextFile, nextEx, this.dom.GetFileIcon(fileName), fileName);
            }

            this.selectedFile.set(originalWindow, nextFile);
            originalList.splice(originalIndex, 1);
            list.splice(Math.max(0, targetIndex), 0, fileId);
    
            this.RenderTabs(windowId);
            this.RenderTabs(originalWindow);

            this.explorer.UnSelectAll();
            this.explorer.SelectElement(fileId);
            
            if (originalList.length === 0) this.editor.ResetEditor(originalWindow);
            return;
        }

        const currentIndex = list.indexOf(fileId);
        if (currentIndex === -1 || fileIndex === -1) return;

        list.splice(currentIndex, 1);

        const newIndex = list.indexOf(afterFile!);
        list.splice(side === "left" ? newIndex : newIndex + 1, 0, fileId);
        this.RenderTabs(windowId);
    }

    public async CloseTab(windowId: number, fileId: number, removeContext = true) {
        const list = this.openedTabs.get(windowId) ?? [];
        const index = list.indexOf(fileId);

        if (index === -1) return;
        if (this.selectedFile.get(windowId) === fileId) {
            const nextFile = list[index + 1];
            const previousFile = list[index - 1];
            const newSelected = nextFile ?? previousFile;

            if (newSelected !== undefined) { this.selectedFile.set(windowId, newSelected); }
        }

        list.splice(index, 1);
        this.RenderTabs(windowId);
        this.explorer.UnSelectElement(fileId);

        if (removeContext) {
            try {
                await this.editor.RemoveContext(windowId, fileId);
            } catch (error) {
                this.NotificationService.NewNotification({
                    title: `Failed to close tab: ${fileId}.`,
                    kind: "Error",
                    message: `Unable to remove the context from the docuement. Reason: ${error}.`,
                    ignore: true,
                    time: new Date(),
                    options: [{
                        text: "Try again",
                        task: () => this.CloseTab(windowId, fileId, removeContext),
                    }],
                });
        
                return;
            }
        }

        if (list.length === 0) {
            if (windowType === "Editor") {
                await getCurrentWindow().destroy();

                return;
            }
    
            if (this.editor.windows.size > 1) {
                const previousId = this.GetPreviousWindow(windowId);

                this.tabWindows.delete(windowId);
                await this.editor.RemoveEditorWindow(windowId);

                if (previousId) await this.editor.SwitchWindow(previousId);
            } else {
                this.fileManager.SetDisplayedPath(undefined);
                this.editor.ResetEditor(windowId);
                this.editor.NewRender(windowId);

                this.selectedFile.set(windowId, null);
                return;
            }
        }

        const newSelected = this.selectedFile.get(windowId);
        if (!newSelected) return;

        const fileName = this.explorer.GetElement(newSelected)?.name ?? "";
        const extension = GetExtension(fileName);

        this.fileManager.SetDisplayedPath(fileName);
        await this.editor.SwitchContext(windowId, newSelected, extension, this.dom.GetFileIcon(fileName), fileName);
        this.explorer.SetOpenedFile(newSelected);
    }

    public async CloseAllTabs(windowId: number, autoSave: boolean, defaultScreen: boolean = true) {
        const list = this.openedTabs.get(windowId) ?? [];

        if (autoSave) {
            for (const id of [...list]) { await this.fileManager.SaveFile(this.onWindow, id, false, false); }
        }

        for (const id of [...list]) { 
            if (this.editor.IsSaved(id) === true) { this.CloseTab(windowId, id); continue};

            await this.ProviderService.ShowSaving(
                () => { this.SaveChange(id); },
                () => { this.DiscardChange(id); }
            );
        }

        if (defaultScreen) this.editor.ResetEditor(windowId);
        this.RenderTabs(this.editor.GetOpenWindowId());
    }

    public RenderTabs(windowId: number) {
        const tabWindow = this.tabWindows.get(windowId);
        if (!tabWindow) return;

        const tab = tabWindow.tab;
        
        const paths: Set<string> = new Set();
        const names: Set<string> = new Set();
        const unsaved: Set<number> = new Set();
        const entries: TabInfo[] = [];
        
        for (const fileId of this.GetOpenFileIds(windowId)) {
            const element = this.explorer.GetElement(fileId);
            if (!element) { return; }

            const path = paths.has(element.path ?? "");
            const name = names.has(element.name);

            if (path && name) { continue; }

            entries.push({ name: element.name, path: element.path, id: fileId });
            paths.add(element.path ?? this.explorer.GetPath(fileId));
            names.add(element.name);

            if (!this.editor.IsSaved(fileId)) unsaved.add(fileId);
        }

        this.dom.RenderTabs(windowId, tab, entries, this.saveElements, unsaved, this.selectedFile.get(windowId) ?? 0, (element: HTMLElement) => { this.selectedTab.set(windowId, element); });
    }

    public IsSelected(windowId: number, fileId: number): boolean { return this.selectedFile.get(windowId) === fileId; }
    public IsOpen(windowId: number, fileId: number): boolean { return (this.openedTabs.get(windowId) ?? []).includes(fileId); }
    public GetOpenFileIds(windowId: number): number[] { return this.openedTabs.get(windowId) ?? []; }
    public GetSelectedFile(windowId: number): number | null { return this.selectedFile.get(windowId) ?? null; }
    public GetWindowsByContext(contextId: number, startingId: number | null = null) {
        const windows: number[] = [];

        if (startingId !== null) { windows.push(startingId); }

        for (const [windowId, file] of this.selectedFile) {
            if (file === contextId) { windows.push(windowId); }
        }

        return [...new Set(windows)];
    }

    public GetPreviousWindow(windowId: number) {
        for (const id of this.tabWindows.keys()) {
            if (id > windowId ) continue;

            return id;
        }
    }

    public ResetTab() {
        this.selectedFile.clear();
        this.openedTabs.clear();
        this.RenderTabs(this.editor.GetOpenWindowId());
    }
}