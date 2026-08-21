import { BrowserWindow, type WebContents } from "electron";
import type { QuickWindowPlatformAdapter } from "./quick-window-platform-adapter";

type QuickWindowControllerOptions = {
  preloadPath: string;
  rendererPath: string;
  backgroundThrottling: boolean;
  isApplicationQuitApproved: () => boolean;
  shouldHideOnBlur: () => boolean;
};

export class QuickWindowController {
  private window: BrowserWindow | null = null;
  readonly shortcutLabel: string;
  private shortcutRegistrationError: string | null = null;

  constructor(
    private readonly platform: QuickWindowPlatformAdapter,
    private readonly options: QuickWindowControllerOptions
  ) {
    this.shortcutLabel = platform.defaultShortcut().label;
  }

  registerDefaultShortcut(): void {
    const shortcut = this.platform.defaultShortcut();
    try {
      if (!this.platform.registerShortcut(shortcut.accelerator, () => this.trigger())) {
        this.shortcutRegistrationError =
          "注册全局快捷键失败，请检查快捷键是否被占用";
      }
    } catch {
      this.shortcutRegistrationError =
        "注册全局快捷键失败，请检查快捷键是否被占用";
    }
  }

  shortcutStatus(): { label: string; error: string | null } {
    return { label: this.shortcutLabel, error: this.shortcutRegistrationError };
  }

  trigger(): void {
    if (this.window && this.platform.isWindowVisible(this.window)) {
      if (this.platform.isWindowForeground(this.window)) {
        this.hide();
      } else {
        this.platform.presentWindow(this.window);
        this.window.webContents.send("quick-window:shown");
      }
      return;
    }
    this.show();
  }

  show(): void {
    if (this.window && !this.window.isDestroyed()) {
      if (!this.platform.isWindowVisible(this.window)) {
        this.platform.positionWindow(this.window, this.centeredBounds());
      }
      this.platform.presentWindow(this.window);
      this.window.webContents.send("quick-window:shown");
      return;
    }

    const window = new BrowserWindow({
      width: 680,
      height: 520,
      title: "快捷取用",
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: this.options.backgroundThrottling,
        preload: this.options.preloadPath
      }
    });
    this.window = window;
    this.platform.positionWindow(window, this.centeredBounds());
    window.on("close", (event) => {
      if (this.options.isApplicationQuitApproved()) return;
      event.preventDefault();
      this.hide();
    });
    window.on("closed", () => {
      if (this.window === window) this.window = null;
    });
    window.once("ready-to-show", () => {
      if (this.window !== window) return;
      this.platform.presentWindow(window);
      window.webContents.send("quick-window:shown");
      this.platform.onWindowBlur(window, () => {
        if (this.window === window && this.options.shouldHideOnBlur()) {
          this.hide();
        }
      });
    });
    void window.loadFile(this.options.rendererPath);
  }

  hide(): void {
    if (!this.window || this.window.isDestroyed()) return;
    this.window.webContents.send("quick-window:reset-query");
    this.platform.hideWindow(this.window);
  }

  isSender(sender: WebContents): boolean {
    return BrowserWindow.fromWebContents(sender) === this.window;
  }

  isVisible(): boolean {
    return Boolean(
      this.window &&
        !this.window.isDestroyed() &&
        this.platform.isWindowVisible(this.window)
    );
  }

  private centeredBounds(): { x: number; y: number; width: number; height: number } {
    const width = 680;
    const height = 520;
    const workArea = this.platform.activeDisplayWorkArea();
    return {
      x: workArea.x + Math.round((workArea.width - width) / 2),
      y: workArea.y + Math.round((workArea.height - height) / 2),
      width,
      height
    };
  }
}
