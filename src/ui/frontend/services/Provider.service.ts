import { ExplorerModel } from "../module/Explorer.module";
import { FetchAsset } from "../../assets";
import { ListenToMenu } from "../packages/Menu.component";
import { MenuModel, RecentElement } from "../module/Menu.module";
import { FileManager } from "./FileManger.service";
import { Notification, NotificationService } from "./Notification.service";
import { event } from "@tauri-apps/api";

export enum MenuClickType {
    Right_Click = 1 << 0,
    Left_Click = 1 << 1,
    Middle_Click = 1 << 2,
    Allow_All = 7
}

export enum MenuTriggerType {
    Click = 1 << 0,
    MouseDown = 1 << 1,
    Hold = 1 << 2,
    Allow_All = 7
}

export enum MenuSides {
    X_Side,
    Y_Side,    
}

export interface MenuButton {
    name?: string;
    icon?: string;
    shortcut?: string;

    id?: string;
    task?: () => void;

    clickType: MenuClickType;
    triggerType: MenuTriggerType;

    holdAmount?: number;
    separator?: boolean;
    disable: boolean;
}

export interface MenuOptions {
    y?: number, 
    x?: number,
    allowPosition?: MenuSides;
    parent?: HTMLElement;

    buttons: MenuButton[];
}

export class ProviderService {
    private model!: ExplorerModel;
    private fileManager!: FileManager;
    private NotificationService!: NotificationService;
    private callbacks = new Map<number | string, () => void>();
    private eventIds = 0;
    
    public SetNotification(notification: NotificationService) { this.NotificationService = notification; } 
    public SetModel(model: ExplorerModel) { this.model = model; }
    public SetManager(model: FileManager) { this.fileManager = model; }

    private newEventId() {
        this.eventIds++;

        return this.eventIds;
    }
    
    private GetClickType(event: MouseEvent): MenuClickType | undefined {
        switch (event.button) {
            case 0: return MenuClickType.Left_Click;
            case 1: return MenuClickType.Middle_Click;
            case 2: return MenuClickType.Right_Click;
        }
    }

    private GetTriggerType(event: string) {
        switch (event) {
            case "click": MenuTriggerType.Click; break;
            case "hold": MenuTriggerType.Hold; break;
            case "mousedown": MenuTriggerType.MouseDown; break;
        }
    }

    private holdTimer?: ReturnType<typeof setTimeout>;

    private HandleHoldEvent(event: MouseEvent) {
        const target = (event.target as HTMLElement).closest(".selection");

        if (!(target instanceof HTMLElement)) return;
        if (Number(target.dataset.triggerType) !== MenuTriggerType.Hold) return;

        const clicked = this.GetClickType(event);
        const allowed = Number(target.dataset.clickType);
        const eventId = target.dataset.eventId;

        if (clicked === undefined || !(allowed & clicked)) return;
        if (!eventId) return;

        const holdAmount = Number(target.dataset.holdAmount) || 1000;

        this.holdTimer = setTimeout(() => { this.callbacks.get(eventId)?.(); }, holdAmount);
    }

    private HandleMenuEvent(event: MouseEvent, trigger: MenuTriggerType) {
        const target = (event.target as HTMLElement).closest(".selection");

        if (!(target instanceof HTMLElement)) return;
        if (Number(target.dataset.triggerType) !== trigger) return;

        const clicked = this.GetClickType(event);
        const allowed = Number(target.dataset.clickType);
        const eventId = target.dataset.eventId;

        if (clicked === undefined || !(allowed & clicked)) return;
        if (!eventId) return;

        this.callbacks.get(eventId)?.();
    }

    public async CreateMenu(menu: MenuOptions): Promise<HTMLElement> {
        const container = menu.parent ?? document.body;
        const popup = document.createElement("div");

        popup.className = "popup file-popup";
        popup.style.position = "fixed";

        if (menu.y !== undefined) { popup.style.top = `${menu.y}px`; }
        if (menu.x !== undefined) { popup.style.left = `${menu.x}px`; }

        for (const btn of menu.buttons) {
            const element = document.createElement("div");
            const icon = document.createElement("img");
            const name = document.createElement("span");
            const shortcut = document.createElement("span");
            
            if (btn.separator) { element.className = "separator"; popup.appendChild(element); continue; }
            element.className = "selection no_drag";
            element.dataset.eventId = String(btn.id);
            element.dataset.triggerType = String(btn.triggerType);
            element.dataset.clickType = String(btn.clickType);

            icon.className = "selection-icon";
            name.className = "selection-text";
            shortcut.className = "selection-shortcut";

            icon.src = btn.icon ?? "";
            name.textContent = btn.name ?? "";
            shortcut.textContent = btn.shortcut ?? "";
            
            element.appendChild(icon);
            element.appendChild(name);
            element.appendChild(shortcut);

            if (btn.disable) { element.style.opacity = "0.6"; }
            if (btn.task && !btn.disable) { this.callbacks.set(btn.id ?? this.newEventId(), btn.task); }

            popup.appendChild(element);
        }
        
        popup.addEventListener("click", (event: MouseEvent) => {
            this.HandleMenuEvent(event, MenuTriggerType.Click);
        });

        popup.addEventListener("mousedown", (event: MouseEvent) => {
            this.HandleMenuEvent(event, MenuTriggerType.MouseDown);
            this.HandleHoldEvent(event);
        });

        popup.addEventListener("mouseup", () => {
            clearTimeout(this.holdTimer);
        });

        popup.addEventListener("mouseleave", () => {
            clearTimeout(this.holdTimer);
        });

        container.appendChild(popup);

        const rect = popup.getBoundingClientRect();
        let x = menu.x ?? 0;
        let y = menu.y ?? 0;

        const windowWidth = window.innerWidth;
        const windowHeight = window.innerHeight;

        if (menu.allowPosition === MenuSides.X_Side) {
            if (x + rect.width > windowWidth) { x = x - rect.width; }
        }

        if (menu.allowPosition === MenuSides.Y_Side) {
            if (y + rect.height > windowHeight) { y = y - rect.height; }
        }

        popup.style.left = `${Math.max(0, x)}px`;
        popup.style.top = `${Math.max(0, y)}px`;

        return popup;
    }
    
    private RenderMenu(popup: HTMLElement, buttons: MenuButton[]): void {
        popup.replaceChildren();

        for (const btn of buttons) {
            const element = document.createElement("div");
            const icon = document.createElement("img");
            const name = document.createElement("span");
            const shortcut = document.createElement("span");

            if (btn.separator) {
                element.className = "separator";
                popup.appendChild(element);
                continue;
            }

            element.className = "selection no_drag";
            element.dataset.eventId = String(btn.id);
            element.dataset.triggerType = String(btn.triggerType);
            element.dataset.clickType = String(btn.clickType);

            icon.className = "selection-icon";
            name.className = "selection-text";
            shortcut.className = "selection-shortcut";

            icon.src = btn.icon ?? "";
            name.textContent = btn.name ?? "";
            shortcut.textContent = btn.shortcut ?? "";

            element.appendChild(icon);
            element.appendChild(name);
            element.appendChild(shortcut);

            if (btn.disable) element.style.opacity = "0.6";

            if (btn.task && !btn.disable) {
                this.callbacks.set(btn.id ?? this.newEventId(), btn.task);
            }

            popup.appendChild(element);
        }
    }

    public async ShowSaving(save: () => void | Promise<void>, dontSave: () => void | Promise<void>): Promise<boolean> {
        const response = await FetchAsset("/packages/saveMessage.html");

        if (!response.ok) {
            this.NotificationService.NewNotification({
                title: "Unable to save the file.",
                kind: "Error",
                message: `Unable to inject: "/packages/saveMessage.html". Reason: ${response.status}`,
                ignore: true,
                time: new Date(),
                options: [],
            });

            return false;
        }

        const html = await response.text();
        document.body.insertAdjacentHTML("beforeend", html);

        const btnContainer = document.getElementById("save_msg");
        const saveBackground = document.getElementById("save_background");

        if (!btnContainer) return false;

        return new Promise<boolean>((resolve) => {
            btnContainer.addEventListener("click", async (event: MouseEvent) => {
                const target = (event.target as HTMLElement).closest<HTMLElement>("#dont_save, #save_btn");

                if (!target) return;

                btnContainer.style.pointerEvents = "none";

                try {
                    switch (target.id) {
                        case "dont_save": await dontSave(); break;
                        case "save_btn": await save(); break;
                    }

                    resolve(true);
                } catch (error) {
                    console.error("Save decision failed:", error);
                    resolve(false);
                } finally {
                    saveBackground?.remove();
                    btnContainer.remove();
                }
            });
        });
    }

    public async ShowWarning(cancle: () => void, deleteElement: () => void) {
        let container = document.getElementById("message-container");

        if (!container) {
            container = document.createElement("div");
            container.id = "message-container";
            document.body.appendChild(container);
        }

        const response = await FetchAsset("/packages/delete_warning.html");

        if (!response.ok) {
            this.NotificationService.NewNotification({
                title: "Unable to inject UI element.",
                kind: "Error",
                message: `Unable to inject: "/packages/delete_warning.html". Reason: ${response.status}`,
                ignore: true,
                time: new Date(),
                options: [],
            });
        }

        container.insertAdjacentHTML("beforeend", await response.text());

        const popup = document.getElementById("warning-popup");
        const background = document.getElementById("warning-background");

        if (!popup) {
            this.NotificationService.NewNotification({
                title: "Unable to Open Warning Popup",
                kind: "Error",
                message: "Unable to load UI element. Reason: Warning popup element was not found.",
                ignore: true,
                time: new Date(),
                options: [],
            });
            return;
        }

        if (!background) {
            this.NotificationService.NewNotification({
                title: "Unable to Find Warning Background",
                kind: "Error",
                message: "Unable to load UI element. Reason: Warning background popup element was not found.",
                ignore: true,
                time: new Date(),
                options: [],
            });
            return;
        }
    
        popup.addEventListener("mousedown", (event: MouseEvent) => {
            event.stopPropagation();

            const target = event.target as HTMLElement;
            const button = target.closest(".save_btn") as HTMLElement | null;

            if (!button) return;

            switch (button.id) {
                case "cancel": popup.remove(); background.remove(); cancle(); break;
                case "delete": deleteElement(); popup.remove(); background.remove(); break;
            }
        });
    }

    public async ShowError(x: number, y: number): Promise<HTMLElement | undefined> {
        let container = document.getElementById("message-container");

        if (!container) {
            container = document.createElement("div");
            container.id = "message-container";
            document.body.appendChild(container);
        }

        const response = await FetchAsset("/packages/file_error.html");

        if (!response.ok) {
            this.NotificationService.NewNotification({
                title: "Unable to inject UI element.",
                kind: "Error",
                message: `Unable to inject: "/packages/file_error.html". Reason: ${response.status}`,
                ignore: true,
                time: new Date(),
                options: [],
            });
        }

        container.innerHTML = await response.text();

        const message = container.querySelector<HTMLElement>(".explorer_error_message");

        if (!message) {
            this.NotificationService.NewNotification({
                title: "Unable to Display Error Message",
                kind: "Error",
                message: "Unable to load the Ui element. Reason: Error message element was not found.",
                ignore: true,
                time: new Date(),
                options: [],
            });

            return undefined;
        }

        message.style.position = "fixed";
        message.style.left = `${x + 10}px`;
        message.style.top = `${y}px`;
        
        return message;
    }

    public async ShowMenu(x: number, y: number, model: MenuModel, setPopup: (element: HTMLElement) => void, setSize: (size: number) => void, onExit: () => void): Promise<void> {
        let container = document.getElementById("message-container");

        if (!container) {
            container = document.createElement("div");
            container.id = "message-container";
            document.body.appendChild(container);
        }

        const response = await FetchAsset("packages/menu.html");
        const html = await response.text();
        container.innerHTML = html;

        const popup = document.getElementById("menu-popup");

        if (!popup) {
            this.NotificationService.NewNotification({
                title: "Unable to Load Menu Popup",
                kind: "Error",
                message: "Unable to load the Ui element. Reason: Menu Popup not found.",
                ignore: true,
                time: new Date(),
                options: [],
            });

            return;
        };

        setSize(popup.getBoundingClientRect().width ?? 0);

        popup.style.position = "fixed";
        popup.style.left = `${x + 2}px`;
        popup.style.top = `${y + 5}px`;

        setPopup(popup);
        ListenToMenu(model, popup, onExit, onExit);
    }

    public async ShowRecent(x: number, y: number, width: number): Promise<HTMLElement> {
        const popup = document.createElement("div");
        popup.className = "popup recent";
        popup.id = "recent";
        popup.style.left = `${x + width + 5}px`;
        popup.style.top = `${y}px`;

        document.body.appendChild(popup);
        return popup;
    }

    public AddSeparator(ui: HTMLElement) {
        const separator = document.createElement("div");
        separator.className = "separator";
        ui.appendChild(separator);

        return separator;
    }

    public AddRecent(ui: HTMLElement, path: string, text: string, separate: boolean, more = false, after: HTMLElement | null = null): RecentElement {
        const selection = document.createElement("div");
        const icon = document.createElement("img");        
        const label = document.createElement("span");
        const time = document.createElement("div");
        const options = document.createElement("img");
        const sperator = document.createElement("div");

        sperator.className = "separator";
        selection.className = "selection";
        selection.dataset.path = path;
        selection.id = more ? "more_recent" : "";

        icon.className = "selection-icon";
        icon.src = more ? "./icons/down.svg" : "./icons/menu/project_folder.svg";

        label.className = "selection-text";
        label.textContent = path || text;

        time.className = "selection-shortcut";
        time.textContent = text;

        options.className = "selection-shortcut-icon";
        options.src = "./icons/dots.svg";
        options.dataset.type = "more";
        options.dataset.path = path;

        selection.appendChild(icon);
        selection.appendChild(label);
        selection.appendChild(time);

        if (!more) { selection.appendChild(options); }
        if (after) { 
            ui.insertBefore(selection, after); 
            if (separate) { ui.insertBefore(sperator, after); } 
            return { element: selection, sperator: sperator, lable: label };
        }

        ui.appendChild(selection);

        if (separate) { ui.appendChild(sperator); }

        return { element: selection, lable: label };
    }

    public RemoveRecent(element: HTMLElement | null): void {
        if (!element) return;

        const previous = element.previousElementSibling;

        if (previous?.classList.contains("separator")) {
            previous.remove();
        }

        element.remove();
    }

    public async ShowMore_Recent(path: string, width: number, x: number, y: number) {
        const response = await FetchAsset("packages/more.html");
        const html = await response.text();

        let container = document.getElementById("message-container");

        if (!container) {
            container = document.createElement("div");
            container.id = "message-container";
            document.body.appendChild(container);
        }

        container.insertAdjacentHTML("beforeend", html);

        const popup = document.getElementById("more_recent");

        if (!popup) {
            this.NotificationService.NewNotification({
                title: "Unable to Load Recent Popup",
                kind: "Error",
                message: "Unable to show More Recent Popup. Reason: Element is not found.",
                ignore: true,
                time: new Date(),
                options: [],
            });

            return;
        }

        popup.style.left = `${x + width + 6}px`;
        popup.style.top = `${y - 10}px`;


        return popup;
    }
}