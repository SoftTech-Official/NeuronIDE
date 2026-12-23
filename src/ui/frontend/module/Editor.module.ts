import init, { Editor } from "../storage/models/editor/editor.js";
import { EditorSave, FileStorage } from "../storage/models/core/core.js";

import * as vscodeTextmate from "vscode-textmate";
import * as oniguruma from "vscode-oniguruma";
import onigWasmUrl from "vscode-oniguruma/release/onig.wasm?url";

import { FetchAsset } from "../../assets.js";
import { RenderService } from "../services/Render.service.js";
import { NotificationService } from "../services/Notification.service.js";
import { event } from "@tauri-apps/api";
import { OpenEditorWindow } from "../services/Window.service.js";
import { FileManager } from "../services/FileManger.service.js";
import { DomService } from "../services/Dom.service.js";
import { TabModel } from "./Tab.module.js";
import { BackendAPI } from "../services/Backend.service.js";
import { ExplorerModel, GetExtension } from "./Explorer.module.js";

const allowedKeys = [
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    "Backspace",
    "Delete",
    "Tab",
    "Enter",
];

export class TextMateHighlighter {
    private registry!: vscodeTextmate.Registry;
    private grammar!: vscodeTextmate.IGrammar;
    private currentLanguage: string | null = null;
    private hasGrammar: boolean = false;

    private grammarData: vscodeTextmate.IRawGrammar | null = null;
    private onigLib!: vscodeTextmate.IOnigLib;
    private languageRequestId = 0;
    private grammarCache = new Map<string, vscodeTextmate.IRawGrammar>();
    private grammarInstances = new Map<string, { registry: vscodeTextmate.Registry; grammar: vscodeTextmate.IGrammar; }>();

    public async initialize(): Promise<void> {
        const response = await fetch(onigWasmUrl);

        if (!response.ok) {
            throw new Error(`Failed to load Oniguruma WASM: ${response.status}`);
        }

        const wasm = await response.arrayBuffer();
        await oniguruma.loadWASM(wasm);

        this.onigLib = { createOnigScanner: (patterns) => new oniguruma.OnigScanner(patterns), createOnigString: (value) => new oniguruma.OnigString(value) };
        await this.createRegistry();
    }

    private async createRegistry(): Promise<void> {
        this.registry = new vscodeTextmate.Registry({
            onigLib: Promise.resolve(this.onigLib),

            loadGrammar: async (scopeName) => {
                if (!this.grammarData || this.grammarData.scopeName !== scopeName) { return null; }

                return this.grammarData;
            },
        });
    }

    public async setLanguage(language: string): Promise<void> {
        if (!this.onigLib) {
            throw new Error("TextMateHighlighter has not been initialized");
        }

        const requestId = ++this.languageRequestId;

        this.currentLanguage = language;
        this.hasGrammar = false;

        try {
            const cached = this.grammarInstances.get(language);

            if (cached) {
                if (requestId !== this.languageRequestId) return;

                this.registry = cached.registry;
                this.grammar = cached.grammar;
                this.hasGrammar = true;
                return;
            }

            let grammarData = this.grammarCache.get(language);

            if (!grammarData) {
                const response = await FetchAsset(`languages/${language}.syntax.json`);
                if (!response.ok) return;

                grammarData = await response.json() as vscodeTextmate.IRawGrammar;
                this.grammarCache.set(language, grammarData);
            }

            if (requestId !== this.languageRequestId) return;

            const registry = new vscodeTextmate.Registry({
                onigLib: Promise.resolve(this.onigLib),
                loadGrammar: async (scopeName) => { return scopeName === grammarData!.scopeName ? grammarData! : null; }
            });

            const grammar = await registry.loadGrammar(grammarData.scopeName);
            if (!grammar || requestId !== this.languageRequestId) return;

            this.grammarInstances.set(language, { registry, grammar });
            this.registry = registry;
            this.grammar = grammar;
            this.hasGrammar = true;

        } catch (error) {
            // console.error(`Failed to load ${language} grammar:`, error);
            return;
        }
    }

    public tokenizeLine(line: string, previousState: vscodeTextmate.StateStack | null) {
        if (!this.hasGrammar) {
            return { state: vscodeTextmate.INITIAL, tokens: [{ startIndex: 0, endIndex: line.length, scopes: [], cssClass: "syntax-default", }] };
        }

        const result = this.grammar.tokenizeLine(line, previousState ?? vscodeTextmate.INITIAL);

        return { state: result.ruleStack, tokens: result.tokens.map((token) => ({
                startIndex: token.startIndex,
                endIndex: token.endIndex,
                scopes: token.scopes,
                cssClass: this.getCssClass(token.scopes),
            })),
        };
    }

    private getCssClass(scopes: string[]): string {
        const scope = scopes.join(" ");

        if (/comment/.test(scope)) return "syntax-comment";
        if (/string/.test(scope)) return "syntax-string";
        if (/constant\.numeric/.test(scope)) return "syntax-number";

        if (/keyword|storage\.type|storage\.modifier/.test(scope)) { return "syntax-keyword"; }
        if (/entity\.name\.function|support\.function/.test(scope)) { return "syntax-function"; }
        if (/entity\.name\.type|support\.type/.test(scope)) { return "syntax-type"; }
        if (/variable\.language/.test(scope)) return "syntax-self";
        if (/variable\.other\.property|meta\.object-literal\.key/.test(scope)) { return "syntax-property"; }
        if (/punctuation\.definition\.typeparameters|punctuation\.bracket/.test(scope)) { return "syntax-brackets"; }

        return "syntax-default";
    }
}


export interface Operation {
    offset: number;
    inserted_text: string;
    deleted_text: string;
}

export interface SyntaxCapture {
    name: string;
    cssClass: string;
    text: string;
    startIndex: number;
    endIndex: number;
    line: number;
}

export interface Position {
    line: number,
    col: number,

    text?: string,
    offset?: number,
}

export interface SideWindow {
    window: HTMLDivElement;
    editorScroll: HTMLDivElement;
    editorLines: HTMLPreElement;
    editorCaret: HTMLDivElement;
    editorContent: HTMLDivElement;
    editorCurrentLine: HTMLDivElement;
    tabScroll: HTMLDivElement;
    tabContainer: HTMLDivElement;
    tabButtons: HTMLDivElement;
    moreButton: HTMLImageElement;
    undoButton: HTMLImageElement;
    redoButton: HTMLImageElement;
    closeButton: HTMLImageElement;
}

export interface RegisteredLines {
    registered: Map<number, string>;
    totalLines: number;
    startLine: number;
    endLine: number;
}

interface EditorWindowState {
    contextId: number;
    selectedLine: Position;
    tokens: Map<number, SyntaxCapture[]>;
    lineStates: Map<number, vscodeTextmate.StateStack>;
    activeLineNumber: HTMLElement | null;
    selectedLineElement: HTMLElement | null;
    linesCount: number,
}

export interface ChangePosition {
    offset: number,
    text?: string,
    remove?: number;
}

export interface UpdatedDocuement {
    windowId: number,
    contextId: number,
}

export enum EditorSide {
    Bottom_Editor,
    Right_Editor,
    Full_Editor,
}

export class EditorModel {
    private tab!: TabModel;
    private explorer!: ExplorerModel;
    private fileManager!: FileManager;
    private DomSerivce!: DomService;
    private RenderService!: RenderService;
    private NotificationService!: NotificationService;
    private apis!: BackendAPI;
    private FileId!: number;
    private storage!: FileStorage;

    private linesCount = 0;
    private windowId = 0;
    public windowStates = new Map<number, EditorWindowState>();
    public updated: Map<UpdatedDocuement, ChangePosition[]> = new Map();
    public windows = new Map<number, SideWindow>();

    private charWidth = 7.697265625;
    public textMate = new TextMateHighlighter();

    private lineElement!: HTMLElement;
    private columnElement!: HTMLElement;
    private lineEndingElement!: HTMLElement;
    private encodingElement!: HTMLElement;
    private languageElement!: HTMLElement;
    private languageIconElement!: HTMLImageElement;

    private typingTimer: number | null = null;
    private readonly typingDelay = 500;

    private currentInsert = "";
    private currentDelete = "";
    private currentOffset = 0;
    private currentEditType: "insert" | "delete" | null = null;

    private openedWindow = 0;
    private moreBtn: HTMLImageElement | null = null;
    private undoBtn: HTMLImageElement | null = null;
    private redoBtn: HTMLImageElement | null = null;

    public scrollFrame: number | null = null;
    public currentWidow: HTMLElement | null = null;
    public windowsContainer: HTMLElement | null = null;
    public sideLines: HTMLElement | null = null;
    public scroll: HTMLElement | null = null;
    public container: HTMLElement | null = null;
    public currentLine: HTMLElement | null = null;
    public caret: HTMLElement | null = null;
 
    public OnFileSave?: (fileId: number) => void;
    public OnFileUnsave?: (fileId: number) => void;

    public async init(storage: FileStorage, dom: DomService, notification: NotificationService, file: FileManager, tab: TabModel, explorer: ExplorerModel) {
        await init();
        await this.textMate.initialize();

        this.DomSerivce = dom;
        this.RenderService = new RenderService();
        this.lineElement = document.getElementById("line")!;
        this.columnElement = document.getElementById("column")!;
        this.lineEndingElement = document.getElementById("line-ending")!;
        this.encodingElement = document.getElementById("encoding")!;
        this.languageElement = document.getElementById("language")!;
        this.languageIconElement = document.getElementById("language-icon") as HTMLImageElement;
        this.storage = storage;
        this.apis = new BackendAPI();
    
        this.NotificationService = notification;
        this.fileManager = file;
        this.tab = tab;
        this.explorer = explorer;

        const windowContainer = document.getElementById("editor");

        this.windowsContainer = windowContainer;
    }

    public async SetLineCount(windowId: number, contextId: number) {
        const windowState = this.windowStates.get(windowId);
        if (!windowState) return;

        windowState.linesCount = await this.apis.docuement.GetLineCount(windowId, contextId); 
    }

        
    public async SetFileInfo(windowId: number, fileId: number, path: string, name: string) {
        this.languageIconElement.src = path;
        this.languageElement.textContent = GetExtension(name, true) || "Text";
        this.encodingElement.textContent = await this.apis.docuement.GetEnCoding(windowId, fileId);
        this.lineEndingElement.textContent = await this.apis.docuement.GetLineEnding(windowId, fileId);
    }

    private async RenderModifiedPositions(windowId: number, insert: string, remove: string, offset: number) {
        const window = this.windowStates.get(windowId);
        if (!window) return;

        const [line] = this.GetPositionFromOffset(offset);
        const removeLength = Array.from(remove).length;

        if (!window) return;
        const lineIndex = window.selectedLine.line - 1;

        if (removeLength > 0) this.RemoveText(windowId, lineIndex, offset, removeLength);
        if (insert.length > 0) this.AddText(windowId, lineIndex, offset, insert);

        const newOffset = offset + Array.from(insert).length;
        const [newLine, newCol] = this.GetPositionFromOffset(newOffset);

        window.selectedLine.line = newLine + 1;
        window.selectedLine.col = newCol;
        window.selectedLine.offset = this.GetLineOffset(newLine);
        window.selectedLine.text = this.RenderService.editor.preLoaded.get(newLine) ?? "";

        for (const key of window.tokens.keys()) { if (key >= line) window.tokens.delete(key); }
        for (const key of window.lineStates.keys()) { if (key >= line) window.lineStates.delete(key); }

        const result = await this.ReTokenize(windowId);
        await this.RenderService.editor.RenderEditor(windowId, result.registered, result.totalLines, result.startLine, result.endLine);
    }

    private ResetCaretBlink() {
        if (!this.caret) return;

        this.caret.classList.add("no-blink");
        requestAnimationFrame(() => {
            if (!this.caret) return;

            this.caret.classList.remove("no-blink"); 
        });
    }

    public UpdateCursorPosition(windowId: number): void {
        const window = this.windowStates.get(windowId);
        if (!window) return;

        this.lineElement.textContent = String(window.selectedLine.line);
        this.columnElement.textContent = String(window.selectedLine.col);
    }

    private async SetCursorLine(windowId: number, line: number, toEnd = false) {
        const window = this.windowStates.get(windowId);
        if (!window) return;

        const lineIndex = line - 1;
        const lineText = this.RenderService.editor.preLoaded.get(lineIndex) ?? "";

        const lineLength = Array.from(lineText).length;
        const col = toEnd ? lineLength : Math.min(window.selectedLine.col, lineLength);

        const offset = this.GetLineOffset(lineIndex);

        this.UpdateWindows_Arrows(windowId, line, col, lineText, offset);
    }

    public NewChange(windowId: number, contextId: number, change: ChangePosition) {
        const changes = this.updated.get({ windowId, contextId }) ?? [];
        changes.push(change);
        this.updated.set({ windowId, contextId }, changes);
    }

    public async SyncChanges() {
        for (const [updated, changes] of this.updated.entries()) {
            await this.apis.docuement.SyncChanges(updated.windowId, updated.contextId, changes);
        }

        this.updated.clear();
    }

    private CheckSaveState(windowId: number): void {
        const window = this.windowStates.get(windowId);
        if (!window) return;

        if (this.IsSaved(window.contextId) === this.FileSaved) return;

        if (this.IsSaved(window.contextId)) {
            this.FileSaved = true;
            this.OnFileSave?.(window.contextId);
        } else {
            this.FileSaved = false;
            this.OnFileUnsave?.(window.contextId);
        }
    }

    private HandleUndo(windowId: number) {
        const window = this.windowStates.get(windowId);
        if (!window) return false;

        const undo: Operation | undefined = this.storage.get_undo(window.contextId);

        if (!undo) return;

        this.CheckSaveState(windowId);
        const windows = this.tab.GetWindowsByContext(window.contextId, windowId);

        for (let i = 0; i < windows.length; i++) {
            this.RenderModifiedPositions(windows[i], undo.deleted_text, undo.inserted_text, undo.offset);   
        }
    }

    private HandleRedo(windowId: number) {
        const window = this.windowStates.get(windowId);
        if (!window) return false;

        const redo: Operation | undefined = this.storage.get_redo(window.contextId);

        if (!redo) return;
    
        this.CheckSaveState(windowId);
        const windows = this.tab.GetWindowsByContext(window.contextId, windowId);

        for (let i = 0; i < windows.length; i++) {
            this.RenderModifiedPositions(windows[i], redo.inserted_text, redo.deleted_text, redo.offset);
        }
    }

    private async ScheduleSave(windowId: number) {
        if (this.typingTimer !== null) {
            clearTimeout(this.typingTimer);
        }

        this.typingTimer = window.setTimeout(async () => {
            this.CommitEdit(windowId);
            await this.SyncChanges();
            this.typingTimer = null;
        }, this.typingDelay);
    }

    private RecordTyping(windowId: number, text: string, offset: number) {
        if (this.currentEditType !== "insert") {
            this.CommitEdit(windowId);

            this.currentEditType = "insert";
            this.currentOffset = offset;
        }

        this.currentInsert += text;

        this.ScheduleSave(windowId);
    }

    private RecordDeletion(windowId: number, text: string, offset: number) {
        if (this.currentEditType !== "delete") {
            this.CommitEdit(windowId);

            this.currentEditType = "delete";
            this.currentOffset = offset;
        } else {
            this.currentOffset = offset;
        }

        this.currentDelete = text + this.currentDelete;
        this.ScheduleSave(windowId);
    }

    private CommitEdit(windowId: number) {
        const window = this.windowStates.get(windowId);
        if (!window) return;

        if (this.typingTimer !== null) {
            clearTimeout(this.typingTimer);
            this.typingTimer = null;
        }

        if (this.currentInsert.length === 0 && this.currentDelete.length === 0) {
            this.currentEditType = null;
            return;
        }

        this.storage.insert_modified(window.contextId, this.currentOffset, this.currentInsert, this.currentDelete);

        this.currentInsert = "";
        this.currentDelete = "";
        this.currentEditType = null;
    }

    private async HandleArrows(windowId: number, key: string): Promise<boolean> {
        const window = this.windowStates.get(windowId);
        if (!window) return false;

        const { line, col } = window.selectedLine;
        const lineCount = this.RenderService.editor.preLoaded.size;

        const lineText = window.selectedLine.text ?? "";
        const lineLength = lineText.length;

        switch (key) {
            case "ArrowUp": { if (line <= 1) return true; await this.SetCursorLine(windowId, line - 1); break; }
            case "ArrowDown": { if (line >= lineCount) return true; await this.SetCursorLine(windowId, line + 1); break; }
            case "ArrowRight": {
                if (col < lineLength) {
                    window.selectedLine.col++;

                    this.UpdateWindows_Arrows(windowId, window.selectedLine.line, window.selectedLine.col, window.selectedLine.text ?? "", window.selectedLine.offset ?? 0);
                } else if (line < lineCount) {
                    await this.SetCursorLine(windowId, line + 1);
                    this.UpdateWindows_Arrows(windowId, window.selectedLine.line, 0, window.selectedLine.text ?? "", window.selectedLine.offset ?? 0);
                } else {
                    return true;
                }

                break;
            }

            case "ArrowLeft": {
                if (col > 0) {
                    window.selectedLine.col--;
                    this.UpdateWindows_Arrows(windowId, window.selectedLine.line, window.selectedLine.col, window.selectedLine.text ?? "", window.selectedLine.offset ?? 0);
                } else if (line > 1) {
                    await this.SetCursorLine(windowId, line - 1);
                    this.UpdateWindows_Arrows(windowId, window.selectedLine.line, (window.selectedLine.text ?? "").length, window.selectedLine.text ?? "", window.selectedLine.offset ?? 0);
                } else {
                    return false;
                }
                break;
            }

            default: return false;
        }

        return true;
    }


    private GetBackspaceInfo(col: number, charIndex: number, preloadedLine: string, previousLine?: string) {
        const lineChars = Array.from(preloadedLine);
        const previousLineChars = Array.from(previousLine ?? "");
        const deletedText = col === 0 ? "\n" : lineChars[col - 1] ?? null;
        const previousChar = col === 0 ? previousLineChars[previousLineChars.length - 1] ?? null : lineChars[col - 2] ?? null;
        const deleteLength = deletedText === "\n" && previousChar === "\r" ? 2 : 1;

        
        return {
            deletedText,
            previousChar,
            deleteLength,
            deleteOffset: charIndex - deleteLength
        };
    }

    private RemovePreloadedLine(deletedLine: number) {
        const entries = Array.from(this.RenderService.editor.preLoaded.entries());
        const updatedEntries: [number, string][] = entries.filter(([line]) => line !== deletedLine).map(([line, text]) => [ line > deletedLine ? line - 1 : line, text ]);

        updatedEntries.sort((a, b) => a[0] - b[0]);
        this.RenderService.editor.preLoaded = new Map<number, string>(updatedEntries);
    }

    private InsertPreLine(line: number, text: string) {
        const preLoaded = this.RenderService.editor.preLoaded;
        const entries = Array.from(preLoaded.entries()).map(([index, value]) => [ index >= line ? index + 1 : index, value ] as [number, string]);

        entries.push([line, text]);
        entries.sort((a, b) => a[0] - b[0]);

        this.RenderService.editor.preLoaded = new Map(entries);
    }

    private InsertLineAt(line: number, col: number, text: string) {
        const preLoaded = this.RenderService.editor.preLoaded;
        const currentLine = preLoaded.get(line) ?? "";
        const chars = Array.from(currentLine);
        const insertChars = Array.from(text);

        chars.splice(col, 0, ...insertChars);

        const updatedLine = chars.join("");
        preLoaded.set(line, updatedLine);
    }

    private AddPreloadedLine(line: number, col: number) {
        const currentLine = this.RenderService.editor.preLoaded.get(line - 1) ?? "";

        if (currentLine.length === col) {
            this.InsertPreLine(line, "");
            return;
        }

        const left = Array.from(currentLine).slice(0, col).join("");
        const right = Array.from(currentLine).slice(col).join("");

        this.RenderService.editor.preLoaded.set(line - 1, left);
        this.InsertPreLine(line, right);
    }

    private GetLineOffset(lineIndex: number): number {
        return Array.from(this.RenderService.editor.preLoaded.entries()).filter(([index]) => index < lineIndex).reduce((total, [, text]) => total + Array.from(text).length + 1, 0);
    }

    private AddText(windowId: number, lineIndex: number, offset: number, text: string) {
        const window = this.windowStates.get(windowId);
        if (!window || text.length === 0) return;

        const key = { windowId, contextId: window.contextId };
        const changes = this.updated.get(key) ?? [];

        changes.push({ offset, text });
        this.updated.set(key, changes);

        const lineText = this.RenderService.editor.preLoaded.get(lineIndex) ?? "";
        const chars = Array.from(lineText);
        const start = offset - this.GetLineOffset(lineIndex);

        chars.splice(start, 0, ...Array.from(text));
        this.RenderService.editor.preLoaded.set(lineIndex, chars.join(""));
    }

    private RemoveText(windowId: number, lineIndex: number, offset: number, removeLength: number) {
        const window = this.windowStates.get(windowId);
        if (!window || removeLength <= 0) return;

        const key = { windowId, contextId: window.contextId };
        const changes = this.updated.get(key) ?? [];

        changes.push({ offset, remove: removeLength });
        this.updated.set(key, changes);

        const lineText = this.RenderService.editor.preLoaded.get(lineIndex) ?? "";
        const chars = Array.from(lineText);
        const start = offset - this.GetLineOffset(lineIndex);

        chars.splice(start, removeLength);
        this.RenderService.editor.preLoaded.set(lineIndex, chars.join(""));
    }

    private GetPositionFromOffset(offset: number): [number, number] {
        for (const [lineIndex, text] of this.RenderService.editor.preLoaded.entries()) {
            const lineOffset = this.GetLineOffset(lineIndex);
            const col = offset - lineOffset;

            if (col >= 0 && col <= Array.from(text).length) {
                return [lineIndex, col];
            }
        }

        return [0, 0];
    }

    private async HandleBackSpace(windowId: number, event: KeyboardEvent) {
        event.preventDefault();

        const window = this.windowStates.get(windowId);
        if (!window) return;

        const charIndex = (window.selectedLine.offset ?? 0) + Array.from(window.selectedLine.text?.slice(0, window.selectedLine.col) ?? "").length;
        if (charIndex <= 0) return;


        const preloadedLine = this.RenderService.editor.preLoaded.get(window.selectedLine.line - 1) ?? "";
        const previousLine = this.RenderService.editor.preLoaded.get(window.selectedLine.line - 2);
        const col = window.selectedLine.col;
        const { deletedText, previousChar, deleteLength, deleteOffset } = this.GetBackspaceInfo(col, charIndex, preloadedLine, previousLine);

        if (deletedText === null) {
            this.NotificationService.NewNotification({
                title: "Unable to backspace",
                kind: "Error",
                message: "Unable to find the deleted text.",
                ignore: true,
                options: [],
                time: new Date(),
            });
            return;
        }

        this.RecordDeletion(windowId, deletedText, charIndex - 1);

        if (window.selectedLine.col === 0) {
            const key = { windowId, contextId: window.contextId };
            const changes = this.updated.get(key) ?? [];

            changes.push({ offset: deleteOffset, remove: deleteLength });
            this.updated.set(key, changes);
            window.linesCount -= 1;

            await this.UpdateWindows_BackSpace(windowId, window.selectedLine.line - 1, window.selectedLine.text?.length ?? 0);
            return;
        }

        await this.UpdateWindowsLine(windowId, "", true);
    }

    private async HandleEnter(windowId: number, event: KeyboardEvent) {
        const window = this.windowStates.get(windowId);
        if (!window) return false;

        const line = window.selectedLine.line - 1;
        const charIndex = (window.selectedLine.offset ?? 0) + window.selectedLine.col;

        const key = { windowId, contextId: window.contextId };
        const changes = this.updated.get(key) ?? [];

        changes.push({ offset: charIndex, text: "\n" });
        this.updated.set(key, changes);
        this.AddPreloadedLine(window.selectedLine.line, window.selectedLine.col);
        window.linesCount += 1;

        await this.UpdateWindows_Enter(windowId, line);
    }

    private FileSaved = true;

    private UpdateWindows_Arrows(windowId: number, line: number, col: number, text: string, offset: number) {
        const windowState = this.windowStates.get(windowId);

        if (!windowState) return;

        windowState.selectedLine.col = col;
        windowState.selectedLine.line = line;
        windowState.selectedLine.text = text;
        windowState.selectedLine.offset = offset;

        // Update only to the current window.
        this.RenderService.editor.RenderCursor(windowId);
    }

    private async UpdateWindows_BackSpace(windowId: number, line: number, length: number) {
        const window = this.windowStates.get(windowId);
        if (!window) return;

        const windows = this.tab.GetWindowsByContext(window.contextId, windowId);
        let lineText = this.RenderService.editor.preLoaded.get(line) ?? "";;
        let col = length;

        if (window.selectedLine.col === 0) {
            const previousLine = this.RenderService.editor.preLoaded.get(line - 1) ?? "";

            this.InsertLineAt(line - 1, previousLine.length, lineText);
            this.RemovePreloadedLine(line);

            const updatedLine = this.RenderService.editor.preLoaded.get(line - 1) ?? "";
            col = Array.from(previousLine).length;
            lineText = updatedLine;
        }

        const offset = this.GetLineOffset(line - 1);
        const result = await this.ReTokenize(windowId);

        for (let i = 0; i < windows.length; i++) {
            const renderer = this.RenderService.GetEditor(windows[i]);
            const windowState = this.windowStates.get(windows[i]);

            if (!renderer) continue;
            if (!windowState) continue;

            for (const key of windowState.tokens.keys()) { if (key >= line - 1) windowState.tokens.delete(key); }
            for (const key of windowState.lineStates.keys()) { if (key >= line - 1) windowState.lineStates.delete(key); }

            windowState.selectedLine.line--;
            windowState.selectedLine.col = col;

            await renderer.RenderEditor(windows[i], result.registered, result.totalLines, result.startLine, result.endLine, true);
            windowState.selectedLine.text = lineText;
            windowState.selectedLine.offset = offset;
        }
    }

    private async UpdateWindows_Enter(windowId: number, line: number) {
        const window = this.windowStates.get(windowId);
        if (!window) return;

        const windows = this.tab.GetWindowsByContext(window.contextId, windowId);

        const lineText = this.RenderService.editor.preLoaded.get(line) ?? "";
        const offset = this.GetLineOffset(line);

        for (let i = 0; i < windows.length; i++) {
            const renderer = this.RenderService.GetEditor(windows[i]);
            const windowState = this.windowStates.get(windows[i]);

            if (!renderer || !windowState) continue;

            for (const key of windowState.tokens.keys()) {
                if (key >= line) windowState.tokens.delete(key);
            }

            for (const key of windowState.lineStates.keys()) {
                if (key >= line) windowState.lineStates.delete(key);
            }

            const result = await this.ReTokenize(windows[i]);
            windowState.selectedLine.line++;
            windowState.selectedLine.col = 0;
            windowState.selectedLine.text = lineText;
            windowState.selectedLine.offset = offset;

            await renderer.RenderEditor(windows[i], result.registered, result.totalLines, result.startLine, result.endLine);
        }
    }

    private async UpdateWindowsLine(windowId: number, key: string, deleteAt = false) {
        const window = this.windowStates.get(windowId);
        if (!window) return;

        const windows = this.tab.GetWindowsByContext(window.contextId, windowId);
        const pos = this.windowStates.get(windowId)?.selectedLine;
        const lineElement = await this.RenderService.editor.RenderModifiedLines(windowId, key, deleteAt, pos); 

        if (!lineElement) return;

        for (let i = 0; i < windows.length; i++) {
            const windowState = this.windowStates.get(windows[i]);
            const renderer = this.RenderService.GetEditor(windows[i]);
            if (!renderer || !pos || !windowState || windows[i] === windowId) continue;

            const line = renderer.GetVisibleLine(pos.line - 1);
            const clonedLine = lineElement.cloneNode(true) as HTMLDivElement;

            line?.replaceWith(clonedLine);
            renderer.SetVisibleLine(pos.line - 1, clonedLine);
        }
    }

    private UserInput(windowId: number) {
        if (!this.currentWidow || !this.scroll) { return; }

        const window = this.windowStates.get(windowId);
        const windowSide = this.windows.get(windowId);
        if (!window || !windowSide) return;

        this.undoBtn?.addEventListener("click", (event: MouseEvent) => {
            this.HandleUndo(windowId);
        });

        this.redoBtn?.addEventListener("click", (event: MouseEvent) => {
            this.HandleRedo(windowId);
        });

        this.currentWidow.addEventListener("keydown", async  (event: KeyboardEvent) => {
            this.ResetCaretBlink();

            const isTyping = event.key.length === 1 && !event.ctrlKey && !event.metaKey;

            switch (true) {
                case event.ctrlKey && event.key.toLowerCase() === "s": this.fileManager.SaveFile(windowId, window.contextId, false, false); return;
                case event.ctrlKey && event.key.toLowerCase() === "z": this.CommitEdit(windowId); this.HandleUndo(windowId); return;
                case event.ctrlKey && event.key.toLowerCase() === "y": this.CommitEdit(windowId); this.HandleRedo(windowId); return;
            }

            if (!allowedKeys.includes(event.key) && !isTyping) return;

            event.preventDefault();

            if (await this.HandleArrows(windowId, event.key)) {
                this.CommitEdit(windowId);
                return;
            }

            const offset = (window.selectedLine.offset ?? 0) + window.selectedLine.col;
            switch (event.key) {
                case " ": await this.UpdateWindowsLine(windowId, " "); this.RecordTyping(windowId, " ", offset); this.CheckSaveState(windowId); return;
                case "Tab": await this.UpdateWindowsLine(windowId, "    "); this.RecordTyping(windowId, "    ", offset); this.CheckSaveState(windowId); return;
                case "Backspace": await this.HandleBackSpace(windowId, event); this.CheckSaveState(windowId); return;
                case "Enter":this.CommitEdit(windowId);  await this.HandleEnter(windowId, event); this.CheckSaveState(windowId); return;
                default: if (event.key.length > 1) return; break;
            }

            this.RecordTyping(windowId, event.key, offset);
            if (this.FileSaved) { this.OnFileUnsave?.(window.contextId); this.FileSaved = false; } // Small check so it doesn't spam the callback.

            this.UpdateWindowsLine(windowId, event.key);
        });

        this.currentWidow.addEventListener("mousedown", async (event: MouseEvent) => {
            const target = event.target;

            if (!(target instanceof HTMLElement)) return;

            const lineElement = target.closest<HTMLElement>(".editor-line");
            if (!lineElement) return;

            const line = Number(lineElement.dataset.line);
            if (!Number.isFinite(line)) return;

            const rect = lineElement.getBoundingClientRect();
            const style = getComputedStyle(lineElement);

            const paddingLeft = parseFloat(style.paddingLeft) || 0;
            const x = event.clientX - rect.left - paddingLeft;

            const lineText = this.RenderService.editor.preLoaded.get(line) ?? "";
            const column = Math.max(0, Math.min(lineText.length, Math.round(x / this.charWidth)));

            window.selectedLine.line = line + 1;
            window.selectedLine.col = column;
            window.selectedLine.text = lineText;
            window.selectedLine.offset = this.GetLineOffset(line);

            this.RenderService.editor.RenderCursor(windowId);
        });

        const renderer = this.RenderService.GetEditor(windowId);

        windowSide.editorScroll.addEventListener("scroll", async () => {
            await renderer?.HandleScroll(windowId);
        });
    }

    public async GetCapturesForLine(windowId: number, line: number, lineText: string): Promise<SyntaxCapture[]> {        
        const window = this.windowStates.get(windowId);
        if (!window) return [];

        let captures = window.tokens.get(line);

        if (captures === undefined) {
            const previousState = line === 0 ? vscodeTextmate.INITIAL : window.lineStates.get(line - 1) ?? vscodeTextmate.INITIAL;
            const result = this.textMate.tokenizeLine(lineText, previousState);

            captures = result.tokens.map(token => ({
                name: token.cssClass,
                cssClass: token.cssClass,
                text: lineText.slice(token.startIndex, token.endIndex),
                startIndex: token.startIndex,
                endIndex: token.endIndex,
                line,
            }));

            window.tokens.set(line, captures);
            window.lineStates.set(line, result.state);
        }

        return captures;
    }

    public CreateLineNumber(windowId: number, line: number): HTMLDivElement | null {
        const window = this.windowStates.get(windowId);
        if (!window) return null;

        const number = document.createElement("div");

        number.textContent = String(line + 1);
        number.dataset.line = String(line);
        number.classList.toggle("active-line-number", line + 1 === window.selectedLine.line);

        return number;
    }

    private async ReTokenize(windowId: number): Promise<RegisteredLines> {
        const window = this.windowStates.get(windowId);
        if (!window) return { registered: new Map(), totalLines: 0, startLine: 0, endLine: 0 };
        if (!this.scroll) return { registered: new Map(), totalLines: 0, startLine: 0, endLine: 0 };

        const lineHeight = 21;
        const extraLines = 30;
        const totalLines = window.linesCount;

        const firstVisibleLine = Math.floor(this.scroll.scrollTop / lineHeight);
        const visibleCount = Math.ceil(this.scroll.clientHeight / lineHeight);

        const startLine = Math.max(0, firstVisibleLine - extraLines);
        const endLine = Math.min(totalLines, firstVisibleLine + visibleCount + extraLines);
        let checkpoint = startLine - 1;

        while (checkpoint >= 0 && !window.lineStates.has(checkpoint)) checkpoint--;

        let previousState = checkpoint >= 0 ? window.lineStates.get(checkpoint)! : vscodeTextmate.INITIAL;
        const registered = new Map<number, string>();
        const linesText = Array.from({ length: endLine - checkpoint - 1 }, (_, i) => this.RenderService.editor.preLoaded.get(checkpoint + 1 + i) ?? "");
        
        for (const [i, lineText] of linesText.entries()) {
            const line = checkpoint + 1 + i;
            const result = this.textMate.tokenizeLine(lineText, previousState);

            previousState = result.state;

            window.tokens.set(line, result.tokens.map(token => ({
                name: token.cssClass,
                cssClass: token.cssClass,
                text: lineText.slice(token.startIndex, token.endIndex),
                startIndex: token.startIndex,
                endIndex: token.endIndex,
                line,
            })));

            window.lineStates.set(line, result.state);

            if (line >= startLine) registered.set(line, lineText);
        }

        return { registered, totalLines, startLine, endLine };
    }
        

    public async Insert(windowId: number, current: string) {
        const window = this.windowStates.get(windowId);
        if (!window) return;

        await this.apis.docuement.InsertText(windowId, window.contextId, await this.apis.docuement.GetCharCount(windowId, window.contextId), current);
    }

    public ResetEditor(windowId: number): void {
        const state = this.windowStates.get(windowId);
        const sideWindow = this.windows.get(windowId);
        const renderer = this.RenderService.GetEditor(windowId);

        if (!state || !sideWindow || !renderer) return;

        renderer.ClearVisibleLines();
        renderer.ClearVisibleSideBar();
        renderer.ClearSpaces();

        state.tokens.clear();
        state.lineStates.clear();
        state.selectedLine = { line: 1, col: 0, offset: 0, text: "" };

        this.apis.docuement.ResetDocuemnt(windowId);
        this.lineElement.textContent = "1";
        this.columnElement.textContent = "0";

        if (this.scrollFrame !== null) {
            cancelAnimationFrame(this.scrollFrame);
            this.scrollFrame = null;
        }

        this.lineEndingElement.textContent = "";
        this.encodingElement.textContent = "";
        this.languageElement.textContent = "";
        this.languageIconElement.removeAttribute("src");

        sideWindow.editorContent.replaceChildren();
        sideWindow.editorLines.replaceChildren();

        sideWindow.editorLines.style.transform = "translateY(0px)";

        sideWindow.editorScroll.scrollTop = 0;
        sideWindow.editorScroll.scrollLeft = 0;

        sideWindow.editorCaret.style.display = "none";
        sideWindow.editorCaret.style.left = "0px";
        sideWindow.editorCaret.style.top = "0px";

        state.selectedLineElement?.classList.remove("selected-line");
        state.selectedLineElement = null;

        state.activeLineNumber?.classList.remove("active-line-number");
        state.activeLineNumber = null;

        sideWindow.editorCurrentLine.replaceChildren();
    }

    public async CreateContext(windowId: number, id: number, language: string): Promise<void> {
        const window = this.windowStates.get(windowId);
        if (!window) return;

        const hasContext = await this.apis.docuement.HasContext(windowId, id);

        if (!hasContext) {
            await this.apis.docuement.NewContext(windowId, id);
        }

        window.contextId = id;
        await this.textMate.setLanguage(language);
        window.lineStates.clear();
        window.tokens.clear();
    }

    public async RemoveContext(windowId: number, id: number) {
        await this.apis.docuement.RemoveContext(windowId, id);
    }

    public async SwitchContext(windowId: number, id: number, language: string, icon: string, name: string, render = true): Promise<void> {
        const window = this.windowStates.get(windowId);
        if (!window || id < 0) return;

        const hasContext = await this.apis.docuement.HasContext(windowId, id);
        if (!hasContext) {
            await this.CreateContext(windowId, id, language);
        }

        window.contextId = id;
        await this.textMate.setLanguage(language);

        window.tokens.clear();
        window.lineStates.clear();
        
        this.SetFileInfo(windowId, id, icon, name);
        if (render) await this.RenderService.GetEditor(windowId)?.NewRender(windowId);
    }

    public async HasContext(windowId: number, id: number): Promise<boolean> {
        return await this.apis.docuement.HasContext(windowId, id);
    }

    public async GetSavedForContext(windowId: number, id: number) {
        return await this.apis.docuement.GetBufferText(windowId, id);
    }

    public async GetSaved(windowId: number, id: number) {
        return this.apis.docuement.GetText(windowId, id);
    }

    public IsSaved(id: number): boolean {
        return this.storage.is_saved(id);
    }

    public SetSaved(id: number) {
        this.storage.set_saved(id);
        this.OnFileSave?.(id);
        this.FileSaved = true;
    }

    public NewWindow(root: string, contextId: number, name: string, path: string) {
        OpenEditorWindow(root, contextId, name, path);
    }

    public NewRender(windowId: number) {
        const window = this.windowStates.get(windowId);
        if (!window) return;

        this.RenderService.editor.NewRender(windowId);
    }
    
    public async NewEditorWindow(windowId: number | null, side: EditorSide) {
        if (!this.windowsContainer) return;
        
        const window = this.windows.get(windowId ?? -1)?.window;
        const id = await this.apis.docuement.NewDocuement();
        const sideWindow = this.DomSerivce.CreateSideWindow(window as HTMLElement, this.windowsContainer, id, side);
        const handleInteraction = (event: Event) => {
            if (this.openedWindow !== id) {
                const fileName = this.explorer.GetElement(id)?.name;
    
                if (!fileName) return;
    
                this.SwitchContext(id, this.tab.GetSelectedFile(id) ?? -1, GetExtension(fileName), this.DomSerivce.GetFileIcon(fileName), fileName, false);
                this.SwitchWindow(id);
            }

            sideWindow.window.focus({ preventScroll: true });
        };

        sideWindow.window.addEventListener("pointerdown", handleInteraction);
        sideWindow.window.addEventListener("wheel", handleInteraction, { passive: true }); 

        this.windows.set(id, sideWindow);
        this.windowStates.set(id, {
            contextId: -1,
            selectedLine: { line: 1, col: 0 },
            tokens: new Map<number, SyntaxCapture[]>(),
            lineStates: new Map<number, vscodeTextmate.StateStack>(),
            activeLineNumber: null,
            selectedLineElement: null,
            linesCount: 0,
        });

        this.SwitchWindow(id);
        this.tab.NewTab(id, sideWindow.closeButton, sideWindow.moreButton, sideWindow.tabScroll, sideWindow.tabContainer, sideWindow.tabButtons);
        this.UserInput(id);
        return id;
    }

    public GetOpenWindowId() {
        return this.openedWindow;
    }
    
    public async SwitchWindow(id: number) {
        const sideWindow = this.windows.get(id);
        const window = this.windowStates.get(id)?.contextId ?? -1;
        if (!sideWindow) return;

        this.openedWindow = id;

        this.currentWidow = sideWindow.window;
        this.sideLines = sideWindow.editorLines;
        this.scroll = sideWindow.editorScroll;
        this.container = sideWindow.editorContent;
        this.currentLine = sideWindow.editorCurrentLine;
        this.caret = sideWindow.editorCaret;
        this.undoBtn = sideWindow.undoButton;
        this.redoBtn = sideWindow.redoButton;
        this.RenderService.ActivateEditor(id, this);
        this.tab.SwitchTabWindow(id, window);
    }


    public async RemoveEditorWindow(id: number): Promise<void> {
        const sideWindow = this.windows.get(id);
        if (!sideWindow) return;

        const wasActive = this.openedWindow === id;

        this.CommitEdit(id);
        await this.SyncChanges();

        const window = sideWindow.window;
        const parent = window.parentElement;

        this.DomSerivce.RemoveSplit(window, parent);

        this.windows.delete(id);
        this.windowStates.delete(id);

        if (!wasActive) { return; }

        const remainingIds = Array.from(this.windows.keys());

        if (remainingIds.length > 0) {
            this.SwitchWindow(remainingIds[remainingIds.length - 1]);
            return;
        }

        this.openedWindow = 0;
        this.currentWidow = null;
        this.sideLines = null;
        this.scroll = null;
        this.container = null;
        this.currentLine = null;
        this.caret = null;
        this.undoBtn = null;
        this.redoBtn = null;
    }

    public async SwapContext(from: number, to: number, id: number): Promise<void> {
        const window = this.windowStates.get(to);
        if (!window) return;

        try {
            await this.apis.docuement.SwapContext(from, to, id);
            window.contextId = id;

            return;
        } catch (error) {
            console.warn("SwapContext failed. Trying fallback:", error);
        }
    }
}