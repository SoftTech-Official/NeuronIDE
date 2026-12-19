import { FileStorage } from "../storage/models/core/core";
import { RecycleService } from "./Recycle.service";
import { DomService } from "./Dom.service";
import { ExplorerModel } from "../module/Explorer.module";
import { FileManager } from "./FileManger.service";
import { EditorModel, Position } from "../module/Editor.module";
import { Editor } from "../storage/models/editor/editor";
import { Edit } from "web-tree-sitter";
import { SyntaxCapture } from "../module/Editor.module";
import * as vscodeTextmate from "vscode-textmate";
import { BackendAPI } from "./Backend.service";

class ExplorerRender {
    protected memory: FileStorage;
    protected position: Map<number, number> = new Map();
    protected index = 0;

    protected previousScrollTop = 0;
    protected scrollAnimation: number | null = null;
    protected scrollFrame: HTMLElement;

    protected renderedIds = new Set<number>();
    protected openedIds = new Set<number>();
    protected modifiedParents = new Set<number>();

    protected dom!: DomService;
    protected recycle!: RecycleService;
    protected explorer: ExplorerModel;
    protected tree: HTMLElement;

    constructor(explorer: ExplorerModel, memory: FileStorage, recycle: RecycleService, frame: HTMLElement, tree: HTMLElement) {
        this.memory = memory;
        this.scrollFrame = frame;
        this.explorer = explorer;
        this.tree = tree;
        this.recycle = recycle;
    }


    public ClearRendered() { 
        this.modifiedParents.clear();
        this.renderedIds.clear();
        this.recycle.ClearCache(this.tree);
    }

    public SetModifiedParent(id: number) { this.modifiedParents.add(id); }
    private isUnModifed(currentId: number) {
        return this.memory.get_modified(currentId) === false && this.renderedIds.has(currentId) && !this.modifiedParents.has(currentId);
    }

    public RemoveRenderedDescendants(parentId: number): void {
        const count = this.memory.get_children_count(parentId) ?? 0;

        for (let i = 0; i < count; i++) {
            const childId = this.memory.get_child(parentId, i);
            if (childId === undefined) continue;

            this.renderedIds.delete(childId);
            this.RemoveRenderedDescendants(childId);
        }
    }

    private isParent(adjacentId: number) {
        return this.memory.get_kind(adjacentId) === 1 && this.memory.get_children_count(adjacentId) > 0;
    }

    private GetSibling(parentId: number, index: number, childrenCount: number, appened: "Up" | "Down" | null): number | undefined {
        if (appened === null) return undefined;
        if (appened === "Down") { return index + 1 < childrenCount ? this.memory.get_child(parentId, index + 1) : undefined; }

        return index > 0 ? this.memory.get_child(parentId, index - 1) : undefined;
    }

    private RenderChildren(firstIndex: number = 0, lastIndex: number = 0, parentId = 0, appened: "Up" | "Down" | null): Set<number> | undefined {
        const currentIds = new Set<number>();
        let parents: Set<number> = new Set();
        let children_count = 0;

        
        console.log(`ParentId: ${parentId} | Children: ${this.memory.get_children_count(parentId)}`);
        
        if (parentId !== 0) {
            children_count = this.memory.get_children_count(parentId) ?? 0;
            if (children_count === 0) { return; }
        }


        const endIndex = lastIndex === 0 ? children_count : lastIndex;

        for (let i = firstIndex; i < endIndex; i++) {
            this.index++;

            let currentId = this.memory.get_child(parentId, i);
            let siblingId = this.GetSibling(parentId, i, children_count, appened);

            if (currentId === undefined) continue;

            currentIds.add(currentId);
            if (this.isUnModifed(currentId)) continue;
            if (!this.position.has(currentId)) {
                this.position.set(currentId, this.recycle.GetRenderedIndex(currentId) ?? this.index);
            }

            const element = this.explorer.GetElement(currentId);
            if (element === undefined) continue;

            if (!this.renderedIds.has(currentId)) {
                this.recycle.RecycledChild(element, appened, Math.abs(firstIndex - endIndex), this.index);
                this.renderedIds.add(currentId);
            } else {
                this.recycle.ModifyElement(element);
            }

            this.memory.set_modified(currentId, false);

            if (this.isParent(currentId) && !parents.has(currentId)) {
                const childrenCount = this.memory.get_children_count(currentId);

                parents.add(currentId);
                if (this.RenderChildrenOf(currentId, parentId, childrenCount, firstIndex, lastIndex, currentIds)) { continue; }
            }

            // if (siblingId !== undefined && this.isParent(siblingId) && !parents.has(siblingId)) {
            //     const childrenCount = this.memory.get_children_count(siblingId);

            //     parents.add(siblingId);
            //     if (this.RenderChildrenOf(siblingId, parentId, childrenCount, firstIndex, endIndex, currentIds)) { continue; }
            // }
        }

        return currentIds;
    }

    private GetAmount(parent: number, start: number | null): number {
        const childrenCount = this.memory.get_children_count(parent);
        let out = 0;

        if (childrenCount === 0) return 0;

        for (let i = 0; i < childrenCount; i++) {
            const child = this.memory.get_child(parent, i);

            if (start !== null && i >= start) break;
            if (child === undefined) continue;
            if (!this.renderedIds.has(child)) { return out; };
            if (this.memory.get_open(child) === true && this.isParent(child)) {
                out += this.GetAmount(child, null);
            }

            out++;
        }

        return out;
    }

    private RemoveAllChildren(OriginalId: number, parent: number, endIndex: number, includedAmount: number) {
        let amount = includedAmount;
        const entry = this.explorer.GetElement(parent);
        const childrenCount = this.memory.get_children_count(parent);
        const newEntry = this.memory.get_child(OriginalId, endIndex + includedAmount);

        if (entry === undefined) { return; }
        // console.log(`Id: ${parent} | Name: ${this.explorer.GetElement(parent)?.name}`);

        for (let i = 0; i < childrenCount; i++) {
            this.index--;

            const child = this.memory.get_child(parent, i);
            const element = this.explorer.GetElement(child ?? -1);
            const newChild = this.memory.get_child(OriginalId, endIndex + amount);

            if (child === undefined) continue;
            if (element === undefined) continue;
            if (this.memory.get_open(child) === true && this.isParent(child)) {
                this.RemoveAllChildren(OriginalId, child, endIndex, amount);
            }
            
            this.renderedIds.delete(child);
            this.recycle.UnRecycleChild(element, this.explorer.GetElement(newChild ?? -1));
        }

        this.recycle.UnRecycleChild(entry, this.explorer.GetElement(newEntry ?? -1));
        this.renderedIds.delete(parent);
    }

    private isOpenChild(parent: number) {
        return this.memory.get_open(parent) === true;
    }

    private isUndrended(parent: number, child: number) {
        return !this.renderedIds.has(child) && this.memory.get_open(parent) === true;
    }

    private RenderChildrenOf(parent: number, OriginalId: number, childs: number, firstIndex: number, endIndex: number, currentIds: Set<number>) {
        const position = this.position.get(parent);
        if (position === undefined) return false;

        for (let i = 0; i < childs; i++) {
            this.index++;

            const child = this.memory.get_child(parent, i);
            const element = this.explorer.GetElement(child ?? -1);            
            const difference = Math.abs(currentIds.size - childs);
            const range = Math.abs(endIndex - firstIndex);

            if (child === undefined) continue;
            if (element === undefined) continue;

            currentIds.add(child);
            
            this.position.set(child, this.recycle.GetRenderedIndex(child) ?? this.GetAmount(parent, i) + position + 1);
            // console.log(`Name: ${this.explorer.GetElement(child)?.name} | Id: ${child} | Parent: ${parent} | ParentPos: ${position} | Index: ${this.position.get(child)}`);

            if (difference > range) return true; 
            if (this.isUnModifed(child)) continue;
            if (this.isUndrended(parent, child)) {
                this.recycle.RecycledChild(element, "Up", range, this.position.get(child) ?? 0);
                this.renderedIds.add(child);
            } else {
                this.recycle.ModifyElement(element);
            }
        
            if (this.isOpenChild(parent)) {
                const childrenCount = this.memory.get_children_count(child);
    
                this.memory.set_modified(child, false);
                if (this.RenderChildrenOf(child, OriginalId, childrenCount, firstIndex, endIndex, currentIds)) return true;
                continue;
            }

            this.RemoveAllChildren(OriginalId, child, endIndex, 0);
            this.index--;
        }

        return false;
    }

    public HandleScroll(force = false): Promise<void> {
        if (this.scrollAnimation !== null) {
            return new Promise<void>((resolve) => {
                const wait = () => { if (this.scrollAnimation === null) { resolve(); } else { requestAnimationFrame(wait); }};

                requestAnimationFrame(wait);
            });
        }

        return new Promise<void>((resolve) => {
            this.scrollAnimation = requestAnimationFrame(() => {
                this.scrollAnimation = null;

                const rowHeight = 22;
                const buffer = 120;

                const scrollTop = this.scrollFrame.scrollTop;
                const viewportHeight = this.scrollFrame.clientHeight;
                const totalCount = this.memory.get_visible_count();
                const firstIndex = Math.max(0, Math.floor(scrollTop / rowHeight) - buffer);
                const lastIndex = Math.ceil((scrollTop + viewportHeight) / rowHeight) + buffer;

                if (!force && firstIndex === this.previousScrollTop) {
                    this.previousScrollTop = firstIndex;
                    resolve();
                    return;
                }

                const direction = firstIndex < this.previousScrollTop ? "Up" : "Down";
                const elements = this.RenderChildren(firstIndex, lastIndex, this.explorer.GetRootId(), direction);

                if (!elements) { resolve(); return; }

                for (const id of this.renderedIds) {
                    if (id === this.explorer.GetRootId()) continue;
                    if (!elements.has(id)) { this.recycle.UnrenderChild(id); this.renderedIds.delete(id); }
                }

                this.index = 0;
                this.position.clear();

                this.recycle.RenderAllRecycled(direction, !force, this.tree);
                this.previousScrollTop = firstIndex;

                this.tree.style.paddingTop = `${firstIndex * rowHeight}px`;
                this.tree.style.paddingBottom = `${Math.max(0, totalCount - lastIndex) * rowHeight}px`;

                resolve();
            });
        });
    }
}

class EditorRender {
    protected editor: EditorModel;
    protected scroll: HTMLElement | null;
    protected sideLines: HTMLElement | null;
    protected content: HTMLElement | null;

    private visibleLines = new Map<number, HTMLElement>();
    private visibleSidebarLines = new Map<number, HTMLElement>();
    private space: Map<number, number> = new Map();
    private scrollFrame: number | null = null;
    
    private apis: BackendAPI;
    private charWidth = 7.697265625;

    private selectedLineElement: HTMLElement | null = null;
    private measureContext = document.createElement("canvas").getContext("2d");    
    private cachedFont = "";
    private cachedPaddingLeft = 0;
    private cachedLetterSpacing = 0;
    
    private isRenderingScroll = false;
    private pendingScroll = false;
    public preLoaded: Map<number, string> = new Map();

    protected caret: HTMLElement;

    constructor(windowId: number, editor: EditorModel, scroll: HTMLElement, sideLines: HTMLElement, content: HTMLElement, caret: HTMLElement) {
        this.editor = editor;
        this.scroll = scroll;
        this.sideLines = sideLines;
        this.content = content;
        this.caret = caret;

        windowId = windowId;
        this.apis = new BackendAPI();
    }


    public GetVisibleLine(line: number) { return this.visibleLines.get(line); }
    public GetVisibleSideBar(line: number) { return this.visibleSidebarLines.get(line); }
    public GetSpace(line: number) { return this.space.get(line); }

    public ClearVisibleLines() { this.visibleLines.clear(); }
    public ClearVisibleSideBar() { this.visibleSidebarLines.clear(); }
    public ClearSpaces() { this.space.clear(); }

    public SetVisibleLine(line: number, element: HTMLElement) { this.visibleLines.set(line, element); }
    public SetVisibleSideLine(line: number, element: HTMLElement) { this.visibleSidebarLines.set(line, element); }
    public SetSpace(line: number, space: number) { this.space.set(line, space); }

    public async HandleScroll(windowId: number) {
        if (this.scrollFrame !== null) {
            this.pendingScroll = true;
            return;
        }

        const window = this.editor.windowStates.get(windowId);
        if (!window) return;

        this.scrollFrame = requestAnimationFrame(async () => {
            this.scrollFrame = null;

            if (this.isRenderingScroll) {
                this.pendingScroll = true;
                return;
            }

            if (!this.sideLines || !this.scroll || !this.content) return;
            this.isRenderingScroll = true;

            try {
                const lineHeight = 21;
                const preLoad = 25;

                const totalLines = await this.apis.docuement.GetLineCount(windowId, window.contextId);

                const scrollTop = this.scroll.scrollTop;
                const clientHeight = this.scroll.clientHeight;

                const firstVisibleLine = Math.max(0, Math.floor(scrollTop / lineHeight) - preLoad);
                const lastVisibleLine = Math.min(totalLines, Math.ceil((scrollTop + clientHeight) / lineHeight) + preLoad);

                await this.RenderAllEditor(windowId, firstVisibleLine, lastVisibleLine);

                this.content.style.paddingTop = `${firstVisibleLine * lineHeight}px`;
                this.content.style.paddingBottom = `${Math.max(0, totalLines - lastVisibleLine) * lineHeight}px`;

                this.sideLines.style.transform = `translateY(${-scrollTop}px)`;
                this.sideLines.style.paddingTop = `${firstVisibleLine * lineHeight + 5}px`;
                this.sideLines.style.paddingBottom = `${Math.max(0, totalLines - lastVisibleLine) * lineHeight}px`;
            } catch (error) {
                console.error("[HandleScroll]", error);
            } finally {
                this.isRenderingScroll = false;
                if (this.pendingScroll) { this.pendingScroll = false;this.HandleScroll(windowId); }
            }
        });
    }

    public RenderGuideLines(line: number, text: string) {
        const leadingSpaces = text.length - text.trimStart().length;
        const previous = this.space.get(line - 1) ?? 0;

        let levels = Math.floor(leadingSpaces / 4);

        if (text.trim().length === 0) {
            levels = previous;
        }

        this.space.set(line, levels);
    }
    

    private async RenderAllEditor(windowId: number, firstLine: number, lastLine: number): Promise<void> {
        if (!this.sideLines || !this.content) return;

        const window = this.editor.windowStates.get(windowId);
        if (!window) return;

        const visibleLines = new Set<number>();
        const linesText = await this.apis.docuement.GetLines(windowId, window.contextId, firstLine, lastLine);

        for (let line = firstLine; line < lastLine; line++) {
            visibleLines.add(line);

            if (this.visibleLines.has(line)) continue;

            const lineText = linesText[line - firstLine] ?? "";
            const captures = this.editor.GetCapturesForLine(windowId, line, lineText);
            const element = this.RenderLine(lineText, line, captures);

            element.dataset.line = String(line);

            this.preLoaded.set(line, lineText);
            this.visibleLines.set(line, element);
            this.InsertLineInOrder(this.content, element, line);

            const sidebarElement = this.editor.CreateLineNumber(windowId, line);
            if (!sidebarElement) continue;

            sidebarElement.dataset.line = String(line);
            this.visibleSidebarLines.set(line, sidebarElement);
            this.InsertLineInOrder(this.sideLines, sidebarElement, line);
            this.RenderGuideLines(line, lineText);
        }

        for (const [line, element] of this.visibleLines) {
            if (visibleLines.has(line)) continue;

            element.remove();

            this.preLoaded.delete(line);
            this.visibleLines.delete(line);

            this.visibleSidebarLines.get(line)?.remove();
            this.visibleSidebarLines.delete(line);
        }
    }

    public RenderLine(lineText: string, lineNumber: number, captures: SyntaxCapture[], lineElement?: HTMLDivElement): HTMLDivElement {
        let position = 0;

        const element = lineElement ?? document.createElement("div");

        element.className = "editor-line";
        element.dataset.line = String(lineNumber);
        element.style.height = "21px";
        element.style.lineHeight = "21px";
        element.style.boxSizing = "border-box";
        element.style.position = "relative";

        element.replaceChildren();

        const guides = document.createElement("div");
        guides.className = "indent-guides";

        const leadingSpaces = lineText.length - lineText.trimStart().length;
        let space = Math.floor(leadingSpaces / 4);

        if (lineText.trim().length === 0) {
            space = this.GetSpace(lineNumber - 1) ?? 0;
        }

        this.SetSpace(lineNumber, space);

        for (let level = 0; level < space; level++) {
            const guide = document.createElement("span");
            guide.className = "indent-guide";
            guide.style.left = `${level * 4 * this.charWidth}px`;
            guides.appendChild(guide);
        }

        element.appendChild(guides);

        for (const capture of captures) {
            const start = Math.max(0, capture.startIndex);
            const end = Math.min(lineText.length, capture.endIndex);

            if (start >= lineText.length || end <= position) continue;

            if (start > position) {
                element.append(document.createTextNode(lineText.slice(position, start)));
            }

            const span = document.createElement("span");
            span.className = capture.cssClass;
            span.textContent = lineText.slice(Math.max(position, start), end);

            element.appendChild(span);
            position = end;
        }

        if (position < lineText.length) {
            element.append(document.createTextNode(lineText.slice(position)));
        }

        if (lineText.length === 0) {
            element.append(document.createElement("br"));
        }

        return element;
    }

    public async AddLine(windowId: number, line: number) {
        const window = this.editor.windowStates.get(windowId);

        if (!window || !this.content) return;

        const lineHeight = 21;
        const children = Array.from(this.content.children) as HTMLElement[];
   
        for (const element of children) {
            const currentLine = Number(element.dataset.line);
            if (currentLine >= line) { element.dataset.line = String(currentLine + 1); }
        }

        const newLine = this.RenderLine("", line, []);
        newLine.dataset.line = String(line);

        this.InsertLineInOrder(this.content, newLine, line);
        this.content.style.paddingBottom = `${parseFloat(this.content.style.paddingBottom || "0") + lineHeight}px`;

        const lastElement = this.content.lastElementChild as HTMLElement | null;
        const lastLine = lastElement ? Number(lastElement.dataset.line) : -1;
        const pushedLine = this.content.querySelector<HTMLElement>(`[data-line="${lastLine + 1}"]`);
        
        this.visibleLines.delete(lastLine);
        this.preLoaded.delete(lastLine);
        
        pushedLine?.remove();
        
        await this.RenderCursor(windowId, false);
    }

    public async RenderEditor(windowId: number, registered: Map<number, string>, total: number, startLine: number, endLine: number, disable = false) {
        const window = this.editor.windowStates.get(windowId);

        if (!window) { return; }
        if (!this.sideLines || !this.content) { return; }

        const lineHeight = 21;
        const fragment = document.createDocumentFragment();
        const sidebarFragment = document.createDocumentFragment();

        this.ClearVisibleLines();
        this.ClearVisibleSideBar();

        for (let line = startLine; line < endLine; line++) {
            const lineText = registered.get(line) ?? "";
            const sidebarElement = this.editor.CreateLineNumber(windowId, line);
    
            if (!sidebarElement) { continue; }

            this.SetVisibleSideLine(line, sidebarElement);

            sidebarFragment.appendChild(sidebarElement);
            this.RenderGuideLines(line, lineText);

            const captures = this.editor.GetCapturesForLine(windowId, line, lineText);
            const element = this.RenderLine(lineText, line, captures);

            element.dataset.line = String(line);

            this.SetVisibleLine(line, element);
            fragment.appendChild(element);
        }

        this.content.replaceChildren(fragment);
        this.sideLines.replaceChildren(sidebarFragment);

        const paddingTop = startLine * lineHeight;
        const paddingBottom = Math.max(0, total - endLine) * lineHeight;

        this.content.style.paddingTop = `${paddingTop}px`;
        this.content.style.paddingBottom = `${paddingBottom}px`;

        this.sideLines.style.paddingTop = `${paddingTop + 5}px`;
        this.sideLines.style.paddingBottom = `${paddingBottom}px`;

        await this.RenderCursor(windowId, disable);
    }

    public async RenderCursor(windowId: number, disable = false, add = 0) {
        const window = this.editor.windowStates.get(windowId);
        if (!window || !this.content || !this.caret) return;

        const newActiveLine = this.GetVisibleSideBar(window.selectedLine.line - 1);

        if (window.activeLineNumber !== newActiveLine) {
            window.activeLineNumber?.classList.remove("active-line-number");
            newActiveLine?.classList.add("active-line-number");
            window.activeLineNumber = newActiveLine ?? null;
        }

        const line = window.selectedLine.line - 1;
        const lineElement = this.GetVisibleLine(line);

        if (!lineElement) {
            this.caret.style.display = "none";
            return;
        }

        if (window.selectedLineElement !== lineElement) {
            window.selectedLineElement?.classList.remove("selected-line");
            window.selectedLineElement = lineElement;
        }

        lineElement.classList.add("selected-line");

        const length = window.selectedLine.text?.length ?? 0;
        const column = disable ? window.selectedLine.col : Math.min(window.selectedLine.col, length);
        const ctx = this.measureContext;

        if (!ctx) {
            this.caret.style.display = "none";
            return;
        }

        if (this.cachedFont === "") {
            const style = getComputedStyle(lineElement);

            this.cachedFont = style.font;
            this.cachedPaddingLeft = parseFloat(style.paddingLeft) || 0;
            this.cachedLetterSpacing = parseFloat(style.letterSpacing) || 0;

            ctx.font = this.cachedFont;
        }

        const lineStart = window.selectedLine.offset ?? 0;
        const textLength = (this.preLoaded.get(line) ?? "").length;

        const start = Math.max(0, Math.min(lineStart, textLength));
        const end = Math.max(start, Math.min(lineStart + column, textLength));

        const prefix = this.preLoaded.has(line) ? (this.preLoaded.get(line) ?? "").slice(0, column) : end > start ? await this.apis.docuement.GetRange(windowId, window.contextId, start, end) : "";
        const prefixWidth = ctx.measureText(prefix).width;

        const spacing = this.cachedLetterSpacing * column;

        this.caret.style.left = `${this.cachedPaddingLeft + prefixWidth + spacing + 10}px`;
        this.caret.style.top = `${line * 21}px`;
        this.caret.style.height = "21px";
        this.caret.style.display = "block";

        if (this.caret.parentElement !== this.content ||
            this.content.lastElementChild !== this.caret) {
            this.content.appendChild(this.caret);
        }

        if (this.editor.GetOpenWindowId() === windowId) {
            this.editor.UpdateCursorPosition(windowId);
        }
    }

    public async RenderModifiedLines(windowId: number, text: string = "", deleteBefore = false, pos: Position | null = null, applyEdit = true) {
        const window = this.editor.windowStates.get(windowId);
        if (!window) return;

        const line = (pos?.line ?? window.selectedLine.line) - 1;
        const col = pos?.col ?? window.selectedLine.col;
        const offset = pos?.offset ?? window.selectedLine.offset ?? 0;
        const charIndex = offset + col;

        if (applyEdit) {
            if (deleteBefore) {
                if (charIndex <= 0) return;
                this.editor.NewChange(windowId, window.contextId , { offset: charIndex - 1, remove: 1 });
            } else {
                this.editor.NewChange(windowId, window.contextId, { offset: charIndex, text: text });
            }
        }

        let updatedLine = this.preLoaded.get(line) ?? await this.apis.docuement.GetLineContent(windowId, window.contextId, line) ?? "";

        if (applyEdit) {
            const localCol = col;

            if (deleteBefore) {
                if (localCol > 0) updatedLine = updatedLine.slice(0, localCol - 1) + updatedLine.slice(localCol);
            } else {
                updatedLine = updatedLine.slice(0, localCol) + text + updatedLine.slice(localCol);
            }
        }

        this.preLoaded.set(line, updatedLine);

        if (pos === null || window.selectedLine.line === pos.line) {
            this.preLoaded.set(line, updatedLine);
            window.selectedLine.text = updatedLine;
        }
        
        const previousState = line === 0 ? vscodeTextmate.INITIAL : window.lineStates.get(line - 1) ?? vscodeTextmate.INITIAL;
        const result = this.editor.textMate.tokenizeLine(updatedLine, previousState);

        window.tokens.set(line, result.tokens.map(token => ({
            name: token.cssClass,
            cssClass: token.cssClass,
            text: updatedLine.slice(token.startIndex, token.endIndex),
            startIndex: token.startIndex,
            endIndex: token.endIndex,
            line
        })));

        window.lineStates.set(line, result.state);
        const lineElement = this.GetVisibleLine(line);

        this.RenderGuideLines(line, updatedLine);

        if (lineElement) {
            const captures = this.editor.GetCapturesForLine(windowId, line, updatedLine);
            this.RenderLine(updatedLine, line, captures, lineElement as HTMLDivElement);
        }

        if (pos === null || window.selectedLine.col <= pos.col) {
            if (deleteBefore) window.selectedLine.col--;
            else window.selectedLine.col += text.length;
        }

        await this.RenderCursor(windowId, false, deleteBefore === true ? -text.length : text.length);
    }

    public async NewRender(windowId: number) {
        const window = this.editor.windowStates.get(windowId);
        if (!window) return;
        if (!this.sideLines || !this.scroll || !this.editor.container) return;

        this.ClearVisibleLines();
        this.ClearVisibleSideBar();
        this.ClearSpaces();

        window.tokens.clear();
        window.lineStates.clear();

        let previousState: vscodeTextmate.StateStack = vscodeTextmate.INITIAL;
        const fragment = document.createDocumentFragment();

        const lineHeight = 21;
        const extraLines = 30;
        const totalLines = await this.apis.docuement.GetLineCount(windowId, window.contextId);

        const firstVisibleLine = Math.floor(this.scroll.scrollTop / lineHeight);
        const visibleLines = Math.ceil(this.scroll.clientHeight / lineHeight);

        const startLine = Math.max(0, firstVisibleLine - extraLines);
        const endLine = Math.min(totalLines, firstVisibleLine + visibleLines + extraLines);

        const TextLines = await this.apis.docuement.GetLines(windowId, window.contextId, startLine, endLine);

        this.sideLines.replaceChildren();

        for (let line = startLine; line < endLine; line++) {
            const lineText = TextLines[line - startLine] ?? "";
            const result = this.editor.textMate.tokenizeLine(lineText, previousState);
            const sidebarElement = this.editor.CreateLineNumber(windowId, line);

            if (!sidebarElement) continue;

            window.tokens.set(line, result.tokens.map((token) => ({
                name: token.cssClass,
                cssClass: token.cssClass,
                text: lineText.slice(token.startIndex, token.endIndex),
                startIndex: token.startIndex,
                endIndex: token.endIndex,
                line,
            })));

            previousState = result.state;
            window.lineStates.set(line, previousState);

            this.preLoaded.set(line, lineText);
            this.SetVisibleSideLine(line, sidebarElement);
            this.sideLines.appendChild(sidebarElement);
            this.RenderGuideLines(line, lineText);

            const element = this.RenderLine(lineText, line, this.editor.GetCapturesForLine(windowId, line, lineText));

            element.dataset.line = String(line);
            this.SetVisibleLine(line, element);

            fragment.appendChild(element);
        }

        this.editor.container.replaceChildren(fragment);
        this.editor.container.style.paddingTop = `${startLine * lineHeight}px`;
        this.editor.container.style.paddingBottom = `${Math.max(0, totalLines - endLine) * lineHeight}px`;

        this.sideLines.style.transform = `translateY(${-this.scroll.scrollTop}px)`;
        this.sideLines.style.paddingTop = `${firstVisibleLine * lineHeight + 5}px`;

        await this.RenderCursor(windowId);
    }
        

    private InsertLineInOrder(container: HTMLElement, element: HTMLElement, line: number) {
        const next = Array.from(container.children).find(child => Number((child as HTMLElement).dataset.line) > line);
        container.insertBefore(element, next ?? null);
    }
}

export class RenderService {
    public editor!: EditorRender;
    public explorer!: ExplorerRender;
    private editorWindows = new Map<number, EditorRender>();

    
    public GetEditor(windowId: number): EditorRender | undefined { return this.editorWindows.get(windowId); }
    public ActivateEditor(windowId: number, editor: EditorModel, scroll: HTMLElement, sideLines: HTMLElement, content: HTMLElement, caret: HTMLElement) {
        let renderer = this.editorWindows.get(windowId);

        if (!renderer) {
            renderer = new EditorRender(windowId, editor, scroll, sideLines, content, caret);

            this.editorWindows.set(windowId, renderer);
        }

        this.editor = renderer;
    }

    public InitializeExplorer(explorer: ExplorerModel, memory: FileStorage, recycle: RecycleService, frame: HTMLElement, tree: HTMLElement) {
        this.explorer = new ExplorerRender(explorer, memory, recycle, frame, tree)
    }
}