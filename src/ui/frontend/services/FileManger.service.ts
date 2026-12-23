import { ExplorerModel, GetParts, GetExtension } from "../module/Explorer.module";
import { ExplorerSave, FileStorage } from "../storage/models/core/core";
import { BackendAPI, Package, RustFileEntry } from "./Backend.service";
import { RecycleService } from "./Recycle.service";
import { RenderService } from "./Render.service";
import { GetName } from "../module/Explorer.module";
import { MoveElements } from "../module/Explorer.module";
import { ActionType } from "../storage/models/core/core";
import { DomService } from "./Dom.service";
import { EditorModel } from "../module/Editor.module";
import { NotificationService } from "./Notification.service";
import { TabModel } from "../module/Tab.module";
import { path } from "@tauri-apps/api";
import { getCurrentWindow } from "@tauri-apps/api/window";

export class FileManager {
    private tab!: TabModel;
    private api: BackendAPI;
    private save: ExplorerSave;
    private storage: FileStorage;
    private explorer: ExplorerModel;
    private editor: EditorModel;
    private RecycleService: RecycleService;
    private RenderService: RenderService;
    private NotificationService: NotificationService;
    private DomService: DomService;
    public clipBoard: Clipboard;
    private fileController: AbortController | null = null;
    private displyedPath: HTMLElement | null;

    constructor(explorer: ExplorerModel, editor: EditorModel, storage: FileStorage, save: ExplorerSave, recycle: RecycleService, dom: DomService, render: RenderService, notification: NotificationService) {
        this.save = save;
        this.storage = storage;
        this.explorer = explorer;
        this.editor = editor;
        this.RecycleService = recycle;
        this.RenderService = render;
        this.DomService = dom;
        this.NotificationService = notification;

        this.api = new BackendAPI();
        this.clipBoard = new Clipboard(this.storage, this.explorer, this.RecycleService, notification);
        this.displyedPath = document.getElementById("file-path");
    }

    public SetTab(tab: TabModel) {
        this.tab = tab;
    }

    public async QueueScan(path: string, parentId: number, is_open = true): Promise<void> {
        const dir = this.explorer.GetElement(parentId);

        if (!dir || dir.kind !== "Directory") return;

        if (dir.loaded) {
            this.storage.open_directory(parentId);
            this.storage.set_modified(parentId, true);

            this.RenderService.explorer.SetModifiedParent(parentId);
            this.RecycleService.SetOrderModified(parentId, true);
            await this.RenderService.explorer.HandleScroll(true);

            return;
        }

        await this.ScanDirectory(path, parentId, is_open);
    }

    private async ScanDirectory(path: string, parentId: number, is_open: boolean): Promise<void> {
        try {
            const entries = await this.api.OpenDirectory(path, null);
            if (!entries || entries.length === 0) return;

            await this.ManageElements(parentId, entries, is_open);
            this.RecycleService.SetOrderModified(parentId, true);

            await this.RenderService.explorer.HandleScroll(true);
        } catch (error) {
            this.NotificationService.NewNotification({
                title: `Failed to open folder: '${this.explorer.GetElement(parentId)?.name}.`,
                kind: "Error",
                message: `Failed to open folder. Reason: ${error}.`,
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try again",
                    task: () => this.ScanDirectory(path, parentId, is_open),
                }],
            });

        }
    }

    private async ManageElements(parentId: number, entries: RustFileEntry[], is_open: boolean): Promise<void> {
        const parent = this.explorer.GetElement(parentId);
        const ids = await this.api.directory.NewFilesId(parentId, null, entries.map(entry => entry.name), entries.length, getCurrentWindow().label);
        let i = 0;

        if (!parent || parent.kind !== "Directory") return;

        for (const entry of entries) {
            const kind = entry.kind === "File" ? 0 : entry.kind === "Directory" ? 1 : 2;

            this.storage.add_element(entry.name, kind, parentId, ids[i]);
            i++;
        }

        this.storage.set_loaded(parentId, true);
        this.storage.set_modified(parentId, true);
        this.storage.sort_directory(parentId);
        this.RenderService.explorer.SetModifiedParent(parentId);
    
        if (is_open) { this.storage.open_directory(parentId); }
    }

    public async CreateFolder(parentId: number, name: string, create: boolean = true, render: boolean = true, customId: number | null = null): Promise<number> {
        const parent = this.explorer.GetElement(parentId);

        if (!parent || parent.kind !== "Directory") {
            this.NotificationService.NewNotification({
                title: `Failed to create folder: '${name}.`,
                kind: "Error",
                message: `Failed to create folder. Reason: Parent not found or parent is not a directory.`,
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try again",
                    task: () => this.CreateFolder(parentId, name, create, render),
                }],
            });

            return -1;
        }

        if (create) {
            try {
                await this.api.CreateFolder(this.explorer.GetPath(parentId), name);
            } catch (reason) {
                this.NotificationService.NewNotification({
                    title: `Failed to create folder: '${name}'.`,
                    kind: "Error",
                    message: `Failed to create folder. Reason: ${reason}.`,
                    ignore: true,
                    time: new Date(),
                    options: [{
                        text: "Try again",
                        task: () => this.CreateFolder(parentId, name, create, render),
                    }],
                });

                return -1;
            }
        }

        const id = this.storage.add_element(name, 1, parentId, customId ?? await this.api.directory.NewFileId(parentId, null, name, getCurrentWindow().label));
        if (!render) return id;

        this.storage.set_loaded(parentId, true);
        this.storage.set_open(parentId, true);
        this.storage.set_modified(parentId, true);
        this.storage.sort_directory(parentId);

        this.RecycleService.SetOrderModified(id, false);
        this.RenderService.explorer.HandleScroll(true);

        return id;
    }

    public async CreateFile(parentId: number, name: string, create: boolean = true, render: boolean = true, customPath: string | null = null, customId: number | null = null): Promise<number> {
        const parent = this.explorer.GetElement(parentId);

        if (!parent || parent.kind !== "Directory") {
            this.NotificationService.NewNotification({
                title: `Failed to create file: '${name}.`,
                kind: "Error",
                message: `Failed to create file. Reason: Parent not found or parent is not a directory.`,
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try again",
                    task: () => this.CreateFile(parentId, name, create, render),
                }],
            });

            return -1;
        }

        if (create) {
            try {
                await this.api.CreateFile(this.explorer.GetPath(parentId), name);
            } catch (reason) {
                this.NotificationService.NewNotification({
                    title: `Failed to create file: '${name}'.`,
                    kind: "Error",
                    message: `Failed to create file. Reason: ${reason}.`,
                    ignore: true,
                    time: new Date(),
                    options: [{
                        text: "Try again",
                        task: () => this.CreateFile(parentId, name, create, render),
                    }],
                });

                return -1;
            }
        }

        const id = this.storage.add_element(name, 0, parentId, customId ?? await this.api.directory.NewFileId(parentId, null, name, getCurrentWindow().label));

        if (customPath !== null) { this.explorer.SetCustomPath(id, customPath); }
        if (!render) return id;

        this.storage.set_loaded(parentId, true);
        this.storage.set_open(parentId, true);
        this.storage.set_modified(parentId, true);

        this.RecycleService.SetOrderModified(id, false);
        this.RenderService.explorer.HandleScroll(true);
    
        return id;
    }

    public async RenameElement(id: number, newName: string, rename = true): Promise<void> {
        const entry = this.explorer.GetElement(id);

        if (!entry || entry.parent === null) return;

        newName = newName.trim();

        if (!newName || newName === entry.name) return;
        if (rename) { await this.api.RenameElement(this.explorer.GetPath(id), newName); }

        const dom = this.RecycleService.GetDOM(id);

        if (!dom) {
            this.NotificationService.NewNotification({
                title: "Unable to Rename element",
                kind: "Error",
                message: `Unable to rename. Reason: Ui element is not found.`,
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try Again",
                    task: () => { this.RenameElement(id, newName, rename); }
                }]
            });

            return;
        };

        dom.name.textContent = newName;
        dom.icon.src = entry.kind === "Directory" ? this.DomService.GetFolderIcon(newName) : this.DomService.GetFileIcon(newName);
        dom.element.dataset.name = newName;
        dom.icon.onerror = () => {
            dom.icon.onerror = null;
            dom.icon.src = entry.kind === "Directory" ? this.DomService.GetFolderIcon("default") : this.DomService.GetFileIcon("default");
        };

        this.storage.set_name(id, newName);
    }

    public async CloseFolder(id: number) {
        const dom = this.RecycleService.GetDOM(id);

        if (dom?.toggle) { dom.toggle.src = "/icons/closed_folder.svg"; }

        this.storage.close_directory(id);
        this.storage.set_open(id, false);
        this.storage.set_modified(id, true);
        this.RenderService.explorer.SetModifiedParent(id);

        this.RenderService.explorer.RemoveRenderedDescendants(id);
        this.RecycleService.SetOrderModified(id, true);
        this.RenderService.explorer.HandleScroll(true);
    }

    public async OpenFolder(id: number, is_open = true): Promise<void> {
        const entry = this.explorer.GetElement(id);

        if (this.storage.get_open(id) === true) return;
        if (!entry || entry.kind !== "Directory") return;

        const dom = this.RecycleService.GetDOM(id);

        if (dom?.toggle) { dom.toggle.src = "/icons/down.svg"; }
        if (dom?.children) { dom.children.style.display = "block"; }

        this.storage.set_open(id, is_open);

        await this.QueueScan(this.explorer.GetPath(id), id, is_open);
    }

    public async OpenFile(windowId: number, id: number, path = ""): Promise<void> {
        const file = this.explorer.GetElement(id);
        if (!file || this.storage.get_open(id)) return;

        const ElementPath = path === "" ? this.explorer.GetPath(id) : path;
        const extension = GetExtension(file.name);

        this.SetDisplayedPath(file.name);
        await this.LoadEditorFile(windowId, ElementPath, id, extension);

        this.explorer.SetOpenedFile(id);
    }
    
    public SetDisplayedPath(content: string | undefined) {
        if (!this.displyedPath) return;
        this.displyedPath.textContent = content ?? "No File";
    }

    public async OpenFileByPath(windowId: number, path: string, contextId: number): Promise<void> {
        const extension = GetExtension(path);

        await this.LoadEditorFile(windowId, path, contextId, extension);
    }

    public async SaveFile(windowId: number, id: number | null, asExt = false, closeTab = true) {
        await this.editor.SyncChanges();

        if (id === null) {
            this.api.SaveFile(this.explorer.GetPath(this.explorer.GetOpenedFile()), await this.editor.GetSaved(windowId, this.explorer.GetOpenedFile()), asExt);
            this.editor.RemoveContext(windowId, this.explorer.GetOpenedFile());
            return;
        }

        try {
            await this.api.SaveFile(this.explorer.GetPath(id), await this.editor.GetSavedForContext(windowId, id), asExt);
        } catch (error) {
            this.NotificationService.NewNotification({
                title: `Unable to save the file: ${this.explorer.GetElement(id)?.name}.`,
                kind: "Error",
                message: `Unable to save the file to the disk. Reason ${error}.`,
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try Again",
                    task: () => { this.SaveFile(windowId, id, asExt); }
                }]
            });
            return;
        }

        this.editor.SetSaved(id);
 
        if (closeTab) {
            await this.editor.RemoveContext(windowId, id);
            this.explorer.UnSelectElement(id);
            this.tab.CloseTab(this.editor.GetOpenWindowId(), id, false);
        }
    }

    private async LoadEditorFile(windowId: number, path: string, contextId: number, extension: string): Promise<void> {
        this.fileController?.abort();
        this.fileController = new AbortController();

        const signal = this.fileController.signal;
        const file = this.explorer.GetElement(contextId);

        if (!file) return;
        if (await this.editor.HasContext(windowId, contextId)) {
            await this.editor.SwitchContext(windowId, contextId, extension, this.DomService.GetFileIcon(file.name), file.name);
            this.editor.SetLineCount(windowId, contextId);
            return;
        }

        if (await this.api.docuement.HasOpened(contextId)) {
            this.editor.SetFileInfo(windowId, contextId, this.DomService.GetFileIcon(file.name), file.name);

            await this.editor.CreateContext(windowId, contextId, extension);
            this.editor.SetLineCount(windowId, contextId);
            this.editor.NewRender(windowId);
            
            return;
        }

        this.editor.SetFileInfo(windowId, contextId, this.DomService.GetFileIcon(file.name), file.name);
        await this.editor.CreateContext(windowId, contextId, extension);
        const pendingChunks: Package[] = [];

        let lastPosition = 0;
        let lastIndex = 0;
        let processing = false;
        let rendered = false;
        let firstLoad = true;

        const getInitialChunkSize = (): number => {
            const charWidth = 7.697265625;
            const lineHeight = 21;

            const columns = Math.floor(screen.width / charWidth);
            const rows = Math.floor(screen.height / lineHeight);

            return columns * rows;
        };

        const processQueue = async (): Promise<void> => {
            if (processing || signal.aborted) return;

            processing = true;

            try {
                while (lastIndex < pendingChunks.length && !signal.aborted) {
                    const pack = pendingChunks[lastIndex++];
                    await this.editor.Insert(windowId, pack.text);

                    if (signal.aborted) return;

                    if (!rendered) {
                        await this.editor.NewRender(windowId);
                        rendered = true;
                    }
                }
            } finally {
                processing = false;

                if (lastIndex < pendingChunks.length && !signal.aborted) {
                    void processQueue();
                }
            }
        };

        while (!signal.aborted) {
            const value = firstLoad ? getInitialChunkSize() : 0;
            const pack = await this.api.ReadFile(path, lastPosition, firstLoad ? value : 256 * 1024);

            if (signal.aborted) return;
            if (firstLoad) { await this.api.docuement.SetEncoding(contextId, pack.encoding); }
            if (firstLoad && pack.text.length === 0 && pack.end) { await this.editor.NewRender(windowId); return; }
            if (pack.text.length > 0) { pendingChunks.push(pack); void processQueue(); }

            lastPosition += pack.endPosition;
            firstLoad = false;

            if (pack.end) break;
        }

        if (signal.aborted) return;
        await processQueue();
        if (signal.aborted) return;

        this.storage.set_content(contextId, await this.editor.GetSaved(windowId, contextId));
        this.editor.SetLineCount(windowId, contextId);
    }


    public async DeleteElementByPath(path: string, deletes: boolean = true): Promise<void> {
        if (deletes) {
            try { await this.api.DeleteElement(path); } catch (error) { console.error("Deletion failed:", path, error); return; }
        }

        const parentId = await this.explorer.GetParentID(path);
        if (parentId === undefined) { console.error("Could not resolve parent:", path); return; }

        const element = this.explorer.GetElementByName(GetName(path), parentId);

        if (!element) { console.error("Element not found in storage:", path); return; }

        this.storage.remove_element(element.id ?? 0);
        this.RenderService.explorer.HandleScroll(true);
    }

    public async DeleteElement(): Promise<void> {
        for (const id of this.storage.get_selected_elements()) {
            const parent = this.explorer.GetElement(id); if (!parent) { return; }
            const path = this.explorer.GetPath(id);
            const elements: number[] = [id];
            let index = 0;

            while (index < elements.length) {
                const currentId = elements[index++];
                const child = this.explorer.GetElement(currentId);

                if (!child) continue;
                if (child.children) { elements.push(...child.children); }
            }

            this.save.insert_modified(path, ActionType.deleted(parent.kind === "Directory" ? 1 : 2));

            await this.api.DeleteElement(path).catch((error) => {
                this.NotificationService.NewNotification({
                    title: `Unable to delete: ${parent.name}.`,
                    kind: "Error",
                    message: `${error}.`,
                    ignore: true,
                    time: new Date(),
                    options: [{
                        text: "Try Again",
                        task: () => { this.DeleteElementByPath(path); }
                    }]
                });
                return;
            });

            for (const id of elements) {
                const element = this.explorer.GetElement(id);

                element?.element?.remove();
                this.storage.remove_element(id);

                await new Promise<void>(resolve => {
                    requestAnimationFrame(() => resolve());
                });
            }
            
            parent.element?.remove();
            this.storage.remove_element(id);
        }

        this.RenderService.explorer.HandleScroll(true);
    }

    public async CopyElementsByPath(paths: string[], to: number): Promise<void> {
        this.storage.clear_copied_elements();

        const target = this.explorer.GetElement(to);
        if (!target || target.kind !== "Directory") return;

        const targetPath = this.explorer.GetPath(to);

        for (const path of paths) {
            try {
                await this.api.CopyElements([path], targetPath);
            } catch (error) {
                this.NotificationService.NewNotification({
                    title: `Unable to copy the element: ${GetName(path)}.`,
                    kind: "Error",
                    message: `Unable to copy. Reason :${error}.`,
                    ignore: true,
                    time: new Date(),
                    options: [{
                        text: "Try Again",
                        task: () => { this.CopyElementsByPath([path], to); }
                    }]
                });
                continue;
            }

            const name = GetName(path);
            const kind = await this.api.GetType([path]);

            switch (kind[0]) {
                case "Directory": await this.CreateFolder(to, name, false); break;
                case "File": await this.CreateFile(to, name, false); break;
            }
        }

        this.storage.sort_directory(to);
        this.RenderService.explorer.HandleScroll(true);
    }
    
    public async MovedElementsByPath(paths: string[], to: number): Promise<void> {
        this.storage.clear_copied_elements();

        const target_path = this.explorer.GetPath(to);
        const target_element = this.explorer.GetElement(to);

        let affectedParents: number[] = [];

        for (const path of paths) {
            const main = this.explorer.GetElement(1);

            if (!main) continue;
            if (path.includes(main.name)) {
                const element = this.explorer.GetElementByName(GetName(path), await this.explorer.GetParentID(path));

                if (!element) { console.log("element is undefined"); continue; }
                if (!target_element) { console.log("target_element is undefined"); continue; }
                if (!element.element) { console.log("element.element is undefined"); continue; }

                const oldParentId = element.parent;
                if (oldParentId == null) continue;

                const id = element.id!;
                try {
                    await this.api.MoveElements([path], target_path);
                } catch (error) {
                    this.NotificationService.NewNotification({
                        title: `Unable to move the element: ${GetName(path)}.`,
                        kind: "Error",
                        message: `Unable to move. Reason :${error}.`,
                        ignore: true,
                        time: new Date(),
                        options: [{
                            text: "Try Again",
                            task: () => { this.MovedElementsByPath([path], to); }
                        }]
                    });
                    continue;
                }

                this.storage.remove_child(oldParentId, id);
                this.storage.set_parent(to, id);
                this.storage.add_child(to, id);

                element.parent = to;
                element.element.style.opacity = "1";

                affectedParents.push(oldParentId);
                affectedParents.push(to);
                
                continue;
            }

            const types = await this.api.GetType([path]);
            const type = types[0];

            switch (type) {
                case "Directory": await this.api.CreateFolder(target_path, GetName(path)); break;
                case "File": await this.api.CreateFile(target_path, GetName(path)); break;
            }

            affectedParents.push(to);
            await this.api.MoveElements([path], target_path);
        }

        for (const parentId of affectedParents) {
            this.storage.sort_directory(parentId);
        }

        this.RenderService.explorer.HandleScroll(true);
    }

    public async GetDeleted(path: string) {
        await this.api.RestoreElement(path).catch((reason) => {
            this.NotificationService.NewNotification({
                title: `Unable to recycle the element: ${GetName(path)}.`,
                kind: "Error",
                message: `Unable to recycle. Reason: ${reason}.`,
                ignore: true,
                time: new Date(),
                options: [],
            });
            return;
        });

        const parent = await this.explorer.GetParentID(path);
        const kind = await this.api.GetType([path]);
        
        if (!parent) return;

        switch (kind[0]) {
            case "Directory": await this.CreateFolder(parent, GetName(path), false); break;
            case "File": await this.CreateFile(parent, GetName(path), false); break;
        }
    }

    public async HasElements(id: number): Promise<boolean> {
        const children_count = this.storage.get_children_count(id);
        if (children_count === 0) return false;

        const elements: number[] = [];

        for (const cutted of this.storage.get_cutted_elements()) {
            const element = this.explorer.GetElement(cutted);

            if (!element || element.parent !== id) continue;

            elements.push(cutted);
        }

        for (let child = 0; child < children_count; child++) {
            const child_id = this.storage.get_child(id, child);
            if (child_id === undefined) continue;

            const childName = this.explorer.GetElement(child_id)?.name;
            if (!childName) continue;

            const hasSameName = elements.some(elementId => this.explorer.GetElement(elementId)?.name === childName);
            if (hasSameName) return true;
        }

        const paths = await this.clipBoard.getMoved();
        if (!paths?.paths) { return false; }

        for (const path of paths.paths) {
            const childName = GetName(path);
            const parentId = await this.explorer.GetParentID(path);            
            if (!parentId) { continue; }

            const childrenCount = this.storage.get_children_count(parentId);

            for (let i = 0; i < childrenCount; i++) {
                const childId = this.storage.get_child(parentId, i);
                if (childId === undefined) continue;

                const existingName = this.explorer.GetElement(childId)?.name;
                if (existingName === childName) { return true; }
            }
        }

        return false;
    }

    public async HandlePaste(to: number) {
        const moved = await this.clipBoard.getMoved();
        
        if (!moved) return;

        switch (moved.action) {
            case "cut": this.MovedElementsByPath(moved.paths, to); break;
            case "copy": this.CopyElementsByPath(moved.paths, to); break;
        }
    }
}

export class Clipboard {
    private storage: FileStorage;
    private explorer: ExplorerModel;
    private RecycleService: RecycleService;
    private NotificationService: NotificationService;
    private api: BackendAPI;
    private paste = false;

    constructor(storage: FileStorage, explorer: ExplorerModel, recycle: RecycleService, notification: NotificationService) {
        this.storage = storage;
        this.explorer = explorer;
        this.RecycleService = recycle;
        this.NotificationService = notification;
        this.api = new BackendAPI();
    }

    public async CutElements(): Promise<void> {
        const previousCutIds = this.storage.get_cutted_elements();

        for (const id of previousCutIds) {
            const row = this.RecycleService.GetDOM(id)?.row ?? null;  
            if (!row) continue;

            row.style.opacity = "1";
        }

        this.storage.clear_cutted_elements();

        const elements = this.storage.get_selected_elements();
        const data: MoveElements = {
            type: "nerounIDE-file",
            action: "cut",
            paths: Array.from(elements, id => this.explorer.GetPath(id as number))
        };

        try {
            await navigator.clipboard.writeText(JSON.stringify(data));
        } catch (error) {
            this.NotificationService.NewNotification({
                title: "Unable to write to the clipboard.",
                kind: "Error",
                message: `Unable to write to the clipboard. Reason: ${error}.`,
                ignore: true,
                time: new Date(),
                options: [],
            });
            return;
        }

        for (const id of elements) {            
            const row = this.RecycleService.GetDOM(id)?.row ?? null;
            this.storage.add_cutted_element(id);

            if (!row) continue;
            if (id === this.explorer.GetOpenedFile()) continue;

            row.style.opacity = "0.6";
        }
    }

    public async CopyElementsByPath(paths: string[]) {
        const data: MoveElements = {
            type: "nerounIDE-file",
            action: "copy",
            paths: paths,
        }; 

        try {
            await navigator.clipboard.writeText(JSON.stringify(data));
        } catch (error) {
            this.NotificationService.NewNotification({
                title: "Unable to copy element.",
                kind: "Error",
                message: `Unable to write to the clipboard. Reason: ${error}.`,
                ignore: true,
                time: new Date(),
                options: [],
            });
            return;
        }
    }

    public async CopyElements(): Promise<void> {
        this.storage.clear_copied_elements();

        const elements = this.storage.get_selected_elements();

        const data: MoveElements = {
            type: "nerounIDE-file",
            action: "copy",
            paths: Array.from(elements, id => this.explorer.GetPath(id as number))
        };

        try {
            await navigator.clipboard.writeText(JSON.stringify(data));
        } catch (error) {
            this.NotificationService.NewNotification({
                title: "Unable to copy elements.",
                kind: "Error",
                message: `Unable to write to the clipboard. Reason: ${error}.`,
                ignore: true,
                time: new Date(),
                options: [],
            });
            return;
        }

        for (const id of elements) {
            this.storage.add_copied_element(id);
        }
    }

    
    public async InSubFolder(id: number): Promise<boolean> {
        if (this.storage.is_cutted(id)) {
            return true;
        }

        const elements = await this.getMoved();
        const path = this.explorer.GetPath(id);
        
        if (!elements) return false;

        return elements.paths.includes(path);
    }
    

    public async ReadClipboard(): Promise<MoveElements | undefined> {
        try {
            const clipboard = await this.api.ReadFileClipboard();
            if (!clipboard) { return; }

            return JSON.parse(clipboard) as MoveElements;
        } catch (error) {
            this.NotificationService.NewNotification({
                title: "Unable to read to the clipboard.",
                kind: "Error",
                message: `Unable to read the clipbored. Reason: ${error}.`,
                ignore: true,
                time: new Date(),
                options: [],
            });
            return undefined;
        }
    }

    public async getMoved(): Promise<MoveElements | undefined> {
        const elements = await this.ReadClipboard();

        if (!elements) return undefined;
        if (elements.type !== "nerounIDE-file") return undefined;
        if (!["cut", "copy"].includes(elements.action)) return undefined;
        if (!Array.isArray(elements.paths)) return undefined;
        if (!elements.paths.every(path => typeof path === "string")) return undefined;

        return elements;
    }

    public pasteAvaiable(set_value: boolean | undefined = undefined) {
        if (!set_value) { return this.paste; }

        this.paste = set_value;
    }

    public async SetText(text: string): Promise<void> {
        await navigator.clipboard.writeText(text);
    }
}