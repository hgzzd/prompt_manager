import { dialog, type BrowserWindow, type OpenDialogOptions } from "electron";
import { readFile, writeFile } from "node:fs/promises";

export interface LibraryFileAdapter {
  save(document: string): Promise<"saved" | "cancelled">;
  select(): Promise<{ kind: "selected"; document: string } | { kind: "cancelled" }>;
}

export class ElectronLibraryFileAdapter implements LibraryFileAdapter {
  constructor(private readonly ownerWindow: () => BrowserWindow | null) {}

  async save(document: string): Promise<"saved" | "cancelled"> {
    const owner = this.ownerWindow();
    const options = {
      title: "导出资料库",
      defaultPath: "prompt-library.json",
      filters: [{ name: "JSON", extensions: ["json"] }]
    };
    const selection = owner
      ? await dialog.showSaveDialog(owner, options)
      : await dialog.showSaveDialog(options);
    if (selection.canceled || !selection.filePath) {
      return "cancelled";
    }
    await writeFile(selection.filePath, document, "utf8");
    return "saved";
  }

  async select(): Promise<
    { kind: "selected"; document: string } | { kind: "cancelled" }
  > {
    const owner = this.ownerWindow();
    const options: OpenDialogOptions = {
      title: "导入资料库",
      properties: ["openFile"],
      filters: [{ name: "JSON", extensions: ["json"] }]
    };
    const selection = owner
      ? await dialog.showOpenDialog(owner, options)
      : await dialog.showOpenDialog(options);
    const filePath = selection.filePaths[0];
    if (selection.canceled || !filePath) return { kind: "cancelled" };
    return { kind: "selected", document: await readFile(filePath, "utf8") };
  }
}

export class TestLibraryFileAdapter implements LibraryFileAdapter {
  private importSelectionCount = 0;

  constructor(
    private readonly exportPath: string,
    private readonly importPath: string,
    private readonly importDelayMs = 0,
    private readonly importSelectionCountPath?: string
  ) {}

  async save(document: string): Promise<"saved"> {
    await writeFile(this.exportPath, document, "utf8");
    return "saved";
  }

  async select(): Promise<{ kind: "selected"; document: string }> {
    this.importSelectionCount += 1;
    if (this.importSelectionCountPath) {
      await writeFile(
        this.importSelectionCountPath,
        String(this.importSelectionCount),
        "utf8"
      );
    }
    if (this.importDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.importDelayMs));
    }
    return { kind: "selected", document: await readFile(this.importPath, "utf8") };
  }
}
