import { FileEntry, FileType, ExplorerModel, FileEntryDOM } from "../module/Explorer.module";
import { MenuModel, RecentElement } from "../module/Menu.module";
import { TabInfo } from "../module/Tab.module";
import { RecycleService } from "./Recycle.service";
import { ListenToOptions } from "../packages/Options.component";
import { ListenToMenu } from "../packages/Menu.component";

import { FetchAsset } from "../../assets";
import { ProviderService } from "./Provider.service";
import { Notification } from "./Notification.service";
import { EditorSide } from "../module/Editor.module";

export class DomService {
    private model!: ExplorerModel;
    private domElements = new Map<number, FileEntryDOM>();
    private recycle!: RecycleService;
    private provider: ProviderService;

    constructor(provider: ProviderService) {
        this.provider = provider;
    }

    public SetModel(model: ExplorerModel) {
        this.model = model;
    }

    public SetRecycle(recycle: RecycleService) {
        this.recycle = recycle;
    }

    public GetFileIcon(fileName: string): string {
        const dotIndex = fileName.lastIndexOf(".");
        const extension = fileName.slice(dotIndex + 1).toLowerCase();

        if (dotIndex === -1 || dotIndex === fileName.length - 1) {
            return "/icons/languages/default.svg";
        }

        return `/icons/languages/${extension}.svg`;
    }

    public GetFolderIcon(folderName: string): string {
        return `/icons/folders/open/${folderName.toLowerCase()}.svg`;
    }

    public AddFolder(entry: FileEntry): FileEntryDOM {
        const folder = document.createElement("div");
        const row = document.createElement("div");
        const icon = document.createElement("img");
        const stateIcon = document.createElement("img");
        const name = document.createElement("span");
        const children = document.createElement("div");

        const actions = document.createElement("div");        
        const AddFileIcon = document.createElement("img");
        const AddfolderIcon = document.createElement("img");
        const SearchIcon = document.createElement("img");
        const CloseIcon = document.createElement("img");
        
        const id = entry.id ?? 0;
    
        name.className = "tree-entry-name";

        folder.className = "folder file no_drag allow_click_only";
        folder.dataset.name = entry.name;
        folder.dataset.id = id.toString();
        folder.dataset.index = String(entry.index ?? 0);

        stateIcon.className = "folder-toggle-icon";
        stateIcon.dataset.id = id.toString();
        stateIcon.dataset.action = "toggle-folder";
        stateIcon.src = "/icons/closed_folder.svg";
        stateIcon.alt = "";
        
        icon.src = entry.parent === null ? "./icons/menu/project_folder.svg" : this.GetFolderIcon(entry.name);
        icon.alt = "";

        row.className = "tree-folder-row";

        icon.onerror = () => {
            icon.onerror = null;
            icon.src = this.GetFolderIcon("default");
        };

        if (entry.parent === null) {
            const title = document.createElement("span");
            const dot = document.createElement("span");

            dot.textContent = "•";

            name.textContent = entry.name + " ";
            title.textContent = `~/${entry.parent_path ?? ""}`;
            title.className = "purple_btn";

            name.appendChild(dot);
            name.appendChild(document.createTextNode(" "));
            name.appendChild(title);
        } else {
            name.textContent = entry.name;
        }

        actions.className = "tree-actions";

        AddFileIcon.src = "/icons/menu/new_file.svg";
        AddfolderIcon.src = "/icons/menu/add_folder.svg";
        SearchIcon.src = "/icons/top_search.svg";
        CloseIcon.src = "/icons/close.svg";

        AddFileIcon.dataset.action = "new-file";
        AddfolderIcon.dataset.action = "new-folder";
        SearchIcon.dataset.action = "search";
        CloseIcon.dataset.action = "close";

        AddFileIcon.dataset.parentId = String(entry.id);
        AddfolderIcon.dataset.parentId = String(entry.id);
        SearchIcon.dataset.parentId = String(entry.id);
        CloseIcon.dataset.parentId = String(entry.id);
        actions.append(AddfolderIcon, AddFileIcon, SearchIcon, CloseIcon);

        const content = document.createElement("div");
        content.className = "tree-folder-content";

        content.append(icon, name);

        row.appendChild(stateIcon);
        row.appendChild(content);
        row.appendChild(actions);

        children.className = "folder-children";

        folder.appendChild(row);
        folder.appendChild(children);

        entry.toggleElement = stateIcon;
        entry.element = folder;
        const result: FileEntryDOM = {
            id: entry.id ?? 0,
            parent: entry.parent ?? null,
            element: folder,
            row,
            name,
            icon,
            actions,
            children,
            toggle: stateIcon,
            modified: true,
        };

        return result;
    }

    public AddFile(entry: FileEntry): FileEntryDOM {
        const file = document.createElement("div");
        const id = entry.id ?? 0;

        file.className = "tree-file file no_drag allow_click_only";
        file.dataset.id = id.toString();
        file.dataset.index = String(entry.index ?? 0);

        const icon = document.createElement("img");
        icon.src = this.GetFileIcon(entry.name);
        icon.alt = "";

        icon.onerror = () => {
            icon.onerror = null;
            icon.src = this.GetFileIcon("default");
        };
        
        const name = document.createElement("span");
        name.textContent = entry.name;

        const content = document.createElement("div");
        content.className = "tree-file-content";

        content.append(icon, name);
        file.appendChild(content);

        entry.element = file;
        entry.element.style.backgroundColor = this.model.GetOpenedFile() === entry.id ? "rgba(75, 85, 99, 0.15)" : "";

        const result: FileEntryDOM = {
            id: entry.id ?? 0,
            parent: entry.parent ?? null,
            element: file,
            row: file,
            name,
            icon,
            modified: true,
        };

        return result;
    }


    private closeCreateUI: (() => void) | null = null;
    public CloseCreateUI(): void {
        this.closeCreateUI?.();
        this.closeCreateUI = null;
    }

    public CreateEntry(dom: FileEntryDOM, kind: FileType, isRename: boolean, register: () => void, compare: () => boolean, exit: () => void): void {
        this.CloseCreateUI();

        const input = dom.input;
        const icon = dom.icon;
        const row = dom.row;

        let errorElement: HTMLElement | null = null;

        const controller = new AbortController();
        const { signal } = controller;

        let closed = false

        if (!input) return;
                        
        const success = async (): Promise<void> => {
            if (closed) return;

            closed = true;
            controller.abort();

            if (this.closeCreateUI === close) {
                this.closeCreateUI = null;
            }

            errorElement?.remove();

            if (isRename) {
                await register();
                dom.name.textContent = dom.input?.value.trim() ?? "";
                dom.input?.replaceWith(dom.name);
            } else {
                dom.row.remove();
                await register();
            }

            exit(); 
        };

        const close = (): void => {
            if (closed) return;

            closed = true;
            controller.abort();

            if (this.closeCreateUI === close) {
                this.closeCreateUI = null;
            }

            if (isRename) {
                dom.input?.replaceWith(dom.name);
            } else {
                dom.row.remove();
            }

            errorElement?.remove();
            exit();
        };

        this.closeCreateUI = close;
        document.addEventListener("keydown", (event: KeyboardEvent) => {
            if (event.key === "Enter") { event.preventDefault(); success(); return; }
            if (event.key === "Escape") { event.preventDefault(); close(); return; }
        }, { signal });

        input.addEventListener("input", () => {
            icon.src = kind === "Directory" ? this.GetFolderIcon(input.value.trim()) : this.GetFileIcon(input.value.trim());
            icon.onerror = () => {
                icon.onerror = null;
                icon.src = kind === "Directory" ? this.GetFolderIcon("default") : this.GetFileIcon("default");
            };

            if (compare()) {
                input.style.borderColor = "red";

                const rect = row.getBoundingClientRect();

                errorElement?.remove();
                void this.provider.ShowError(rect.right + 10, rect.top).then(element => {
                    if (!element) { return; }

                    errorElement = element; 
                });
                return;
            }

            input.style.borderColor = "#007fd4";

            errorElement?.remove();
            errorElement = null;

            input.style.borderColor = "#007fd4";
        }, { signal });

        document.addEventListener("pointerdown", (event: PointerEvent) => {
            if (!(event.target instanceof Node)) return;

            if (row.contains(event.target)) return;
            if (errorElement?.contains(event.target)) return;

            close();
        }, { signal, capture: true });

        setTimeout(() => {
            if (!closed) {
                document.addEventListener("mousedown", (event) => {
                    if (event.target instanceof Node && !row.contains(event.target)) { exit(); }
                }, { signal });
            }
        }, 0);

        input.focus();
    }

    public MakeFolder(folderId: number): FileEntryDOM | null {
        const children = this.recycle.GetChildren(folderId);
        if (!children) return null;

        children.style.display = "block";

        const row = document.createElement("div");
        const toggle = document.createElement("img");
        const icon = document.createElement("img");
        const input = document.createElement("input");
        const name = document.createElement("span");

        row.className = "new-folder-row";

        toggle.className = "folder-toggle-icon";
        toggle.src = "/icons/closed_folder.svg";
        toggle.alt = "Toggle folder";

        icon.src = "/icons/folders/open/default.svg";
        icon.alt = "New folder";

        input.className = "new-folder-input";
        input.placeholder = "Folder name";
        input.type = "text";

        name.className = "tree-entry-name";

        row.append(toggle, icon, input);
        children.prepend(row);

        input.focus();

        return { id: 0, parent: folderId, element: row, row, name, icon, input, toggle, modified: true };
    }

    public MakeFile(folderId: number): FileEntryDOM | null {
        const children = this.recycle.GetChildren(folderId);
        if (!children) return null;

        children.style.display = "block";

        const row = document.createElement("div");
        const icon = document.createElement("img");
        const input = document.createElement("input");
        const name = document.createElement("span");

        row.className = "new-file-row";

        icon.src = "/icons/languages/default.svg";
        icon.alt = "New file";

        input.className = "new-file-input";
        input.placeholder = "File name";
        input.type = "text";

        name.className = "tree-entry-name";

        row.append(icon, input);
        children.prepend(row);

        input.focus();

        return { id: 0, parent: folderId, element: row, row, name, icon, input, modified: true };
    }

    public MakeRename(id: number): FileEntryDOM | null {
        const entry = this.model.GetElement(id);
        const dom = this.recycle.GetDOM(id);

        if (!entry || !dom) return null;
        if (entry.parent === null) return null;
        if (!dom.name.isConnected) return null;

        const input = document.createElement("input");

        input.type = "text";
        input.className = "rename-input";
        input.value = entry.name;

        dom.name.replaceWith(input);

        input.focus();
        input.select();

        return { ...dom, input };
    }

    public Render(entry: FileEntry, tree: HTMLElement): void {
        const id = entry.id;
    
        if (id === undefined || this.domElements.has(id)) return;
        if (entry.kind !== "Directory") return;

        const folder = this.AddFolder(entry);
        this.recycle.RenderedDOM.push(folder);

        if (entry.parent === null) {
            tree.appendChild(folder.element);
            return;
        }

        const parentDOM = this.domElements.get(entry.parent);

        if (parentDOM?.children) {
            parentDOM.children.appendChild(folder.element);
        }
    }

    public UnrenderChildren(parentId: number): void {
        const children = this.recycle.GetChildren(parentId);

        if (!children) return;

        children.style.display = "none";
    }


    public RenderTabs(windowId: number, filesExplorer: HTMLElement, entries: TabInfo[], saveElements: Map<number, HTMLElement>, unsaved: Set<number>, selected: number, onSelected: (element: HTMLElement) => void) {
        filesExplorer.replaceChildren();
        let tabs: HTMLElement[] = [];

        for (const entry of entries) {
            const tab = document.createElement("div");
            const icon = document.createElement("img");
            const name = document.createElement("span");

            tab.className = "explorer_file no_drag";
            tab.id = "explorer-file";
            tab.dataset.id = entry.id.toString();
            tab.dataset.windowId = String(windowId);

            icon.src = this.GetFileIcon(entry.name);
            icon.alt = "";

            name.textContent = entry.name;

            let indicator: HTMLElement;

            if (unsaved.has(entry.id)) {
                const dot = document.createElement("div");
                dot.className = "unsaved-indicator";
                dot.dataset.id = String(entry.id);
                indicator = dot;
            } else {
                const close = document.createElement("img");
                close.src = "/icons/close_file.svg";
                close.className = "exit";
                close.alt = "";
                close.dataset.action = "close-tab";
                close.dataset.id = String(entry.id);
                indicator = close;
            }

            tab.append(icon, name, indicator);

            if (selected === entry.id) {
                tab.classList.add("selected_file");
                onSelected(tab);
            }

            tabs.push(tab);
            saveElements.set(entry.id, indicator);
            filesExplorer.appendChild(tab);
        }

        return tabs;
    }
    
    public ShowNotification(notification: Notification, container: HTMLElement, id: number, removeNotification: (id: number) => void, appened = true) {
        const message = document.createElement("div");
        const title = document.createElement("div");
        const time = document.createElement("div");
        const buttons = document.createElement("div");
        const ignore = document.createElement("div");

        const icon = document.createElement("img");
        const text = document.createElement("span");
        const titleText = document.createElement("span");
        const time_line = document.createElement("div");

        const timeFormat = notification.time.toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        });

        switch (notification.kind) {
            case "Error": icon.src = "./icons/error.svg"; break;
            case "Warning": icon.src = "./icons/warning.svg"; break;
            case "Info": icon.src = "./icons/info.svg"; break;
        }

        ignore.className = "alt";
        message.className = "message";
        time.className = "time";
        buttons.className = "buttons";
        text.className = "reason";
        title.className = "title";
        icon.className = "no_drag";
        time_line.className = "time_line";

        time_line.style.display = "none";

        ignore.textContent = "Ignore";
        time.textContent = timeFormat;
        titleText.textContent = notification.title;
        text.textContent = notification.message;

        message.dataset.id = String(id);

        if (notification.ignore) {
            ignore.addEventListener("click", () => {
                removeNotification(id);
            });

            buttons.appendChild(ignore);
        }

        for (const option of notification.options) {
            const btn = document.createElement("div");

            btn.className = "btn";
            btn.textContent = option.text;

            if (btn.className === "ignore") { removeNotification(id); }
            btn.addEventListener("click", () => {
                option.task();
            });

            buttons.prepend(btn);
        }

        title.appendChild(icon);
        title.appendChild(titleText);
        message.appendChild(text);
        message.appendChild(title);
        message.appendChild(time);
        message.appendChild(buttons);
        message.appendChild(time_line);
        
        message.classList.add("opening");

        if (appened) container.appendChild(message);

        return message;
    }

    public async Notification_Warning(x: number, y: number, popup: HTMLElement, clear: () => void) {
        const warning = document.createElement("div");
        const exit = document.createElement("img");
        const icon = document.createElement("img");
        const title = document.createElement("span");
        const buttons = document.createElement("div");
        const confirm = document.createElement("div");
        const cancle = document.createElement("div");


        warning.className = "delete_history";
        exit.className = "exit";
        icon.className = "icon";
        title.className = "title";
        buttons.className = "buttons";
        confirm.className = "btn";
        cancle.className = "alt ";

        icon.src = "./icons/delete.svg";
        exit.src = "./icons/exit.svg";
        title.textContent = "Are you sure to clear the notification history?";        
        confirm.textContent = "Confirm";
        cancle.textContent = "Cancle";

        confirm.id = "confirm";
        cancle.id = "cancle";
        exit.id = "cancle";

        const popupRect = popup.getBoundingClientRect();

        warning.style.left = `${x - popupRect.left}px`;
        warning.style.top = `${y - popupRect.top}px`;

        // "click" for a bit of delay.
        warning.addEventListener("click", (event: MouseEvent) => {
            const target = event.target as HTMLElement;

            switch (target.id) {
                case "confirm": warning.remove(); clear(); break;
                case "cancle": warning.remove(); break;
            }
        });

        buttons.appendChild(confirm);
        buttons.appendChild(cancle);

        warning.appendChild(exit);
        warning.appendChild(icon);
        warning.appendChild(title);
        warning.appendChild(buttons);
        
        popup.appendChild(warning);
        return warning;
    }

    public async Notification_DefaultScreen(text_: string, side_text_: string, iconPath: string, popup: HTMLElement, refresh: () => void) {
        const container = document.createElement("div");
        const icon = document.createElement("img");
        const text = document.createElement("span");
        const side_text = document.createElement("span");
        const btn = document.createElement("span");

        container.className = "default_screen";
        icon.className = "icon no_drag";
        text.className = "text";
        side_text.className = "side_text";
        btn.className = "btn";

        icon.src = iconPath;
        text.textContent = text_;
        side_text.textContent = side_text_;
        btn.textContent = "Refresh";

        btn.addEventListener("click", () => {
            refresh();
        });

        container.appendChild(icon);
        container.appendChild(text);
        container.appendChild(side_text);
        container.appendChild(btn);

        popup.appendChild(container);
        return container;
    }

    public SetSaved(element: HTMLElement, id: number): HTMLImageElement {
        const close = document.createElement("img");
        close.src = "/icons/close_file.svg";
        close.dataset.id = String(id);
        close.className = "exit";
        close.alt = "";
        close.dataset.action = "close-tab";

        element.className = "";
        element.replaceWith(close);

        return close;
    }

    public SetUnsaved(element: HTMLElement, id: number): HTMLDivElement {
        const unsaved = document.createElement("div");
        unsaved.className = "unsaved-indicator";
        unsaved.dataset.id = String(id);

        element.replaceWith(unsaved);
        unsaved.removeAttribute("style");

        return unsaved;
    }

    public CreateSideWindow(windowSide: HTMLElement | null, container: HTMLElement, windowId: number, side: EditorSide) {
        const window = document.createElement("div");
        const editor = document.createElement("div");
        const tab = document.createElement("div");
        const tab_scroll = document.createElement("div");
        const tab_container = document.createElement("div");
        const tab_buttons = document.createElement("div");

        const close = document.createElement("img");
        const dots = document.createElement("img");
        const compare = document.createElement("img");
        const undo = document.createElement("img");
        const redo = document.createElement("img");

        const editor_container = document.createElement("div");
        const editor_lines = document.createElement("pre");
        const editor_scroll = document.createElement("div");
        const editor_content = document.createElement("div");
        const editor_current_line = document.createElement("div");
        const editor_caret = document.createElement("div");

        const separator = document.createElement("div");
        separator.className = "separator";

        editor.className = "editor-window";

        tab.className = "files_explorer";
        tab_scroll.className = "file_scroll";
        tab_container.className = "file_pos";
        tab_buttons.className = "actions_pos";

        tab.dataset.windowId = String(windowId);
        tab_container.dataset.windowId = String(windowId);
        tab_container.dataset.id = String(windowId);

        dots.className = "no_drag allow_click";
        dots.src = "./icons/dots.svg";
        dots.id = "more_btn";
        dots.dataset.id = String(windowId);

        compare.className = "no_drag allow_click";
        compare.src = "./icons/git/compare.svg";

        undo.className = "no_drag allow_click";
        undo.src = "./icons/undo.svg";

        redo.className = "no_drag allow_click";
        redo.src = "./icons/redo.svg";

        close.className = "no_drag allow_click";
        close.src = "./icons/exit.svg";
        close.dataset.windowId = String(windowId);
        close.id = "close_btn";
    
        editor_container.className = "editor-side";
        editor_lines.className = "editor-lines";
        editor_scroll.className = "editor-scroll";
        editor_content.className = "editor-content";
        editor_current_line.className = "editor-current-line";
        editor_caret.className = "editor-caret";

        editor_lines.setAttribute("aria-hidden", "true");
        editor_current_line.setAttribute("aria-hidden", "true");
        editor_caret.setAttribute("aria-hidden", "true");

        tab_scroll.appendChild(tab_container);
        tab_buttons.append(dots, compare, undo, redo, separator, close);
        tab.append(tab_scroll, tab_buttons);

        editor_scroll.append(editor_content, editor_current_line, editor_caret);
        editor_container.append(editor_lines, editor_scroll);
        window.tabIndex = 0;
        editor.append(tab, editor_container);
        window.appendChild(editor);

        this.AddSplit(windowSide, container, window, side);

        return {
            window,
            editorScroll: editor_scroll,
            editorLines: editor_lines,
            editorCaret: editor_caret,
            editorContent: editor_content,
            editorCurrentLine: editor_current_line,
            tabScroll: tab_scroll,
            tabContainer: tab_container,
            tabButtons: tab_buttons,
            moreButton: dots,
            undoButton: undo,
            redoButton: redo,
            closeButton: close,
        };
    }

    public AddSplit(windowSide: HTMLElement | null, container: HTMLElement, window: HTMLElement, side: EditorSide) {
        if (!windowSide) { container.appendChild(window); return; }
        const split = document.createElement("div");
        const isSplit = side === EditorSide.Right_Editor || side === EditorSide.Bottom_Editor;
        const parent = windowSide.parentElement;

        if (!isSplit) return;

        switch (side) {
            case EditorSide.Right_Editor: split.className = "split-horizontal"; break;
            case EditorSide.Bottom_Editor: split.className = "split-vertical"; break;
            default: container.appendChild(window); break;
        }

        if (parent) {
            parent.replaceChild(split, windowSide);
            split.appendChild(windowSide);
            split.appendChild(window);

            return;
        }

        container.appendChild(window);
    }

    public RemoveSplit(window: HTMLElement, element: HTMLElement | null) {
        if (!element) return;

        const isSplit = element.classList.contains("split-horizontal") || element.classList.contains("split-vertical");
        if (!isSplit) { window.remove(); return; }

        const split = element;
        const grandParent = split.parentElement;

        if (grandParent) {
            const otherWindow = Array.from(split.children).find(child => child !== window);
            if (otherWindow) { grandParent.replaceChild(otherWindow, split); return; }
    
            split.remove();
            return;    
        }

        split.remove();
    }


    public ResetDom(): void {
        this.CloseCreateUI();

        document.getElementById("message-container")?.replaceChildren();
    }
}