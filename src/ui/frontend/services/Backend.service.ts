import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { ChangePosition } from "../module/Editor.module";

export type FileType =  "Unknown" | "File" | "Directory";
export interface Package {
    text: string;
    endPosition: number;
    end: boolean;
    encoding: string;
}

export type RustFileEntry = {
    name: string;
    kind: "Unknown" | "File" | "Directory";
};

export interface ExplorerFsEvent {
    kind: string;
    paths: string[];
}

export class Docuement {
    public async NewDocuement(): Promise<number> { return await invoke<number>("new_document"); }
    public async RemoveDocuement(documentId: number) { return await invoke("remove_document", { documentId }); }
    
    public async NewContext(documentId: number, contextId: number) { return await invoke("new_context", { documentId, contextId }); }
    public async RemoveContext(documentId: number, contextId: number) { return await invoke("remove_context", { documentId, contextId }); }
    public async HasContext(documentId: number, contextId: number): Promise<boolean> { return await invoke<boolean>("has_context", { documentId, contextId }); }
    public async SwapContext(from: number, to: number, id: number): Promise<void> { await invoke("swap_context", { from, to, id }); }
    public async HasOpened(contextId: number): Promise<boolean> { return await invoke<boolean>("has_opened", { contextId })}

    public async InsertText(documentId: number, contextId: number, offset: number, text: string) { return await invoke("insert_text", { documentId, contextId, offset, text }); }
    public async RemoveText(documentId: number, contextId: number, offset: number, length: number) { return await invoke("remove_text", { documentId, contextId, offset, length }); }
    public async GetText(documentId: number, contextId: number): Promise<string> { return await invoke<string>("get_text", { documentId, contextId }); }

    public async GetCharCount(documentId: number, contextId: number): Promise<number> { return await invoke<number>("char_count", { documentId, contextId }); }
    public async GetChar(documentId: number, contextId: number, charIndex: number): Promise<string | null> { return await invoke<string | null>("get_char", { documentId, contextId, charIndex }); }
    public async GetLineContent(documentId: number, contextId: number, lineIndex: number): Promise<string | null> { return await invoke<string | null>("get_line_content", { documentId, contextId, lineIndex }); }
    public async GetPosition(documentId: number, contextId: number, offset: number): Promise<[number, number]> { return await invoke<[number, number]>("get_position", { documentId, contextId, charIndex: offset }); }
    public async GetRange(documentId: number, contextId: number, start: number, end: number): Promise<string> { return await invoke<string>("get_range", { documentId, contextId, start, end }); }
    public async GetLine(documentId: number, contextId: number, line: number): Promise<string | null> { return await invoke<string | null>("get_line", { documentId, contextId, line }); }
    public async GetLines(documentId: number, contextId: number, start: number, end: number): Promise<string[]> { return await invoke<string[]>("get_lines", { documentId, contextId, start, end }); }
    public async GetLineCount(documentId: number, contextId: number): Promise<number> { return await invoke<number>("line_count", { documentId, contextId }); }
    public async LineToChar(documentId: number, contextId: number, lineIndex: number): Promise<number> { return await invoke<number>("line_to_char", { documentId, contextId, lineIndex }); }
    public async CharToLine(documentId: number, contextId: number, charIndex: number): Promise<number> { return await invoke<number>("char_to_line", { documentId, contextId, charIndex }); }
    public async SyncChanges(documentId: number, contextId: number, changes: ChangePosition[]): Promise<void> { return await invoke("update_changes", { documentId, contextId, changes }); }

    public async ResetDocuemnt(documentId: number): Promise<void> { await invoke("reset_document", { documentId }); }
    public async GetBufferText(documentId: number, contextId: number): Promise<string> { return await invoke<string>("get_buffer_text", { documentId, contextId }); }
    public async GetEnCoding(documentId: number, contextId: number): Promise<string> { return await invoke<string>("get_encoding", { documentId, contextId }); }
    public async GetLineEnding(documentId: number, contextId: number): Promise<string> { return await invoke<string>("get_line_ending", { documentId, contextId }); }
    public async SetEncoding(contextId: number, encoding: string): Promise<void> { return await invoke("set_encoding", { contextId, encoding }); }
}

export class Directory {
    public async NewFileId(parentId: number | null, parentPath: string | null, name: string, window: String): Promise<number> { return await invoke<number>("new_file_id", { parentId, parentPath, name, window }); }
    public async NewFilesId(parentId: number | null, parentPath: string | null, names: string[], count: number, window: String): Promise<number[]> { return await invoke<number[]>("new_file_ids", { parentId, parentPath, names, count, window }); }
    public async ResetDirectory(window: String): Promise<void> { return await invoke("reset_directory", { window }); }
}

export class BackendAPI {
    private watcherUnlisten?: UnlistenFn;
    public docuement = new Docuement();
    public directory = new Directory();

    public async ReadFile(path: string, lastPosition: number, load: number): Promise<Package> {
        return invoke<Package>("read_file", {
            path,
            lastPosition,
            load
        });
    }

    public async SaveFile(path: string, content: string, asExt = false): Promise<void> {
        await invoke("save_file", {
            path,
            content,
            asExt
        });
    }

    public async CreateFolder(parentPath: string, name: string): Promise<void> {
        await invoke("create_folder", {
            parentPath,
            name
        });
    }

    public async CreateFile(parentPath: string, name: string): Promise<void> {
        await invoke("create_file", {
            parentPath,
            name
        });
    }

    public async RestoreElement(path: string) {
        await invoke("restore_element", { path });
    }

    public async LaunchTerminal(path: string, limit: number): Promise<number> {
        return invoke<number>("launch_terminal", {
            path,
            limit
        });
    }

    public async ExecuteCommand(terminalId: number, command: string): Promise<void> {
        return invoke("execute_command", { terminalId, command });
    }

    public async OnTerminalOutput(callback: (terminalId: number, output: string) => void): Promise<UnlistenFn> {
        return listen<{ terminal_id: number; output: string; }>("terminal-output", (event) => { 
            callback(event.payload.terminal_id, event.payload.output); 
        });
    }


    public async OnTerminalError(callback: (terminalId: number, output: string) => void): Promise<UnlistenFn> {
        return listen<{ terminal_id: number; output: string; }>("terminal-error", (event) => {
            callback(event.payload.terminal_id, event.payload.output);
        });
    }

    public async OnTerminalCommandComplete(callback: (terminalId: number) => void): Promise<UnlistenFn> {
        return listen<{ terminal_id: number; }>("terminal-command-complete", (event) => {
            callback(event.payload.terminal_id);
        });
    }

    public async WriteFileClipboard(payload: string): Promise<void> {
        await invoke("write_file_clipboard", {
            payload,
        });
    }

    public async ReadFileClipboard(): Promise<string | null> {
        return invoke<string | null>("read_clipboard");
    }

    public async MoveFolder(from: string, to: string): Promise<void> {
        return invoke("move_folder", {
            from,
            to,
        })
    }

    public async RenameElement(path: string, newName: string): Promise<void> {
        await invoke<void>("rename_element", {
            path,
            newName
        });
    }

    public async OpenExplorer(path: string): Promise<void> {
        return invoke("open_in_explorer", { path });
    }

    public async DeleteElement(path: string): Promise<void> {
        return invoke("delete_element", { path });
    }

    
    public OpenDirectory(path: string, limit: number | null, start_from: number = 0): Promise<RustFileEntry[]> {
        if (limit === null) {
            return invoke<RustFileEntry[]>("scan_directory", {
                path,
                startFrom: start_from
            });
        }

        return invoke<RustFileEntry[]>("scan_directory", {
            path,
            limit,
            startFrom: start_from
        });
    }

    public GetType(paths: string[]): Promise<FileType[]> {
        return invoke("get_type", {
            paths
        });
    }

    public MoveElements(paths: string[], to: string) {
        return invoke("move_elements", {
            paths, 
            to,
        });
    }

    public CopyElements(paths: string[], to: string) {
        return invoke("copy_elements", {
            paths,
            to,
        })
    }

    
    public OpenFile(path: string): Promise<string | null> {
        return invoke("open_file", { path });
    }

    public OpenFolder(path: string): Promise<string | null> {
        return invoke("open_folder", { path });
    }

    public NewFile(path: string): Promise<string | null> {
        return invoke("new_file", { path });
    }

    public NewWindow(path = ""): Promise<void> {
        return invoke("new_window", { path });
    }

    public async GetRecent(): Promise<Record<string, { Date: string }>> {
        const json = await invoke<string>("get_recent");
        return JSON.parse(json);
    }

    public WriteRecent(path: string, date: string): Promise<void> {
        return invoke("write_recent", { path, date });
    }

    public RemoveRecent(path: string) {
        return invoke("remove_recent", { path });
    }

    public async StartWatcher(path: string, onChange: (event: ExplorerFsEvent) => void): Promise<void> {
        this.watcherUnlisten?.();
        this.watcherUnlisten = await listen<ExplorerFsEvent>("explorer-watchdog", (event) => onChange(event.payload));

        await invoke("start_explorer_watch", { path });
    }

    public async StopWatcher(): Promise<void> {
        await invoke("stop_explorer_watch");

        this.watcherUnlisten?.();
        this.watcherUnlisten = undefined;
    }
}