/* ==================== v8.5.0 FLAGSHIP TRAVEL INTELLIGENCE OVERVIEW (BENTO DASHBOARD) ==================== */

let OV_LAYERS = { price: true, holiday: true, climate: true };
let OV_SUBTAB = "roi"; // "roi" | "clearance" | "visa"
let OV_VISA_GO_NOW_ONLY = false;
let OV_BLOCK4_MODE = "auto"; // "auto" | "mission" | "watchlist"
let OV_HEATMAP_EXPAND = false;
let _OV_HEATMAP_CACHE = {};

function _ovTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function _ovDaysDiff(targetYmd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(targetYmd || ""))) return null;
  const now = new Date();
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetMs = new Date(targetYmd + "T00:00:00").getTime();
  return Math.round((targetMs - todayMs) / 86400000);
}

function _ovNextMonths(count = 6) {
  const now = new Date();
  const out = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const y = dt.getFullYear();
    const m = dt.getMonth() + 1;
    out.push({
      ym: `${y}-${String(m).padStart(2, "0")}`,
      year: y,
      month: m,
      label: `${m}月`,
      fullLabel: `${y}/${String(m).padStart(2, "0")}`,
      start: `${y}-${String(m).padStart(2, "0")}-01`,
      end: `${y}-${String(m).padStart(2, "0")}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`
    });
  }
  return out;
}

function _ovFormatShortTimestamp(raw) {
  const s = String(raw || "").trim();
  if (!s) return "-";
  const m = s.match(/(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/);
  if (m) return `${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${mm}-${dd} ${hh}:${mi}`;
  }
  return s.slice(0, 16);
}

function _ovShortHolidayLabel(h) {
  if (!h) return "連假";
  const preset = String(h.short || "").trim();
  if (preset) return preset;
  let cleaned = String(h.name || "連假")
    .replace(/[（(][^）)]*[）)]/g, "")
    .replace(/[（(][^）)]*$/g, "")
    .replace(/^(?:日本|台灣|泰國|越南|韓國|新加坡|馬來西亞|香港|澳門)/, "")
    .split(/[＆&／/・\s]+/)[0]
    .trim();
  cleaned = cleaned.slice(0, 4).replace(/[（(&＆／/\s]+$/g, "");
  return cleaned || "連假";
}

function drillOverviewToRadar(opts = {}) {
  switchAppMode("radar");
  if (typeof setRadarDepth === "function") setRadarDepth("commander");
  const fOrigin = document.getElementById("fOrigin");
  const fRegion = document.getElementById("fRegion");
  const fWindow = document.getElementById("fWindow");
  const fGrade = document.getElementById("fGrade");
  const fSort = document.getElementById("fSort");
  const fSearch = document.getElementById("fSearch");

  if (fOrigin) fOrigin.value = opts.origin || "ALL";
  if (fRegion) fRegion.value = opts.region || "ALL";
  if (fWindow) fWindow.value = "ALL";
  if (fGrade) fGrade.value = opts.grade || "ALL";
  if (fSort) fSort.value = opts.sort || (opts.fscOnly ? "fsc_value" : "score");
  if (fSearch) fSearch.value = opts.search || "";

  S_GRADE_ONLY = Boolean(opts.sOnly);
  FSC_ONLY = Boolean(opts.fscOnly);
  CURATED_ONLY = false;
  document.getElementById("sGradeOnlyBtn")?.classList.toggle("active", S_GRADE_ONLY);
  document.getElementById("fscOnlyBtn")?.classList.toggle("active", FSC_ONLY);
  document.getElementById("curatedOnlyBtn")?.classList.toggle("active", CURATED_ONLY);

  if (typeof renderList === "function") renderList();
  if (opts.routeKey && typeof selectRoute === "function") {
    selectRoute(opts.routeKey);
  }
  if (opts.openParser) {
    const panel = document.getElementById("clearanceParserPanel");
    if (panel && !panel.classList.contains("active") && typeof toggleClearanceParser === "function") {
      toggleClearanceParser();
    }
    const ta = document.getElementById("clearancePasteInput");
    (ta || panel)?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (ta) setTimeout(() => ta.focus(), 180);
  } else {
    document.getElementById("commanderWorkspace")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (opts.toast && typeof showToast === "function") showToast(opts.toast);
}

function toggleOverviewLayer(layer) {
  if (!(layer in OV_LAYERS)) return;
  OV_LAYERS[layer] = !OV_LAYERS[layer];
  if (!OV_LAYERS.price && !OV_LAYERS.holiday && !OV_LAYERS.climate) {
    OV_LAYERS[layer] = true;
    if (typeof showToast === "function") showToast("至少保留一個顯示圖層", "warn");
    return;
  }
  renderOverviewDashboard();
}

function switchOverviewSubtab(tab) {
  if (!["roi", "clearance", "visa"].includes(tab)) return;
  OV_SUBTAB = tab;
  renderOverviewDashboard();
}

function toggleOverviewVisaGoNow() {
  OV_VISA_GO_NOW_ONLY = !OV_VISA_GO_NOW_ONLY;
  renderOverviewDashboard();
}

function setOverviewBlock4Mode(mode) {
  OV_BLOCK4_MODE = mode;
  renderOverviewDashboard();
}

function toggleOverviewHeatmapExpand() {
  OV_HEATMAP_EXPAND = !OV_HEATMAP_EXPAND;
  renderOverviewDashboard();
}

function toggleOverviewClearanceGroupTour(checked) {
  CLEARANCE_HIDE_GROUP_TOUR = Boolean(checked);
  renderOverviewDashboard();
}

/* ---------- Block 1: Global Pulse, FX, BOCA Exceptions & 30-Day Holidays ---------- */
function _renderOverviewPulseBlock(routes) {
  const fcRoutes = FORWARD_CAL?.routes || {};
  let totalPoints = 0;
  Object.values(fcRoutes).forEach(r => { totalPoints += (r.points || []).length; });

  const sOrBuy = routes.filter(r => r.grade === "S" || r.action_signal === "buy");
  const fscSweet = routes.filter(r => {
    const m = typeof getRouteFscMeta === "function" ? getRouteFscMeta(r) : null;
    if (!m) return false;
    return m.verdict === "fsc_direct" || m.verdict === "lcc_inverted" || (m.spread !== null && m.spread <= 1500);
  });
  const sweetNames = [...new Set(fscSweet.map(r => r.name))].slice(0, 3);

  const fxLive = LIVE_INTEL?.fx_to_twd || {};
  const fxDash = DASH?.fx_rates || DASH?.fx || {};
  const vnd1kVal = fxLive.VND
    ? Number(fxLive.VND) * 1000
    : (fxDash.VND_1K || (fxDash.VND ? Number(fxDash.VND) * 1000 : null));
  const fxPairs = [
    { code: "JPY", label: "日圓", val: fxLive.JPY || fxDash.JPY, digits: 4 },
    { code: "THB", label: "泰銖", val: fxLive.THB || fxDash.THB, digits: 3 },
    { code: "KRW", label: "韓元", val: fxLive.KRW || fxDash.KRW, digits: 5 },
    { code: "千盾", label: "每千越盾", val: vnd1kVal, digits: 2 },
  ];

  // BOCA alerts: hide gray, surface yellow+ only
  const bocaMap = LIVE_INTEL?.boca_alerts || {};
  const activeAlerts = Object.values(bocaMap)
    .filter(a => a && String(a.level || "gray").toLowerCase() !== "gray")
    .sort((a, b) => (Number(b.level_num) || 0) - (Number(a.level_num) || 0));

  const shortUpdated = _ovFormatShortTimestamp(LIVE_INTEL?.updated_at || DASH?.updated_at || "");

  const alertHtml = activeAlerts.length
    ? `<div class="ov-alert-strip is-warn">
        <div class="ov-alert-head">
          <strong>⚠️ 外交部／陸委會旅遊警示異常（${activeAlerts.length} 區）</strong>
          <span class="ov-muted">灰燈自動隱藏・點擊可展開說明</span>
        </div>
        <div class="ov-alert-list">
          ${activeAlerts.map(a => {
            const lvl = String(a.level || "yellow").toLowerCase();
            const cls = lvl === "red" ? "b-boca-red" : (lvl === "orange" ? "b-boca-orange" : "b-boca-yellow");
            const safeUrl = typeof safeHttpUrl === "function" ? safeHttpUrl(a.source_url) : "";
            const linkHtml = safeUrl ? `<a class="ov-inline-link" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener">來源 ↗</a>` : "";
            const sumStr = String(a.summary || "");
            return `<div class="ov-alert-item" data-alert-country="${escapeHtml(a.country || "")}">
              <button type="button" class="ov-alert-toggle" aria-expanded="false" onclick="const p=this.parentElement;const o=p.classList.toggle('is-open');this.setAttribute('aria-expanded', o ? 'true' : 'false');">
                <span class="badge ${cls}">${escapeHtml(a.name_zh || a.country)}・${escapeHtml(a.label || lvl)}</span>
                <span class="ov-alert-meta nums">${escapeHtml(a.effective_date || "")} <i class="ov-alert-chev" aria-hidden="true">▾</i></span>
              </button>
              <div class="ov-alert-detail">
                <span class="ov-alert-desc">${escapeHtml(sumStr.slice(0, 96))}${sumStr.length > 96 ? "…" : ""}</span>
                ${linkHtml}
              </div>
            </div>`;
          }).join("")}
        </div>
      </div>`
    : `<div class="ov-alert-strip is-ok">
        <span>🟢 追蹤國別旅遊警示全數正常（無黃燈以上異常；灰燈依規則隱藏）</span>
        <span class="ov-muted nums">同步：${escapeHtml(shortUpdated)}</span>
      </div>`;

  // Next 30 days cross-country holidays
  const today = _ovTodayStr();
  const d30 = new Date();
  d30.setDate(d30.getDate() + 30);
  const end30 = `${d30.getFullYear()}-${String(d30.getMonth() + 1).padStart(2, "0")}-${String(d30.getDate()).padStart(2, "0")}`;
  const upcomingHols = [];
  Object.values(DEST_INTEL?.countries || {}).forEach(c => {
    (c.holidays_2027 || []).forEach(h => {
      if (h.start <= end30 && h.end >= today) {
        upcomingHols.push({ country: c.name_zh, code: c.code, ...h });
      }
    });
  });
  upcomingHols.sort((a, b) => String(a.start).localeCompare(String(b.start)));

  const holStripHtml = upcomingHols.length
    ? `<div class="ov-hol-strip">
        <span class="ov-hol-title">🗓️ 未來 30 天跨國連假／祭典預警</span>
        <div class="ov-hol-chips">
          ${upcomingHols.slice(0, 6).map(h => {
            const sevCls = h.severity === "peak" ? "is-peak" : "is-mid";
            const rawName = String(h.name || "");
            const hasCountry = h.country && rawName.includes(h.country);
            const labelHtml = hasCountry
              ? `<strong>${escapeHtml(rawName)}</strong>`
              : `<strong>${escapeHtml(h.country)}</strong> ${escapeHtml(rawName)}`;
            return `<span class="ov-hol-chip ${sevCls}" title="${escapeHtml(h.tip || "")}">
              ${labelHtml}
              <span class="nums">${escapeHtml(h.start.slice(5))}~${escapeHtml(h.end.slice(5))}</span>
            </span>`;
          }).join("")}
        </div>
      </div>`
    : `<div class="ov-hol-strip"><span class="ov-hol-title">🗓️ 未來 30 天暫無跨國大型連假尖峰</span></div>`;

  return `<article class="ov-card ov-block-pulse" id="ovBlockPulse">
    <div class="ov-card-head">
      <div>
        <div class="ov-kicker">GLOBAL PULSE &amp; RISK RADAR・全域脈動與風險警報帶</div>
        <h2 class="serif ov-title">即時市場水位與地緣風險</h2>
      </div>
      <div class="ov-pulse-actions">
        <span class="ov-muted nums" id="ovUpdatedStamp">情報更新 ${escapeHtml(shortUpdated)}</span>
        <button type="button" class="btn active ov-quick-paste-btn" id="ovTopQuickPasteBtn" onclick="drillOverviewToRadar({openParser:true,toast:'已直達清倉貼文秒算輸入區'})">＋ 貼上清倉文秒算</button>
      </div>
    </div>

    <div class="ov-kpi-row">
      <button type="button" class="ov-kpi" data-drill="all" onclick="drillOverviewToRadar({toast:'已切換至全航線掃描明細'})">
        <span class="ov-kpi-lbl">掃描覆蓋規模</span>
        <strong class="ov-kpi-val nums">${routes.length} <small>條航線</small></strong>
        <span class="ov-kpi-sub nums">6 個月累積 ${totalPoints.toLocaleString()} 組日期點位 ➔</span>
      </button>
      <button type="button" class="ov-kpi ${sOrBuy.length ? "is-accent" : ""}" data-drill="s_buy" onclick="drillOverviewToRadar({sOnly:true,toast:'已篩選 S 臻選／鎖票航線'})">
        <span class="ov-kpi-lbl">S 臻選 / 🟢鎖票</span>
        <strong class="ov-kpi-val nums">${sOrBuy.length} <small>條可出手</small></strong>
        <span class="ov-kpi-sub">${sOrBuy.length ? escapeHtml(sOrBuy.slice(0, 2).map(x => x.name).join("・")) + " ➔" : "目前以觀察為主 ➔"}</span>
      </button>
      <button type="button" class="ov-kpi ${fscSweet.length ? "is-gold" : ""}" data-drill="fsc" onclick="drillOverviewToRadar({fscOnly:true,toast:'已切換至傳航甜區推薦榜'})">
        <span class="ov-kpi-lbl">✈️ 傳航甜區（價差 ≤$1.5K）</span>
        <strong class="ov-kpi-val nums">${fscSweet.length} <small>條直上傳航</small></strong>
        <span class="ov-kpi-sub">${sweetNames.length ? escapeHtml(sweetNames.join("・")) + " ➔" : "點看完整傳航價差榜 ➔"}</span>
      </button>
      <div class="ov-kpi ov-kpi-fx">
        <span class="ov-kpi-lbl">四國即時匯率（對 TWD・越盾以千盾計）</span>
        <div class="ov-fx-grid nums">
          ${fxPairs.map(f => `<div class="ov-fx-cell" title="${escapeHtml(f.label)}"><span>${escapeHtml(f.code)}</span><strong>${f.val ? Number(f.val).toFixed(f.digits) : "-"}</strong></div>`).join("")}
        </div>
        <span class="ov-kpi-sub">點擊任一指標可直接鑽取雷達</span>
      </div>
    </div>

    ${alertHtml}
    ${holStripHtml}
  </article>`;
}

/* ---------- Block 2: 6-Month Decision Heatmap Matrix ---------- */
function _buildOverviewHeatmapModel(routes) {
  const months = _ovNextMonths(6);
  const fcRoutes = FORWARD_CAL?.routes || {};
  const cityMap = {};

  const ensureCity = (destCode, nameZh, routeKey) => {
    const intelCode = typeof resolveIntelCityCode === "function" ? resolveIntelCityCode(destCode) : destCode;
    const cityKey = intelCode || destCode;
    if (!cityMap[cityKey]) {
      const ci = DEST_INTEL?.cities?.[cityKey];
      cityMap[cityKey] = {
        cityCode: cityKey,
        name: ci?.name_zh || nameZh || cityKey,
        country: typeof getCountryCodeForDest === "function" ? getCountryCodeForDest(cityKey) : "JP",
        routeKeys: new Set(),
        monthMin: {},
        allPrices: []
      };
    }
    if (routeKey) cityMap[cityKey].routeKeys.add(routeKey);
    return cityMap[cityKey];
  };

  Object.entries(fcRoutes).forEach(([rk, rObj]) => {
    const c = ensureCity(rObj.dest || rk, rObj.name, rk);
    (rObj.points || []).forEach(pt => {
      const ym = String(pt.d || "").slice(0, 7);
      const rc = Number(pt.rc || pt.p || 0);
      if (!ym || rc <= 0) return;
      c.allPrices.push(rc);
      const cur = c.monthMin[ym];
      if (!cur || rc < cur.rc) {
        c.monthMin[ym] = {
          rc,
          d: pt.d,
          r: pt.r,
          al: pt.al || "",
          fsc: Boolean(pt.fsc),
          routeKey: rk,
          origin: rObj.origin || ""
        };
      }
    });
  });

  // Also ensure tracked DASH routes appear if they have a dep_date inside the 6-month window
  routes.forEach(r => {
    const c = ensureCity(r.dest || r.key, r.name, r.key);
    const ym = String(r.dep_date || "").slice(0, 7);
    const rc = Number(r.real_cost || 0);
    if (ym && rc > 0) {
      c.allPrices.push(rc);
      const cur = c.monthMin[ym];
      if (!cur || rc < cur.rc) {
        c.monthMin[ym] = {
          rc,
          d: r.dep_date,
          r: r.ret_date,
          al: r.airline || "",
          fsc: Boolean(r.is_fsc),
          routeKey: r.key,
          origin: r.origin || ""
        };
      }
    }
  });

  const preferredOrder = ["NRT", "KIX", "NGO", "FUK", "OIT", "OKA", "CTS", "ICN", "PUS", "BKK", "CNX", "DAD", "PQC", "HKG", "SIN"];
  const rows = Object.values(cityMap).map(c => {
    const sortedP = c.allPrices.slice().sort((a, b) => a - b);
    const pMin = sortedP[0] || 0;
    const pMax = sortedP[sortedP.length - 1] || 0;
    const p35 = sortedP.length ? sortedP[Math.floor(sortedP.length * 0.35)] : 0;
    const p75 = sortedP.length ? sortedP[Math.floor(sortedP.length * 0.75)] : 0;
    const monthHits = months.filter(m => Boolean(c.monthMin[m.ym])).length;
    const primaryRouteKey = [...c.routeKeys].find(k => routes.some(r => r.key === k)) || [...c.routeKeys][0] || c.cityCode;
    return { ...c, pMin, pMax, p35, p75, monthHits, primaryRouteKey };
  }).filter(c => c.monthHits > 0);

  rows.sort((a, b) => {
    const ia = preferredOrder.indexOf(a.cityCode);
    const ib = preferredOrder.indexOf(b.cityCode);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return b.monthHits - a.monthHits;
  });

  return { months, rows };
}

function _renderOverviewHeatmapBlock(routes) {
  const { months, rows } = _buildOverviewHeatmapModel(routes);
  _OV_HEATMAP_CACHE = {};
  const visibleRows = OV_HEATMAP_EXPAND ? rows : rows.slice(0, 8);

  const headCells = months.map(m => `<th class="nums">${escapeHtml(m.label)}<small>${escapeHtml(String(m.year).slice(2))}</small></th>`).join("");
  const bodyRows = visibleRows.map(city => {
    const boca = typeof getBocaAlertForDest === "function" ? getBocaAlertForDest(city.cityCode) : { visible: false, level: "gray" };
    const visa = typeof getVisaInfoForDest === "function" ? getVisaInfoForDest(city.cityCode) : { type: "免簽", processing_workdays: 0 };

    const tds = months.map(m => {
      const hit = city.monthMin[m.ym] || null;
      const hols = typeof getHolidaysInRange === "function" ? getHolidaysInRange(city.country, m.start, m.end) : [];
      const climate = typeof getMonthlyClimateForDest === "function" ? getMonthlyClimateForDest(city.cityCode, m.month) : null;
      const cellId = `${city.cityCode}_${m.ym}`;

      // Percentile price band class
      let bandCls = "ov-cell-empty";
      let pctLabel = "無掃描點";
      if (hit) {
        if (city.pMax > city.pMin) {
          const ratio = (hit.rc - city.pMin) / (city.pMax - city.pMin);
          if (ratio <= 0.35) { bandCls = "ov-cell-low"; pctLabel = "低檔甜區"; }
          else if (ratio <= 0.72) { bandCls = "ov-cell-mid"; pctLabel = "合理水位"; }
          else { bandCls = "ov-cell-high"; pctLabel = "偏高檔位"; }
        } else {
          bandCls = "ov-cell-mid";
          pctLabel = "單月基準";
        }
      }

      // Max 2 micro-markers across enabled overlay layers
      const markers = [];
      if (OV_LAYERS.holiday && hols.length) {
        const peakHol = hols.find(h => h.severity === "peak") || hols[0];
        const shortHol = _ovShortHolidayLabel(peakHol);
        markers.push({ cls: peakHol.severity === "peak" ? "is-hol-peak" : "is-hol", text: `🎌${shortHol}` });
      }
      if (OV_LAYERS.climate) {
        if (boca.visible) {
          markers.push({
            cls: boca.level === "red" || boca.level === "orange" ? "is-risk-high" : "is-risk-warn",
            text: boca.level === "orange" ? "🟠橙燈" : (boca.level === "red" ? "🔴紅燈" : "🟡黃燈")
          });
        } else if (climate) {
          const badClim = /雨季|颱風|酷暑|梅雨/.test(climate.tag || "");
          markers.push({
            cls: badClim ? "is-clim-warn" : "is-clim-ok",
            text: `${badClim ? "🌧" : "☀"}${String(climate.tag || "").slice(0, 3)}`
          });
        }
      }
      const cappedMarkers = markers.slice(0, 2);

      _OV_HEATMAP_CACHE[cellId] = {
        cityCode: city.cityCode,
        cityName: city.name,
        country: city.country,
        month: m,
        hit,
        pctLabel,
        hols,
        climate,
        visa,
        boca,
        routeKey: hit?.routeKey || city.primaryRouteKey
      };

      const priceLine = OV_LAYERS.price
        ? (hit ? `<span class="ov-hm-price nums">$${(hit.rc / 1000).toFixed(1)}K</span>` : `<span class="ov-hm-na">—</span>`)
        : (climate ? `<span class="ov-hm-price nums">${climate.t_min}–${climate.t_max}°</span>` : `<span class="ov-hm-na">—</span>`);

      const markersHtml = cappedMarkers.length
        ? `<div class="ov-hm-tags">${cappedMarkers.map(mk => `<span class="ov-hm-tag ${mk.cls}">${escapeHtml(mk.text)}</span>`).join("")}</div>`
        : "";

      return `<td>
        <button type="button" class="ov-hm-cell ${OV_LAYERS.price ? bandCls : "ov-cell-neutral"}" data-hm-cell="${escapeHtml(cellId)}" onclick="openOverviewHeatmapPopover('${escapeHtml(cellId)}')">
          ${priceLine}
          ${markersHtml}
        </button>
      </td>`;
    }).join("");

    return `<tr>
      <th class="ov-hm-city">
        <button type="button" class="ov-hm-city-btn" onclick="drillOverviewToRadar({routeKey:'${escapeHtml(city.primaryRouteKey)}',toast:'已跳轉至 ${escapeHtml(city.name)} 航線明細'})">
          <strong>${escapeHtml(city.name)}</strong>
          <small class="nums">${escapeHtml(city.cityCode)}</small>
        </button>
      </th>
      ${tds}
    </tr>`;
  }).join("");

  const expandBtn = rows.length > 8
    ? `<button type="button" class="btn" style="padding:3px 9px;font-size:0.72rem;" onclick="toggleOverviewHeatmapExpand()">${OV_HEATMAP_EXPAND ? "收合為前 8 城" : `展開全部 ${rows.length} 城`}</button>`
    : "";

  return `<article class="ov-card ov-block-heatmap" id="ovBlockHeatmap">
    <div class="ov-card-head">
      <div>
        <div class="ov-kicker">6-MONTH DECISION MATRIX・價格分位 × 節慶氣候 × 風險</div>
        <h2 class="serif ov-title">未來 6 個月出發熱力矩陣</h2>
      </div>
      <div class="ov-layer-bar" role="group" aria-label="熱力圖圖層開關">
        <button type="button" class="ov-layer-btn ${OV_LAYERS.price ? "active" : ""}" data-ov-layer="price" onclick="toggleOverviewLayer('price')">看價格</button>
        <button type="button" class="ov-layer-btn ${OV_LAYERS.holiday ? "active" : ""}" data-ov-layer="holiday" onclick="toggleOverviewLayer('holiday')">疊節慶人潮</button>
        <button type="button" class="ov-layer-btn ${OV_LAYERS.climate ? "active" : ""}" data-ov-layer="climate" onclick="toggleOverviewLayer('climate')">疊氣候與警示</button>
      </div>
    </div>

    <div class="ov-hm-wrap">
      <table class="ov-hm-table" aria-label="未來 6 個月決策熱力矩陣">
        <thead><tr><th class="ov-hm-city">城市</th>${headCells}</tr></thead>
        <tbody>${bodyRows || `<tr><td colspan="7" class="ov-empty">尚無 6 個月未來票價資料</td></tr>`}</tbody>
      </table>
    </div>

    <div class="ov-hm-foot">
      <div class="ov-hm-legend" id="ovHmLegend">
        <span class="ov-leg-item"><i class="ov-leg-dot ov-cell-low"></i>低檔甜區</span>
        <span class="ov-leg-item"><i class="ov-leg-dot ov-cell-mid"></i>合理水位</span>
        <span class="ov-leg-item"><i class="ov-leg-dot ov-cell-high"></i>偏高檔位</span>
        <span class="ov-muted">・點擊格子開情報卡</span>
      </div>
      ${expandBtn}
    </div>
  </article>`;
}

function openOverviewHeatmapPopover(cellId) {
  const c = _OV_HEATMAP_CACHE[cellId];
  if (!c) return;
  const priceBlock = c.hit
    ? `<div class="ov-pop-price">
        <div>
          <div class="ov-muted">該月最低落地價（${escapeHtml(c.pctLabel)}）</div>
          <strong class="nums" style="font-size:1.35rem;color:var(--teal);">NT$ ${c.hit.rc.toLocaleString()}</strong>
        </div>
        <div style="text-align:right;font-size:0.76rem;color:var(--ink-soft);">
          <div>${escapeHtml(c.hit.al || "直飛")}・${escapeHtml(c.hit.fsc ? "傳統航空" : "廉航含行李")}</div>
          <div class="nums">${escapeHtml(c.hit.d || "")}${c.hit.r ? " ~ " + escapeHtml(c.hit.r) : ""}</div>
        </div>
      </div>`
    : `<div class="ov-pop-price"><span class="ov-muted">此月份暫無 5–7 天直飛掃描點位（誠實留白，不補值）</span></div>`;

  const climHtml = c.climate
    ? `<div class="ov-pop-row"><strong>🌡️ ${c.month.month} 月氣候</strong><span>${escapeHtml(c.climate.tag)}・均溫 <b class="nums">${c.climate.t_min}–${c.climate.t_max}°C</b>（${escapeHtml(c.climate.tip || "")}）</span></div>`
    : "";

  const holHtml = c.hols.length
    ? `<div class="ov-pop-row"><strong>🎌 連假／祭典</strong><span>${c.hols.map(h => `${escapeHtml(h.name)}（${escapeHtml(h.start.slice(5))}~${escapeHtml(h.end.slice(5))}，${escapeHtml(h.tip || "")}）`).join("；")}</span></div>`
    : `<div class="ov-pop-row"><strong>🎌 連假／祭典</strong><span>此月份無大型國定連假尖峰，人潮相對舒適</span></div>`;

  const visaHtml = `<div class="ov-pop-row"><strong>🛂 台灣護照入境</strong><span>${escapeHtml(c.visa.type)} ${escapeHtml(String(c.visa.stay_days || ""))}天・辦理 ${c.visa.processing_workdays ? `約 ${c.visa.processing_workdays} 工作天` : "免等待"}・${escapeHtml(c.visa.fee_note || "免費")}${c.visa.digital_card ? `｜${escapeHtml(c.visa.digital_card)}` : ""}</span></div>`;

  const bocaHtml = c.boca.visible
    ? `<div class="ov-pop-row is-warn"><strong>⚠️ 旅遊警示</strong><span>${escapeHtml(c.boca.label)}（${escapeHtml(c.boca.effective_date || "")}）：${escapeHtml(c.boca.summary || "")}</span></div>`
    : `<div class="ov-pop-row"><strong>🛡️ 旅遊警示</strong><span>無黃燈以上異常（灰燈正常）</span></div>`;

  const body = `<div class="ov-popover-body" id="ovHeatmapPopoverBody">
    ${priceBlock}
    ${climHtml}
    ${holHtml}
    ${visaHtml}
    ${bocaHtml}
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
      <button type="button" class="btn" onclick="closeStudioModal()">關閉</button>
      <button type="button" class="btn active" id="ovPopoverDrillBtn" onclick="closeStudioModal();drillOverviewToRadar({routeKey:'${escapeHtml(c.routeKey)}',toast:'已跳轉至 ${escapeHtml(c.cityName)} 雷達明細'})">跳轉雷達明細 ➔</button>
    </div>
  </div>`;
  if (typeof openStudioModal === "function") {
    openStudioModal(`${c.cityName}（${c.cityCode}）｜${c.month.fullLabel} 情報氣泡卡`, body);
  }
}

/* ---------- Block 3: Valuation ROI / Clearance Duel / Visa Quick Reference ---------- */
function _renderOverviewSubtabRoi(routes) {
  const fcRoutes = FORWARD_CAL?.routes || {};
  const rows = routes.slice().map(r => {
    const pkg = typeof calcRoutePackage === "function" ? calcRoutePackage(r) : { perPax: r.real_cost || 0, total: (r.real_cost || 0) * PAX };
    const nights = Math.max(1, Number(r.nights || (Number(r.trip_days || 5) - 1)));
    const perPaxPerNight = Math.round((pkg.perPax || 0) / nights);
    const leaveDays = Math.max(1, Number(r.leave_days || 1));
    const tripDays = Number(r.trip_days || 5);
    const leverage = (tripDays / leaveDays).toFixed(1);

    const fc = fcRoutes[r.key];
    const pts = (fc?.points || []).map(p => Number(p.rc || p.p || 0)).filter(v => v > 0);
    const minP = pts.length ? Math.min(...pts, r.real_cost || Infinity) : Math.min(r.min_60d || r.real_cost || 0, r.real_cost || 0);
    const maxP = pts.length ? Math.max(...pts, r.real_cost || 0) : Math.max(r.real_market || r.real_cost || 1, r.real_cost || 1);
    const curP = Number(r.real_cost || 0);
    const posPct = maxP > minP ? Math.max(0, Math.min(100, Math.round(((curP - minP) / (maxP - minP)) * 100))) : 50;
    return { r, pkg, perPaxPerNight, leverage, tripDays, leaveDays, minP, maxP, curP, posPct };
  }).sort((a, b) => a.posPct - b.posPct || b.r.score - a.r.score).slice(0, 7);

  if (!rows.length) return `<div class="ov-empty">目前尚無可計算之航線估值資料</div>`;

  return `<div class="ov-roi-list">
    ${rows.map(x => {
      const tone = x.posPct <= 30 ? "is-low" : (x.posPct >= 75 ? "is-high" : "is-mid");
      return `<button type="button" class="ov-roi-row" onclick="drillOverviewToRadar({routeKey:'${escapeHtml(x.r.key)}',toast:'已載入 ${escapeHtml(x.r.name)} 估值明細'})">
        <div class="ov-roi-left">
          <div class="ov-roi-title">
            <span class="badge ${x.r.grade === "S" ? "b-s" : (x.r.grade === "A" ? "b-a" : "b-b")}">${escapeHtml(x.r.grade || "B")}</span>
            <strong>${escapeHtml(x.r.origin_name)}➔${escapeHtml(x.r.name)}</strong>
            <span class="ov-muted">${escapeHtml(x.r.airline || "")}</span>
          </div>
          <div class="ov-range-wrap">
            <span class="ov-muted nums">$${(x.minP / 1000).toFixed(1)}K</span>
            <div class="ov-range-track">
              <div class="ov-range-fill ${tone}" style="width:${x.posPct}%;"></div>
              <span class="ov-range-dot ${tone}" style="left:${x.posPct}%;" title="目前位於 6 個月第 ${x.posPct} 分位"></span>
            </div>
            <span class="ov-muted nums">$${(x.maxP / 1000).toFixed(1)}K</span>
            <span class="ov-pr-pill nums ${tone}">P${x.posPct}</span>
          </div>
        </div>
        <div class="ov-roi-metrics nums">
          <div><small>單人每晚機＋酒</small><strong>$${x.perPaxPerNight.toLocaleString()}/晚</strong></div>
          <div><small>請假槓桿</small><strong>${x.leverage}x <span class="ov-muted">(${x.tripDays}天/請${x.leaveDays}天)</span></strong></div>
        </div>
      </button>`;
    }).join("")}
  </div>`;
}

function _renderOverviewSubtabClearance() {
  const saved = typeof getAllClearanceDeals === "function" ? getAllClearanceDeals() : [];
  const pending = Array.isArray(PENDING_PARSED_DEALS)
    ? PENDING_PARSED_DEALS.filter(d => typeof isClearanceDealHidden !== "function" || !isClearanceDealHidden(d))
    : [];
  const merged = [];
  const seen = new Set();
  [...pending, ...saved].forEach(d => {
    const k = typeof getClearanceDealKey === "function"
      ? getClearanceDealKey(d)
      : `${d.dep_date || ""}_${d.origin || ""}_${d.dest || ""}_${d.airline || ""}_${d.price || 0}_${d.deal_type || ""}`;
    if (seen.has(k)) return;
    seen.add(k);
    merged.push(d);
  });

  const groupCount = merged.filter(d => (d.deal_type || "flight_only") === "group_tour").length;
  const visible = CLEARANCE_HIDE_GROUP_TOUR
    ? merged.filter(d => (d.deal_type || "flight_only") !== "group_tour")
    : merged;
  const hiddenCount = Array.isArray(typeof HIDDEN_CLEARANCE_KEYS !== "undefined" ? HIDDEN_CLEARANCE_KEYS : null)
    ? HIDDEN_CLEARANCE_KEYS.length
    : 0;

  const toolbar = `<div class="ov-clr-bar">
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
      <label class="ov-chk-lbl">
        <input type="checkbox" id="ovHideGroupTourChk" ${CLEARANCE_HIDE_GROUP_TOUR ? "checked" : ""} onchange="toggleOverviewClearanceGroupTour(this.checked)" />
        <span>預設隱藏團體旅遊（${groupCount} 筆）</span>
      </label>
      ${hiddenCount > 0 ? `<button type="button" class="ov-restore-link" onclick="restoreHiddenClearanceDeals()">還原已隱藏（${hiddenCount}）</button>` : ""}
    </div>
    <button type="button" class="btn active" id="ovBoardQuickPasteBtn" style="padding:3px 10px;font-size:0.73rem;" onclick="drillOverviewToRadar({openParser:true,toast:'已開啟清倉貼文秒算面板'})">＋ 貼上清倉文秒算</button>
  </div>`;

  if (!visible.length) {
    return `${toolbar}<div class="ov-empty">目前沒有待比對的清倉自由行／純機票紀錄（已隱藏 ${groupCount} 筆跟團）。點右上「＋ 貼上清倉文秒算」即可即時驗證 FB 清倉文真偽。</div>`;
  }

  const cards = visible.slice(0, 8).map(d => {
    const cmp = typeof compareClearanceAgainstScan === "function" ? compareClearanceAgainstScan(d) : { mode: "avg", delta: 0, headline: "vs 均價", detail: "" };
    const visa = typeof evaluateVisaReadiness === "function" ? evaluateVisaReadiness(d.dest, d.dep_date) : { status: "go_now", label: "可說走就走" };
    const dt = d.deal_type || (d.is_package ? "flight_hotel" : "flight_only");
    const isStale12h = typeof isClearanceDealStale12h === "function" ? isClearanceDealStale12h(d) : false;
    const dealKey = typeof getClearanceDealKey === "function" ? getClearanceDealKey(d) : "";

    let verdictCls = "is-neutral";
    let verdictText = "持平觀察";
    if (dt === "group_tour") {
      verdictCls = "is-group";
      verdictText = "🧳 團體旅遊";
    } else if (visa.status === "visa_urgent") {
      verdictCls = "is-danger";
      verdictText = "🔴 簽證趕不上";
    } else if (cmp.mode === "scan" && cmp.delta < -300) {
      verdictCls = "is-win";
      verdictText = visa.status === "visa_advance" ? "🟡 真撿漏・需辦簽" : "🟢 真撿漏＋可走";
    } else if (cmp.mode === "scan" && cmp.delta > 300) {
      verdictCls = "is-lose";
      verdictText = "🟠 比原掃描貴";
    } else if (cmp.delta < -300) {
      verdictCls = "is-win";
      verdictText = "🟢 低於均價＋可走";
    }

    const flags = [];
    if (d.is_redeye || d.is_red_eye) flags.push("紅眼");
    if (d.cash_only) flags.push("現金價");
    if (d.non_refund !== false) flags.push("不可退改");

    return `<div class="ov-clr-item" data-deal-type="${escapeHtml(dt)}" data-clr-key="${escapeHtml(dealKey)}" data-stale-12h="${isStale12h ? "true" : "false"}">
      <div class="ov-clr-top">
        <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
          <span class="ov-verdict-pill ${verdictCls}">${escapeHtml(verdictText)}</span>
          <strong>${escapeHtml(d.origin || "TPE")}➔${escapeHtml(d.dest_name || d.dest || "")}</strong>
          <span class="ov-muted nums">${escapeHtml(d.dep_date || "")}（${Number(d.trip_days || 5)}日）</span>
          ${isStale12h ? `<span class="badge b-clr-stale">已逾 12h・請先確認餘位</span>` : ""}
        </div>
        <strong class="nums" style="color:var(--ink);">NT$ ${Number(d.price || 0).toLocaleString()}</strong>
      </div>
      <div class="ov-clr-sub">
        <span>${escapeHtml(cmp.headline || "")}${cmp.detail ? `・${escapeHtml(cmp.detail)}` : ""}</span>
        <div class="ov-clr-right-meta">
          <span class="ov-muted">${escapeHtml(d.airline || "")}${flags.length ? "｜" + escapeHtml(flags.join("・")) : ""}</span>
          <button type="button" class="ov-soldout-btn" data-hide-clr-key="${escapeHtml(dealKey)}" data-hide-clr-id="${escapeHtml(d.id || "")}" onclick="hideClearanceDealAsSoldOut(this.dataset.hideClrKey, this.dataset.hideClrId)">已售罄 / 隱藏</button>
        </div>
      </div>
    </div>`;
  }).join("");

  return `${toolbar}<div class="ov-clr-list">${cards}</div>`;
}

function _renderOverviewSubtabVisa() {
  const countries = DEST_INTEL?.countries || {};
  const rows = [];
  Object.values(countries).forEach(c => {
    const v = c.visa_tw || {};
    const boca = typeof getBocaAlertForDest === "function" ? getBocaAlertForDest(c.code === "JP" ? "NRT" : (c.code === "KR" ? "ICN" : (c.code === "TH" ? "BKK" : (c.code === "VN" ? "DAD" : (c.code === "HK" ? "HKG" : (c.code === "MO" ? "MFM" : (c.code === "SG" ? "SIN" : "KUL"))))))) : { level: "gray", label: "正常", visible: false };
    rows.push({
      key: c.code,
      label: c.name_zh,
      searchKey: c.name_zh,
      type: v.type || "免簽",
      stay: `${v.stay_days || 30}天`,
      workdays: Number(v.processing_workdays) || 0,
      fee: v.fee_note || "免費",
      card: v.digital_card || "—",
      goNow48h: Boolean(v.go_now_48h) && boca.level !== "orange" && boca.level !== "red",
      boca
    });
    if (v.exceptions) {
      Object.entries(v.exceptions).forEach(([exCode, ex]) => {
        rows.push({
          key: `${c.code}_${exCode}`,
          label: `${c.name_zh}・${ex.name_zh || exCode}（例外）`,
          searchKey: ex.name_zh || exCode,
          type: ex.type || "免簽",
          stay: `${ex.stay_days || 30}天`,
          workdays: Number(ex.processing_workdays) || 0,
          fee: ex.fee_note || "免費",
          card: ex.digital_card || "直飛專屬免簽",
          goNow48h: Boolean(ex.go_now_48h) && boca.level !== "orange" && boca.level !== "red",
          boca
        });
      });
    }
  });

  const filtered = OV_VISA_GO_NOW_ONLY ? rows.filter(r => r.goNow48h) : rows;
  const goNowCount = rows.filter(r => r.goNow48h).length;

  return `<div class="ov-clr-bar">
    <button type="button" class="ov-layer-btn ${OV_VISA_GO_NOW_ONLY ? "active" : ""}" id="ovVisaGoNowBtn" onclick="toggleOverviewVisaGoNow()">⚡ 48 小時說走就走清單（${goNowCount}）</button>
    <span class="ov-muted">依台灣護照規則（含富國島 30 天直飛免簽例外）</span>
  </div>
  <div class="ov-visa-wrap">
    <table class="ov-visa-table">
      <thead><tr><th>國家／地區</th><th>入境資格</th><th>停留</th><th>工作天</th><th>數位入境卡</th><th>狀態</th></tr></thead>
      <tbody>
        ${filtered.map(r => {
          const badge = r.goNow48h
            ? `<span class="badge b-a">說走就走</span>`
            : (r.workdays > 0 ? `<span class="badge b-visa-warn">提前 ${r.workdays} 工作天</span>` : `<span class="badge b-boca-orange">${escapeHtml(r.boca.label)}</span>`);
          return `<tr class="ov-visa-row" onclick="drillOverviewToRadar({search:'${escapeHtml(r.key === "VN_PQC" ? "富國" : "")}',region:'${r.key === "JP" ? "jp" : (r.key === "KR" ? "kr" : ((r.key === "TH" || r.key.startsWith("VN")) ? "sea" : "ALL"))}',toast:'已篩選 ${escapeHtml(r.label)} 相關航線'})">
            <td><strong>${escapeHtml(r.label)}</strong></td>
            <td>${escapeHtml(r.type)} <span class="ov-muted">(${escapeHtml(r.fee)})</span></td>
            <td class="nums">${escapeHtml(r.stay)}</td>
            <td class="nums">${r.workdays ? `${r.workdays}天` : "0"}</td>
            <td class="ov-visa-card-col">${escapeHtml(r.card)}</td>
            <td>${badge}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
  </div>`;
}

function _renderOverviewBoardBlock(routes) {
  let bodyHtml = "";
  if (OV_SUBTAB === "roi") bodyHtml = _renderOverviewSubtabRoi(routes);
  else if (OV_SUBTAB === "clearance") bodyHtml = _renderOverviewSubtabClearance();
  else bodyHtml = _renderOverviewSubtabVisa();

  return `<article class="ov-card ov-block-board" id="ovBlockBoard">
    <div class="ov-card-head">
      <div>
        <div class="ov-kicker">VALUATION, CLEARANCE &amp; GO-READINESS・情報決策板</div>
        <h2 class="serif ov-title">估值・清倉對決・說走就走</h2>
      </div>
      <div class="ov-subtabs" role="tablist" aria-label="情報板子分頁">
        <button type="button" class="ov-subtab ${OV_SUBTAB === "roi" ? "active" : ""}" data-ov-subtab="roi" onclick="switchOverviewSubtab('roi')">破盤與假期 ROI</button>
        <button type="button" class="ov-subtab ${OV_SUBTAB === "clearance" ? "active" : ""}" data-ov-subtab="clearance" onclick="switchOverviewSubtab('clearance')">清倉真偽對決榜</button>
        <button type="button" class="ov-subtab ${OV_SUBTAB === "visa" ? "active" : ""}" data-ov-subtab="visa" onclick="switchOverviewSubtab('visa')">簽證與入境速查</button>
      </div>
    </div>
    <div class="ov-board-body" id="ovBoardBody">${bodyHtml}</div>
  </article>`;
}

/* ---------- Block 4: Active Mission Control (<=14d) <-> Watchlist Wall ---------- */
function _detectActiveUpcomingTrip() {
  // Priority 1: Fixed Kyushu 2027-01-05~01-09 handbook if within [-4, +14] days
  const kyushuDays = _ovDaysDiff("2027-01-05");
  if (kyushuDays !== null && kyushuDays >= -4 && kyushuDays <= 14) {
    let doneCount = 0;
    let totalCount = 0;
    let hasPrivatePin = false;
    try {
      const raw = JSON.parse(localStorage.getItem("rmq_kyushu2027_handbook_v1") || "null");
      if (raw && Array.isArray(raw.todos) && raw.todos.length) {
        totalCount = raw.todos.length;
        doneCount = raw.todos.filter(t => t.done).length;
      }
    } catch (_) {}
    if (!totalCount) {
      try {
        const st = JSON.parse(localStorage.getItem("rmq_trip_studio_v43_OIT") || "null");
        if (st && Array.isArray(st.todos) && st.todos.length) {
          totalCount = st.todos.length;
          doneCount = st.todos.filter(t => t.done).length;
        }
      } catch (_) {}
    }
    if (!totalCount) { totalCount = 12; doneCount = 4; }
    try {
      const priv = JSON.parse(localStorage.getItem("rmq_kyushu2027_private_v1") || "null");
      hasPrivatePin = Boolean(priv && (priv.rexPin || priv.kkdayUrl || priv.insuranceNo));
    } catch (_) {}

    const blockers = [];
    if (!hasPrivatePin) blockers.push("本機私密備忘尚未填入 Booking PIN / 旅平險保單");
    if (doneCount < totalCount) blockers.push(`尚有 ${totalCount - doneCount} 項行前待辦未勾選（Sonic 車票 / VJW / eSIM）`);
    if (kyushuDays <= 3 && kyushuDays >= 0) blockers.push("距出發 ≤ 3 天：確認 Visit Japan Web QR 與 5 天 eSIM");

    return {
      title: "2027 九州雙人放空泡湯（嬉野・別府・宇佐）",
      dateRange: "2027/01/05 – 01/09",
      startDate: "2027-01-05",
      endDate: "2027-01-09",
      daysUntil: kyushuDays,
      destCode: "OIT",
      handbookUrl: "./kyushu-2027.html",
      isKyushu: true,
      doneCount,
      totalCount,
      blockers
    };
  }

  // Fallback: check any localStorage rmq_trip_studio_v43_* with startDate within [-4, 14] days
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith("rmq_trip_studio_v43_")) continue;
      const st = JSON.parse(localStorage.getItem(k) || "null");
      const diff = _ovDaysDiff(st?.startDate);
      if (diff !== null && diff >= -4 && diff <= 14) {
        const todos = Array.isArray(st.todos) ? st.todos : [];
        const doneCount = todos.filter(t => t.done).length;
        const cityKey = k.replace("rmq_trip_studio_v43_", "");
        const dayLen = Math.max(1, Array.isArray(st.days) ? st.days.length : 5);
        const endDt = new Date(st.startDate + "T00:00:00");
        endDt.setDate(endDt.getDate() + dayLen - 1);
        const endYmd = `${endDt.getFullYear()}-${String(endDt.getMonth() + 1).padStart(2, "0")}-${String(endDt.getDate()).padStart(2, "0")}`;
        return {
          title: st.title || `${cityKey} 行程手冊`,
          dateRange: st.startDate,
          startDate: st.startDate,
          endDate: endYmd,
          daysUntil: diff,
          destCode: cityKey,
          handbookUrl: "",
          isKyushu: false,
          doneCount,
          totalCount: todos.length || 1,
          blockers: doneCount < todos.length ? [`尚有 ${todos.length - doneCount} 項行前待辦未完成`] : []
        };
      }
    }
  } catch (_) {}
  return null;
}

function _findNextGoodWindow(destCode) {
  const cc = typeof getCountryCodeForDest === "function" ? getCountryCodeForDest(destCode) : "JP";
  const months = _ovNextMonths(6);
  for (const m of months) {
    const hols = typeof getHolidaysInRange === "function" ? getHolidaysInRange(cc, m.start, m.end) : [];
    const hasPeak = hols.some(h => h.severity === "peak");
    const clim = typeof getMonthlyClimateForDest === "function" ? getMonthlyClimateForDest(destCode, m.month) : null;
    const isBadClim = clim && /雨季|颱風|酷暑|梅雨/.test(clim.tag || "");
    if (!hasPeak && !isBadClim) {
      return `${m.month}月・${clim ? `${clim.tag} ${clim.t_min}–${clim.t_max}°C` : "避開大連假"}`;
    }
  }
  const fallbackM = months[1] || months[0];
  return `${fallbackM.month}月・平季窗口`;
}

function _renderOverviewMissionBlock(routes) {
  const activeTrip = _detectActiveUpcomingTrip();
  const effectiveMode = OV_BLOCK4_MODE === "auto"
    ? (activeTrip ? "mission" : "watchlist")
    : (OV_BLOCK4_MODE === "mission" && !activeTrip ? "watchlist" : OV_BLOCK4_MODE);

  const switcher = `<div class="ov-subtabs">
    <button type="button" class="ov-subtab ${effectiveMode === "mission" ? "active" : ""}" data-ov-b4="mission" ${!activeTrip ? "disabled title='目前 14 天內無出發旅程'" : ""} onclick="setOverviewBlock4Mode('mission')">任務總控</button>
    <button type="button" class="ov-subtab ${effectiveMode === "watchlist" ? "active" : ""}" data-ov-b4="watchlist" onclick="setOverviewBlock4Mode('watchlist')">自選監控牆</button>
  </div>`;

  if (effectiveMode === "mission" && activeTrip) {
    const pct = Math.round((activeTrip.doneCount / Math.max(1, activeTrip.totalCount)) * 100);
    const cdText = activeTrip.daysUntil > 0 ? `倒數 ${activeTrip.daysUntil} 天` : (activeTrip.daysUntil === 0 ? "今日出發" : `旅程第 ${Math.abs(activeTrip.daysUntil) + 1} 天`);
    const weather = LIVE_INTEL?.weather_7d?.[typeof resolveIntelCityCode === "function" ? resolveIntelCityCode(activeTrip.destCode) : activeTrip.destCode];
    const boca = typeof getBocaAlertForDest === "function" ? getBocaAlertForDest(activeTrip.destCode) : { visible: false, label: "正常" };

    const weatherHtml = weather && Array.isArray(weather.days)
      ? `<div class="ov-wx-strip">
          <div class="ov-wx-head">
            <strong>🌦️ ${escapeHtml(weather.name_zh || activeTrip.destCode)} 未來 7 天實時預報</strong>
            <span class="ov-muted nums">${weather.min_7d}–${weather.max_7d}°C｜最高降雨 ${weather.max_rain_prob}%</span>
          </div>
          <div class="ov-wx-days nums">
            ${weather.days.slice(0, 7).map(d => {
              const dStr = String(d.date || "");
              const inTrip = Boolean(activeTrip.startDate && activeTrip.endDate && dStr >= activeTrip.startDate && dStr <= activeTrip.endDate);
              return `<div class="ov-wx-day${inTrip ? " is-trip-day" : ""}" data-trip-day="${inTrip ? "true" : "false"}">
                ${inTrip ? `<em class="ov-wx-trip-tag">旅途</em>` : ""}
                <span>${escapeHtml(dStr.slice(5))}</span>
                <strong>${d.t_min}°/${d.t_max}°</strong>
                <small class="${d.rain_prob >= 50 ? "is-rain" : ""}">${d.rain_prob}%</small>
              </div>`;
            }).join("")}
          </div>
        </div>`
      : `<div class="ov-wx-strip"><span class="ov-muted">天氣預報待同步（Open-Meteo）</span></div>`;

    return `<article class="ov-card ov-block-mission is-active-mission" id="ovBlockMission" data-b4-mode="mission">
      <div class="ov-card-head">
        <div>
          <div class="ov-kicker">MISSION CONTROL・14 天內出發任務儀表</div>
          <h2 class="serif ov-title">${escapeHtml(activeTrip.title)}</h2>
        </div>
        ${switcher}
      </div>

      <div class="ov-mission-hero">
        <div class="ov-cd-box">
          <span class="ov-cd-badge nums">${escapeHtml(cdText)}</span>
          <span class="ov-muted nums">${escapeHtml(activeTrip.dateRange)}</span>
          <span class="badge ${boca.visible ? "b-boca-yellow" : "b-a"}">${boca.visible ? `⚠️ ${escapeHtml(boca.label)}` : "🟢 警示正常"}</span>
        </div>
        <div class="ov-mission-btns">
          ${activeTrip.isKyushu
            ? `<a class="btn active" href="./kyushu-2027.html" style="text-decoration:none;">開啟九州繪本專冊 ↗</a>
               <button type="button" class="btn" onclick="downloadKyushuOfflineHandbook()">離線單檔下載 ⬇</button>`
            : `<button type="button" class="btn active" onclick="switchAppMode('studio')">開啟 5 分頁手冊 ➔</button>`}
        </div>
      </div>

      <div class="ov-todo-prog">
        <div style="display:flex;justify-content:space-between;font-size:0.76rem;margin-bottom:4px;">
          <strong>行前待辦完成率</strong>
          <span class="nums">${activeTrip.doneCount} / ${activeTrip.totalCount}（${pct}%）</span>
        </div>
        <div class="ov-prog-track"><div class="ov-prog-fill" style="width:${pct}%;"></div></div>
      </div>

      ${activeTrip.blockers.length
        ? `<div class="ov-blockers">
            <div class="ov-blocker-title">🔴 關鍵出發前斷點檢查</div>
            ${activeTrip.blockers.map(b => `<div class="ov-blocker-item">• ${escapeHtml(b)}</div>`).join("")}
          </div>`
        : `<div class="ov-alert-strip is-ok" style="margin-top:8px;">✅ 所有行前關鍵項目皆已就緒</div>`}

      ${weatherHtml}
    </article>`;
  }

  // Watchlist Wall mode (4-6 monitored routes)
  const wantedCodes = [...new Set([...(Array.isArray(PINNED_KEYS) ? PINNED_KEYS : []), ...(Array.isArray(WALL_PINS) ? WALL_PINS : []), "NRT", "NGO", "FUK", "BKK", "CNX", "DAD"])];
  const watched = [];
  const used = new Set();
  wantedCodes.forEach(code => {
    if (watched.length >= 5) return;
    const match = routes.find(r => !used.has(r.key) && (r.key === code || r.dest === code || (code === "TYO" && (r.dest === "NRT" || r.dest === "HND"))));
    if (match) { used.add(match.key); watched.push(match); }
  });
  routes.forEach(r => {
    if (watched.length < 5 && !used.has(r.key)) { used.add(r.key); watched.push(r); }
  });

  return `<article class="ov-card ov-block-mission" id="ovBlockMission" data-b4-mode="watchlist">
    <div class="ov-card-head">
      <div>
        <div class="ov-kicker">WATCHLIST WALL・自選航線監控牆</div>
        <h2 class="serif ov-title">重點關注航線與下個好天氣窗口</h2>
      </div>
      ${switcher}
    </div>
    <div class="ov-watch-list">
      ${watched.map(r => {
        const target = Number(CUSTOM_NOTES?.[r.key]?.target || r.real_target || 0);
        const gap = target > 0 ? Math.round((r.real_cost || 0) - target) : 0;
        const gapText = target > 0
          ? (gap <= 0 ? `已達目標省 $${Math.abs(gap).toLocaleString()}` : `距目標差 +$${gap.toLocaleString()}`)
          : "無目標價";
        const gapCls = gap <= 0 ? "is-hit" : "is-gap";
        const spark = typeof buildSparklineSvg === "function" ? buildSparklineSvg(r.key) : "";
        const goodWin = _findNextGoodWindow(r.dest || r.key);
        return `<button type="button" class="ov-watch-row" onclick="drillOverviewToRadar({routeKey:'${escapeHtml(r.key)}',toast:'已載入 ${escapeHtml(r.name)} 監控明細'})">
          <div class="ov-watch-main">
            <div>
              <strong>${escapeHtml(r.origin_name)}➔${escapeHtml(r.name)}</strong>
              <span class="ov-muted" style="margin-left:5px;">${escapeHtml(r.airline || "")}</span>
            </div>
            <div class="ov-watch-sub">下個舒適避雷窗：<b>${escapeHtml(goodWin)}</b></div>
          </div>
          <div class="ov-watch-spark">${spark}</div>
          <div class="ov-watch-price nums">
            <strong>$${Number(r.real_cost || 0).toLocaleString()}</strong>
            <span class="ov-gap-pill ${gapCls}">${escapeHtml(gapText)}</span>
          </div>
        </button>`;
      }).join("")}
    </div>
  </article>`;
}

/* ---------- Main Render Entry ---------- */
function renderOverviewDashboard() {
  const shell = document.getElementById("overviewShell");
  if (!shell) return;
  const routes = Array.isArray(DASH?.routes) && DASH.routes.length
    ? DASH.routes
    : (typeof DEMO_DASH !== "undefined" && Array.isArray(DEMO_DASH?.routes) ? DEMO_DASH.routes : []);

  shell.innerHTML = `<div class="ov-bento-grid">
    ${_renderOverviewPulseBlock(routes)}
    ${_renderOverviewMissionBlock(routes)}
    ${_renderOverviewHeatmapBlock(routes)}
    ${_renderOverviewBoardBlock(routes)}
  </div>`;
}
