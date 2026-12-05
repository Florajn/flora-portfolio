import { api } from "../api.js";
import { el } from "../ui.js";

export function renderLogin(container, { onSuccess }) {
  container.innerHTML = "";
  const message = el("p", { class: "cms-login-error", role: "alert" });
  const email = el("input", { class: "cms-input", type: "email", value: "admin@flora.local", autocomplete: "username", required: true });
  const password = el("input", { class: "cms-input", type: "password", autocomplete: "current-password", required: true });
  const submit = el("button", { class: "cms-btn cms-btn-primary cms-btn-block", type: "submit" }, "登录后台");

  const form = el("form", { class: "cms-login-form" },
    el("label", { class: "cms-field" }, el("span", { class: "cms-field-label" }, "管理员邮箱"), email),
    el("label", { class: "cms-field" }, el("span", { class: "cms-field-label" }, "密码"), password),
    message,
    submit);

  form.addEventListener("submit", async event => {
    event.preventDefault();
    message.textContent = "";
    submit.disabled = true;
    submit.textContent = "验证中…";
    try {
      await api.post("/api/admin/login", { email: email.value, password: password.value });
      onSuccess();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      submit.disabled = false;
      submit.textContent = "登录后台";
    }
  });

  container.append(el("div", { class: "cms-login" },
    el("div", { class: "cms-login-card" },
      el("div", { class: "cms-login-brand" },
        el("span", { class: "cms-brand-mark" }, "FLORA"),
        el("span", { class: "cms-brand-sub" }, "CONTENT MANAGEMENT SYSTEM")),
      el("h1", {}, "管理员登录"),
      el("p", { class: "cms-muted" }, "此入口不对访客公开。身份校验在服务端完成，密码与密钥不会下发到浏览器。"),
      form,
      el("p", { class: "cms-login-hint" }, "首次使用请先运行 npm run hash-password -- \"密码\" 配置管理员。"))));
}
