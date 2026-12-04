const routePattern = /^\/(home|projects|teardown|resume|lab|development|project\/\d{1,9}|design\/\d{1,9}|(?:lab|development)\/[a-z0-9-]{1,60})$/;
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const duration = 30 * 60000;
const sourceCodes = new Set(["boss", "linkedin", "liepin", "lagou", "zhaopin", "job51", "indeed", "email", "website", "other"]);

function storage(area, key, value) {
  try {
    const store = window[area];
    if (value !== undefined) store.setItem(key, JSON.stringify(value));
    return JSON.parse(store.getItem(key));
  } catch { return null; }
}

function route(value) {
  const path = value === "/" ? "/home" : value;
  return routePattern.test(path) ? path : "";
}

function referral() {
  try {
    const domain = new URL(document.referrer).hostname;
    return domain === location.hostname ? "" : domain;
  } catch { return ""; }
}

export function startTracker({ endpoint, initial, queued, umami }) {
  if (!endpoint || !crypto.randomUUID) return;
  const base = new URL(endpoint, location.href);
  if (base.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(base.hostname)) return;
  const collect = new URL("/collect", base).href;
  const now = Date.now();
  let visitor = storage("localStorage", "flora_anonymous");
  if (!visitor || !idPattern.test(visitor.id) || visitor.expires < now) {
    visitor = { id: crypto.randomUUID(), expires: now + 30 * 86400000 };
    storage("localStorage", "flora_anonymous", visitor);
  }
  let session = storage("sessionStorage", "flora_session");
  const tag = idPattern.test(initial.campaign) ? initial.campaign : null;
  if (!session || !idPattern.test(session.id) || now - session.last > duration || (tag && tag !== session.campaign)) {
    session = {
      id: crypto.randomUUID(), sequence: 0, campaign: tag, source: referral(), last: now,
      utmSource: sourceCodes.has(initial.utmSource) ? initial.utmSource : "",
      utmMedium: initial.utmMedium === "job_application" ? initial.utmMedium : "",
      utmCampaign: initial.utmCampaign === "flora_portfolio" ? initial.utmCampaign : "",
    };
  }
  storage("sessionStorage", "flora_session", session);
  let page = "";
  let pending = [];
  let flushTimer;
  let lastSample = performance.now();
  let lastActivity = lastSample;
  let carry = 0;
  let viewedContent = "";
  const playing = new WeakMap();

  function flush() {
    clearTimeout(flushTimer);
    flushTimer = undefined;
    if (!pending.length) return;
    const events = pending.splice(0, 16);
    void fetch(collect, {
      method: "POST", keepalive: true, credentials: "omit",
      body: JSON.stringify({
        visitor: visitor.id, session: session.id, campaign: session.campaign || "", source: session.source || "",
        utmSource: session.utmSource, utmMedium: session.utmMedium, utmCampaign: session.utmCampaign, events,
      }),
    }).catch(() => {});
    if (pending.length) flushTimer = setTimeout(flush, 250);
  }

  function send(name, { subject = "", seconds = 0, path = page } = {}) {
    if (!path) return;
    if (Date.now() - session.last > duration) {
      while (pending.length) flush();
      session = { ...session, id: crypto.randomUUID(), sequence: 0, last: Date.now() };
      if (name !== "pageview") send("pageview", { path });
    }
    session.sequence++;
    session.last = Date.now();
    storage("sessionStorage", "flora_session", session);
    pending.push({ id: crypto.randomUUID(), sequence: session.sequence, name, page: path, subject, seconds });
    if (!flushTimer) flushTimer = setTimeout(flush, 800);
    try {
      window.dispatchEvent(new CustomEvent("flora:analytics-reported", { detail: { name, page: path, subject } }));
      if (name === "pageview") window.umami?.track(properties => ({ ...properties, url: "/#" + path, referrer: "" }));
      else if (name !== "page_time") window.umami?.track(name, { page: path, subject });
    } catch {}
  }

  function sample(visible = !document.hidden) {
    const timestamp = performance.now();
    if (visible && [...document.querySelectorAll("video")].some(video => !video.paused && !video.ended)) {
      lastActivity = timestamp;
    }
    if (visible && lastSample < lastActivity + 60000) {
      carry += Math.max(0, Math.min(20000, Math.min(timestamp, lastActivity + 60000) - lastSample));
      const seconds = Math.floor(carry / 1000);
      if (seconds) send("page_time", { seconds: Math.min(20, seconds) });
      carry %= 1000;
    }
    lastSample = timestamp;
  }

  function navigate(path, key) {
    const next = route(path);
    if (!next || (next === page && (!key || key === navigate.key))) return;
    sample();
    carry = 0;
    page = next;
    navigate.key = key;
    viewedContent = "";
    send("pageview");
    if (page === "/resume") send("resume_open");
  }

  const topics = { concept: "original_read", breakdown: "breakdown_read", research: "research_read", note: "tech_view" };
  function action(detail) {
    if (detail?.kind === "route") {
      navigate(detail.path, detail.key);
    } else if (detail?.kind === "article" && Object.hasOwn(topics, detail.category)) {
      if (page !== detail.path || !route(detail.path) || viewedContent === detail.path) return;
      viewedContent = detail.path;
      send(topics[detail.category]);
    } else if (["arcade_interaction", "document_read", "lab_start", "lab_complete"].includes(detail?.kind)) {
      const subject = /^[a-z0-9_/-]{1,70}$/i.test(detail.subject) ? detail.subject : "";
      send(detail.kind, { subject });
    }
  }

  navigate(initial.path, initial.key);
  for (const detail of queued) action(detail);
  window.addEventListener("flora:analytics", event => action(event.detail));
  for (const type of ["pointerdown", "keydown", "scroll"]) {
    window.addEventListener(type, () => { lastActivity = performance.now(); }, { passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    sample(document.hidden);
    if (document.hidden) flush();
  });
  window.addEventListener("pagehide", () => { sample(); flush(); });
  window.setInterval(() => sample(), 15000);

  document.addEventListener("click", event => {
    const anchor = event.target.closest?.("a[href]");
    if (!anchor) return;
    const url = new URL(anchor.href, location.href);
    if (url.origin !== location.origin) return;
    const project = url.hash.match(/^#\/project\/(\d+)$/);
    if (project && anchor.closest(".projects-list")) send("project_click", { subject: project[1] });
    if (anchor.hasAttribute("download") && /^\/resume\/[^/]+\.pdf$/i.test(url.pathname)) send("resume_download");
    if (anchor.matches(".cabinet-start")) send("arcade_interaction", { subject: "open" });
  }, true);
  for (const type of ["play", "ended"]) {
    document.addEventListener(type, event => {
      if (!(event.target instanceof HTMLVideoElement) || !page) return;
      const video = event.target;
      const index = [...document.querySelectorAll("video")].indexOf(video);
      if (type === "play" && !playing.has(video)) {
        const state = { subject: "video-" + (index + 1), path: page };
        playing.set(video, state);
        send("video_play", state);
      } else if (type === "ended" && playing.has(video)) {
        send("video_complete", playing.get(video));
        playing.delete(video);
      }
    }, true);
  }

  if (umami?.url && umami?.site) {
    let source;
    try { source = new URL(umami.url); } catch { return; }
    if (source.protocol !== "https:") return;
    window.umamiConfig = {
      websiteId: umami.site, autoPageview: false, excludeSearch: true, doNotTrack: true,
      beforeSend: (type, payload) => type === "event" && typeof payload?.url === "string"
        ? { ...payload, url: "/#" + (page || "/home"), referrer: "" }
        : payload,
    };
    const script = document.createElement("script");
    script.src = source.href;
    script.async = true;
    script.addEventListener("load", () => {
      try { window.umami?.track(properties => ({ ...properties, url: "/#" + page, referrer: "" })); } catch {}
    }, { once: true });
    document.head.append(script);
  }
}
