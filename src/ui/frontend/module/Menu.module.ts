import { TabModel } from "./Tab.module";
import { ExplorerModel, GetName } from "./Explorer.module";
import { BackendAPI } from "../services/Backend.service";
import { DomService } from "../services/Dom.service";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ProviderService } from "../services/Provider.service";
import { FileManager } from "../services/FileManger.service";
import { NotificationService } from "../services/Notification.service";
import { EditorModel } from "./Editor.module";

interface Recent {
    path: string,
    text: string,
    current: number,
}

export interface RecentElement {
    element: HTMLElement, 
    sperator?: HTMLElement,
    lable: HTMLElement,
}

export class MenuModel {
    private path: string;
    private selected_path: string;

    private NotificationService: NotificationService;
    private menuRecentbtn!: RecentElement | null;
    private recentSeparator: HTMLElement | null = null;
    private menuPopup!: HTMLElement;
    private menu: HTMLElement;
    private editor: EditorModel;
    private explorer: ExplorerModel;
    private apis: BackendAPI;
    private tab: TabModel;
    private dom: DomService
    private recent!: HTMLElement | null;
    private recent_more!: HTMLElement | null;
    private rendered_recents: RecentElement[] = [];
    private recentList: Recent[] = [];
    private isMenuOpen = false;
    private isMoreRecentOpen = false;
    private menuWidth = 0;
    private provider: ProviderService;
    private fileManager: FileManager;

    constructor(menu: HTMLElement, explorer: ExplorerModel, tab: TabModel, dom: DomService, path: string, editor: EditorModel, provider: ProviderService, fileManager: FileManager, notification: NotificationService) {
        this.path = path;
        this.selected_path = "";
        this.menu = menu;
        this.dom = dom;
        this.explorer = explorer;
        this.tab = tab;
        this.provider = provider;
        this.fileManager = fileManager;
        this.NotificationService = notification;
        this.editor = editor;
        this.apis = new BackendAPI();

        this.EventInput();
    }

    private EventInput() {
        this.menu.addEventListener("mousedown", async (event: MouseEvent) => {
            if (this.isMenuOpen) { this.CloseMenu(); return; }

            const target = event.target as HTMLElement;
            const menuIcon = target.closest("#menu");

            if (menuIcon instanceof HTMLElement) {
                const rect = menuIcon.getBoundingClientRect();

                this.isMenuOpen = true;
                await this.provider.ShowMenu(rect.left, rect.bottom, this, 
                    (element: HTMLElement) => { this.menuPopup = element; }, 
                    (size: number) => { this.menuWidth = size }, 
                    () => { this.CloseMenu() 
                });
            }
        });
    }
    
    private CloseMenu() {
        this.recent?.remove();
        this.recent_more?.remove();        
        this.menuPopup.remove();

        this.recent = null;
        this.recent_more = null;
        this.isMenuOpen = false;
    }

    private OpenFolder(path: string) {        
        const folderName = GetName(path);

        this.apis.WriteRecent(path, Math.floor(Date.now() / 1000).toString());
        this.explorer.ResetExplorer();
        this.tab.ResetTab();
        this.dom.ResetDom();

        this.explorer.setPath(path);
        this.explorer.addProject(path, {
            name: folderName,
            kind: "Directory",
            parent: null,
            path: path,
            is_open: false,
        });

        this.explorer.UpdateExplorer();
    }

    public async HandleOpenFile() {
        const path = await this.apis.OpenFile(this.path);

        if (!path) return;

        const fileName = GetName(path);
        if (this.tab.HasElementByPath(this.editor.GetOpenWindowId(), path)) { return; }

        const id = await this.explorer.RegisterFile(fileName, path);

        this.fileManager.OpenFile(this.editor.GetOpenWindowId(), id);
        this.tab.OpenTab(this.editor.GetOpenWindowId(), id);
    }

    public async HandleOpenFolder() {
        const path = await this.apis.OpenFolder(this.path);

        if (!path) return; 

        this.OpenFolder(path);
    }

    public async HandleNewFile() {
        const path = await this.apis.NewFile(this.path);
        
        if (!path) return; 

        const fileName = GetName(path);
        if (this.tab.HasElementByPath(this.editor.GetOpenWindowId(), path)) { return; }
        
        const id = await this.explorer.RegisterFile(fileName, path);
        
        this.fileManager.OpenFile(this.editor.GetOpenWindowId(), id);
        this.tab.OpenTab(this.editor.GetOpenWindowId(), id);
    }

    public async HandleNewWindow() {
        this.apis.NewWindow();
    }

    public async HandleSave() {
        this.fileManager.SaveFile(this.editor.GetOpenWindowId(), null);
    }

    public async HandleSaveAll() {
        this.tab.CloseAllTabs(this.editor.GetOpenWindowId(), true);
    }

    public async HandleSaveAs() {
        this.fileManager.SaveFile(this.editor.GetOpenWindowId(), null, true);
    }

    public async HandleExit(save = false) {
        if (save) {
            await this.HandleSaveAll();
        }

        await getCurrentWindow().close();
    }

    public async HandleRecent(x: number, y: number) {
        if (this.recent) {
            this.recent.remove();
        }
        this.recent = null;

        this.rendered_recents = [];
        this.recentList = [];
        this.isMoreRecentOpen = false;
        this.menuRecentbtn = null;
        this.recentSeparator?.remove();
        this.recentSeparator = null;
        this.recent = await this.provider.ShowRecent(x, y, this.menuWidth);
    
        const recent = await this.apis.GetRecent();

        for (const [path, info] of Object.entries(recent as Record<string, { Date: string }>)) {
            const date = new Date(Number(info.Date) * 1000);
            const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
            const now = new Date();
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const diff = Math.floor((today.getTime() - target.getTime()) / 86400000);

            switch (true) {
                case diff === 0: this.recentList.push({ path, text: "Today", current: 1 }); break;
                case diff === 1: this.recentList.push({ path, text: "Yesterday", current: 2 }); break;
                case diff > 1 && diff < 7: this.recentList.push({ path, text: "Last Week", current: 3 }); break;
                case date.getMonth() === now.getMonth() - 1 && date.getFullYear() === now.getFullYear():
                case now.getMonth() === 0 && date.getMonth() === 11 && date.getFullYear() === now.getFullYear() - 1: this.recentList.push({ path, text: "Last Month", current: 4 }); break;
                case date.getFullYear() === now.getFullYear() - 1: this.recentList.push({ path, text: "Last Year", current: 5 }); break;
            }
        }

        const displayedRecents = this.recentList.slice(0, 3);

        for (const recent of displayedRecents) {
            const result = this.provider.AddRecent(this.recent, recent.path, recent.text, true);
            if (result?.element) { this.rendered_recents.push(result); }
        }

        this.menuRecentbtn = this.provider.AddRecent(this.recent, "More recents...", "", false, true) ?? null;
        this.recent.addEventListener("mousedown", async (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            const selection = target.closest(".selection") as HTMLElement | null;
            const path = selection?.dataset.path;
            const more = target.closest(".selection-shortcut-icon") as HTMLElement | null;

            if (selection?.id === "more_recent") {
                event.stopPropagation();

                if (!this.recent) { 
                    this.NotificationService.NewNotification({
                        title: "Unable to open recent",
                        kind: "Error",
                        message: "Unable to find the recent UI element.",
                        ignore: true,
                        time: new Date(),
                        options: [{
                            text: "Refresh Window",
                            task: () => window.location.reload(),
                        }],
                    });
                    return; 
                }

                if (!this.menuRecentbtn) {
                    this.NotificationService.NewNotification({
                        title: "Unable to open recent options.",
                        kind: "Error",
                        message: "Unable to find the recent options UI element.",
                        ignore: true,
                        time: new Date(),
                        options: [{
                            text: "Refresh Window",
                            task: () => window.location.reload(),
                        }],
                    });
                    return; 
                }

                if (this.isMoreRecentOpen) {
                    this.menuRecentbtn.lable.textContent = "More recent...";

                    for (const removed of this.rendered_recents.splice(3)) {
                        removed.element.remove();
                        if (removed.sperator) { removed.sperator.remove(); }
                    }

                    this.isMoreRecentOpen = false;
                    return;
                }
    
                this.menuRecentbtn.lable.textContent = "Show less";                
                this.isMoreRecentOpen = true;

                for (const recent of this.recentList.slice(3)) {
                    const result = this.provider.AddRecent(this.recent, recent.path, recent.text, true, false, this.menuRecentbtn?.element);

                    if (result?.element) { this.rendered_recents.push(result); }
                }
                return;
            }

            if (more?.dataset.type === "more") {
                event.stopPropagation();

                const selection = more.closest(".selection") as HTMLElement | null;
                const path = selection?.dataset.path;
                const x = this.recent?.getBoundingClientRect().left ?? 0;
                const y = selection?.getBoundingClientRect().top ?? 0;
                const width = this.recent?.getBoundingClientRect().width ?? 0;
                const selectedElement = selection;
        
                if (this.recent_more && this.selected_path === path) {
                    this.recent_more.remove();
                    this.recent_more = null;

                    return;
                }

                this.selected_path = path ?? "";
                const recent_more = await this.provider.ShowMore_Recent(path ?? "", width, x, y);

                if (!recent_more) return;

                this.recent_more = recent_more;
                this.recent_more?.addEventListener("mousedown", async (event: MouseEvent) => {
                    event.stopPropagation();

                    const target = event.target as HTMLElement;
                    const action = target.closest(".selection") as HTMLElement | null;

                    if (!action) return;

                    switch (action.id) {
                        case "open":  this.OpenFolder(this.selected_path); this.CloseMenu(); break;
                        case "copy": await navigator.clipboard.writeText(this.selected_path); break;
                        case "new_window": this.apis.NewWindow(this.selected_path); break;
                        case "explorer": this.apis.OpenExplorer(this.selected_path); break;
                        case "delete":
                            this.provider.ShowWarning(() => { return; }, () => { 
                                this.apis.DeleteElement(this.selected_path).catch(() => { return; });
                                this.provider.RemoveRecent(selectedElement);
                                this.apis.RemoveRecent(path ?? "");
                                this.recent_more?.remove();
                            });
                        break;

                        case "more": break;
                    }
                });
                return;
            }
            
            if (!path) { return; }
            this.OpenFolder(path);
        });
    }
}