const emptyState = document.querySelector(".empty-state");
const promptList = document.querySelector(".prompt-list");
const promptForm = document.querySelector(".prompt-form");
const errorMessage = document.querySelector(".error");
const addButton = document.querySelector("[data-action='add']");
const formTitle = document.querySelector(".prompt-form-title");
const discardDialog = document.querySelector(".discard-dialog");
const deleteDialog = document.querySelector(".delete-dialog");
const deleteButton = document.querySelector("[data-action='delete']");
let prompts = [];
let selectedPrompt = null;
let formSnapshot = null;
let pendingLeaveAction = null;
let pendingStayAction = null;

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

    article.append(heading, body);
    article.addEventListener("click", () => {
      if (selectedPrompt?.id === prompt.id) {
        return;
      }
      attemptLeave(() => showEditForm(prompt));
    });
    promptList.append(article);
  }
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

async function refreshPrompts() {
  const result = await window.promptManager.listPrompts();
  if (!result.ok) {
    showError(result.error);
    return;
  }
  showPrompts(result.prompts);
}

function showAddForm() {
  selectedPrompt = null;
  formTitle.textContent = "添加提示词";
  promptForm.reset();
  formSnapshot = { title: "", body: "" };
  deleteButton.hidden = true;
  emptyState.hidden = true;
  addButton.hidden = true;
  promptForm.hidden = false;
  promptForm.elements.title.focus();
}

function showEditForm(prompt) {
  selectedPrompt = prompt;
  formTitle.textContent = "编辑提示词";
  promptForm.elements.title.value = prompt.title;
  promptForm.elements.body.value = prompt.body;
  formSnapshot = { title: prompt.title, body: prompt.body };
  deleteButton.hidden = false;
  addButton.hidden = true;
  promptForm.hidden = false;
  promptForm.elements.title.focus();
}

function closeForm() {
  selectedPrompt = null;
  formSnapshot = null;
  promptForm.reset();
  promptForm.hidden = true;
  deleteButton.hidden = true;
  showPrompts(prompts);
}

function isFormDirty() {
  return (
    !promptForm.hidden &&
    formSnapshot !== null &&
    (promptForm.elements.title.value !== formSnapshot.title ||
      promptForm.elements.body.value !== formSnapshot.body)
  );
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
  await refreshPrompts();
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
    body: promptForm.elements.body.value
  };
  const result = selectedPrompt
    ? await window.promptManager.updatePrompt(selectedPrompt.id, input)
    : await window.promptManager.createPrompt(input);

  if (!result.ok) {
    showError(result.error);
    return;
  }

  closeForm();
  await refreshPrompts();
});

void refreshPrompts();
