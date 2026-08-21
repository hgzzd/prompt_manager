import {
  globalShortcut,
  screen,
  type BrowserWindow,
  type Rectangle
} from "electron";
import { writeFileSync } from "node:fs";

export type SupportedDesktopPlatform = "darwin" | "win32";
export type QuickWindowPresentationState =
  | "hidden"
  | "background"
  | "foreground";

export type DefaultShortcut = {
  accelerator: string;
  label: string;
};

export interface QuickWindowPlatformAdapter {
  defaultShortcut(): DefaultShortcut;
  registerShortcut(accelerator: string, onTriggered: () => void): boolean;
  isWindowVisible(window: BrowserWindow): boolean;
  isWindowForeground(window: BrowserWindow): boolean;
  activeDisplayWorkArea(): Rectangle;
  positionWindow(window: BrowserWindow, bounds: Rectangle): void;
  presentWindow(window: BrowserWindow): void;
  hideWindow(window: BrowserWindow): void;
  onWindowBlur(window: BrowserWindow, listener: () => void): void;
}

export class ElectronQuickWindowPlatformAdapter
  implements QuickWindowPlatformAdapter
{
  constructor(private readonly platform: NodeJS.Platform = process.platform) {}

  defaultShortcut(): DefaultShortcut {
    return defaultShortcutFor(this.platform === "darwin" ? "darwin" : "win32");
  }

  registerShortcut(accelerator: string, onTriggered: () => void): boolean {
    return globalShortcut.register(accelerator, onTriggered);
  }

  isWindowVisible(window: BrowserWindow): boolean {
    return window.isVisible();
  }

  isWindowForeground(window: BrowserWindow): boolean {
    return window.isFocused();
  }

  activeDisplayWorkArea(): Rectangle {
    return screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  }

  positionWindow(window: BrowserWindow, bounds: Rectangle): void {
    window.setBounds(bounds);
  }

  presentWindow(window: BrowserWindow): void {
    window.show();
    window.focus();
  }

  hideWindow(window: BrowserWindow): void {
    window.hide();
  }

  onWindowBlur(window: BrowserWindow, listener: () => void): void {
    window.on("blur", () => {
      setImmediate(() => {
        if (!window.isFocused()) listener();
      });
    });
  }
}

export class TestQuickWindowPlatformAdapter implements QuickWindowPlatformAdapter {
  private registeredCallback: (() => void) | null = null;
  private workArea: Rectangle = { x: 0, y: 0, width: 1920, height: 1080 };
  private readonly windowPlacements: Rectangle[] = [];
  private windowBlurListener: (() => void) | null = null;
  private presentationState: QuickWindowPresentationState = "hidden";

  constructor(
    private readonly platform: SupportedDesktopPlatform,
    private readonly paths: {
      registeredShortcut?: string;
      windowPlacements?: string;
    } = {},
    private readonly registrationFailure?: "return-false" | "throw"
  ) {}

  defaultShortcut(): DefaultShortcut {
    return defaultShortcutFor(this.platform);
  }

  registerShortcut(accelerator: string, onTriggered: () => void): boolean {
    if (this.paths.registeredShortcut) {
      writeFileSync(this.paths.registeredShortcut, accelerator, "utf8");
    }
    if (this.registrationFailure === "throw") {
      throw new Error("shortcut registration failed");
    }
    if (this.registrationFailure === "return-false") {
      return false;
    }
    this.registeredCallback = onTriggered;
    return true;
  }

  triggerShortcut(): void {
    this.registeredCallback?.();
  }

  isWindowVisible(_window: BrowserWindow): boolean {
    return this.presentationState !== "hidden";
  }

  isWindowForeground(_window: BrowserWindow): boolean {
    return this.presentationState === "foreground";
  }

  setWindowForeground(foreground: boolean): void {
    if (this.presentationState !== "hidden") {
      this.presentationState = foreground ? "foreground" : "background";
    }
  }

  windowPresentationState(): QuickWindowPresentationState {
    return this.presentationState;
  }

  activeDisplayWorkArea(): Rectangle {
    return this.workArea;
  }

  setActiveDisplayWorkArea(workArea: Rectangle): void {
    this.workArea = workArea;
  }

  positionWindow(window: BrowserWindow, bounds: Rectangle): void {
    this.windowPlacements.push(bounds);
    if (this.paths.windowPlacements) {
      writeFileSync(
        this.paths.windowPlacements,
        JSON.stringify(this.windowPlacements),
        "utf8"
      );
    }
    window.setBounds(bounds);
  }

  presentWindow(_window: BrowserWindow): void {
    this.presentationState = "foreground";
  }

  hideWindow(_window: BrowserWindow): void {
    this.presentationState = "hidden";
  }

  onWindowBlur(_window: BrowserWindow, listener: () => void): void {
    this.windowBlurListener = listener;
  }

  triggerWindowBlur(): void {
    this.windowBlurListener?.();
  }
}

function defaultShortcutFor(platform: SupportedDesktopPlatform): DefaultShortcut {
  return platform === "darwin"
    ? { accelerator: "Command+Option+P", label: "Command + Option + P" }
    : { accelerator: "Control+Alt+P", label: "Ctrl + Alt + P" };
}
