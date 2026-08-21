const emptyState = document.querySelector(".empty-state");
const promptList = document.querySelector(".prompt-list");
const promptForm = document.querySelector(".prompt-form");
const errorMessage = document.querySelector(".error");
const addButton = document.querySelector("[data-action='add']");
const formTitle = document.querySelector(".prompt-form-title");
const discardDialog = document.querySelector(".discard-dialog");
const deleteDialog = document.querySelector(".delete-dialog");
const deleteButton = document.querySelector("[data-action='delete']");
const organizationManager = document.querySelector(".organization-manager");
const searchControls = document.querySelector(".search-controls");
const searchInput = document.querySelector(".search-input");
const searchScopes = document.querySelector(".search-scopes");
const noSearchResults = document.querySelector(".no-search-results");
const currentShortcut = document.querySelector(".current-shortcut");
const libraryActions = document.querySelector(".library-actions");
const importDialog = document.querySelector(".import-dialog");
const importEmptyButton = document.querySelector("[data-action='import-empty']");
const importNonemptyButton = document.querySelector("[data-action='import-nonempty']");
const importSuccess = document.querySelector(".import-success");
const backupPath = document.querySelector(".backup-path");
let pendingImportToken = null;
let latestBackupToken = null;
let importSelectionInFlight = false;
let prompts = [];
let categories = [];
let tags = [];
let selectedPrompt = null;
let formSnapshot = null;
let pendingLeaveAction = null;
let pendingStayAction = null;
let stagedCategories = [];
let stagedTags = [];
let nextStagedOrganizationId = 0;
let searchRevision = 0;

function showPrompts(results) {
  promptList.replaceChildren();
  const empty = libraryIsEmpty();
  emptyState.hidden = !empty;
  addButton.hidden = empty;
  libraryActions.hidden = empty;
  searchControls.hidden = prompts.length === 0;
  organizationManager.hidden = empty;
  noSearchResults.hidden =
    prompts.length === 0 || results.length !== 0 || searchInput.value.trim().length === 0;

  for (const result of results) {
    const prompt = result.prompt;
    const article = document.createElement("article");
    article.className = "prompt-card";
    article.setAttribute("aria-label", prompt.title);

    const heading = document.createElement("h2");
    appendHighlightedText(heading, result.title);
    const body = document.createElement("pre");
    appendHighlightedText(body, result.bodySummary);

    article.append(heading, body);
    if (result.category) {
      const categoryText = document.createElement("p");
      categoryText.append("分类：");
      appendHighlightedText(categoryText, result.category.text);
      article.append(categoryText);
    }
    if (result.tags.length > 0) {
      const tagText = document.createElement("p");
      tagText.append("标签：");
      result.tags.forEach((tag, index) => {
        if (index > 0) tagText.append("、");
        appendHighlightedText(tagText, tag.text);
      });
      article.append(tagText);
    }
    article.addEventListener("click", () => {
      if (selectedPrompt?.id === prompt.id) {
        return;
      }
      attemptLeave(() => showEditForm(prompt));
    });
    promptList.append(article);
  }
}

function libraryIsEmpty() {
  return prompts.length === 0 && categories.length === 0 && tags.length === 0;
}

function appendHighlightedText(container, segments) {
  for (const segment of segments) {
    const node = segment.matched ? document.createElement("mark") : document.createTextNode(segment.text);
    if (segment.matched) node.textContent = segment.text;
    container.append(node);
  }
}

function selectedSearchScope() {
  return searchScopes.querySelector("input[name='searchScope']:checked").value;
}

async function runSearch() {
  const revision = ++searchRevision;
  const result = await window.promptManager.searchLibrary(searchInput.value, selectedSearchScope());
  if (revision !== searchRevision) return;
  if (!result.ok) {
    showError(result.error);
    return;
  }
  showPrompts(result.results);
}

function renderOrganizationManager() {
  renderOrganizationRows(
    document.querySelector(".category-manager-list"),
    categories,
    "分类",
    window.promptManager.renameCategory,
    window.promptManager.deleteCategory
  );
  renderOrganizationRows(
    document.querySelector(".tag-manager-list"),
    tags,
    "标签",
    window.promptManager.renameTag,
    window.promptManager.deleteTag
  );
}

function renderOrganizationRows(container, entities, label, rename, remove) {
  container.replaceChildren();
  for (const entity of entities) {
    const group = document.createElement("div");
    group.className = "organization-row";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", `${label} ${entity.name}`);
    const input = document.createElement("input");
    input.value = entity.name;
    input.setAttribute("aria-label", `${label}名`);
    const renameButton = document.createElement("button");
    renameButton.type = "button";
    renameButton.textContent = "重命名";
    renameButton.addEventListener("click", async () => {
      errorMessage.hidden = true;
      const result = await rename(entity.id, input.value);
      if (!result.ok) {
        showError(result.error);
        return;
      }
      await refreshLibrary();
    });
    const deleteOrganizationButton = document.createElement("button");
    deleteOrganizationButton.type = "button";
    deleteOrganizationButton.textContent = "删除";
    deleteOrganizationButton.addEventListener("click", async () => {
      errorMessage.hidden = true;
      const result = await remove(entity.id);
      if (!result.ok) {
        showError(result.error);
        return;
      }
      await refreshLibrary();
    });
    group.append(input, renameButton, deleteOrganizationButton);
    container.append(group);
  }
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

async function refreshLibrary() {
  const result = await window.promptManager.loadLibrary();
  if (!result.ok) {
    showError(result.error);
    return;
  }
  categories = result.library.categories;
  tags = result.library.tags;
  prompts = result.library.prompts;
  await runSearch();
  renderOrganizationManager();
}

function organizationOptions(entities, staged) {
  return [
    ...entities.map((entity) => ({ value: entity.id, name: entity.name })),
    ...staged.map((entity) => ({ value: entity.token, name: entity.name }))
  ];
}

function selectedTagValues() {
  return Array.from(promptForm.querySelectorAll("input[name='tagChoice']:checked")).map(
    (input) => input.value
  );
}

function renderOrganizationInputs(categoryValue = "", tagValues = []) {
  const categorySelect = promptForm.elements.category;
  categorySelect.replaceChildren(new Option("未分类", ""));
  for (const option of organizationOptions(categories, stagedCategories)) {
    categorySelect.add(new Option(option.name, option.value));
  }
  categorySelect.value = categoryValue;

  const tagOptions = promptForm.querySelector(".tag-options");
  tagOptions.replaceChildren();
  for (const option of organizationOptions(tags, stagedTags)) {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "tagChoice";
    checkbox.value = option.value;
    checkbox.checked = tagValues.includes(option.value);
    label.append(checkbox, document.createTextNode(option.name));
    tagOptions.append(label);
  }
}

function captureFormState() {
  return {
    title: promptForm.elements.title.value,
    body: promptForm.elements.body.value,
    category: promptForm.elements.category.value,
    tags: selectedTagValues().sort()
  };
}

function showAddForm() {
  selectedPrompt = null;
  formTitle.textContent = "添加提示词";
  promptForm.reset();
  stagedCategories = [];
  stagedTags = [];
  renderOrganizationInputs();
  formSnapshot = captureFormState();
  deleteButton.hidden = true;
  emptyState.hidden = true;
  addButton.hidden = true;
  promptForm.hidden = false;
  organizationManager.hidden = true;
  promptForm.elements.title.focus();
}

function showEditForm(prompt) {
  selectedPrompt = prompt;
  formTitle.textContent = "编辑提示词";
  promptForm.elements.title.value = prompt.title;
  promptForm.elements.body.value = prompt.body;
  stagedCategories = [];
  stagedTags = [];
  renderOrganizationInputs(prompt.categoryId ?? "", prompt.tagIds);
  formSnapshot = captureFormState();
  deleteButton.hidden = false;
  addButton.hidden = true;
  promptForm.hidden = false;
  organizationManager.hidden = true;
  promptForm.elements.title.focus();
}

function closeForm() {
  selectedPrompt = null;
  formSnapshot = null;
  promptForm.reset();
  stagedCategories = [];
  stagedTags = [];
  promptForm.hidden = true;
  const empty = libraryIsEmpty();
  emptyState.hidden = !empty;
  addButton.hidden = empty;
  organizationManager.hidden = empty;
  deleteButton.hidden = true;
}

function isFormDirty() {
  return !promptForm.hidden && formSnapshot !== null &&
    JSON.stringify(captureFormState()) !== JSON.stringify(formSnapshot);
}

function stageOrganization(kind) {
  errorMessage.hidden = true;
  const isCategory = kind === "category";
  const input = promptForm.elements[isCategory ? "newCategory" : "newTag"];
  const name = input.value.trim();
  const label = isCategory ? "分类" : "标签";
  const entities = isCategory ? categories : tags;
  const staged = isCategory ? stagedCategories : stagedTags;
  if (name.length === 0) {
    showError(`${label}名不能为空`);
    return;
  }
  const key = name.toLowerCase();
  if ([...entities, ...staged].some((entity) => entity.name.toLowerCase() === key)) {
    showError(`${label}已存在`);
    return;
  }
  const token = `new-${kind}-${nextStagedOrganizationId++}`;
  const priorCategory = promptForm.elements.category.value;
  const priorTags = selectedTagValues();
  staged.push({ token, name });
  input.value = "";
  renderOrganizationInputs(
    isCategory ? token : priorCategory,
    isCategory ? priorTags : [...priorTags, token]
  );
}

function choiceFromValue(value, staged) {
  const draft = staged.find((entity) => entity.token === value);
  return draft ? { type: "new", name: draft.name } : { type: "existing", id: value };
}

function attemptLeave(action, stay = () => {}) {
  if (!isFormDirty()) {
    action();
    return;
  }
  pendingLeaveAction = action;
  pendingStayAction = stay;
  discardDialog.showModal();
}

document.querySelector("[data-action='add-first']").addEventListener("click", showAddForm);
async function prepareImport() {
  if (importSelectionInFlight) return;
  importSelectionInFlight = true;
  importEmptyButton.disabled = true;
  importNonemptyButton.disabled = true;
  try {
    errorMessage.hidden = true;
    importSuccess.hidden = true;
    latestBackupToken = null;
    const result = await window.promptManager.prepareLibraryImport();
    if (!result.ok) {
      showError(result.error);
      return;
    }
    if (result.cancelled) return;
    pendingImportToken = result.token;
    importDialog.showModal();
  } finally {
    importSelectionInFlight = false;
    importEmptyButton.disabled = false;
    importNonemptyButton.disabled = false;
  }
}

function startImport() {
  if (!promptForm.hidden) closeForm();
  void prepareImport();
}

importEmptyButton.addEventListener("click", () => attemptLeave(startImport));
importNonemptyButton.addEventListener("click", () => attemptLeave(startImport));
document.querySelector("[data-action='cancel-import']").addEventListener("click", () => {
  if (pendingImportToken) {
    void window.promptManager.cancelLibraryImport(pendingImportToken);
  }
  pendingImportToken = null;
  importDialog.close();
});
document.querySelector("[data-action='confirm-import']").addEventListener("click", async () => {
  if (!pendingImportToken) return;
  errorMessage.hidden = true;
  const token = pendingImportToken;
  pendingImportToken = null;
  const result = await window.promptManager.confirmLibraryImport(token);
  importDialog.close();
  if (!result.ok) {
    showError(result.error);
    return;
  }
  await refreshLibrary();
  if (result.backupPath) {
    backupPath.textContent = `备份路径：${result.backupPath}`;
    latestBackupToken = result.backupToken;
    importSuccess.hidden = false;
  }
});
document.querySelector("[data-action='open-backup-folder']").addEventListener("click", async () => {
  if (!latestBackupToken) return;
  errorMessage.hidden = true;
  const result = await window.promptManager.openBackupFolder(latestBackupToken);
  if (!result.ok) showError(result.error);
});
addButton.addEventListener("click", showAddForm);
document.querySelector("[data-action='export']").addEventListener("click", async () => {
  errorMessage.hidden = true;
  const result = await window.promptManager.exportLibrary();
  if (!result.ok) showError(result.error);
});
document.querySelector("[data-action='create-category']").addEventListener("click", () => {
  stageOrganization("category");
});
document.querySelector("[data-action='create-tag']").addEventListener("click", () => {
  stageOrganization("tag");
});
document.querySelector("[data-action='cancel']").addEventListener("click", closeForm);
deleteButton.addEventListener("click", () => deleteDialog.showModal());
document.querySelector("[data-action='cancel-delete']").addEventListener("click", () => {
  deleteDialog.close();
});
document.querySelector("[data-action='confirm-delete']").addEventListener("click", async () => {
  if (!selectedPrompt) {
    deleteDialog.close();
    return;
  }
  errorMessage.hidden = true;
  const result = await window.promptManager.deletePrompt(selectedPrompt.id);
  deleteDialog.close();
  if (!result.ok) {
    showError(result.error);
    return;
  }
  closeForm();
  await refreshLibrary();
});
document.querySelector("[data-action='keep-editing']").addEventListener("click", () => {
  const action = pendingStayAction;
  pendingLeaveAction = null;
  pendingStayAction = null;
  discardDialog.close();
  promptForm.elements.title.focus();
  action?.();
});
document.querySelector("[data-action='discard']").addEventListener("click", () => {
  const action = pendingLeaveAction;
  pendingLeaveAction = null;
  pendingStayAction = null;
  discardDialog.close();
  action?.();
});

window.promptManager.onCloseRequested(() => {
  attemptLeave(
    () => window.promptManager.respondToCloseRequest(true),
    () => window.promptManager.respondToCloseRequest(false)
  );
});

promptForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorMessage.hidden = true;
  const input = {
    title: promptForm.elements.title.value,
    body: promptForm.elements.body.value,
    category: promptForm.elements.category.value
      ? choiceFromValue(promptForm.elements.category.value, stagedCategories)
      : null,
    tags: selectedTagValues().map((value) => choiceFromValue(value, stagedTags))
  };
  const result = selectedPrompt
    ? await window.promptManager.updatePrompt(selectedPrompt.id, input)
    : await window.promptManager.createPrompt(input);

  if (!result.ok) {
    showError(result.error);
    return;
  }

  closeForm();
  await refreshLibrary();
});

searchInput.addEventListener("input", () => void runSearch());
searchScopes.addEventListener("change", () => void runSearch());

void window.promptManager.getShortcutStatus().then((status) => {
  currentShortcut.textContent = `当前全局快捷键：${status.label}`;
  if (status.error) showError(status.error);
});
void refreshLibrary();
