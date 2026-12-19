import { DomService } from "./Dom.service";
import { FileEntryDOM, ExplorerModel, FileEntry } from "../module/Explorer.module";

interface Modified {
    id: number,
    skip: boolean,
}

export class RecycleService {
    private dom: DomService;
    public RenderedDOM: FileEntryDOM[] = [];
    private modifiedOrder: Modified | null = null;
    private model: ExplorerModel;

    constructor(dom: DomService, model: ExplorerModel) {
        this.dom = dom;
        this.model = model;
    }

    public ClearCache(container: HTMLElement) {
        this.RenderedDOM = [];
        this.modifiedOrder = null;

        this.RenderAllRecycled("Down", true, container);
    }

    public SetOrderModified(id: number, skip: boolean) {
        this.modifiedOrder = { id: id, skip: skip };
    }

    public GetDOM(id: number): FileEntryDOM | undefined {
        return this.RenderedDOM.find(element => element.id === id);
    }

    public GetChildren(folderId: number): HTMLElement | null {
        return this.GetDOM(folderId)?.children ?? null;
    }

    private SetEntryIcon(icon: HTMLImageElement, entry: FileEntry): void {
        const isDirectory = entry.kind === "Directory";

        const src = isDirectory ? this.dom.GetFolderIcon(entry.name) : this.dom.GetFileIcon(entry.name);
        const fallback = isDirectory ? this.dom.GetFolderIcon("default") : this.dom.GetFileIcon("default");

        if (icon.dataset.requestedIcon === src) return;

        icon.dataset.requestedIcon = src;
        icon.onerror = () => {
            icon.onerror = null;
            icon.dataset.failedIcon = src;
            icon.src = fallback;
        };

        icon.src = src;
    }

    private UpdateFolder(element: FileEntryDOM, entry: FileEntry): void {
        element.element.className = "folder file no_drag allow_click_only";

        if (!element.row || element.row === element.element) {
            element.row = document.createElement("div");
            element.row.className = "tree-folder-row no_drag allow_click_only";
            element.element.style.backgroundColor = this.model.GetHoveredElement() === entry.id ? "rgba(75, 85, 99, 0.15)" : "";

            const content = document.createElement("div");
            content.className = "tree-folder-content";

            content.append(element.icon, element.name);

            element.row.append(content);

            element.element.replaceChildren(element.row);
        } else {
            element.row.className = "tree-folder-row no_drag allow_click_only";
        }

        if (!element.children) {
            element.children = document.createElement("div");
            element.children.className = "folder-children";
            element.element.appendChild(element.children);
        }

        element.children.replaceChildren();
        element.children.style.display = "none";

        if (!element.toggle) {
            element.toggle = document.createElement("img");
            element.toggle.className = "folder-toggle-icon";
            element.toggle.src = entry.is_open ? "/icons/down.svg" : "/icons/closed_folder.svg";
            element.toggle.alt = "";
        }

        element.toggle.className = "folder-toggle-icon no_drag allow_click_only";
        element.toggle.dataset.id = String(entry.id ?? 0);
        element.toggle.dataset.action = "toggle-folder";
        element.modified = true;

        if (!element.toggle.isConnected) {
            element.row.prepend(element.toggle);
        }

        this.SetEntryIcon(element.icon, entry);
    }

    private UpdateFile(element: FileEntryDOM, entry: FileEntry): void {
        element.element.className = "tree-file file no_drag allow_click_only";

        element.children?.remove();
        element.children = undefined;

        element.toggle?.remove();
        element.toggle = undefined;

        element.icon.classList.add("no_drag", "allow_click_only");
        element.name.classList.add("no_drag", "allow_click_only");

        const content = document.createElement("div");
        content.className = "tree-file-content";

        content.append(element.icon, element.name);

        element.element.replaceChildren(content);
        element.element.style.backgroundColor = this.model.GetHoveredElement() === entry.id ? "rgba(75, 85, 99, 0.15)" : "";
        element.element.style.backgroundColor = this.model.GetOpenedFile() === entry.id ? "rgba(75, 85, 99, 0.15)" : "";

        element.row = element.element;
        element.actions = undefined;
        element.modified = true;

        this.SetEntryIcon(element.icon, entry);
    }

    private UpdateElement(element: FileEntryDOM, entry: FileEntry): void {
        const isFolder = element.element.classList.contains("folder");
        const shouldBeFolder = entry.kind === "Directory";

        if (isFolder !== shouldBeFolder) {
            element.children = undefined;
            element.toggle = undefined;
            element.actions = undefined;
        }

        if (shouldBeFolder) {
            this.UpdateFolder(element, entry);
        } else {
            this.UpdateFile(element, entry);
        }
    }

    private ResetRecycledElement(element: FileEntryDOM, entry: FileEntry): void {
        element.OnRemove = false;

        element.children?.replaceChildren();

        if (element.children) {
            element.children.style.display = "none";
        }

        element.toggle?.classList.remove("opened");
        element.toggle?.classList.add("closed");

        element.id = entry.id ?? 0;
        element.parent = entry.parent;

        element.element.dataset.id = String(entry.id ?? 0);
        element.element.dataset.index = String(entry.index ?? 0);
        element.element.dataset.name = entry.name;

        element.name.textContent = entry.name;
        element.element.style.backgroundColor = this.model.OnHover(entry.id ?? -1) ? "rgba(59, 130, 246, 0.12);" : "";

        this.UpdateElement(element, entry);

        entry.element = element.element;
        entry.toggleElement = entry.kind === "Directory" ? element.toggle : undefined;
    }

    private GetRecyclingIndex(entry: FileEntry, appened: "Up" | "Down" | null): number {
        const start = appened === "Down" ? 0 : this.RenderedDOM.length - 1;
        const step = appened === "Down" ? 1 : -1;

        for (let i = start; i >= 0 && i < this.RenderedDOM.length; i += step) {
            const item = this.RenderedDOM[i];

            if (item.id !== entry.id && item.id !== entry.parent) {
                return i;
            }
        }

        return -1;
    }

    public GetRenderedIndex(id: number): number | undefined {
        const index = this.RenderedDOM.findIndex(element => element.id === id);
        return index === -1 ? undefined : index;
    }

    public RecycledChild(entry: FileEntry, appened: "Up" | "Down" | null, amount: number, index: number): FileEntryDOM | null {
        let element: FileEntryDOM | null = null;
        let oldIndex = -1;

        if (amount < this.RenderedDOM.length) {
            oldIndex = -1;
            oldIndex = this.GetRecyclingIndex(entry, appened);

            if (oldIndex === -1) return null;
            element = this.RenderedDOM[oldIndex];

            this.ResetRecycledElement(element, entry);

            this.RenderedDOM.splice(oldIndex, 1);
            this.RenderedDOM.splice(index, 0, element);

            return element;
        }

        switch (entry.kind) {
            case "Directory": element = this.dom.AddFolder(entry); break;
            case "File": element = this.dom.AddFile(entry); break;
        }

        if (!element) return null;

        this.RenderedDOM.splice(index, 0, element);

        return element;
    }

        
    public UnrenderChild(childId: number): void {
        const index = this.RenderedDOM.findIndex(item => item.id === childId);

        if (index === -1) return;

        const entry = this.RenderedDOM[index];

        entry.element.remove();
        this.RenderedDOM.splice(index, 1);
    }

    public UnRecycleChild(entry: FileEntry, newChild: FileEntry | undefined): FileEntryDOM | null {
        const oldIndex = this.RenderedDOM.findIndex(item => item.id === entry.id);

        if (oldIndex !== -1) {
            const oldElement = this.RenderedDOM[oldIndex];

            oldElement.element.remove();
            this.RenderedDOM.splice(oldIndex, 1);
        }

        let element: FileEntryDOM | null = null;

        if (newChild) {
            switch (newChild.kind) {
                case "Directory": element = this.dom.AddFolder(newChild); break;
                case "File": element = this.dom.AddFile(newChild); break;
                default: return null;
            }
        }

        if (!element) return null;

        this.RenderedDOM.push(element);
        return element;
    }

    public ModifyElement(entry: FileEntry): void {
        const element = this.GetDOM(entry.id ?? -1);
        if (!element) return;

        switch (entry.kind) {
            case "File": this.UpdateFile(element, entry); break;
            case "Directory": this.UpdateFolder(element, entry); break;
        }
    }

    private GetGuideLines(element: FileEntryDOM) {
        const indent = 17;
        const guideOffset = 5;

        const count = this.model.GetParentCount(element.id);
        const isFile = this.model.GetElement(element.id)?.kind === "File";
        const guides = document.createElement("div");

        guides.className = "explorer-indent-guides";

        element.element.querySelector(".explorer-indent-guides")?.remove();

        element.element.style.position = "relative";
        element.element.style.paddingLeft = `${5 + count * indent}px`;

        const guideCount = isFile ? Math.max(0, count - 1) : count;

        for (let level = 0; level < guideCount; level++) {
            const guide = document.createElement("span");
            guide.className = "explorer-indent-guide";
            guide.style.left = `${guideOffset + level * indent}px`;
            guides.appendChild(guide);
        }

        if (isFile && count > 0) {
            const corner = document.createElement("div");
            corner.className = "ident-guides-cornor";
            corner.style.left = `${guideOffset + (count - 1) * indent}px`;
            guides.appendChild(corner);
        }

        element.element.prepend(guides);
        element.modified = false;
    }

    public RenderAllRecycled(appened: "Up" | "Down" | null, onScroll: boolean, container: HTMLElement): void {
        console.log(`Rendering.`);
        const fragment = document.createDocumentFragment();
        let reorder = false;
        let skipNext = false;

        for (const element of this.RenderedDOM) {
            if (onScroll) {
                this.GetGuideLines(element);
                fragment.appendChild(element.element);
                continue;
            }

            if (element.modified) { this.GetGuideLines(element); element.modified = false; }
            if (this.modifiedOrder?.id === element.id) { reorder = true; skipNext = this.modifiedOrder.skip; }
            if (!reorder) continue;
            if (skipNext) { skipNext = false; continue; }

            fragment.appendChild(element.element);
        }

        if (reorder || onScroll) {
            container.appendChild(fragment);
            this.modifiedOrder = null;
        }
    }
}