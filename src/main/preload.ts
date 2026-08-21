import { contextBridge, ipcRenderer } from "electron";
import type { LocalLibrary, Prompt, PromptInput } from "./library";
import type { PromptSearchResult, SearchScope } from "./search";

type LoadLibraryResult =
  | { ok: true; library: LocalLibrary }
  | { ok: false; error: string };

type SavePromptResult =
  | { ok: true; prompt: Prompt }
  | { ok: false; error: string };

type DeletePromptResult = { ok: true } | { ok: false; error: string };
type OrganizationMutationResult = { ok: true } | { ok: false; error: string };
type SearchResult =
  | { ok: true; results: PromptSearchResult[] }
  | { ok: false; error: string };
type ExportLibraryResult =
  | { ok: true; cancelled: boolean }
  | { ok: false; error: string };
type PrepareImportResult =
  | { ok: true; cancelled: true }
  | { ok: true; cancelled: false; token: string }
  | { ok: false; error: string };

contextBridge.exposeInMainWorld("promptManager", {
  getShortcutStatus: (): Promise<{ label: string; error: string | null }> =>
    ipcRenderer.invoke("app:shortcut-status"),
  loadLibrary: (): Promise<LoadLibraryResult> => ipcRenderer.invoke("library:load"),
  searchLibrary: (query: string, scope: SearchScope): Promise<SearchResult> =>
    ipcRenderer.invoke("library:search", query, scope),
  exportLibrary: (): Promise<ExportLibraryResult> =>
    ipcRenderer.invoke("library:export"),
  prepareLibraryImport: (): Promise<PrepareImportResult> =>
    ipcRenderer.invoke("library:prepare-import"),
  cancelLibraryImport: (token: string): Promise<void> =>
    ipcRenderer.invoke("library:cancel-import", token),
  confirmLibraryImport: (
    token: string
  ): Promise<
    | { ok: true; backupPath: string | null; backupToken: string | null }
    | { ok: false; error: string }
  > =>
    ipcRenderer.invoke("library:confirm-import", token),
  openBackupFolder: (
    token: string
  ): Promise<{ ok: true } | { ok: false; error: string }> =>
    ipcRenderer.invoke("library:open-backup-folder", token),
  createPrompt: (input: PromptInput): Promise<SavePromptResult> =>
    ipcRenderer.invoke("library:create-prompt", input),
  updatePrompt: (
    id: string,
    input: PromptInput
  ): Promise<SavePromptResult> =>
    ipcRenderer.invoke("library:update-prompt", id, input),
  deletePrompt: (id: string): Promise<DeletePromptResult> =>
    ipcRenderer.invoke("library:delete-prompt", id),
  renameCategory: (id: string, name: string): Promise<OrganizationMutationResult> =>
    ipcRenderer.invoke("library:rename-category", id, name),
  deleteCategory: (id: string): Promise<OrganizationMutationResult> =>
    ipcRenderer.invoke("library:delete-category", id),
  renameTag: (id: string, name: string): Promise<OrganizationMutationResult> =>
    ipcRenderer.invoke("library:rename-tag", id, name),
  deleteTag: (id: string): Promise<OrganizationMutationResult> =>
    ipcRenderer.invoke("library:delete-tag", id),
  onCloseRequested: (listener: () => void): void => {
    ipcRenderer.on("management-window:close-requested", listener);
    ipcRenderer.send("management-window:ready");
  },
  respondToCloseRequest: (shouldClose: boolean): void => {
    ipcRenderer.send("management-window:close-response", shouldClose);
  }
});
