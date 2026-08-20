import type { PromptLibrary } from "./library";
import type { LibraryFileAdapter } from "./library-file-adapter";
import { decodeLibraryFile, encodeLibraryFile } from "./library-file-format";
import type { BackupReceipt, LibraryBackupAdapter } from "./library-backup-adapter";

export class LibraryFileTransfer {
  private pendingImport: {
    token: string;
    library: ReturnType<typeof decodeLibraryFile>;
  } | null = null;
  private latestBackup: {
    token: string;
    receipt: BackupReceipt;
  } | null = null;

  constructor(
    private readonly library: PromptLibrary,
    private readonly fileAdapter: LibraryFileAdapter,
    private readonly backupAdapter: LibraryBackupAdapter,
    private readonly createToken: () => string
  ) {}

  async exportLibrary(): Promise<"saved" | "cancelled"> {
    const document = encodeLibraryFile(await this.library.snapshotLibrary());
    return this.fileAdapter.save(document);
  }

  async prepareImport(): Promise<{ kind: "ready"; token: string } | { kind: "cancelled" }> {
    this.pendingImport = null;
    const selection = await this.fileAdapter.select();
    if (selection.kind === "cancelled") return selection;
    const token = this.createToken();
    this.pendingImport = {
      token,
      library: decodeLibraryFile(selection.document)
    };
    return { kind: "ready", token };
  }

  cancelImport(token: string): void {
    if (this.pendingImport?.token === token) this.pendingImport = null;
  }

  async confirmImport(
    token: string
  ): Promise<{ backupPath: string; backupToken: string } | null> {
    if (this.pendingImport?.token !== token) {
      throw new Error("pending import not found");
    }
    const candidate = this.pendingImport.library;
    this.pendingImport = null;
    this.latestBackup = null;
    const backup = await this.library.replaceLibrary(candidate, (current) =>
      this.backupAdapter.create(encodeLibraryFile(current))
    );
    if (!backup) return null;
    const backupToken = this.createToken();
    this.latestBackup = { token: backupToken, receipt: backup };
    return { backupPath: backup.filePath, backupToken };
  }

  async openBackupFolder(token: string): Promise<void> {
    if (this.latestBackup?.token !== token) {
      throw new Error("backup not found");
    }
    await this.backupAdapter.openFolder(this.latestBackup.receipt.folderPath);
  }
}
