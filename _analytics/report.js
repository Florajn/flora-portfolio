const day = 86400000;
const shanghaiOffset = 8 * 3600000;
const engaged = "COALESCE(SUM(seconds),0)";
const readNames = "'document_read','original_read','breakdown_read','research_read','tech_view'";

export async function report(db, windowDays, now = Date.now()) {
  const days = windowDays === "7" ? 7 : 30;
  const today = Math.floor((now + shanghaiOffset) / day) * day - shanghaiOffset;
  const from = today - (days - 1) * day;
  const inactive = now - 300000;
  const q = (sql, ...values) => db.prepare(sql).bind(...values);
  const queries = [
    q(`SELECT COUNT(DISTINCT visitor) AS visitors, COUNT(*) AS views,
        COUNT(DISTINCT CASE WHEN recorded_at>=? THEN visitor END) AS today,
        COUNT(DISTINCT CASE WHEN recorded_at>=? AND recorded_at<? THEN visitor END) AS yesterday,
        COUNT(DISTINCT CASE WHEN recorded_at>=? THEN visitor END) AS last7,
        COUNT(DISTINCT CASE WHEN recorded_at>=? THEN visitor END) AS last30
        FROM events WHERE name='pageview'`, today, today - day, today, today - 6*day, today - 29*day),
    q("SELECT COUNT(DISTINCT visitor) AS active FROM events WHERE recorded_at>=?", inactive),
    q(`SELECT COUNT(DISTINCT session) AS sessions, ${engaged} AS seconds,
        COALESCE(SUM(name='resume_open'),0) AS resumes, COALESCE(SUM(name='resume_download'),0) AS downloads,
        COALESCE(SUM(name='video_play'),0) AS plays, COALESCE(SUM(name='video_complete'),0) AS completions,
        COALESCE(SUM(name='document_read'),0) AS documents
        FROM events WHERE recorded_at>=?`, from),
    q(`SELECT CASE
          WHEN campaign IS NOT NULL AND utm!='' THEN '专属链接 / ' || utm
          WHEN campaign IS NOT NULL THEN '专属投递链接'
          WHEN source='' THEN '直接访问' ELSE source END AS label,
          COUNT(*) AS value
        FROM (SELECT session, MIN(source) AS source, MAX(campaign) AS campaign, MAX(utm_source) AS utm
              FROM events WHERE recorded_at>=? AND name='pageview' GROUP BY session)
        GROUP BY label
        ORDER BY value DESC LIMIT 30`, from),
    q(`SELECT device AS label, COUNT(DISTINCT visitor) AS value FROM events
        WHERE recorded_at>=? AND name='pageview' GROUP BY device ORDER BY value DESC`, from),
    q(`WITH exited AS (SELECT session FROM events GROUP BY session HAVING MAX(recorded_at) < ?),
        last_pages AS (
          SELECT page, recorded_at, ROW_NUMBER() OVER (PARTITION BY session ORDER BY sequence DESC, id DESC) AS last
          FROM events WHERE name='pageview' AND session IN (SELECT session FROM exited)
        ),
        exits AS (SELECT page, COUNT(*) AS total FROM last_pages WHERE last=1 AND recorded_at>=? GROUP BY page)
        SELECT events.page, COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors,
               COALESCE(exits.total,0) AS exits
        FROM events LEFT JOIN exits ON exits.page=events.page
        WHERE recorded_at>=? AND name='pageview' GROUP BY events.page ORDER BY views DESC LIMIT 80`, inactive, from, from),
    q(`SELECT name, COUNT(*) AS value FROM events WHERE recorded_at>=?
        AND name NOT IN ('pageview','page_time') GROUP BY name ORDER BY value DESC`, from),
    q(`SELECT page, name, COUNT(*) AS value FROM events WHERE recorded_at>=? AND name IN (${readNames})
        GROUP BY page,name ORDER BY value DESC LIMIT 60`, from),
    q(`SELECT page, subject, SUM(name='video_play') AS plays, SUM(name='video_complete') AS completions
        FROM events WHERE recorded_at>=? AND name IN ('video_play','video_complete')
        GROUP BY page,subject ORDER BY plays DESC`, from),
    q(`WITH recent AS (SELECT session, MAX(recorded_at) AS last FROM events
         WHERE recorded_at>=? GROUP BY session ORDER BY last DESC LIMIT 35)
        SELECT SUBSTR(events.session,1,8) AS anonymous, recent.last, events.page,
          events.sequence AS position
        FROM events JOIN recent ON recent.session=events.session
        WHERE name='pageview' ORDER BY recent.last DESC, events.session, events.sequence LIMIT 700`, from),
    q(`SELECT c.id, c.company, c.stage, c.highest_stage,
             COUNT(DISTINCT CASE WHEN e.name='pageview' THEN e.visitor END) AS visitors,
             COUNT(DISTINCT CASE WHEN e.name='pageview' THEN e.session END) AS sessions,
             COALESCE(SUM(e.name='pageview'),0) AS views,
             MIN(CASE WHEN e.name='pageview' THEN e.recorded_at END) AS first,
             MAX(CASE WHEN e.name='pageview' THEN e.recorded_at END) AS last,
             COALESCE(SUM(e.seconds),0) AS seconds
        FROM campaigns c LEFT JOIN events e ON c.id=e.campaign
        GROUP BY c.id ORDER BY c.applied_on DESC`),
    q(`SELECT campaign, page, SUM(name='pageview') AS views, ${engaged} AS seconds
        FROM events WHERE campaign IS NOT NULL GROUP BY campaign,page
        HAVING SUM(name='pageview')>0 ORDER BY views DESC`),
    q(`SELECT c.company,
             COUNT(DISTINCT CASE WHEN e.name='pageview' THEN e.visitor END) AS visitors,
             SUM(e.name='pageview') AS views,
             MIN(CASE WHEN e.name='pageview' THEN e.recorded_at END) AS first,
             MAX(CASE WHEN e.name='pageview' THEN e.recorded_at END) AS last,
             ${engaged} AS seconds
        FROM campaigns c JOIN events e ON c.id=e.campaign
        GROUP BY c.company HAVING SUM(e.name='pageview')>0 ORDER BY visitors DESC`),
  ];
  const [totals, active, window, sources, devices, pages, events, documents, videos, paths, campaigns, campaignPages, companies] =
    (await db.batch(queries)).map(result => result.results);
  const funnel = [0, 1, 2, 3, 4].map(stage => campaigns.filter(item => item.highest_stage >= stage).length);
  return {
    days, totals: totals[0], active: active[0].active, window: window[0], sources, devices,
    pages, events, documents, videos, paths, campaigns, campaignPages, companies,
    funnel, visitedCampaigns: campaigns.filter(campaign => campaign.visitors > 0).length,
  };
}
