import { event } from "@tauri-apps/api";
import { DomService } from "./Dom.service";
import { ProviderService } from "./Provider.service";

import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { platform, version, arch } from "@tauri-apps/plugin-os";
import { getTauriVersion } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";

const osNames: Record<string, string> = {
    windows: "Windows",
    macos: "macOS",
    linux: "Linux",
    android: "Android",
    ios: "iOS"
};

type NotificationType = "Error" | "Warning" | "Info";

export interface ButtonOption {
    text: string;
    task: () => void;
}

export interface Notification {
    message: string,
    title: string,
    kind: NotificationType,
    time: Date,
    options: ButtonOption[],
    ignore: boolean,
}

export interface NotificationElement {
    id: number;
    element: HTMLElement;
}

export class NotificationService {
    private container: HTMLElement;
    private outsideContainer: HTMLElement;
    private deleteMsg: HTMLElement | null;
    private outsidePopup: HTMLElement;
    private popup: HTMLElement;
    private errorCounter!: HTMLElement;
    private warningCounter!: HTMLElement;
    private infoCounter!: HTMLElement;
    private options!: HTMLElement;
    private open: boolean;

    private dom: DomService;
    private OpenTab: NotificationType;
    
    private NextId = 0;

    private notificationTimers = new Map<HTMLElement, { remaining: number; startedAt: number; interval: number | null; }>();
    private notificationOptions: Map<NotificationType, NotificationElement[]>;
    private pretending: Map<NotificationType, number>;

    private onPretendingChange?: (count: number) => void;
    private onClosing?: () => void;

    constructor (dom: DomService, popup: HTMLElement, outsidePopup: HTMLElement, container: HTMLElement, outsideContainer: HTMLElement) {
        this.outsidePopup = outsidePopup;
        this.outsideContainer = outsideContainer;
        this.container = container;
        this.dom = dom;
        this.OpenTab = "Warning";
        this.popup = popup;
        this.deleteMsg = null;
        this.open = false;
        
        this.notificationOptions = new Map([["Error", []], ["Warning", []], ["Info", []]]);
        this.pretending = new Map([["Error", 0], ["Warning", 0], ["Info", 0]]);

        this.SetCounters();
        this.NotificationInput();

        this.OpenTab = "Warning";
        this.OpenWarnings();
    }

    private newId() {
        this.NextId++;

        return this.NextId;
    }
    
    private SetCounters() {
        const options = document.getElementById("notification_options");
        const error = document.getElementById("error_counter");
        const warning = document.getElementById("warning_counter");
        const info = document.getElementById("info_counter");

        if (!info || !warning || !error || !options) { return; }

        this.options = options;
        this.errorCounter = error;
        this.warningCounter = warning;
        this.infoCounter = info;
        
        this.errorCounter.style.display = "none";
        this.warningCounter.style.display = "none";
        this.infoCounter.style.display = "none";
    }

    public OnPrentingChange(callback: (count: number) => void): void {
        this.onPretendingChange = callback;
        callback(this.GetPredentingCount());
    }

    public OnClosing(callback: () => void): void {
        this.onClosing = callback;
    }

    private NotifyClosing(): void {
        this.onClosing?.();
    }

    private NotifyPretendingChange(): void {
        this.onPretendingChange?.(this.GetPredentingCount());
    }

    public GetPredentingCount(): number {
        return (
            (this.pretending.get("Error") ?? 0) +
            (this.pretending.get("Warning") ?? 0) +
            (this.pretending.get("Info") ?? 0)
        );
    }

    private StartTimer(notification: HTMLElement): void {
        if (this.notificationTimers.has(notification)) return;

        this.notificationTimers.set(notification, {
            remaining: 5000,
            startedAt: Date.now(),
            interval: null
        });

        this.ResumeTimer(notification);
    }

    private ResumeTimer(notification: HTMLElement): void {
        const timerData = this.notificationTimers.get(notification);

        if (!timerData || timerData.interval !== null) return;

        timerData.startedAt = Date.now();

        timerData.interval = window.setInterval(() => {
            const elapsed = Date.now() - timerData.startedAt;
            const remaining = Math.max(0, timerData.remaining - elapsed);
            const progress = remaining / 5000;
            const timeLine = notification.querySelector<HTMLElement>(".time_line");

            if (timeLine) {
                timeLine.style.display = "block";
                timeLine.style.width = `${progress * 100}%`;
            }

            if (remaining <= 0) {
                clearInterval(timerData.interval!);
                this.notificationTimers.delete(notification);

                notification.classList.add("closing");
                notification.addEventListener("transitionend", (event) => {
                    if (event.propertyName !== "opacity") return;
                    if (notification.parentElement === this.outsideContainer) { this.outsideContainer.removeChild(notification); }
                });
            }
        }, 16);
    }

    private HasActiveTimer(notification: HTMLElement): boolean {
        return this.notificationTimers.has(notification);
    }

    private PauseTimer(notification: HTMLElement): void {
        const data = this.notificationTimers.get(notification);
        if (!data || data.interval === null) return;

        const elapsed = Date.now() - data.startedAt;
        data.remaining = Math.max(0, data.remaining - elapsed);

        clearInterval(data.interval);
        data.interval = null;

        const timeLine = notification.querySelector<HTMLElement>(".time_line");

        if (timeLine) {
            timeLine.style.display = "none";
            timeLine.style.width = `${(data.remaining / 5000) * 100}%`; 
        }
    }

    private AppendWithAnimation(container: HTMLElement, element: HTMLElement, fromTop: boolean): void {
        element.classList.add("opening");
        element.classList.remove("closing");

        if (fromTop) {
            container.prepend(element);
        } else {
            container.append(element);
        }

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                element.classList.remove("opening");
            });
        });
    }

    public ContainerAppened(tab: NotificationElement[]) {
        for (const notification of tab) {
            const timeLine = notification.element.querySelector<HTMLElement>(".time_line");
            if (timeLine) { timeLine.style.display = "none"; }

            this.AppendWithAnimation(this.container, notification.element, true);
        }
    }

    public NewNotification(notification: Notification, DisplayOutside = true) {
        const id = this.newId();
        const element = this.dom.ShowNotification(notification, this.container, id, (id) => { this.RemoveNotification(id, notification.kind); }, false);

        this.notificationOptions.get(notification.kind)!.push({ element: element, id: id });

        if (this.OpenTab === notification.kind && this.open) {
            if (this.deleteMsg !== null) this.deleteMsg.remove();

            this.container.replaceChildren();            
            this.pretending.set(notification.kind, 0);
            this.NotifyPretendingChange();
            this.SetPredenting(notification.kind);

            for (const msg of this.notificationOptions.get(notification.kind) ?? []) {
                this.AppendWithAnimation(this.container, msg.element, true);
            }

            return;
        }

        if (DisplayOutside) {
            this.AppendWithAnimation(this.outsideContainer, element, false);
            this.StartTimer(element);
        }

        this.pretending.set(notification.kind, (this.pretending.get(notification.kind) ?? 0) + 1);
        this.NotifyPretendingChange();
        this.SetPredenting(notification.kind);
    }

    private RemoveNotification(id: number, kind: NotificationType) {
        const elements = this.notificationOptions.get(kind);
        if (!elements) return;

        const index = elements.findIndex(element => element.id === id);
        if (index === -1) return;
        const element = elements[index].element;
        
        this.pretending.set(kind, Math.max(0, (this.pretending.get(kind) ?? 0) - 1));

        element.classList.add("closing");
        element.addEventListener("transitionend", () => { element.remove(); }, { once: true });
        elements.splice(index, 1);

        if (elements.length === 0 && this.OpenTab === kind) {
            this.RefreshTab(this.OpenTab);
        }
    }

    public OpenNotification() {
        this.outsidePopup.classList.add("closing");
        this.popup.classList.remove("closing");
        this.open = true;

        for (const [_, notifications] of this.notificationOptions) {
            for (const notification of notifications) {
                if (!this.HasActiveTimer(notification.element)) { continue; }

                this.PauseTimer(notification.element); 
            }
        }

        this.RefreshTab(this.OpenTab);
    }

    public CloseNotification() {
        this.NotifyClosing();

        this.outsidePopup.classList.remove("closing");
        this.popup.classList.add("closing");
        this.open = false;

        for (const [key, notifications] of this.notificationOptions) {
            for (const notification of notifications) {
                if (!this.HasActiveTimer(notification.element)) { continue; }

                this.outsideContainer.prepend(notification.element);
                this.ResumeTimer(notification.element); 
            }
        }
    }

    private SetPredenting(kind: NotificationType) {
        const counter = { Error: this.errorCounter, Warning: this.warningCounter, Info: this.infoCounter }[kind];
        const count = this.pretending.get(kind) ?? 0;

        if (count === 0) {
            counter.textContent = "";
            counter.style.display = "none";
            return;
        }

        counter.textContent = count > 9 ? "9+" : String(count);
        counter.style.display = "inline-flex";
    }

    private SetSelectedButton(type: NotificationType): void {
        this.errorCounter.parentElement?.classList.toggle("selected_button", type === "Error");
        this.warningCounter.parentElement?.classList.toggle("selected_button", type === "Warning");
        this.infoCounter.parentElement?.classList.toggle("selected_button", type === "Info");
    }

    private RefreshTab(kind: NotificationType) {
        switch (kind) {
            case "Warning": this.OpenWarnings(); break;
            case "Error": this.OpenError(); break;
            case "Info": this.OpenInfo(); break;
        }
    }

    public DeleteNotification(x: number, y: number, warn: boolean) {
        if (warn) {
            this.dom.Notification_Warning(x, y, this.popup, () => {
                this.notificationOptions.set(this.OpenTab, []);
                this.container.replaceChildren();
                this.RefreshTab(this.OpenTab);
            });
            return;
        }

        this.notificationOptions.set(this.OpenTab, []);
        this.container.replaceChildren();
        this.RefreshTab(this.OpenTab);
    }

    public async OpenWarnings() {
        this.container.replaceChildren();
        this.SetSelectedButton("Warning");

        const warnings = this.notificationOptions.get("Warning") ?? [];
        this.ContainerAppened(warnings);

        if (warnings.length === 0) {
            this.deleteMsg = await this.dom.Notification_DefaultScreen(
                "No reported warnings yet.",
                "No warnings to show right now. Refresh to check for refreshing the notifications",
                "./icons/warning.svg",
                this.container,
                () => {}
            );
        }

        this.pretending.set("Warning", 0);
        this.SetPredenting("Warning");
        this.NotifyPretendingChange();
        this.OpenTab = "Warning";
    }


    public async OpenError() {
        this.container.replaceChildren();
        this.SetSelectedButton("Error");

        const errors = this.notificationOptions.get("Error") ?? [];
        this.ContainerAppened(errors)

        if (errors.length === 0) {
            this.deleteMsg = await this.dom.Notification_DefaultScreen(
                "No error reported yet.",
                "No errors to show right now. Refresh to check for refreshing the notifications",
                "./icons/error.svg",
                this.container,
                () => {}
            );
        }

        this.pretending.set("Error", 0);
        this.SetPredenting("Error");
        this.NotifyPretendingChange();
        this.OpenTab = "Error";
    }

    public async OpenInfo() {
        this.container.replaceChildren();
        this.SetSelectedButton("Info");

        const infos = this.notificationOptions.get("Info") ?? [];
        this.ContainerAppened(infos)

        if (infos.length === 0) {
            this.deleteMsg = await this.dom.Notification_DefaultScreen("No infos found yet.",
                "No infos to show right now. Refresh to check for refreshing the notifications",
                "./icons/info.svg",
                this.container,
                () => {}
            );
        }

        this.pretending.set("Info", 0);
        this.SetPredenting("Info");
        this.NotifyPretendingChange();
        this.OpenTab = "Info";
    }

    private NotificationInput() {
        this.popup.addEventListener("mousedown", (event: MouseEvent) => {
            const target = event.target;

            if (!(target instanceof Element)) return;

            const element = target.closest("[id]"); 
            if (!element) return;

            switch (element.id) {
                case "close": this.CloseNotification(); break;

                case "warning_button": this.OpenWarnings(); break;
                case "error_button": this.OpenError(); break;
                case "info_button": this.OpenInfo(); break;

                case "delete": {
                    const rect = element.getBoundingClientRect();
                    const popupWidth = 330;
                    const triangleOffset = -3;

                    const x = rect.right - popupWidth + triangleOffset;
                    const y = rect.bottom + 15;

                    this.DeleteNotification(x, y, true);
                    break;
                }
            }
        });
    }
}

export class InfoService {
    private infoElement: HTMLElement;
    private NotificationService: NotificationService;
    private onClosing?: () => void;

    constructor(infoElement: HTMLElement, notification: NotificationService) {
        this.infoElement = infoElement;
        this.NotificationService = notification;
        this.InfoEvent();
    }

    public OnClosing(callback: () => void): void {
        this.onClosing = callback;
    }


    public OpenInformationTab(): void {
        this.infoElement.classList.remove("closing");
    }

    public CloseInformationTab(): void {
        this.infoElement.classList.add("closing");
        this.onClosing?.();
    }

    private async CopyInformation(): Promise<void> {
        try {
            const currentPlatform = await platform();
            const os = osNames[currentPlatform] ?? currentPlatform;

            const osVersion = await version();
            const architecture = await arch();
            const tauriVersion = await getTauriVersion();

            const currentWindow = getCurrentWindow();
            const information =
                `NeuronIDE Alpha v0.1.3 (Developer Edition)\n` +
                `Build: 0.1.3v (Alpha)\n` +
                `Built on: December 11, 2026\n` +
                `License: MIT\n\n` +
                `OS: ${os} ${osVersion} (${architecture})\n` +
                `Runtime: Tauri ${tauriVersion}\n` +
                `Window ID: ${currentWindow.label}`;

            await navigator.clipboard.writeText(information);
            this.CloseInformationTab();
        } catch (error) {
            this.NotificationService.NewNotification({
                title: "Unable to copy text to clipboard.",
                kind: "Error",
                message: `${error}`,
                ignore: true,
                time: new Date(),
                options: [{
                    text: "Try Again",
                    task: () => { this.CopyInformation(); }
                }],
            });
        }
    }

    private InfoEvent() {
        this.infoElement.addEventListener("mousedown", async (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            if (!target.closest(".btn") && !target.closest(".alt")) return;

            switch (target.id) {
                case "copy-close": await this.CopyInformation(); break;
                case "close": this.CloseInformationTab();
            }
        })
    }
}