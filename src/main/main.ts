import { randomUUID } from "node:crypto";
import { app, BrowserWindow, ipcMain } from "electron";
import path from "node:path";
import { JsonLibraryRepository } from "./json-library-repository";
import {
  PromptLibrary,
  PromptValidationError,
  type PromptInput
} from "./library";

const testMode = process.env.PROMPT_MANAGER_TEST_MODE === "1";
const dataDirectory =
  testMode && process.env.PROMPT_MANAGER_DATA_DIR
    ? process.env.PROMPT_MANAGER_DATA_DIR
    : app.getPath("userData");
const fixedNow = testMode ? process.env.PROMPT_MANAGER_TEST_NOW : undefined;
const library = new PromptLibrary(
  new JsonLibraryRepository(
    dataDirectory,
    testMode
      ? {
          read: process.env.PROMPT_MANAGER_TEST_FAIL_READS === "1",
          write: process.env.PROMPT_MANAGER_TEST_FAIL_WRITES === "1"
        }
      : {}
  ),
  fixedNow ? () => new Date(fixedNow) : () => new Date(),
  randomUUID
);
const approvedWindowCloses = new WeakSet<BrowserWindow>();
const readyManagementWindows = new WeakSet<BrowserWindow>();
let applicationQuitRequested = false;
let applicationQuitApproved = false;

ipcMain.handle("library:list-prompts", async () => {
  try {
    return { ok: true, prompts: await library.listPrompts() } as const;
  } catch {
    return { ok: false, error: "读取资料库失败，请重试" } as const;
  }
});
ipcMain.handle("library:create-prompt", async (_event, input: unknown) => {
  try {
    if (!isPromptInput(input)) {
      return { ok: false, error: "无法保存提示词" } as const;
    }
    const prompt = await library.createPrompt(input);
    return { ok: true, prompt } as const;
  } catch (error) {
    if (error instanceof PromptValidationError) {
      return { ok: false, error: error.userMessage } as const;
    }
    return { ok: false, error: "保存失败，请重试" } as const;
  }
});
ipcMain.handle(
  "library:update-prompt",
  async (_event, id: unknown, input: unknown) => {
    try {
      if (typeof id !== "string" || !isPromptInput(input)) {
        return { ok: false, error: "无法保存提示词" } as const;
      }
      const prompt = await library.updatePrompt(id, input);
      return { ok: true, prompt } as const;
    } catch (error) {
      if (error instanceof PromptValidationError) {
        return { ok: false, error: error.userMessage } as const;
      }
      return { ok: false, error: "保存失败，请重试" } as const;
    }
  }
);
ipcMain.handle("library:delete-prompt", async (_event, id: unknown) => {
  try {
    if (typeof id !== "string") {
      return { ok: false, error: "无法删除提示词" } as const;
    }
    await library.deletePrompt(id);
    return { ok: true } as const;
  } catch {
    return { ok: false, error: "删除失败，请重试" } as const;
  }
});
ipcMain.on("management-window:close-response", (event, shouldClose: unknown) => {
  if (shouldClose === false) {
    applicationQuitRequested = false;
    return;
  }
  if (shouldClose !== true) {
    return;
  }
  if (applicationQuitRequested) {
    applicationQuitApproved = true;
    app.quit();
    return;
  }
  const window = BrowserWindow.fromWebContents(event.sender);
  if (window) {
    approvedWindowCloses.add(window);
    window.close();
  }
});
ipcMain.on("management-window:ready", (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (window) {
    readyManagementWindows.add(window);
  }
});

function openManagementWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 900,
    height: 640,
    title: "提示词管理",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js")
    }
  });

  const rendererFile =
    testMode && process.env.PROMPT_MANAGER_TEST_FAIL_RENDERER_LOAD === "1"
      ? path.join(__dirname, "../renderer/missing.html")
      : path.join(__dirname, "../renderer/index.html");
  void window.loadFile(rendererFile);
  window.on("close", (event) => {
    if (
      applicationQuitApproved ||
      approvedWindowCloses.delete(window) ||
      !readyManagementWindows.has(window)
    ) {
      return;
    }
    event.preventDefault();
    window.webContents.send("management-window:close-requested");
  });
  return window;
}

void app.whenReady().then(() => {
  openManagementWindow();
});

app.on("before-quit", (event) => {
  if (applicationQuitApproved) {
    return;
  }
  const readyWindow = BrowserWindow.getAllWindows().find((window) =>
    readyManagementWindows.has(window)
  );
  if (!readyWindow) {
    return;
  }
  event.preventDefault();
  applicationQuitRequested = true;
  readyWindow.webContents.send("management-window:close-requested");
});

function isPromptInput(input: unknown): input is PromptInput {
  if (typeof input !== "object" || input === null) {
    return false;
  }
  const candidate = input as Record<string, unknown>;
  return typeof candidate.title === "string" && typeof candidate.body === "string";
}
