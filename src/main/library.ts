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

export type PromptInput = {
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

  async createPrompt(input: PromptInput): Promise<Prompt> {
    const normalizedInput = validatePromptInput(input);

    const library = await this.repository.load();
    const prompt: Prompt = {
      id: this.createId(),
      ...normalizedInput,
      createdAt: this.now().toISOString(),
      lastUsedAt: null
    };

    await this.repository.replace({
      prompts: [...library.prompts, prompt]
    });

    return prompt;
  }

  async updatePrompt(id: string, input: PromptInput): Promise<Prompt> {
    const normalizedInput = validatePromptInput(input);
    const library = await this.repository.load();
    const promptIndex = library.prompts.findIndex((prompt) => prompt.id === id);
    const currentPrompt = library.prompts[promptIndex];
    if (!currentPrompt) {
      throw new Error("prompt not found");
    }

    const prompt: Prompt = {
      ...currentPrompt,
      ...normalizedInput
    };
    const prompts = [...library.prompts];
    prompts[promptIndex] = prompt;
    await this.repository.replace({ prompts });
    return prompt;
  }

  async deletePrompt(id: string): Promise<void> {
    const library = await this.repository.load();
    const prompts = library.prompts.filter((prompt) => prompt.id !== id);
    if (prompts.length === library.prompts.length) {
      throw new Error("prompt not found");
    }
    await this.repository.replace({ prompts });
  }
}

function validatePromptInput(input: PromptInput): PromptInput {
  const title = input.title.trim();
  if (title.length === 0) {
    throw new PromptValidationError("标题不能为空");
  }
  if (input.body.trim().length === 0) {
    throw new PromptValidationError("正文不能为空");
  }
  return { title, body: input.body };
}
