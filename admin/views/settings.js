import { api } from "../api.js";
import { el, spinner, toast } from "../ui.js";
import { linkListField, textField, textareaField } from "../fields.js";

export async function renderSettings(container, ctx) {
  container.innerHTML = "";
  container.append(spinner("读取站点设置…"));
  let settings;
  try {
    settings = (await api.get("/api/admin/settings")).data;
  } catch (error) {
    container.innerHTML = "";
    container.append(el("p", { class: "cms-error" }, error.message));
    return;
  }
  container.innerHTML = "";

  const form = el("div", { class: "cms-form-grid" });
  form.append(
    textField("站点名称", settings.siteName, value => { settings.siteName = value; }),
    textField("站点标语", settings.tagline, value => { settings.tagline = value; }),
    textareaField("SEO 描述", settings.seoDescription, value => { settings.seoDescription = value; }, { rows: 3 }),
    textField("联系邮箱", settings.contactEmail, value => { settings.contactEmail = value; }),
    textField("页脚文案", settings.footerNote, value => { settings.footerNote = value; }),
    textField("分析服务地址", settings.analyticsEndpoint, value => { settings.analyticsEndpoint = value; }, { mono: true, hint: "留空则关闭统计上报" }),
    textField("开发内容接口", settings.developmentEndpoint, value => { settings.developmentEndpoint = value; }, { mono: true, hint: "默认 /api/public/development" }),
    linkListField("社交链接", settings.socialLinks || [], value => { settings.socialLinks = value; }));

  async function save() {
    try {
      settings = (await api.put("/api/admin/settings", settings)).data;
      toast("站点设置已保存", "success");
    } catch (error) {
      toast(error.message, "error");
    }
  }

  container.append(
    el("div", { class: "cms-page-head" },
      el("div", {},
        el("p", { class: "cms-eyebrow" }, "SETTINGS"),
        el("h1", {}, "网站设置"),
        el("p", { class: "cms-muted" }, "站点元信息与接口配置，保存后即时生效。")),
      el("button", { class: "cms-btn cms-btn-primary", type: "button", onClick: save }, "保存设置")),
    el("section", { class: "cms-panel cms-form-section" },
      el("div", { class: "cms-panel-head" }, el("h2", {}, "站点信息")),
      form),
    el("section", { class: "cms-panel cms-form-section" },
      el("div", { class: "cms-panel-head" }, el("h2", {}, "运行环境")),
      el("div", { class: "cms-env-grid" },
        envRow("数据模式", ctx.mode === "supabase" ? "Supabase Postgres" : "本地 JSON（开发）"),
        envRow("素材存储", ctx.storage === "r2" ? "Cloudflare R2" : "本地 uploads/cms"),
        envRow("管理员", ctx.email || "—"),
        envRow("认证方式", "服务端 scrypt + HttpOnly 签名 Cookie"),
        envRow("发布机制", "数据库即时读写，无需 GitHub 提交或重新部署"),
        envRow("草稿保护", "公开接口仅返回 published，RLS 同步限制"))) );
}

function envRow(label, value) {
  return el("div", { class: "cms-env-row" },
    el("span", { class: "cms-field-label" }, label),
    el("span", {}, value));
}
