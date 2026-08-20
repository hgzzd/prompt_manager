import { contextBridge, ipcRenderer } from "electron";
import type { PromptSearchResult, SearchScope } from "./search";

type SearchResult =
  | { ok: true; results: PromptSearchResult[] }
  | { ok: false; error: string };

contextBridge.exposeInMainWorld("quickPromptManager", {
  searchLibrary: (query: string, scope: SearchScope): Promise<SearchResult> =>
    ipcRenderer.invoke("library:search", query, scope),
  retrievePrompt: (id: string): Promise<{ ok: true } | { ok: false; error: string }> =>
    ipcRenderer.invoke("quick-window:retrieve", id),
  hideQuickWindow: (): Promise<void> => ipcRenderer.invoke("quick-window:hide"),
  openManagementWindow: (): Promise<void> =>
    ipcRenderer.invoke("quick-window:open-management"),
  onShown: (listener: () => void): void => {
    ipcRenderer.on("quick-window:shown", listener);
  },
  onResetQuery: (listener: () => void): void => {
    ipcRenderer.on("quick-window:reset-query", listener);
  }
});
