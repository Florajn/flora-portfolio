const form = document.querySelector("#dev-project-form");
const list = document.querySelector("#project-list");
const filter = document.querySelector("#category-filter");
const status = document.querySelector("#editor-status");
const formStatus = document.querySelector("#form-status");
const create = document.querySelector("#new-project");
const publish = document.querySelector("#publish-project");
const unpublish = document.querySelector("#unpublish-project");
const remove = document.querySelector("#delete-project");
const view = document.querySelector("#view-project");
const endpoint = "/api/development";
let catalog;
let selected;
let dirty = false;
let busy = false;

async function api(path = "", method = "GET", data) {
  const response = await fetch(endpoint + path, {
    method, headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  if (response.status === 401) {
    location.replace("/login?next=development");
    throw new Error("请重新登录。");
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "请求失败，请稍后重试。");
  return result;
}

function renderList() {
  const visible = catalog.projects.filter(project => !filter.value || project.category === filter.value);
  list.replaceChildren();
  for (const project of visible) {
    const row = document.createElement("li");
    const button = document.createElement("button");
    const name = document.createElement("strong");
    const details = document.createElement("small");
    name.textContent = project.title;
    const state = project.isPublished ? (project.changes ? "有未发布修改" : "已发布") : "草稿";
    details.textContent = [catalog.categories[project.category], catalog.statuses[project.status], state].join(" · ");
    button.type = "button";
    if (project.id === selected?.id) button.setAttribute("aria-current", "true");
    button.append(name, details);
    button.addEventListener("click", () => {
      if (canLeave()) void run(async () => fill(await api("/" + project.id)));
    });
    row.append(button);
    list.append(row);
  }
  if (!visible.length) {
    const empty = document.createElement("li");
    empty.className = "muted";
    empty.textContent = "此分类暂无项目。";
    list.append(empty);
  }
}

function fill(project = {}) {
  selected = project.id ? project : null;
  form.reset();
  form.elements.status.value = "in-progress";
  for (const [name, value] of Object.entries(project)) {
    const field = form.elements.namedItem(name);
    if (!field) continue;
    field.value = name === "screenshots" ? value.map(image => [image.url, image.caption].filter(Boolean).join(" | ")).join("\n") : value;
  }
  document.querySelector("#form-heading").textContent = selected ? "编辑项目" : "新增项目";
  const published = catalog.projects.some(item => item.id === project.id && item.isPublished);
  publish.hidden = !selected;
  remove.hidden = !selected;
  unpublish.hidden = !published;
  view.hidden = !published;
  if (published) view.href = new URL("/#/development/" + project.id, catalog.site).href;
  dirty = false;
  formStatus.textContent = "";
  form.hidden = false;
  renderList();
}

function readForm() {
  const data = Object.fromEntries(new FormData(form));
  data.screenshots = data.screenshots.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const [url, ...caption] = line.split("|");
    return { url: url.trim(), caption: caption.join("|").trim() };
  });
  if (selected) data.revision = selected.revision;
  return data;
}

function canLeave() {
  return !busy && (!dirty || confirm("放弃未保存的修改？"));
}

async function run(action) {
  if (busy) return;
  busy = true;
  form.inert = true;
  form.setAttribute("aria-busy", "true");
  status.textContent = "";
  formStatus.textContent = "";
  try { await action(); }
  catch (error) { (form.hidden ? status : formStatus).textContent = error.message; }
  finally {
    busy = false;
    form.inert = false;
    form.removeAttribute("aria-busy");
  }
}

async function save(shouldPublish) {
  if (!form.reportValidity()) return;
  const draft = readForm();
  await run(async () => {
    const saved = selected ? await api("/" + selected.id, "PUT", { ...draft, publish: shouldPublish }) : await api("", "POST", draft);
    selected = saved;
    dirty = false;
    catalog = await api();
    fill(await api("/" + saved.id));
    formStatus.textContent = shouldPublish ? "已发布到作品集。" : "草稿已保存。";
  });
}

create.addEventListener("click", () => {
  if (canLeave()) {
    fill();
    form.elements.title.focus();
  }
});
filter.addEventListener("change", renderList);
form.addEventListener("input", () => { dirty = true; });
form.addEventListener("submit", event => { event.preventDefault(); void save(false); });
publish.addEventListener("click", () => void save(true));
unpublish.addEventListener("click", () => {
  if (!canLeave() || !confirm("从公开作品集下架这个项目？后台仍会保留草稿。")) return;
  void run(async () => {
    await api("/" + selected.id, "PATCH", { revision: selected.revision, publish: false });
    catalog = await api();
    fill(await api("/" + selected.id));
    formStatus.textContent = "项目已下架。";
  });
});
remove.addEventListener("click", () => {
  if (busy || !confirm("永久删除这个项目及其草稿？")) return;
  void run(async () => {
    await api("/" + selected.id, "DELETE", { revision: selected.revision });
    selected = null;
    dirty = false;
    form.hidden = true;
    catalog = await api();
    renderList();
    status.textContent = "项目已删除。";
  });
});
window.addEventListener("beforeunload", event => {
  if (dirty) event.preventDefault();
});

void run(async () => {
  catalog = await api();
  filter.append(new Option("全部分类", ""));
  for (const [key, label] of Object.entries(catalog.categories)) {
    filter.append(new Option(label, key));
    form.elements.category.append(new Option(label, key));
  }
  for (const [key, label] of Object.entries(catalog.statuses)) form.elements.status.append(new Option(label, key));
  create.disabled = false;
  renderList();
});
