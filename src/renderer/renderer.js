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

function showPrompts(nextPrompts) {
  prompts = nextPrompts;
  promptList.replaceChildren();
  emptyState.hidden = prompts.length !== 0;
  addButton.hidden = prompts.length === 0;

  for (const prompt of prompts) {
    const article = document.createElement("article");
    article.className = "prompt-card";
    article.setAttribute("aria-label", prompt.title);

    const heading = document.createElement("h2");
    heading.textContent = prompt.title;
    const body = document.createElement("pre");
    body.textContent = prompt.body;
    const category = categories.find((candidate) => candidate.id === prompt.categoryId);
    const promptTags = prompt.tagIds
      .map((id) => tags.find((candidate) => candidate.id === id))
      .filter(Boolean);

    article.append(heading, body);
    if (category) {
      const categoryText = document.createElement("p");
      categoryText.textContent = `分类：${category.name}`;
      article.append(categoryText);
    }
    if (promptTags.length > 0) {
      const tagText = document.createElement("p");
      tagText.textContent = `标签：${promptTags.map((tag) => tag.name).join("、")}`;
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
  showPrompts(result.library.prompts);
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
  organizationManager.hidden = false;
  deleteButton.hidden = true;
  showPrompts(prompts);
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
addButton.addEventListener("click", showAddForm);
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

void refreshLibrary();
