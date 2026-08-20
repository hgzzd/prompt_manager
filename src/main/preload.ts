import { contextBridge, ipcRenderer } from "electron";
import type { CreatePromptInput, Prompt } from "./library";

type ListPromptsResult =
  | { ok: true; prompts: Prompt[] }
  | { ok: false; error: string };

type CreatePromptResult =
  | { ok: true; prompt: Prompt }
  | { ok: false; error: string };

contextBridge.exposeInMainWorld("promptManager", {
  listPrompts: (): Promise<ListPromptsResult> =>
    ipcRenderer.invoke("library:list-prompts"),
  createPrompt: (input: CreatePromptInput): Promise<CreatePromptResult> =>
    ipcRenderer.invoke("library:create-prompt", input)
});
