export type Prompt = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export type LocalLibrary = {
  prompts: Prompt[];
};

export interface LibraryRepository {
  load(): Promise<LocalLibrary>;
  replace(library: LocalLibrary): Promise<void>;
}

export class PromptValidationError extends Error {
  constructor(readonly userMessage: string) {
    super(userMessage);
    this.name = "PromptValidationError";
  }
}

export type CreatePromptInput = {
  title: string;
  body: string;
};

export class PromptLibrary {
  constructor(
    private readonly repository: LibraryRepository,
    private readonly now: () => Date,
    private readonly createId: () => string
  ) {}

  async listPrompts(): Promise<Prompt[]> {
    const library = await this.repository.load();
    return library.prompts;
  }

  async createPrompt(input: CreatePromptInput): Promise<Prompt> {
    const title = input.title.trim();
    if (title.length === 0) {
      throw new PromptValidationError("标题不能为空");
    }
    if (input.body.trim().length === 0) {
      throw new PromptValidationError("正文不能为空");
    }

    const library = await this.repository.load();
    const prompt: Prompt = {
      id: this.createId(),
      title,
      body: input.body,
      createdAt: this.now().toISOString(),
      lastUsedAt: null
    };

    await this.repository.replace({
      prompts: [...library.prompts, prompt]
    });

    return prompt;
  }
}
