import { contextBridge, ipcRenderer } from "electron";
import type { Prompt, PromptInput } from "./library";

type ListPromptsResult =
  | { ok: true; prompts: Prompt[] }
  | { ok: false; error: string };

type SavePromptResult =
  | { ok: true; prompt: Prompt }
  | { ok: false; error: string };

type DeletePromptResult = { ok: true } | { ok: false; error: string };

contextBridge.exposeInMainWorld("promptManager", {
  listPrompts: (): Promise<ListPromptsResult> =>
    ipcRenderer.invoke("library:list-prompts"),
  createPrompt: (input: PromptInput): Promise<SavePromptResult> =>
    ipcRenderer.invoke("library:create-prompt", input),
  updatePrompt: (
    id: string,
    input: PromptInput
  ): Promise<SavePromptResult> =>
    ipcRenderer.invoke("library:update-prompt", id, input),
  deletePrompt: (id: string): Promise<DeletePromptResult> =>
    ipcRenderer.invoke("library:delete-prompt", id),
  onCloseRequested: (listener: () => void): void => {
    ipcRenderer.on("management-window:close-requested", listener);
    ipcRenderer.send("management-window:ready");
  },
  respondToCloseRequest: (shouldClose: boolean): void => {
    ipcRenderer.send("management-window:close-response", shouldClose);
  }
});
