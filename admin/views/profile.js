import { api } from "../api.js";
import { el, spinner, toast } from "../ui.js";
import { mediaField, textField, textareaField } from "../fields.js";

const SIMPLE = [
  ["name", "姓名"],
  ["title", "职位标题"],
  ["job_target", "求职方向"],
  ["phone", "手机号"],
  ["email", "邮箱"],
  ["wechat", "微信"],
  ["motto", "个人格言"],
  ["intro_subtitle", "首页副标题"],
  ["expertise_tags", "专长标签", "以逗号分隔"],
  ["software_skills", "软件技能", "以逗号分隔"],
];

export async function renderProfile(container) {
  container.innerHTML = "";
  container.append(spinner("读取简历数据…"));
  let profile;
  try {
    profile = (await api.get("/api/admin/profile")).data;
  } catch (error) {
    container.innerHTML = "";
    container.append(el("p", { class: "cms-error" }, error.message));
    return;
  }
  container.innerHTML = "";
  let dirty = false;

  const form = el("div", { class: "cms-form-grid" });
  for (const [key, label, hint] of SIMPLE) {
    form.append(textField(label, profile[key], value => {
      profile[key] = value;
      dirty = true;
    }, { hint: hint || "" }));
  }
  form.append(
    textareaField("项目概述", profile.project_overview, value => { profile.project_overview = value; dirty = true; }, { rows: 3 }),
    textareaField("自我评价", profile.evaluation, value => { profile.evaluation = value; dirty = true; }, { rows: 3 }),
    mediaField("头像", profile.avatar, value => { profile.avatar = value; dirty = true; }),
    mediaField("简历 PDF", profile.resume_pdf, value => { profile.resume_pdf = value; dirty = true; }, { accept: "file" }));

  const json = el("textarea", { class: "cms-textarea is-mono", rows: 18 });
  json.value = JSON.stringify(profile, null, 2);

  async function save() {
    try {
      const result = await api.put("/api/admin/profile", profile);
      profile = result.data;
      dirty = false;
      json.value = JSON.stringify(profile, null, 2);
      toast("简历数据已保存，前台刷新即可生效。", "success");
    } catch (error) {
      toast(error.message, "error");
    }
  }

  container.append(
    el("div", { class: "cms-page-head" },
      el("div", {},
        el("p", { class: "cms-eyebrow" }, "RESUME"),
        el("h1", {}, "在线简历"),
        el("p", { class: "cms-muted" }, "对应前台 /#/resume 页面。保存后无需重新部署。")),
      el("div", { class: "cms-row" },
        el("a", { class: "cms-btn cms-btn-ghost", href: "/#/resume", target: "_blank", rel: "noopener" }, "查看前台"),
        el("button", { class: "cms-btn cms-btn-primary", type: "button", onClick: save }, "保存简历"))),
    el("section", { class: "cms-panel cms-form-section" },
      el("div", { class: "cms-panel-head" }, el("h2", {}, "基础资料")),
      form),
    el("details", { class: "cms-panel cms-form-section cms-details" },
      el("summary", {}, "完整简历 JSON（教育、技能树、项目经历等）"),
      el("p", { class: "cms-muted" }, "编辑后点击应用，再保存。数组结构请保持合法 JSON。"),
      json,
      el("button", {
        class: "cms-btn cms-btn-ghost cms-btn-sm",
        type: "button",
        onClick: () => {
          try {
            const parsed = JSON.parse(json.value);
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("必须是 JSON 对象。");
            profile = parsed;
            dirty = true;
            toast("已应用 JSON，请点击保存。", "success");
          } catch (error) {
            toast("JSON 解析失败：" + error.message, "error");
          }
        },
      }, "应用 JSON")));
}
