import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { clipboard } from "electron";
import type { ClipboardWriter } from "./library";

export class SystemClipboardWriter implements ClipboardWriter {
  async writeText(text: string): Promise<void> {
    clipboard.writeText(text, "clipboard");
  }
}

export class TestFileClipboardWriter implements ClipboardWriter {
  constructor(
    private readonly destination: string,
    private readonly shouldFail: boolean
  ) {}

  async writeText(text: string): Promise<void> {
    if (this.shouldFail) {
      throw new Error("simulated clipboard failure");
    }
    await mkdir(path.dirname(this.destination), { recursive: true });
    await writeFile(this.destination, text, "utf8");
  }
}
