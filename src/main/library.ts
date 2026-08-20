export type Prompt = {
  id: string;
  title: string;
  body: string;
  categoryId: string | null;
  tagIds: string[];
  createdAt: string;
  lastUsedAt: string | null;
};

export type Category = { id: string; name: string };
export type Tag = { id: string; name: string };

export type LocalLibrary = {
  prompts: Prompt[];
  categories: Category[];
  tags: Tag[];
};

export interface LibraryRepository {
  load(): Promise<LocalLibrary>;
  replace(library: LocalLibrary): Promise<void>;
}

export interface ClipboardWriter {
  writeText(text: string): Promise<void>;
}

export class ClipboardWriteError extends Error {
  constructor() {
    super("clipboard write failed");
    this.name = "ClipboardWriteError";
  }
}

export class LibraryBackupError extends Error {
  constructor() {
    super("library backup failed");
    this.name = "LibraryBackupError";
  }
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
  category: OrganizationChoice | null;
  tags: OrganizationChoice[];
};

export type OrganizationChoice =
  | { type: "existing"; id: string }
  | { type: "new"; name: string };

export class PromptLibrary {
  private mutationQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly repository: LibraryRepository,
    private readonly now: () => Date,
    private readonly createId: () => string,
    private readonly clipboardWriter: ClipboardWriter
  ) {}

  async loadLibrary(): Promise<LocalLibrary> {
    return this.repository.load();
  }

  async snapshotLibrary(): Promise<LocalLibrary> {
    return this.enqueueMutation(() => this.repository.load());
  }

  async replaceLibrary<Backup>(
    candidate: LocalLibrary,
    createBackup: (current: LocalLibrary) => Promise<Backup>
  ): Promise<Backup | null> {
    return this.enqueueMutation(async () => {
      const current = await this.repository.load();
      const empty =
        current.prompts.length === 0 &&
        current.categories.length === 0 &&
        current.tags.length === 0;
      let backup: Backup | null = null;
      if (!empty) {
        try {
          backup = await createBackup(current);
        } catch {
          throw new LibraryBackupError();
        }
      }
      await this.repository.replace(candidate);
      return backup;
    });
  }

  async createPrompt(input: PromptInput): Promise<Prompt> {
    return this.enqueueMutation(async () => {
      const normalizedInput = validatePromptInput(input);

      const library = await this.repository.load();
      const organization = this.resolveOrganization(library, normalizedInput);
      const prompt: Prompt = {
        id: this.createId(),
        title: normalizedInput.title,
        body: normalizedInput.body,
        categoryId: organization.categoryId,
        tagIds: organization.tagIds,
        createdAt: this.now().toISOString(),
        lastUsedAt: null
      };

      await this.repository.replace({
        ...library,
        prompts: [...library.prompts, prompt],
        categories: organization.categories,
        tags: organization.tags
      });

      return prompt;
    });
  }

  async updatePrompt(id: string, input: PromptInput): Promise<Prompt> {
    return this.enqueueMutation(async () => {
      const normalizedInput = validatePromptInput(input);
      const library = await this.repository.load();
      const organization = this.resolveOrganization(library, normalizedInput);
      const promptIndex = library.prompts.findIndex((prompt) => prompt.id === id);
      const currentPrompt = library.prompts[promptIndex];
      if (!currentPrompt) {
        throw new Error("prompt not found");
      }

      const prompt: Prompt = {
        ...currentPrompt,
        title: normalizedInput.title,
        body: normalizedInput.body,
        categoryId: organization.categoryId,
        tagIds: organization.tagIds
      };
      const prompts = [...library.prompts];
      prompts[promptIndex] = prompt;
      await this.repository.replace({
        ...library,
        prompts,
        categories: organization.categories,
        tags: organization.tags
      });
      return prompt;
    });
  }

  async deletePrompt(id: string): Promise<void> {
    return this.enqueueMutation(async () => {
      const library = await this.repository.load();
      const prompts = library.prompts.filter((prompt) => prompt.id !== id);
      if (prompts.length === library.prompts.length) {
        throw new Error("prompt not found");
      }
      await this.repository.replace({ ...library, prompts });
    });
  }

  async retrievePrompt(id: string): Promise<Prompt> {
    return this.enqueueMutation(async () => {
      const localLibrary = await this.repository.load();
      const promptIndex = localLibrary.prompts.findIndex((prompt) => prompt.id === id);
      const currentPrompt = localLibrary.prompts[promptIndex];
      if (!currentPrompt) {
        throw new Error("prompt not found");
      }
      try {
        await this.clipboardWriter.writeText(currentPrompt.body);
      } catch {
        throw new ClipboardWriteError();
      }
      const prompt = { ...currentPrompt, lastUsedAt: this.now().toISOString() };
      const prompts = [...localLibrary.prompts];
      prompts[promptIndex] = prompt;
      await this.repository.replace({ ...localLibrary, prompts });
      return prompt;
    });
  }

  async renameCategory(id: string, name: string): Promise<void> {
    return this.enqueueMutation(async () => {
      const library = await this.repository.load();
      await this.repository.replace({
        ...library,
        categories: renameOrganization(library.categories, id, name, "分类")
      });
    });
  }

  async renameTag(id: string, name: string): Promise<void> {
    return this.enqueueMutation(async () => {
      const library = await this.repository.load();
      await this.repository.replace({
        ...library,
        tags: renameOrganization(library.tags, id, name, "标签")
      });
    });
  }

  async deleteCategory(id: string): Promise<void> {
    return this.enqueueMutation(async () => {
      const library = await this.repository.load();
      if (!library.categories.some((category) => category.id === id)) {
        throw new Error("category not found");
      }
      await this.repository.replace({
        ...library,
        categories: library.categories.filter((category) => category.id !== id),
        prompts: library.prompts.map((prompt) => ({
          ...prompt,
          categoryId: prompt.categoryId === id ? null : prompt.categoryId
        }))
      });
    });
  }

  async deleteTag(id: string): Promise<void> {
    return this.enqueueMutation(async () => {
      const library = await this.repository.load();
      if (!library.tags.some((tag) => tag.id === id)) {
        throw new Error("tag not found");
      }
      await this.repository.replace({
        ...library,
        tags: library.tags.filter((tag) => tag.id !== id),
        prompts: library.prompts.map((prompt) => ({
          ...prompt,
          tagIds: prompt.tagIds.filter((tagId) => tagId !== id)
        }))
      });
    });
  }

  private enqueueMutation<T>(mutation: () => Promise<T>): Promise<T> {
    const result = this.mutationQueue.then(mutation);
    this.mutationQueue = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  private resolveOrganization(
    library: LocalLibrary,
    input: PromptInput
  ): {
    categoryId: string | null;
    tagIds: string[];
    categories: Category[];
    tags: Tag[];
  } {
    const categories = [...library.categories];
    const tags = [...library.tags];
    const categoryId = input.category
      ? this.resolveChoice(input.category, categories, "分类")
      : null;
    const tagIds = input.tags.map((choice) =>
      this.resolveChoice(choice, tags, "标签")
    );
    return { categoryId, tagIds, categories, tags };
  }

  private resolveChoice<T extends Category | Tag>(
    choice: OrganizationChoice,
    entities: T[],
    label: "分类" | "标签"
  ): string {
    if (choice.type === "existing") {
      if (!entities.some((entity) => entity.id === choice.id)) {
        throw new PromptValidationError(`${label}不存在`);
      }
      return choice.id;
    }
    const name = validateOrganizationName(choice.name, label);
    if (entities.some((entity) => organizationKey(entity.name) === organizationKey(name))) {
      throw new PromptValidationError(`${label}已存在`);
    }
    const entity = { id: this.createId(), name } as T;
    entities.push(entity);
    return entity.id;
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
  return { ...input, title, body: input.body };
}

function validateOrganizationName(name: string, label: "分类" | "标签"): string {
  const normalizedName = name.trim();
  if (normalizedName.length === 0) {
    throw new PromptValidationError(`${label}名不能为空`);
  }
  return normalizedName;
}

function organizationKey(name: string): string {
  return name.toLowerCase();
}

function renameOrganization<T extends Category | Tag>(
  entities: T[],
  id: string,
  name: string,
  label: "分类" | "标签"
): T[] {
  const current = entities.find((entity) => entity.id === id);
  if (!current) {
    throw new Error(`${label} not found`);
  }
  const normalizedName = validateOrganizationName(name, label);
  if (
    entities.some(
      (entity) =>
        entity.id !== id && organizationKey(entity.name) === organizationKey(normalizedName)
    )
  ) {
    throw new PromptValidationError(`${label}已存在`);
  }
  return entities.map((entity) =>
    entity.id === id ? ({ ...entity, name: normalizedName } as T) : entity
  );
}
