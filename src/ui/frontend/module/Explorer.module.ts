import { invoke } from "@tauri-apps/api/core";
import { BackendAPI, Package, RustFileEntry } from "../services/Backend.service";
import { EditorModel } from "./Editor.module";
import { RecycleService } from "../services/Recycle.service";
import { DomService } from "../services/Dom.service";
import { TabModel } from "./Tab.module";
import { MenuModel } from "./Menu.module";
import { ActionType, ExplorerSave } from "../storage/models/core/core.js";
import init, { FileStorage } from "../storage/models/core/core.js";

import { getCurrentWindow } from "@tauri-apps/api/window";
import { SetPath, GetPath } from "../services/Window.service";
import { app, event } from "@tauri-apps/api";
import { ProviderService, MenuButton, MenuClickType, MenuTriggerType, MenuOptions } from "../services/Provider.service";
import { RenderService } from "../services/Render.service";
import { FileManager } from "../services/FileManger.service";
import { NotificationService } from "../services/Notification.service";
import { Menu } from "@tauri-apps/api/menu";

export function CreateButton(button: Partial<MenuButton> & Pick<MenuButton, "name">): MenuButton {
    return {
        clickType: MenuClickType.Left_Click,
        triggerType: MenuTriggerType.Click,
        disable: false,
        ...button
    };
}

export function CreateSperator(): MenuButton {
    return {
        separator: true,
        disable: false,
        clickType: MenuClickType.Left_Click,
        triggerType: MenuTriggerType.Click,
    }
}

export const Path = "C:\\Users\\Client\\Desktop\\Projects\\BatataIDE";
export interface WorkOperation {
    path: string;
    limit: number;
    parentId: number;
}

export interface FileStats {
    totalPackages: number;
    totalLines: number;
    totalBytes: number;
    loadedPackages: number;
    loadedLines: number;
}

export type FileType = "Unknown" | "File" | "Directory";

export interface ExplorerOperation {
    path: string;
    action_type: {
        action: number;
        kind: number;
        old?: string;
        new?: string;
    };
}

export interface EventOptions {
    onConfirm: (name: string) => Promise<void>;
    onCancel: () => void;

    onInput?: (name: string) => void;
    onClose?: () => void;
}

export interface FileEntryDOM {
    id: number;
    parent: number | null;
    element: HTMLElement;
    row: HTMLElement;
    name: HTMLSpanElement;
    icon: HTMLImageElement;
    input?: HTMLInputElement;
    actions?: HTMLElement;
    children?: HTMLElement;
    toggle?: HTMLImageElement;
    modified: boolean;

    OnRemove?: boolean;
}

export interface FileEntry {
    id?: number,
    index?: number;
    name: string;
    kind: FileType;
    parent: number | null;
    path?: string,
    parent_path?: string,
    children?: Set<number>;
    loaded?: boolean;
    is_open: boolean;
    is_saved?: boolean;
    on_hover?: boolean;
    content?: string;
    rendered?: boolean;

    dom?: FileEntryDOM; // DOM elements
    element?: HTMLElement;
    toggleElement?: HTMLImageElement;
}

export type MoveElements = {
    type: string;
    action: "cut" | "copy";
    paths: string[];
};

// This will be temperally. Plugin support will change this to something smarter.
const languageNames: Record<string, string> = {
    ts: "TypeScript",
    tsx: "TypeScript React",
    js: "JavaScript",
    jsx: "JavaScript React",
    rs: "Rust",
    py: "Python",
    html: "HTML",
    css: "CSS",
    json: "JSON",
    md: "Markdown",
    txt: "Text",
    cpp: "C++",
    cs: "C#",
    java: "Java",
    go: "Go",
    php: "PHP",
    sql: "SQL"
};

export function GetName(path: string): string { return path.split(/[\\/]/).filter(Boolean).pop() ?? ""; }
export function GetParts(path: string): string[] { return path.split(/[\\/]/).filter(Boolean); }
export function GetParent(path: string): string { return path.split(/[\\/]/).filter(Boolean).slice(-2, -1)[0] ?? ""; }
export function GetParentPath(path: string): string { return path.replace(/[\\/]+$/, "").replace(/[\\/][^\\/]+$/, ""); }
export function GetExtension(name: string, check = false): string {
    const extension = name.match(/\.([^.]+)$/)?.[1]?.toLowerCase() ?? "";

    if (!check) return extension;
    return languageNames[extension] ?? "Text";
}
export class ExplorerModel {
    protected workers: WorkOperation[] = [];
    protected isManaging = false;

    protected nextId = 1;

    protected api: BackendAPI;
    protected dom!: DomService;

    protected recycle!: RecycleService;
    protected editor!: EditorModel;
    protected tab!: TabModel;
    
    protected openedFile: number;

    protected inMenu = -1;
    protected inCreate = false;

    protected paste = false;
    protected save: ExplorerSave;
    protected storage: FileStorage;

    protected hoveredElement = 0;
    protected provider: ProviderService;
    protected renderService!: RenderService;
    private NotificationService: NotificationService;
    private FileManager!: FileManager;

    private tree: HTMLElement;
    private ScrollFrame: HTMLElement;
    private path: string;

    private onCreate = false;
    private onMove = false;
    private onRename = "";
    private rootId = 0;

    private customPaths: Map<number, string> = new Map(); // This is only for editor window to maintain the true path of each added file.
    private popup: HTMLElement | null;

    constructor(tree: HTMLElement, ScrollFrame: HTMLElement, path: string, storage: FileStorage, provider: ProviderService, render: RenderService, save: ExplorerSave, notification: NotificationService) {
        this.renderService = render;
        this.save = save;
        this.api = new BackendAPI();
        this.openedFile = 0;
        this.storage = storage;
        this.provider = provider;

        this.tree = tree;
        this.ScrollFrame = ScrollFrame;
        this.path = path;
        this.NotificationService = notification;
        this.popup = null;
    }


    public SetManager(fileManager: FileManager) { this.FileManager = fileManager; }        
    public SetView(view: DomService): void { this.dom = view; }
    public SetTab(tab: TabModel): void { this.tab = tab; }
    public SetEditor(editor: EditorModel): void { this.editor = editor; }
    public SetRecycle(recycle: RecycleService) { this.recycle = recycle; }
    public SetRender() { this.renderService.InitializeExplorer(this, this.storage, this.recycle, this.ScrollFrame, this.tree); }
    public async InitializeEvents(): Promise<void> { this.EventInput(); this.ExplorerInput(); }

    public SetCustomPath(id: number, path: string) {
        this.customPaths.set(id, path);
    }

    private async HandleCreate(from_path: string, new_path: string, parentId: number) {
        const type = await this.api.GetType([from_path]);

        if (parentId === null) {
            this.NotificationService.NewNotification({
                title: `Unable to create the ${type ?? "element"}`,
                kind: "Error",
                message: `Parent is not found. Path: ${from_path}.`,
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try Again",
                    task: () => { this.HandleCreate(from_path, new_path, parentId); }
                }]
            });
            return;
        };

        switch (type[0]) {
            case "Directory": await this.FileManager.CreateFolder(parentId, GetName(new_path), false, true); break;
            case "File": await this.FileManager.CreateFile(parentId, GetName(new_path), false, true); break;
        }
    }


    public async HandleCreateFolder(parentId: number): Promise<void> {
        await this.FileManager.OpenFolder(parentId);
        const folder = this.dom.MakeFolder(parentId);
        if (!folder?.input) {
            this.NotificationService.NewNotification({
                title: `Unable to Create Folder`,
                kind: "Error",
                message: `Unable to open ui for open folder. Reason: element.input is not found.`,
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try Again",
                    task: () => { this.HandleCreateFolder(parentId); }
                }]
            });

            return;
        };

        const register = (): void => {
            const name = folder.input!.value.trim();
            if (!name) return;

            this.save.insert_modified(this.GetPath(parentId) + "\\" + name, ActionType.created(1));
            this.FileManager.CreateFolder(parentId, name);
        };

        const compare = (): boolean => {
            const name = folder.input?.value.trim() ?? "";

            return Boolean(this.GetElementByName(name, parentId));
        };

        this.dom.CreateEntry(folder, "Directory", false, register, compare, () => { this.inCreate = false; });
        this.inCreate = true;
    }

    public async HandleCreateFile(parentId: number): Promise<void> {
        await this.FileManager.OpenFolder(parentId);

        const file = this.dom.MakeFile(parentId);

        if (!file?.input) {
            this.NotificationService.NewNotification({
                title: `Unable to Create File`,
                kind: "Error",
                message: `Unable to open ui for open File. Reason: input element is not found.`,
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try Again",
                    task: () => { this.HandleCreateFile(parentId); }
                }]
            });
            return;
        };

        const register = (): void => {
            const name = file.input!.value.trim();
            if (!name) return;

            this.save.insert_modified(this.GetPath(parentId) + "\\" + name, ActionType.created(2));
            this.FileManager.CreateFile(parentId, name);
        };

        const compare = (): boolean => {
            const name = file.input?.value.trim() ?? "";

            return Boolean(this.GetElementByName(name, parentId));
        };

        this.dom.CreateEntry(file, "File", false, register, compare, () => { this.inCreate = false; });
        this.inCreate = true;
    }

    public HandleRename(id: number): void {
        const input = this.dom.MakeRename(id);
        const element = this.GetElement_(id);

        if (!input || !element) {
            this.NotificationService.NewNotification({
                title: "Unable to Rename element",
                kind: "Error",
                message: `Unable to rename. Reason: ${!input ? "Input element is not found." : "Target element is not found."}`,
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try Again",
                    task: () => { this.HandleRename(id); }
                }]
            });

            return;
        }

        const register = async (): Promise<void> => {
            const newName = input.input?.value.trim();
            if (!newName) return;
            
            this.save.insert_modified(this.GetPath(element.parent ?? -1) + "/" + newName, ActionType.renamed(element.kind === "Directory" ? 1 : 2, element.name, newName));
            this.FileManager.RenameElement(id, newName);
        };

        const compare = (): boolean => {
            const name = input.input?.value.trim() ?? "";

            return Boolean(this.GetElementByName(name, element.parent));
        };

        this.dom.CreateEntry(input, element.kind, true, register, compare, () => {});
    }

    private async ExplorerInput() {
        await this.api.StartWatcher(this.path, async (event) => {
            for (const path of event.paths) {
                if (event.kind === "deleted") { this.FileManager.DeleteElementByPath(event.paths[0], false); this.onMove = true; continue; }
                if (event.kind === "rename_from") { if (this.onCreate) { continue; } this.onRename = event.paths[0]; }
                if (event.kind === "rename_to") {
                    if (!this.onCreate && this.onRename) {
                        const element = this.GetElementByName(GetName(this.onRename));
                        if (element) { this.FileManager.RenameElement(element.id ?? 0, GetName(event.paths[0]), false); }

                        continue;
                    }

                    const id = await this.GetParentID(path ?? "");

                    if (!id) { return; }
                    if (this.storage.get_open(id) === false) { return; }
                    
                    this.onCreate = false;
                    await this.HandleCreate(path, event.paths[0], id);
                }
    
                if (event.kind === "created") {
                    if (this.onMove) { 
                        const id = await this.GetParentID(path ?? "");

                        if (!id) { return; }
                        if (this.storage.get_open(id) === false) { return; }

                        this.HandleCreate(path, event.paths[0], id); this.renderService.explorer.HandleScroll(true); return; 
                    }

                    this.onCreate = true; 
                    continue; 
                }

                const element = this.GetElementByName(GetName(path));

                if (!element) { continue; }
                if (!this.storage.get_open(element.parent ?? 0)) { continue; }

                this.renderService.explorer.HandleScroll(true);
            }
        });
    }

    private lastMouseX = 0;
    private lastMouseY = 0;

    private EventInput(): void {
        this.ScrollFrame.addEventListener("scroll", () => {
            const target = document.elementFromPoint(this.lastMouseX, this.lastMouseY);

            if (target instanceof HTMLElement) {
                target.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, cancelable: true, clientX: this.lastMouseX, clientY: this.lastMouseY }));
            }

            this.renderService.explorer.HandleScroll();
        });

        this.tree.addEventListener("mousemove", (event: MouseEvent) => {
            this.lastMouseX = event.clientX;
            this.lastMouseY = event.clientY;
        });

        this.tree.addEventListener("mousedown", async (event: MouseEvent) => {
            if (event.button !== 0) return;

            const target = event.target;
            if (!(target instanceof HTMLElement)) return;

            const action = target.closest<HTMLElement>(".tree-actions [data-action]");

            if (action) {
                event.stopPropagation();

                const parentId = Number(action.dataset.parentId);
                if (!Number.isFinite(parentId)) return;

                this.dom.CloseCreateUI();
                this.inCreate = false;

                switch (action.dataset.action) {
                    case "new-folder": this.HandleCreateFolder(parentId); break;
                    case "new-file": this.HandleCreateFile(parentId); break;
                }

                return;
            }

            if (this.inCreate) { event.stopPropagation(); return; }

            const entry = target.closest<HTMLElement>(".folder, .file"); if (!entry) return;
            const id = Number(entry.dataset.id);

            if (entry.classList.contains("folder")) {
                if (event.ctrlKey) { this.SelectElement(id); return; }
                if (this.CheckSelect(id)) { this.UnSelectAll(); }
                if (this.storage.get_open(id) === true) { await this.FileManager.CloseFolder(id); return; }
                
                this.SelectElement(id);
                await this.FileManager.OpenFolder(id);
                return;
            }

            if (entry.classList.contains("file")) {
                if (event.ctrlKey) { this.SelectElement(id); return; }
                if (this.CheckSelect(id)) {
                    this.UnSelectAll();
                }
            
                if (this.storage.get_open(id) === true) { return; }

                this.tab.OpenTab(this.editor.GetOpenWindowId(), id);
                this.SelectElement(id);

                await this.FileManager.OpenFile(this.editor.GetOpenWindowId(), id);

                return;
            }
        });

        this.ScrollFrame.addEventListener("contextmenu", (event: MouseEvent) => {        
            event.preventDefault();

            this.OnExitElementHover(this.inMenu, true);
            this.inMenu = 1;

            void this.OpenMenu(1, event.clientX, event.clientY, () => {
                this.inMenu = -1;
                this.OnExitElementHover(1);
            });

            return;
        });

        this.tree.addEventListener("contextmenu", (event: MouseEvent) => {
            event.preventDefault();

            const target = event.target;
            if (!(target instanceof Element)) { return };

            const entry = target.closest<HTMLElement>(".folder, .file");
            const id = entry ? Number(entry.dataset.id) : 0;


            if (!Number.isFinite(id) || id <= 0 || !this.storage.contains(id)) return;

            this.inMenu = id;
            this.SelectElement(id);

            void this.OpenMenu(id, event.clientX, event.clientY, () => {
                this.inMenu = -1;
                this.OnExitElementHover(id);
            });
        });

        this.tree.addEventListener("mouseover", (event: MouseEvent) => {
            const target = event.target;
            if (!(target instanceof HTMLElement)) return;

            const item = target.closest<HTMLElement>(".file, .folder");
            if (!item) return;
            if (!item.dataset.id) { return; }            
            if (this.hoveredElement) { this.OnExitElementHover(this.hoveredElement); }

            this.hoveredElement = Number(item.dataset.id);
            this.OnElementHover(Number(item.dataset.id));
        });

        this.tree.addEventListener("mouseout", (event: MouseEvent) => {
            const target = event.target;
            if (!(target instanceof HTMLElement)) return;

            const item = target.closest<HTMLElement>(".file, .folder");
            if (!item) return;

            const id = Number(item.dataset.id);

            if (!Number.isFinite(id) || id <= 0) return;
            if (this.storage.is_selected(id)) return;

            this.OnExitElementHover(id);
        });

        document.addEventListener("keydown", async (event: KeyboardEvent) => {
            if (event.ctrlKey && event.key.toLowerCase() === "z") { event.preventDefault(); this.HandleUndo(); return; }
            if (event.ctrlKey && event.key.toLowerCase() === "y") { event.preventDefault(); this.HandleRedo(); return; }
            if (event.key === "Delete") { event.preventDefault(); await this.FileManager.DeleteElement(); }
        });

        document.addEventListener("mousedown", (event: MouseEvent) => {
            if (this.popup === null) return;

            const target = event.target as HTMLElement;
            if (target.closest(".file, .folder, .popup")) return;
            
            this.UnSelectAll();
            this.popup.remove();
            this.popup = null;
        });
    }

    private CheckSelect(id: number): boolean {
        const selected = this.storage.get_selected_elements();

        if (selected.length > 1) return true;
        if (selected.length === 1 && selected[0] !== id) return true;

        return false;
    }

    private MenuTask(task: () => void): () => void {
        return () => {
            this.popup?.remove();
            this.popup = null;
            task();
        };
    }

    private async OpenMenu(id: number, x: number, y: number, task: () => void) {
        if (this.popup !== null) {
            this.popup.style.top = `${y}px`;
            this.popup.style.left = `${x}px`;
            return;
        }

        this.popup = await this.provider.CreateMenu({ y: y, x: x, buttons: [
            CreateButton({ name: "Cut", icon: "./icons/cut.svg", shortcut: "Ctrl + X", id: "cut", task: this.MenuTask(() => this.FileManager.clipBoard.CutElements()) }),
            CreateButton({ name: "Copy", icon: "./icons/copy.svg", shortcut: "Ctrl + C", id: "copy", task: this.MenuTask(() => this.FileManager.clipBoard.CopyElements()) }),
            CreateButton({ name: "Paste", icon: "./icons/paste.svg", shortcut: "Ctrl + V", id: "paste", task: this.MenuTask(() => this.FileManager.HandlePaste(id)) }),
            CreateSperator(),
            CreateButton({ name: "New File", icon: "./icons/menu/new_file.svg", id: "new_file", task: this.MenuTask(() => this.HandleCreateFile(id)) }),
            CreateButton({ name: "New Folder", icon: "./icons/menu/add_folder.svg", id: "new_folder", task: this.MenuTask(() => this.HandleCreateFolder(id)) }),
            CreateSperator(),
            CreateButton({ name: "Open in Explorer", icon: "./icons/menu/explorer.svg", id: "open_explorer", task: this.MenuTask(() => this.OpenExplorer(id)) }),
            CreateButton({ name: "Open in Terminal", icon: "./icons/terminal.svg", id: "open_terminal", shortcut: "Ctrl + E", disable: true, task: this.MenuTask(() => {}) }),
            CreateButton({ name: "Open in Explorer", icon: "./icons/menu/new_window.svg", id: "open_window", task: this.MenuTask(() => this.NewWindow(id)) }),
            CreateSperator(),
            CreateButton({ name: "Search Directory", icon: "./icons/top_search.svg", id: "search_directory", disable: true, shortcut: "Ctrl + F", task: this.MenuTask(() => {}) }),
            CreateSperator(),
            CreateButton({ name: "Open Git History", icon: "./icons/git_history.svg", id: "git_history", disable: true, task: this.MenuTask(() => {}) }),
            CreateButton({ name: "Git Ignore", icon: "./icons/git_ignore.svg", id: "git_ignore", disable: true, task: this.MenuTask(() => {}) }),
            CreateButton({ name: "Git Commit", icon: "./icons/commit.svg", id: "git_commit", disable: true, task: this.MenuTask(() => {}) }),
            CreateSperator(),
            CreateButton({ name: "Rename", icon: "./icons/settings/pen.svg", id: "rename", task: this.MenuTask(() => this.HandleRename(id)) }),
            CreateButton({ name: "Delete", icon: "./icons/delete.svg", id: "delete", task: this.MenuTask(() => this.HandleDeleteElement()) }),
            CreateSperator(),
            CreateButton({ name: "Settings", icon: "./icons/tools.svg", id: "settings", task: this.MenuTask(() => {}) }),
        ]});
    }

    private async HandleRedo(): Promise<void> {
        const redo: ExplorerOperation | undefined = this.save.get_redo();
        if (!redo) return;

        const parent = await this.GetParentID(redo?.path);

        switch (redo.action_type.action) {
            case 0: { 
                switch (redo.action_type.kind) {
                    case 1: this.FileManager.CreateFolder(parent ?? -1, GetName(redo.path), true); break;
                    case 2: this.FileManager.CreateFile(parent ?? -1, GetName(redo.path), true); break;
                }
            } break;

            case 1: {
                const oldName = redo.action_type.old;
                const newName = redo.action_type.new;

                if (!oldName || !newName) return;

                this.FileManager.RenameElement(this.GetElementByName(GetName(redo.path), parent)?.id ?? -1, newName, true);
            } break;

            case 2: this.FileManager.DeleteElementByPath(redo.path, true); break;
        }
    }

    private async HandleUndo(): Promise<void> {
        const undo: ExplorerOperation | undefined = this.save.get_undo();
        if (!undo) return;

        switch (undo.action_type.action) {
            case 0: { this.FileManager.DeleteElementByPath(undo.path, true); break; }
            case 1: {
                const oldName = undo.action_type.old;
                if (!oldName) return;

                this.FileManager.RenameElement(this.GetElementByName(GetName(undo.path), await this.GetParentID(undo.path))?.id ?? -1, oldName, true);
                break;
            }

            case 2: {
                if (!this.FileManager.GetDeleted(undo.path)) return;
                this.renderService.explorer.HandleScroll(true);

                break;
            }
        }
    }

    public GetElementByName(name: string | undefined, parentId: number | null = null): FileEntry | undefined {
        if (!name) return;
        if (parentId !== null) {
            const children = this.storage.get_children_count(parentId);

            for (let child = 0; child < children; child++) {
                const id = this.storage.get_child(parentId, child);
                const element = this.GetElement_(id ?? 0);

                if (!element) continue;
                if (element.name === name) { return element; }
            }

            return;
        }

        const children = this.storage.get_all_ids();

        for (const id of children) {
            if (id === undefined) continue;

            const element = this.GetElement(id);

            if (!element) continue;
            if (element.name === name) return element;
        }

        return;
    }
    
    public setPath(path: string) {
        SetPath(path);
        this.path = path;
    }

    public async addProject(path: string, info: FileEntry): Promise<number> {
        const kind = info.kind === "File" ? 0 : info.kind === "Directory" ? 1 : 2;
        const id = this.storage.add_element(info.name, kind, undefined, await this.api.directory.NewFileId(null, null, GetName(path), getCurrentWindow().label), path);
        this.rootId = id;
        return id;
    }

    public NewWindow(id: number) { this.api.NewWindow(this.GetPath(id)); }
    public OpenExplorer(id: number) { this.api.OpenExplorer(this.GetPath(id)); }    
    public HandleDeleteElement() { this.provider.ShowWarning(() => { return; }, () => { this.FileManager.DeleteElement(); }); }

    public GetOpenedFile() { return this.openedFile; }
    public SetOpenedFile(id: number) { return this.openedFile = id; }

    public SelectElement(id: number): void {
        const row = this.recycle.GetDOM(id)?.element;
        if (!row) {
            this.NotificationService.NewNotification({
                title: "Unable to select Element",
                kind: "Error",
                message: "Unable to find the element UI. Reason: The requested row element was not found.",
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try Again",
                    task: () => { this.SelectElement(id); }
                }]
            });

            return;
        }

        row.style.backgroundColor = "rgba(27, 76, 145, 0.15)";
        this.storage.add_selected_element(id);
    }

    public UnSelectElement(id: number) {
        this.storage.remove_selected_element(id);

        const row = this.recycle.GetDOM(id)?.element;
        if (!row) {
            this.NotificationService.NewNotification({
                title: "Unable to unselect Element",
                kind: "Error",
                message: "Unable to find the element UI. Reason: The requested row element was not found.",
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try Again",
                    task: () => { this.UnSelectElement(id); }
                }]
            });
            return;
        };

        if (this.storage.get_open(id) && this.storage.get_kind(id) === 0) {
            row.style.backgroundColor = "rgba(75, 85, 99, 0.15)"
            return;
        }

        row.style.backgroundColor = "";
    }

    public OnExitElementHover(id: number, overwrite = false): void {
        const row = this.recycle.GetDOM(id)?.element;

        if (this.storage.is_selected(id)) { return};
        if (this.storage.is_cutted(id)) return;
        if (!row) return;
        if (this.inMenu === id && overwrite === false) return;

        const isOpen = this.storage.get_open(id);
        this.storage.set_hover(id, false);
        row.style.backgroundColor = this.storage.get_kind(id) === 0 && isOpen ? "rgba(75, 85, 99, 0.15)" : "";
    }

    public OnElementHover(id: number): void {        
        const row = this.recycle.GetDOM(id)?.element;

        if (this.storage.is_selected(id)) return;
        if (!row) return;

        this.storage.set_hover(id, true);
        row.style.backgroundColor = "rgba(59, 130, 246, 0.12)";
    }

    public UnSelectAll(): void {
        const selectedIds = this.storage.get_selected_elements();

        for (const id of selectedIds) {
            const row = this.recycle.GetDOM(id) ?? null;

            if (this.storage.get_open(id) === true && this.storage.get_kind(id) === 0) continue;
            if (!row) continue;

            row.element.style.backgroundColor = "";
        }

        this.storage.clear_selected_elements();
    }


    public GetHoveredElement() { return this.hoveredElement; }
    public OnHover(id: number) {
        return this.storage.is_hovered(id);
    }

    public async RegisterFile(name: string, path: string) {
        const id = await this.GetParentID(path, true);

        return this.storage.add_element(name, 0, undefined, await this.api.directory.NewFileId(id ?? null, null, GetName(path), getCurrentWindow().label), path);
    }

    public UpdateExplorer(): void {
        const tree = document.getElementById("tree");

        if (!tree) {
            this.NotificationService.NewNotification({
                title: "Failed to load",
                kind: "Error",
                message: "Failed to load the explorer. Reason: 'Tree' ID is not found in the html elements.",
                ignore: false,
                time: new Date(),
                options: [{
                    text: "Refresh Window",
                    task: () => window.location.reload(),
                }],
            });
            return;
        }

        tree.replaceChildren();

        for (const id of this.storage.get_all_ids()) {
            const entry = this.GetElement(id);

            if (!entry || entry.kind !== "Directory") continue;
            this.dom.Render(entry, tree);
        }
    }

    public GetElement_(id: number, is_project = false): FileEntry | undefined {
        return this.GetElement(id, is_project);
    }

    public GetElement(id: number, is_project = false): FileEntry | undefined {
        if (!this.storage.contains(id)) return undefined;

        const name = this.storage.get_name(id) ?? "";
        const kind = this.storage.get_kind(id);
        const parent = this.storage.get_parent(id);
        const index = parent != null ? this.storage.get_child_index(parent, id) : 0;

        return {
            id,
            index,
            name,
            kind: kind === 0 ? "File" : kind === 1 ? "Directory" : "Unknown",
            parent: parent ?? null,
            path: this.storage.get_path(id) ?? undefined,
            parent_path: GetParent(this.path),
            is_open: this.storage.get_open(id),
            loaded: this.storage.get_loaded(id),
            element: this.recycle.GetDOM(id)?.element,
        };
    }
    
    public GetPath(id: number): string {
        const customPath = this.customPaths.get(id)
        if (customPath) { return customPath; }

        const entry = this.GetElement(id);

        if (entry?.path) { return entry.path }
        if (!entry) {
            this.NotificationService.NewNotification({
                title: "Element not found",
                kind: "Error",
                message: `Element with ID '${id}' was not found.`,
                ignore: true,
                time: new Date(),
                options: [],
            });

            return "";
        }

        if (entry.parent === null) {
            return this.path;
        }

        return `${this.GetPath(entry.parent)}\\${entry.name}`;
    }

    
    public async GetParentID(from: string, autoLoad: boolean = false): Promise<number | undefined> {
        const normalize = (path: string): string => path.replace(/\\/g, "/").replace(/\/+$/, "");
        const rootPath = normalize(this.path);
        const parentPath = normalize(GetParentPath(from));

        if (!parentPath.startsWith(rootPath + "/") && parentPath !== rootPath) {
            return undefined;
        }

        const relativePath = parentPath === rootPath ? "" : parentPath.slice(rootPath.length + 1);
        const parts = relativePath.split("/").filter(Boolean);

        let current: number | null = this.rootId;

        for (const name of parts) {
            if (autoLoad && !this.storage.get_loaded(current ?? -1)) {
                await this.FileManager.OpenFolder(current ?? -1, false);
            }

            const element = this.GetElementByName(name, current);
            if (!element || element.kind !== "Directory") return undefined;

            current = element.id ?? null;
        }

        return current ?? undefined;
    }

    public GetParentCount(id: number): number {
        let parent = this.GetElement_(id)?.parent ?? null;
        let count = 0;

        while (parent !== null && parent !== 0) {
            count++;

            parent = this.GetElement_(parent)?.parent ?? null;
        }

        return count;
    }

    public HasElementByPath(path: string) {
        for (const id of this.storage.get_all_ids()) {
            const elementPath = this.GetPath(id);

            if (path === elementPath) { return true; }
        } 

        return false;
    }

    public GetRootId() {
        return this.rootId;
    }

    public ResetExplorer(): void {
        this.storage.clear();
        this.editor.ResetEditor(this.editor.GetOpenWindowId());
        this.renderService.explorer.ClearRendered();

        this.ScrollFrame.scrollTop = 0;
    }
}