import { ExplorerModel, FileEntry } from "../module/Explorer.module";
import { FileManager } from "../services/FileManger.service";

export function ListenToOptions(entry: FileEntry, explorer: ExplorerModel, file: FileManager, popup: HTMLElement, closePopup: () => void, onExit: () => void): () => void {
    const cut = popup.querySelector<HTMLElement>("#cut");
    const copy = popup.querySelector<HTMLElement>("#copy");
    const paste = popup.querySelector<HTMLElement>("#paste");
    const newFile = popup.querySelector<HTMLElement>("#new-file");
    const newFolder = popup.querySelector<HTMLElement>("#new-folder");
    const openExplorer = popup.querySelector<HTMLElement>("#explorer");
    const openWindow = popup.querySelector<HTMLElement>("#new-window");
    const deleteElement = popup.querySelector<HTMLElement>("#delete");
    const renameElement = popup.querySelector<HTMLElement>("#rename");

    if (!cut) throw new Error("#cut element not found");
    if (!copy) throw new Error("#copy element not found");
    if (!paste) throw new Error("#paste element not found");
    if (!newFile) throw new Error("#new-file element not found");
    if (!newFolder) throw new Error("new-folder element not found");
    if (!openExplorer) throw new Error("explorer element not found");
    if (!openWindow) throw new Error("open-window element not found")
    if (!deleteElement) throw new Error("deleteElement element not found");
    if (!renameElement) throw new Error("renameElement element not found");

    let unlistened = false;
    let processingPaste = false;

    const exit = (): void => {
        if (unlistened) return;

        cleanup();
        closePopup();
        onExit();
    };

    const CheckPasted = async (): Promise<void> => {
        const hasSubFolder = await file.clipBoard.InSubFolder(entry.id ?? -1);
        const hasMoved = !(await file.clipBoard.getMoved());
        const hasSameName = await file.HasElements(entry.id ?? 0);

        if (hasSubFolder || hasMoved || hasSameName) {
            paste.style.opacity = "0.6";
            file.clipBoard.pasteAvaiable(false);
            return;
        }

        file.clipBoard.pasteAvaiable(true);
        paste.style.opacity = "1";
    };

    const handleCutClick = async (): Promise<void> => {
        if (unlistened) return;
        
        file.clipBoard.CutElements();
        exit();
    };

    const handleCopyClick = async (): Promise<void> => {
        if (unlistened) return;
        
        file.clipBoard.CopyElements();
        exit();
    };

    const handlePasteClick = async (): Promise<void> => {
        if (unlistened || processingPaste) return;
        if (!file.clipBoard.pasteAvaiable()) { return; }

        file.HandlePaste(entry.id ?? 0);
        exit();
    };
    
    const handleNewFile = async(): Promise<void> => {
        if (unlistened) return;
        explorer.HandleCreateFile(entry.id ?? 0);
        exit();
    }

    const handleNewFolder = async (): Promise<void> => {
        if (unlistened) return;

        explorer.HandleCreateFolder(entry.id ?? 0);
        exit();
    }

    const handleExplorer = async (): Promise<void> => {
        if (unlistened) return;
        explorer.OpenExplorer(entry.id ?? 0);
        exit();
    }

    const handleOpenWindow = async (): Promise<void> => {
        if (unlistened) return;
        explorer.NewWindow(entry.id ?? 0);
        exit();
    }

    const handleDelete = async (): Promise<void> => {
        if (unlistened) return;

        explorer.DeleteElement();
        exit();
    };

    const handleReName = async (): Promise<void> => {
        if (unlistened) return;

        console.log(`Id: ${entry.id}`);

        explorer.HandleRename(entry.id ?? 0);
        exit();
    }

    const handleOutsideClick = (event: MouseEvent): void => {
        if (unlistened) return;

        if (!popup.contains(event.target as Node)) {
            exit();
        }
    };

    const handleEscape = (event: KeyboardEvent): void => {
        if (event.key === "Escape") {
            exit();
        }
    };

    const cleanup = (): void => {
        if (unlistened) return;
        unlistened = true;

        cut.removeEventListener("click", handleCutClick);
        copy.removeEventListener("click", handleCopyClick);
        paste.removeEventListener("click", handlePasteClick);
        newFile.removeEventListener("click", handleNewFile);
        newFolder.removeEventListener("click", handleNewFolder);
        openWindow.removeEventListener("click", handleOpenWindow);
        openExplorer.removeEventListener("click", handleExplorer);
        deleteElement.removeEventListener("click", handleDelete);
        renameElement.removeEventListener("click", handleReName);
        document.removeEventListener("click", handleOutsideClick);
        document.removeEventListener("keydown", handleEscape);
    };

    void CheckPasted();

    cut.addEventListener("click", handleCutClick);
    copy.addEventListener("click", handleCopyClick);
    paste.addEventListener("click", handlePasteClick);
    newFile.addEventListener("click", handleNewFile);
    newFolder.addEventListener("click", handleNewFolder);
    openWindow.addEventListener("click", handleOpenWindow);
    openExplorer.addEventListener("click", handleExplorer);
    deleteElement.addEventListener("click", handleDelete);
    renameElement.addEventListener("click", handleReName);

    document.addEventListener("click", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return cleanup;
}