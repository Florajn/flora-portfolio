const $ = selector => document.querySelector(selector);
const stages = ["已投递", "已读", "索要简历", "面试邀请", "Offer"];
const eventLabels = {
  arcade_interaction: "街机交互", project_click: "作品卡片点击", video_play: "视频开始播放",
  video_complete: "视频播完", original_read: "原创游戏策划阅读", breakdown_read: "游戏拆解阅读",
  research_read: "专项研究阅读", lab_start: "可玩实验启动", lab_complete: "可玩实验完成",
  tech_view: "技术研究查看", resume_open: "在线简历打开", resume_download: "PDF 简历下载点击",
  document_read: "文档预览打开",
};
const defaultPages = {
  "/home": "首页", "/projects": "游戏作品", "/teardown": "游戏策划", "/resume": "在线简历", "/lab": "可玩实验室",
  "/development": "游戏开发",
};
const pageNames = { ...defaultPages };
const deviceNames = { desktop: "桌面端", mobile: "手机", tablet: "平板" };
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);
const number = value => Number(value || 0).toLocaleString("zh-CN");
const length = value => Math.floor(value / 60) + " 分 " + Math.round(value % 60) + " 秒";
const ratio = (part, total) => total ? (Math.min(1, part / total) * 100).toFixed(1) + "%" : "—";
const date = value => value ? new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" }) : "—";
const label = path => pageNames[path] || path;
function groupBy(rows, select) {
  const groups = new Map();
  for (const row of rows) {
    const key = select(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}
let portfolioOrigin;
let labelsLoaded = false;
let loading = false;

async function api(path, method = "GET", data) {
  const response = await fetch(path, {
    method, headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  if (response.status === 401) {
    location.replace("/login");
    throw new Error("请重新登录。");
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "请求失败。");
  return result;
}

function panel(title, headers, rows, wide = false) {
  return `<section class="panel ${wide ? "wide" : ""}"><h3>${esc(title)}</h3>${
    rows.length ? `<div class="overflow" tabindex="0" role="region" aria-label="${esc(title)}"><table><thead><tr>${
      headers.map(name => "<th scope=\"col\">" + esc(name) + "</th>").join("")
    }</tr></thead><tbody>${rows.map(row => "<tr>" + row.map(cell => "<td>" + cell + "</td>").join("") + "</tr>").join("")}</tbody></table></div>`
      : '<p class="muted">暂无数据</p>'
  }</section>`;
}

const metric = ([name, value]) => `<div class="metric"><span>${esc(name)}</span><strong>${esc(value)}</strong></div>`;

function publishLink(item) {
  const link = new URL("/", portfolioOrigin);
  const platforms = [
    [/boss|直聘/i, "boss"], [/linkedin|领英/i, "linkedin"], [/猎聘|liepin/i, "liepin"],
    [/拉勾|lagou/i, "lagou"], [/智联|zhaopin/i, "zhaopin"], [/前程无忧|51job/i, "job51"],
    [/indeed/i, "indeed"], [/邮箱|邮件|email/i, "email"], [/官网|website/i, "website"],
  ];
  const source = platforms.find(([pattern]) => pattern.test(item.platform))?.[1] || "other";
  link.hash = "/home";
  link.search = new URLSearchParams({
    utm_source: source,
    utm_medium: "job_application",
    utm_campaign: "flora_portfolio",
    utm_content: item.id,
  });
  return link.href;
}

async function populateLabels() {
  if (labelsLoaded) return;
  const results = await Promise.allSettled([["projects", "/project/"], ["design-articles", "/design/"]].map(async ([file, prefix]) => {
    const response = await fetch(new URL("/data/" + file + ".json", portfolioOrigin), {
      signal: AbortSignal.timeout(3000), credentials: "omit",
    });
    if (response.ok) for (const item of await response.json()) pageNames[prefix + item.id] = item.title;
  }));
  labelsLoaded = results.every(result => result.status === "fulfilled");
}

function renderTraffic(data) {
  const t = data.totals, w = data.window;
  $("#status").textContent = t.views ? `已更新 · ${date(Date.now())}` : "暂无访问数据。正式站接入后会显示实际统计。";
  $("#metrics").innerHTML = [
    ["今日访客", number(t.today)], ["昨日访客", number(t.yesterday)], ["近 7 日访客", number(t.last7)],
    ["近 30 日访客", number(t.last30)], ["累计访客", number(t.visitors)], ["累计浏览量", number(t.views)],
    ["实时访客 · 5 分钟", number(data.active)], ["平均有效停留", w.sessions ? length(w.seconds / w.sessions) : "—"],
    ["简历查看", number(w.resumes)], ["简历下载点击", number(w.downloads)], ["文档预览", number(w.documents)],
    ["视频播放", number(w.plays)], ["视频完成率", ratio(w.completions, w.plays)],
  ].map(metric).join("");
  const views = rows => rows.map(row => [esc(label(row.page)), number(row.views), number(row.visitors), ratio(row.exits, row.views)]);
  const paths = groupBy(data.paths, row => row.anonymous + ":" + row.last);
  $("#reports").innerHTML = [
    panel("访客来源", ["来源", "会话"], data.sources.map(row => [esc(row.label), number(row.value)])),
    panel("设备分布", ["设备", "匿名访客"], data.devices.map(row => [esc(deviceNames[row.label] || row.label), number(row.value)])),
    panel("页面访问与退出率", ["页面", "浏览", "访客", "退出率"], views(data.pages)),
    panel("游戏项目排行", ["作品", "浏览", "访客", "退出率"], views(data.pages.filter(row => row.page.startsWith("/project/")))),
    panel("策划与文档阅读", ["页面", "行为", "次数"], data.documents.map(row => [esc(label(row.page)), esc(eventLabels[row.name]), number(row.value)])),
    panel("视频", ["页面", "视频序号", "播放", "完成", "完成率"],
      data.videos.map(row => [esc(label(row.page)), esc(row.subject), number(row.plays), number(row.completions), ratio(row.completions, row.plays)])),
    panel("关键行为", ["事件", "次数"], data.events.map(row => [esc(eventLabels[row.name] || row.name), number(row.value)])),
    panel("最近匿名访问路径", ["会话", "页面顺序", "最近活动"], [...paths.values()].map(rows => [
      esc(rows[0].anonymous), rows.map(row => esc(label(row.page))).join(" → "), date(rows[0].last),
    ]), true),
  ].join("");
}

function renderApplications(data, campaigns) {
  $("#funnel").innerHTML = [
    [stages[0], number(data.funnel[0])], ["产生访问", number(data.visitedCampaigns)],
    ...stages.slice(1).map((stage, i) => [stage, number(data.funnel[i + 1])]),
  ].map(metric).join("");
  $("#company").innerHTML = panel("公司访问汇总", ["公司", "访客", "浏览", "首次", "最近", "总有效停留"],
    data.companies.map(item => [esc(item.company), number(item.visitors), number(item.views), date(item.first), date(item.last), length(item.seconds)]));
  const visits = new Map(data.campaigns.map(item => [item.id, item]));
  const pages = groupBy(data.campaignPages, row => row.campaign);
  $("#campaigns").innerHTML = panel("投递记录", ["公司 / 岗位", "平台 / 日期", "状态", "专属链接", "访客 / 浏览",
    "首次 / 最近", "总有效停留", "浏览页面"], campaigns.map(item => {
    const info = visits.get(item.id) || {};
    return [
      esc(item.company) + "<br>" + esc(item.role), esc(item.platform) + "<br>" + esc(item.applied_on),
      `<select aria-label="投递状态" data-stage="${esc(item.id)}">${stages.map((stage, i) =>
        `<option value="${i}" ${i === item.stage ? "selected" : ""}>${stage}</option>`).join("")}</select>`,
      `<div class="linkrow"><input aria-label="专属链接" readonly value="${esc(publishLink(item))}"><button data-copy>复制</button></div>`,
      number(info.visitors) + " / " + number(info.views),
      date(info.first) + "<br>" + date(info.last), length(info.seconds || 0),
      (pages.get(item.id) || []).map(row => esc(label(row.page)) + "（" + number(row.views) + " 次 / " + length(row.seconds) + "）").join("<br>") || "—",
    ];
  }));
}

async function refresh() {
  if (loading) return;
  loading = true;
  try {
    const [data, records] = await Promise.all([api("/api/report?days=" + $("#days").value), api("/api/campaigns")]);
    portfolioOrigin = records.site;
    $("#exclude").href = new URL("/?flora_no_stats=1", portfolioOrigin).href;
    renderTraffic(data);
    renderApplications(data, records.campaigns);
    void populateLabels().then(() => {
      renderTraffic(data);
      if (!$("#campaigns").contains(document.activeElement)) renderApplications(data, records.campaigns);
    });
  } catch (error) {
    $("#status").textContent = error.message || "无法读取统计。";
  } finally { loading = false; }
}

$("#days").addEventListener("change", refresh);
$("#logout").addEventListener("click", async () => {
  try { await api("/api/logout", "POST"); location.replace("/login"); } catch (error) { $("#status").textContent = error.message; }
});
$("#campaign").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    await api("/api/campaigns", "POST", Object.fromEntries(new FormData(form)));
    form.reset();
    $("#campaign-status").textContent = "专属链接已生成。";
    await refresh();
  } catch (error) {
    $("#campaign-status").textContent = error.message;
  } finally { button.disabled = false; }
});
$("#campaigns").addEventListener("change", async event => {
  const select = event.target.closest("[data-stage]");
  if (!select) return;
  try {
    await api("/api/campaigns/" + select.dataset.stage, "PATCH", { stage: Number(select.value) });
    $("#campaign-status").textContent = "投递状态已保存。";
  } catch (error) {
    $("#campaign-status").textContent = error.message;
  }
  void refresh();
});
$("#campaigns").addEventListener("click", async event => {
  const button = event.target.closest("[data-copy]");
  if (!button) return;
  const input = button.previousElementSibling;
  try {
    await navigator.clipboard.writeText(input.value);
    $("#campaign-status").textContent = "专属链接已复制。";
  } catch {
    input.focus();
    input.select();
    $("#campaign-status").textContent = "已选中链接，可手动复制。";
  }
});
$("#campaign").appliedOn.value = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
setInterval(() => { if (!document.hidden && !$("#campaigns").contains(document.activeElement)) void refresh(); }, 30000);
void refresh();
