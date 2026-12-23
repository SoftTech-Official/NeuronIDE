import { InfoService, NotificationService } from "../services/Notification.service";

export class ToolsModel {
    private toolsFrame: HTMLElement;
    private NotificationService: NotificationService;
    private InformationService: InfoService;

    private InformationElement!: HTMLElement | null;
    private informationOpen: boolean = false;

    private notificationElement!: HTMLElement | null;
    private notificationOpen: boolean = false;
    private notificationCounter!: HTMLElement | null;

    constructor(toolsFrame: HTMLElement, notification: NotificationService, info: InfoService) {
        this.toolsFrame = toolsFrame;
        this.NotificationService = notification;
        this.InformationService = info;

        const notificationElement = document.getElementById("notification_tool_counter");
        const informationElement = document.getElementById("information_popup");

        if (notificationElement) this.notificationCounter = notificationElement;
        if (informationElement) this.InformationElement = informationElement;

        this.SelectedTools();
    }

    private NotificationTool(element: HTMLElement) {
        if (!this.notificationElement) { this.notificationElement = element; }
        if (!this.notificationOpen) {
            element.classList.add("selected_tool");
            this.notificationOpen = true;
            this.NotificationService.OpenNotification();

            if (this.notificationCounter) {
                this.notificationCounter.textContent = String(this.NotificationService.GetPredentingCount());
            }
            return; 
        }

        element.classList.remove("selected_tool");
        this.notificationOpen = false;
        this.NotificationService.CloseNotification();
    }
    
    private InformationTool(element: HTMLElement) {
        if (!this.InformationElement) { return; }
        if (!this.informationOpen) {
            element.classList.add("selected_tool");
            this.informationOpen = true;
            this.InformationService.OpenInformationTab();

            return;
        }

        element.classList.remove("selected_tool");
        this.informationOpen = false;
        this.InformationService.CloseInformationTab();
    }

    private SelectedTools() {
        this.NotificationService.OnPrentingChange((count) => {
            if (!this.notificationCounter) return;

            if (count === 0) {
                this.notificationCounter.style.display = "none";
                return;
            }

            this.notificationCounter.style.display = "flex";
            this.notificationCounter.textContent = String(count);
        });

        this.NotificationService.OnClosing(() => {
            if (this.notificationElement) this.notificationElement.classList.remove("selected_tool");
            this.notificationOpen = false;
        });

        this.InformationService.OnClosing(() => {
            if (this.InformationElement) this.InformationElement.classList.remove("selected_tool");
            this.informationOpen = false;
        });

        this.toolsFrame.addEventListener("mousedown", (event: MouseEvent) => {
            const target = event.target as HTMLElement;

            // This is temperaly. With plugin supports this will change with a smarter system.
            switch (target.id) {
                case "notification_tool": this.NotificationTool(target); break;
                case "information_tool": this.InformationTool(target); break;
            }
        });
    }
}