// v7.4 js/trends.js — Japan Trend & Gear Radar (6 family tags, legacy mapping, weight_g & groupbuy_pick)
    // ==========================================
    // v7.3 日雜選物雷達 (Japan Trend & Gear Radar) — data lives in trends_data.json, not in this file
    // ==========================================
    const TRENDS_USER_KEY = "rmq_user_trends_v73";
    const TREND_FAMILY_TAGS = ["媽媽質感／團購", "爸爸機能", "高三哥哥", "高一姊姊（追星）", "國一弟弟", "全家共用"];
    const LEGACY_FAMILY_TAG_MAP = {
      "太太質感": "媽媽質感／團購",
      "哥哥姐姐潮流": "高三哥哥",
      "弟弟尋寶": "國一弟弟"
    };
    function normalizeFamilyTag(tag) {
      const t = String(tag || "").trim();
      if (TREND_FAMILY_TAGS.includes(t)) return t;
      return LEGACY_FAMILY_TAG_MAP[t] || "全家共用";
    }
    const TREND_RETAILERS = ["mont-bell", "Alpen Outdoors", "Workman Plus", "Loft・Hands", "Bic Camera", "丸善・伊東屋", "百貨選物"];
    const TREND_CARRY = { cabin: "可隨身", checked: "須託運", bulky: "佔箱注意" };
    const TREND_TRACKS_FALLBACK = [
      { id: "bestbuy", label: "生活實測 Best Buy" }, { id: "fashion", label: "時尚潮流＆都會選物" },
      { id: "outdoor", label: "硬派戶外＆機能裝備" }, { id: "limited", label: "新鮮獵奇＆限定 TOP" }
    ];
    let TRENDS_DATA = null;
    let TRENDS_LOADING = false;
    let USER_TRENDS = [];
    let TREND_FILTER = { track: "ALL", family: "ALL", carry: "ALL", retailer: "ALL", q: "" };
    // --- v8.0 Dual-View: Family vs. Mom's Curated Groupbuy Radar ---
    const GROUPBUY_PICKS_KEY = "rmq_groupbuy_picks_v80";
    const TREND_GB_CATS = ["日系服飾", "口碑藥妝", "居家選物", "安心伴手禮"];
    let TREND_VIEW = "family"; // "family" | "groupbuy"
    let TREND_GB_CAT = "ALL";
    let TREND_GB_CARRY = "ALL"; // "ALL" | "light" | "caution"
    let GROUPBUY_PICKS = [];
    try {
      const rawGb = JSON.parse(localStorage.getItem(GROUPBUY_PICKS_KEY) || "[]");
      GROUPBUY_PICKS = Array.isArray(rawGb) ? [...new Set(rawGb.map(String))] : [];
    } catch (_) { GROUPBUY_PICKS = []; }

    function saveGroupbuyPicks() {
      try { localStorage.setItem(GROUPBUY_PICKS_KEY, JSON.stringify(GROUPBUY_PICKS)); } catch (_) {}
    }
    function toggleGroupbuyPick(id) {
      const key = String(id);
      if (GROUPBUY_PICKS.includes(key)) GROUPBUY_PICKS = GROUPBUY_PICKS.filter(x => x !== key);
      else GROUPBUY_PICKS.push(key);
      saveGroupbuyPicks();
      renderTrends();
      if (typeof renderBaggageConsole === "function") renderBaggageConsole();
      showToast(GROUPBUY_PICKS.includes(key) ? "已列入採買／實拍候補並連動行李配重" : "已自候補清單移除", "ok", 2200);
    }
    function setTrendView(view) {
      TREND_VIEW = view === "groupbuy" ? "groupbuy" : "family";
      renderTrends();
    }
    function setTrendGbCat(cat) {
      TREND_GB_CAT = TREND_GB_CAT === cat ? "ALL" : cat;
      renderTrends();
    }
    function setTrendGbCarry(val) {
      TREND_GB_CARRY = TREND_GB_CARRY === val ? "ALL" : val;
      renderTrends();
    }
    function isConsumableItem(it) {
      const txt = `${it.name_zh || ""} ${it.name_jp || ""} ${it.note || ""}`;
      return /面膜|防曬|護手|潤唇|彩妝|唇|頰彩|藥妝|絆創膏|貼布|仙貝|抹茶|餅乾|菓子|香氛|液體/.test(txt);
    }
    function isLightCarry(it) {
      const txt = `${it.name_zh || ""} ${it.name_jp || ""} ${it.note || ""}`;
      const isLiquid = /防曬|香氛|液體|絆創膏/.test(txt);
      const wt = Number(it.weight_g) || 0;
      return !isLiquid && it.carry_flag === "cabin" && wt > 0 && wt <= 200;
    }
    function classifyGroupbuyCat(it) {
      const txt = `${it.name_zh || ""} ${it.name_jp || ""} ${it.brand || ""} ${it.note || ""}`;
      if (/仙貝|抹茶|餅乾|菓子|伴手禮|茶/.test(txt)) return "安心伴手禮";
      if (/面膜|防曬|護手|潤唇|彩妝|頰彩|藥妝|絆創膏|貼布|吹風機|美容|香氛/.test(txt)) return "口碑藥妝";
      if (/外套|托特袋|毛巾|鞋|帽|包|背心|襪|褲|睡眠衣/.test(txt)) return "日系服飾";
      return "居家選物";
    }
    function csvCell(v) {
      let cell = String(v ?? "").replace(/\r?\n/g, " ");
      if (/^[=+\-@]/.test(cell)) cell = "'" + cell; // neutralize CSV formula injection
      return '"' + cell.replace(/"/g, '""') + '"';
    }
    function getPickedTrendItems() {
      const set = new Set(GROUPBUY_PICKS);
      return getAllTrendItems().filter(it => set.has(it.id));
    }
    async function copyGroupbuyLineCopy() {
      const picks = getPickedTrendItems();
      if (!picks.length) { showToast("請先勾選至少 1 項採買／實拍候補品", "warn"); return; }
      const fx = DASH?.fx_rates?.JPY || 0.212;
      const lines = [
        "【質感選物實拍候補｜公開參考清單】",
        "（日本現場價與匯率浮動，實際數量與價格依店頭現場為準）",
        ""
      ];
      picks.forEach((it, i) => {
        const incl = Math.max(0, Number(it.jpy_est) || 0);
        const free = Math.round(incl / 1.1);
        const twdFree = Math.round(free * fx);
        const twdHi = Math.round(incl * fx);
        lines.push(`${i + 1}. ${it.brand ? it.brand + " " : ""}${it.name_zh}`);
        lines.push(`   日雜亮點：${it.media}｜推薦通路：${it.retailer}`);
        lines.push(`   日幣參考：¥${incl.toLocaleString()}（免稅約 ¥${free.toLocaleString()}／折合台幣約 NT$ ${twdFree.toLocaleString()}–${twdHi.toLocaleString()}）`);
        if (it.note) lines.push(`   備註：${it.note}`);
      });
      const txt = lines.join("\n");
      try {
        await navigator.clipboard.writeText(txt);
        showToast(`已複製 ${picks.length} 項 LINE 開團文案草稿（公開欄位）✓`, "ok");
      } catch (_) {
        openStudioModal("LINE 開團文案草稿（請手動複製）", `<textarea class="st-input" rows="12" style="width:100%;">${escapeHtml(txt)}</textarea>`);
      }
    }
    function buildGroupbuyCsvText() {
      const picks = getPickedTrendItems();
      const header = ["品名", "日文原名", "日幣估價", "免稅估價", "約略克數(g)", "通路", "現場備註"];
      const rows = picks.map(it => {
        const incl = Math.max(0, Number(it.jpy_est) || 0);
        const free = Math.round(incl / 1.1);
        return [
          `${it.brand ? it.brand + " " : ""}${it.name_zh}`,
          it.name_jp || "",
          incl,
          free,
          Math.max(0, Math.round(Number(it.weight_g) || 0)),
          it.retailer || "",
          it.note || ""
        ].map(csvCell).join(",");
      });
      return "\uFEFF" + [header.map(csvCell).join(","), ...rows].join("\r\n");
    }
    function exportGroupbuyCsv() {
      const picks = getPickedTrendItems();
      if (!picks.length) { showToast("請先勾選至少 1 項採買／實拍候補品", "warn"); return; }
      const csv = buildGroupbuyCsvText();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      a.download = `groupbuy_candidates_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      showToast(`已匯出 ${picks.length} 項公開採買清單 CSV ✓`, "ok");
    }
    async function copyGroupbuyPlainText() {
      const picks = getPickedTrendItems();
      if (!picks.length) { showToast("請先勾選至少 1 項採買／實拍候補品", "warn"); return; }
      const lines = picks.map((it, i) => {
        const incl = Math.max(0, Number(it.jpy_est) || 0);
        const free = Math.round(incl / 1.1);
        return `${i + 1}. ${it.brand ? it.brand + " " : ""}${it.name_zh}（${it.name_jp || "-"}）｜¥${incl.toLocaleString()} / 免稅¥${free.toLocaleString()}｜約${it.weight_g || 0}g｜${it.retailer}｜${it.note || ""}`;
      });
      const txt = lines.join("\n");
      try {
        await navigator.clipboard.writeText(txt);
        showToast(`已複製 ${picks.length} 項純文字採買清單 ✓`, "ok");
      } catch (_) {
        openStudioModal("採買清單純文字（請手動複製）", `<textarea class="st-input" rows="10" style="width:100%;">${escapeHtml(txt)}</textarea>`);
      }
    }
    let SHOP_ITEM = null;
    let SHOP_ITEM_LOADED_ID = null;

    function sanitizeTrendItem(x) {
      if (!x || typeof x !== "object") return null;
      const str = (v, n) => String(v ?? "").slice(0, n);
      const id = str(x.id, 60);
      if (!id) return null;
      return {
        id,
        track: ["bestbuy", "fashion", "outdoor", "limited"].includes(x.track) ? x.track : "limited",
        brand: str(x.brand, 40),
        name_zh: str(x.name_zh || x.name_jp, 80),
        name_jp: str(x.name_jp, 80),
        model: str(x.model, 40),
        media: str(x.media || "自建", 30),
        retailer: str(x.retailer || "百貨選物", 30),
        family_tag: normalizeFamilyTag(x.family_tag),
        jpy_est: Math.max(0, Math.round(Number(x.jpy_est) || 0)),
        carry_flag: ["cabin", "checked", "bulky"].includes(x.carry_flag) ? x.carry_flag : "cabin",
        weight_g: Math.max(0, Math.round(Number(x.weight_g) || 0)),
        groupbuy_pick: Boolean(x.groupbuy_pick),
        note: str(x.note, 160),
        source_type: "user"
      };
    }
    try {
      const raw = JSON.parse(localStorage.getItem(TRENDS_USER_KEY) || "[]");
      USER_TRENDS = (Array.isArray(raw) ? raw : []).map(sanitizeTrendItem).filter(Boolean);
    } catch (_) { USER_TRENDS = []; }

    function saveUserTrends() {
      try { localStorage.setItem(TRENDS_USER_KEY, JSON.stringify(USER_TRENDS)); } catch (_) {}
    }

    function mergeIncomingUserTrends(list) {
      const have = new Set(USER_TRENDS.map(t => t.id));
      let added = 0;
      list.map(sanitizeTrendItem).filter(Boolean).forEach(t => { if (!have.has(t.id)) { USER_TRENDS.unshift(t); have.add(t.id); added++; } });
      if (added) { saveUserTrends(); if (APP_MODE === "trends") renderTrends(); }
      return added;
    }

    async function loadTrendsData() {
      if (TRENDS_DATA || TRENDS_LOADING) return;
      TRENDS_LOADING = true;
      try {
        const res = await fetch("./trends_data.json?t=" + Date.now());
        if (res.ok) {
          const d = await res.json();
          TRENDS_DATA = {
            tracks: Array.isArray(d.tracks) && d.tracks.length ? d.tracks : TREND_TRACKS_FALLBACK,
            items: (Array.isArray(d.items) ? d.items : []).filter(x => x && x.id).map(x => ({ ...x, family_tag: normalizeFamilyTag(x.family_tag), weight_g: Math.max(0, Math.round(Number(x.weight_g) || 0)), groupbuy_pick: Boolean(x.groupbuy_pick) })),
            auto_feed: Array.isArray(d.auto_feed) ? d.auto_feed : [],
            updated_at: d.updated_at || ""
          };
        }
      } catch (_) {}
      TRENDS_LOADING = false;
      if (APP_MODE === "trends") renderTrends();
      if (APP_MODE === "atlas" && ATLAS_LAYER === "tripkit") renderSakeAtlas();
    }

    function getAllTrendItems() { return [...USER_TRENDS, ...(TRENDS_DATA?.items || [])]; }
    function findTrendItem(id) { return getAllTrendItems().find(x => x.id === id) || null; }
    function getTrendTrackLabel(id) { return (TRENDS_DATA?.tracks || TREND_TRACKS_FALLBACK).find(t => t.id === id)?.label || id; }

    function trendPrice(it) {
      const incl = Math.max(0, Number(it.jpy_est) || 0);
      const free = Math.round(incl / 1.1);
      return { incl, free, twd: Math.round(free * (DASH?.fx_rates?.JPY || 0.212)) };
    }

    function getTrendCityKey() {
      const k = (STUDIO_STATE && STUDIO_CITY && CURATION?.cities?.[STUDIO_CITY]) ? STUDIO_CITY : SELECTED_KEY;
      return (k && CURATION?.cities?.[k]) ? k : null;
    }
    function getTrendCityLabel() {
      const k = getTrendCityKey();
      return k ? (CURATION.cities[k].city_zh || k) : "日本";
    }
    function retailerMapQuery(retailer) {
      return ({ "丸善・伊東屋": "丸善 伊東屋 文具", "Loft・Hands": "Loft Hands 生活雜貨", "百貨選物": "百貨公司", "Bic Camera": "ビックカメラ Bic Camera" })[retailer] || retailer;
    }
    function openRetailerMap(retailer, cityLabel) {
      const w = window.open(gmapUrl(`${cityLabel || getTrendCityLabel()} ${retailerMapQuery(retailer)}`), "_blank", "noopener");
      if (!w) showToast("瀏覽器擋下了新視窗，請允許彈出視窗後再試一次。", "warn");
    }
    function openTrendMap(id) {
      const it = findTrendItem(id);
      if (it) openRetailerMap(it.retailer);
    }

    function setTrendFilter(key, v) {
      if (!(key in TREND_FILTER)) return;
      TREND_FILTER[key] = TREND_FILTER[key] === v && key !== "track" ? "ALL" : v;
      renderTrends();
    }

    function openTrendsRetailer(name) {
      TREND_FILTER = { track: "ALL", family: "ALL", carry: "ALL", retailer: name, q: "" };
      switchAppMode("trends");
    }

    function renderTrends() {
      const cardsEl = document.getElementById("trCards");
      if (!cardsEl) return;
      const viewBar = document.getElementById("trViewBar");
      if (viewBar) {
        viewBar.innerHTML = `<div class="tr-view-bar">
          <button type="button" class="tr-view-pill ${TREND_VIEW === "family" ? "active" : ""}" data-act="tr-view" data-v="family">👨‍👩‍👧‍👦 全家五人選物</button>
          <button type="button" class="tr-view-pill ${TREND_VIEW === "groupbuy" ? "active" : ""}" data-act="tr-view" data-v="groupbuy">🛍️ 媽媽質感團購選品${GROUPBUY_PICKS.length ? ` (${GROUPBUY_PICKS.length})` : ""}</button>
        </div>`;
      }

      const filtersEl = document.getElementById("trFilters");
      const gbToolbar = document.getElementById("trGbToolbar");
      const gbComp = document.getElementById("trGbCompliance");
      const tracks = [{ id: "ALL", label: "全部軌道" }, ...(TRENDS_DATA?.tracks || TREND_TRACKS_FALLBACK)];
      const chip = (key, val, label) => `<button class="btn ${TREND_FILTER[key] === val ? "active" : ""}" style="padding:3px 10px;font-size:0.73rem;" data-act="tr-filter" data-key="${key}" data-v="${escapeHtml(val)}">${escapeHtml(label)}</button>`;

      let list = [];
      const q = TREND_FILTER.q.trim().toLowerCase();
      if (TREND_VIEW === "groupbuy") {
        filtersEl.innerHTML = `
          <div class="tr-chips"><span class="lbl">團購品類</span>
            <button class="btn ${TREND_GB_CAT === "ALL" ? "active" : ""}" style="padding:3px 10px;font-size:0.73rem;" data-act="tr-gb-cat" data-v="ALL">全部品類</button>
            ${TREND_GB_CATS.map(c => `<button class="btn ${TREND_GB_CAT === c ? "active" : ""}" style="padding:3px 10px;font-size:0.73rem;" data-act="tr-gb-cat" data-v="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join("")}
          </div>
          <div class="tr-chips"><span class="lbl">託運友善</span>
            <button class="btn ${TREND_GB_CARRY === "ALL" ? "active" : ""}" style="padding:3px 10px;font-size:0.73rem;" data-act="tr-gb-carry" data-v="ALL">全部</button>
            <button class="btn ${TREND_GB_CARRY === "light" ? "active" : ""}" style="padding:3px 10px;font-size:0.73rem;" data-act="tr-gb-carry" data-v="light">✈️ 輕量推薦 ≤200g</button>
            <button class="btn ${TREND_GB_CARRY === "caution" ? "active" : ""}" style="padding:3px 10px;font-size:0.73rem;" data-act="tr-gb-carry" data-v="caution">💧 液體／重物注意</button>
          </div>
          <div class="tr-chips"><span class="lbl">搜尋</span><input class="st-input" id="trSearch" style="flex:1;min-width:180px;padding:6px 9px;" placeholder="品牌／品名／型號／通路" value="${escapeHtml(TREND_FILTER.q)}" oninput="onTrendSearchInput(this.value)" /></div>`;

        list = getAllTrendItems().filter(it => {
          const focus = it.groupbuy_pick || it.family_tag === "媽媽質感／團購";
          if (!focus) return false;
          if (TREND_GB_CAT !== "ALL" && classifyGroupbuyCat(it) !== TREND_GB_CAT) return false;
          if (TREND_GB_CARRY === "light" && !isLightCarry(it)) return false;
          if (TREND_GB_CARRY === "caution" && isLightCarry(it)) return false;
          if (q && ![it.brand, it.name_zh, it.name_jp, it.model, it.media, it.retailer, it.note].join(" ").toLowerCase().includes(q)) return false;
          return true;
        });

        const picked = getPickedTrendItems();
        const pickedG = picked.reduce((sum, it) => sum + (Number(it.weight_g) || 0), 0);
        const hasCons = picked.some(isConsumableItem);
        const hasGen = picked.some(it => !isConsumableItem(it));
        if (gbToolbar) {
          gbToolbar.innerHTML = `<div class="gb-toolbar">
            <div class="gb-toolbar-top">
              <div><strong>🛍️ 已勾選採買／實拍候補：${picked.length} 項</strong> <span class="nums" style="font-size:0.76rem;color:var(--muted);">（估重 ${(pickedG / 1000).toFixed(2)} kg）</span></div>
              <div class="gb-toolbar-actions">
                <button type="button" class="btn active" style="padding:4px 10px;font-size:0.73rem;" data-act="tr-gb-copy-line">複製 LINE 開團文案草稿</button>
                <button type="button" class="btn" style="padding:4px 10px;font-size:0.73rem;" data-act="tr-gb-csv">匯出採買清單 (CSV)</button>
                <button type="button" class="btn" style="padding:4px 10px;font-size:0.73rem;" data-act="tr-gb-txt">複製純文字</button>
              </div>
            </div>
            ${(hasCons && hasGen) ? `<div class="gb-seal-warn">⚠ <strong>單店 ¥5,000 免稅防封袋提醒：</strong>您目前候補同時包含「消耗品（藥妝／零食）」與「一般品（服飾／球鞋／裝備）」。建議分兩筆結帳，避免新鞋或外套與藥妝一起被封進免稅袋、在日本境內無法拆封使用。</div>` : ""}
          </div>`;
        }
        if (gbComp) {
          gbComp.innerHTML = `<div class="gb-compliance">ℹ️ 免稅合規提醒：日本免稅消耗品封袋不可於日本境內拆封，攜帶同品項返台仍須留意海關自用免稅規定；本清單僅匯出公開選品欄位，不含任何私人成本資訊。</div>`;
        }
      } else {
        if (gbToolbar) gbToolbar.innerHTML = "";
        if (gbComp) gbComp.innerHTML = "";
        filtersEl.innerHTML = `
          <div class="tr-chips"><span class="lbl">情報軌道</span>${tracks.map(t => chip("track", t.id, t.label)).join("")}</div>
          <div class="tr-chips"><span class="lbl">買給誰</span>${chip("family", "ALL", "全部")}${TREND_FAMILY_TAGS.map(f => chip("family", f, f)).join("")}</div>
          <div class="tr-chips"><span class="lbl">行李燈號</span>${chip("carry", "ALL", "全部")}${Object.entries(TREND_CARRY).map(([k, v]) => chip("carry", k, ({ cabin: "🟢 ", checked: "🟡 ", bulky: "🟠 " })[k] + v)).join("")}</div>
          <div class="tr-chips"><span class="lbl">通路</span>${chip("retailer", "ALL", "全部")}${TREND_RETAILERS.map(r => chip("retailer", r, r)).join("")}</div>
          <div class="tr-chips"><span class="lbl">搜尋</span><input class="st-input" id="trSearch" style="flex:1;min-width:180px;padding:6px 9px;" placeholder="品牌／品名／型號／雜誌" value="${escapeHtml(TREND_FILTER.q)}" oninput="onTrendSearchInput(this.value)" /></div>`;

        list = getAllTrendItems().filter(it =>
          (TREND_FILTER.track === "ALL" || it.track === TREND_FILTER.track) &&
          (TREND_FILTER.family === "ALL" || it.family_tag === TREND_FILTER.family) &&
          (TREND_FILTER.carry === "ALL" || it.carry_flag === TREND_FILTER.carry) &&
          (TREND_FILTER.retailer === "ALL" || it.retailer === TREND_FILTER.retailer) &&
          (!q || [it.brand, it.name_zh, it.name_jp, it.model, it.media, it.retailer, it.note].join(" ").toLowerCase().includes(q))
        );
      }

      document.getElementById("trUpdated").textContent = TRENDS_DATA?.updated_at ? ` 資料更新：${TRENDS_DATA.updated_at}` : "";
      document.getElementById("trCount").textContent = TRENDS_DATA || USER_TRENDS.length
        ? `共 ${list.length} 項（種子 ${TRENDS_DATA?.items?.length || 0}・自建 ${USER_TRENDS.length}）｜目前計入城市：${getTrendCityLabel()}`
        : "";
      if (!TRENDS_DATA && !TRENDS_LOADING && !USER_TRENDS.length) {
        cardsEl.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--muted);">選物資料尚未載入（可能離線且尚無快取）。<button class="btn" style="margin-left:6px;" data-act="tr-reload">重新載入</button></div>`;
      } else {
        cardsEl.innerHTML = list.length ? list.map(renderTrendCard).join("") : `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--muted);">此篩選條件下沒有選物，換個條件或「＋ 貼上好物秒建卡」。</div>`;
      }
      renderTrendFeed();
      if (typeof renderBaggageConsole === "function") renderBaggageConsole();
    }

    function onTrendSearchInput(v) {
      TREND_FILTER.q = v;
      const pos = v.length;
      renderTrends();
      const el = document.getElementById("trSearch");
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} }
    }

    function renderTrendCard(it) {
      const pr = trendPrice(it);
      const carryCls = it.carry_flag === "cabin" ? "b-a" : (it.carry_flag === "checked" ? "b-window" : "b-s");
      const carryDot = ({ cabin: "🟢", checked: "🟡", bulky: "🟠" })[it.carry_flag] || "";
      const isUser = it.source_type === "user";
      const isPicked = GROUPBUY_PICKS.includes(it.id);
      const isCons = isConsumableItem(it);
      const lightOk = isLightCarry(it);
      return `<article class="sa-card ${isPicked ? "is-gb-picked" : ""}">
        <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <span class="badge b-b">${escapeHtml(getTrendTrackLabel(it.track))}</span>
          <span class="badge ${carryCls}">${carryDot} ${escapeHtml(TREND_CARRY[it.carry_flag] || "")}</span>
        </div>
        <strong class="serif" style="font-size:0.95rem;">${escapeHtml(it.brand)} ${escapeHtml(it.name_zh)}</strong>
        <div style="font-size:0.73rem;color:var(--muted);">${escapeHtml(it.name_jp)}${it.model && it.model !== "—" ? `｜${escapeHtml(it.model)}` : ""}</div>
        <div class="tr-card-price">
          <div>含稅（參考估計）<strong class="nums">¥${pr.incl.toLocaleString()}</strong></div>
          <div>10% 免稅價<strong class="nums">¥${pr.free.toLocaleString()}</strong></div>
          <div>約台幣<strong class="nums">NT$${pr.twd.toLocaleString()}</strong></div>
        </div>
        <div style="font-size:0.72rem;color:var(--ink-soft);">${escapeHtml(it.retailer)}・${escapeHtml(it.family_tag)}・${isUser ? "自建" : escapeHtml(it.media)}</div>
        <div class="tr-meta-badges">
          ${it.weight_g > 0 ? `<span class="badge badge-wt nums">約 ${it.weight_g}g</span>` : ""}
          ${it.groupbuy_pick ? `<span class="badge badge-gb">團購候補</span>` : ""}
          <span class="badge ${isCons ? "badge-consumable" : "badge-general"}">${isCons ? "消耗品" : "一般品"}</span>
          ${TREND_VIEW === "groupbuy" ? `<span class="badge ${lightOk ? "badge-light" : "badge-caution"}">${lightOk ? "✈️ 輕量推薦" : "💧 液體／重物注意"}</span>` : ""}
        </div>
        ${it.note ? `<div style="font-size:0.73rem;color:var(--muted);">${escapeHtml(it.note)}</div>` : ""}
        <div class="sa-card-actions" style="margin-top:auto;flex-wrap:wrap;">
          <button class="btn ${isPicked ? "active" : ""}" style="padding:4px 8px;font-size:0.72rem;" data-act="tr-gb-pick" data-id="${escapeHtml(it.id)}">${isPicked ? "✓ 已列入候補" : "＋列入採買／實拍候補"}</button>
          <button class="btn" style="padding:4px 8px;font-size:0.72rem;" data-act="tr-shop" data-id="${escapeHtml(it.id)}">日文尋貨卡</button>
          <button class="btn" style="padding:4px 8px;font-size:0.72rem;" data-act="tr-map" data-id="${escapeHtml(it.id)}">門市</button>
          <button class="btn" style="padding:4px 8px;font-size:0.72rem;border-color:var(--teal);color:var(--teal);" data-act="tr-buy" data-id="${escapeHtml(it.id)}">✓ 已入手記帳</button>
          ${isUser ? `<button class="btn" style="padding:4px 8px;font-size:0.72rem;color:var(--terra);" data-act="tr-del" data-id="${escapeHtml(it.id)}">刪除</button>` : ""}
        </div>
      </article>`;
    }

    function renderTrendFeed() {
      const body = document.getElementById("trFeedBody");
      if (!body) return;
      const allFeed = TRENDS_DATA?.auto_feed || [];
      let feed = [];
      if (TREND_FILTER.track === "ALL") {
        // Interleave tracks round-robin so every track is evenly visible with no truncation
        const order = ["bestbuy", "fashion", "outdoor", "limited"];
        const buckets = order.map(t => allFeed.filter(x => x.track === t));
        const maxLen = Math.max(0, ...buckets.map(b => b.length));
        for (let i = 0; i < maxLen; i++) {
          buckets.forEach(b => { if (b[i]) feed.push(b[i]); });
        }
        const known = new Set(order);
        allFeed.forEach(x => { if (!known.has(x.track)) feed.push(x); });
      } else {
        feed = allFeed.filter(x => x.track === TREND_FILTER.track);
      }
      const box = document.getElementById("trFeedBox");
      if (box) box.querySelector("summary").textContent = `📰 每週日雜 RSS 更新（${TREND_FILTER.track === "ALL" ? "全 4 軌交錯" : getTrendTrackLabel(TREND_FILTER.track)}・${feed.length} 則）`;
      body.innerHTML = feed.length ? feed.map(x => {
        const href = safeHttpUrl(x.link);
        return `<div class="tr-feed-item">
          ${href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(x.title)}</a>` : `<span>${escapeHtml(x.title)}</span>`}
          <div style="font-size:0.68rem;color:var(--muted);margin-top:2px;">${escapeHtml(x.media || "")}・${escapeHtml(x.date || "")}・${escapeHtml(getTrendTrackLabel(x.track))}</div>
        </div>`;
      }).join("") : `<div style="font-size:0.76rem;color:var(--muted);">尚無自動抓取資料。每週日由 GitHub Actions 更新 trends_data.json。</div>`;
    }

    // --- 1-second expense log -> STUDIO_STATE.expenses -> budget bar ---
    function buyTrendItem(id) {
      const it = findTrendItem(id);
      if (!it) return;
      const cityKey = getTrendCityKey();
      if (!cityKey) { showToast("請先在戰情室或手冊選定一座城市，再記帳。", "warn"); return; }
      if (!STUDIO_STATE || STUDIO_CITY !== cityKey) loadStudioCity(cityKey);
      if ((STUDIO_STATE.curr || "JPY") !== "JPY") { showToast("目前選中的城市不是日圓城市，請先切到日本城市手冊再記帳。", "warn"); return; }
      const pr = trendPrice(it);
      if (!pr.free) { showToast("這張卡沒有參考價格，請先用「免稅快算」手動記帳。", "warn"); return; }
      STUDIO_STATE.expenses.unshift({
        id: "e_tr_" + Date.now(),
        date: new Date().toISOString().slice(0, 10),
        cat: "購物",
        title: `${it.brand} ${it.name_zh}（選物・免稅估）`.slice(0, 60),
        amount: pr.free,
        curr: "JPY",
        payer: "媽媽"
      });
      saveStudioState();
      renderStudioExpenses(); // recomputes #stBudgetHealthCard via renderStudioBudgetHealth()
      const cityZh = CURATION?.cities?.[cityKey]?.city_zh || cityKey;
      showToast(`已記入【${cityZh}】購物 ¥${pr.free.toLocaleString()}（≈ NT$ ${pr.twd.toLocaleString()}）｜預算扣打條已更新`, "ok", 3400);
    }

    // --- paste IG/Threads/magazine text -> instant card ---
    function parseTrendText(raw) {
      const text = String(raw || "").replace(/\r/g, "");
      const out = { name: "", price: 0, retailer: "百貨選物", family: "全家共用", track: "limited", carry: "cabin", note: "" };
      const pm = text.match(/[¥￥]\s?([\d,]{3,7})/) || text.match(/([\d,]{3,7})\s?円/) || text.match(/JPY\s?([\d,]{3,7})/i);
      if (pm) out.price = Number(pm[1].replace(/,/g, "")) || 0;
      const quoted = text.match(/[「『【]([^」』】\n]{2,40})[」』】]/);
      const lines = text.split("\n").map(l => l.trim()).filter(l => l && !/^https?:\/\//i.test(l) && !/^[#＃]/.test(l));
      let name = quoted ? quoted[1] : (lines[0] || "");
      name = name.replace(/[¥￥]\s?[\d,]+|[\d,]{3,7}\s?円|税込|税抜/g, "").replace(/[#＃]\S+/g, "").trim().slice(0, 40);
      out.name = name;
      const rmap = [[/mont-?bell|モンベル/i, "mont-bell"], [/alpen|アルペン/i, "Alpen Outdoors"], [/workman|ワークマン/i, "Workman Plus"],
        [/loft|ロフト|hands|ハンズ/i, "Loft・Hands"], [/bic\s?camera|ビックカメラ/i, "Bic Camera"], [/丸善|伊東屋|itoya|maruzen/i, "丸善・伊東屋"],
        [/百貨|伊勢丹|高島屋|大丸|松屋|三越|西武|阪急/, "百貨選物"]];
      for (const [re, name2] of rmap) if (re.test(text)) { out.retailer = name2; break; }
      if (/推し|アイドル|トレカ|3coins|tower\s?records|hmv|痛バ|追星|姊/i.test(text)) out.family = "高一姊姊（追星）";
      else if (/スニーカー|ファッション|ストリート|コーデ|sneaker|ノイキャン|耳機|備考|高三|哥/i.test(text)) out.family = "高三哥哥";
      else if (/ガチャ|鉄道|フィギュア|トイ|ポケモン|ジャンプ|一番くじ|扭蛋|盒玩|弟/i.test(text)) out.family = "國一弟弟";
      else if (/機能|防水|登山|キャンプ|アウトドア|ガジェット|リカバリー|爸/.test(text)) out.family = "爸爸機能";
      else if (/美容|スキンケア|ヘア|ドライヤー|コスメ|化粧|雑貨|香り|質感|團購|媽|太太/.test(text)) out.family = "媽媽質感／團購";
      if (/キャンプ|アウトドア|登山|防水|mont-?bell|workman|snow\s?peak/i.test(text)) out.track = "outdoor";
      else if (/スニーカー|ファッション|コーデ|sneaker/i.test(text)) out.track = "fashion";
      else if (/ガチャ|限定|文具|ノート|ペン/.test(text)) out.track = "limited";
      else out.track = "bestbuy";
      if (/テーブル|チェア|テント|大型|ケトル|キャリー/.test(text)) out.carry = "bulky";
      out.note = (lines.slice(1, 3).join(" ") || "").slice(0, 120);
      return out;
    }

    function openTrendPasteModal() {
      const opt = (arr, cur) => arr.map(x => `<option value="${escapeHtml(x)}" ${x === cur ? "selected" : ""}>${escapeHtml(x)}</option>`).join("");
      openStudioModal("＋ 貼上好物秒建卡", `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <textarea class="st-input" id="trpRaw" rows="5" placeholder="貼上 IG／Threads／日雜文字（含品名、¥價格、通路…）"></textarea>
          <button class="st-btn-main sec" onclick="parseTrendPasteIntoForm()">解析貼文</button>
          <input class="st-input" id="trpName" placeholder="品名（可直接修改）" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
            <input class="st-input" id="trpPrice" type="number" placeholder="含稅日幣（參考）" />
            <select class="st-input" id="trpRetailer">${opt(TREND_RETAILERS, "百貨選物")}</select>
            <select class="st-input" id="trpFamily">${opt(TREND_FAMILY_TAGS, "全家共用")}</select>
            <select class="st-input" id="trpTrack">${(TRENDS_DATA?.tracks || TREND_TRACKS_FALLBACK).map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.label)}</option>`).join("")}</select>
          </div>
          <input class="st-input" id="trpNote" placeholder="備註（選填）" />
          <button class="st-btn-main" onclick="saveTrendFromForm()">儲存為選物卡</button>
        </div>`);
    }
    function parseTrendPasteIntoForm() {
      const r = parseTrendText(document.getElementById("trpRaw").value);
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      set("trpName", r.name); set("trpPrice", r.price || ""); set("trpRetailer", r.retailer);
      set("trpFamily", r.family); set("trpTrack", r.track); set("trpNote", r.note);
      window.__trpCarry = r.carry;
      showToast(r.name ? "已解析，請確認欄位後儲存" : "沒抓到品名，請手動補上", r.name ? "ok" : "warn");
    }
    function saveTrendFromForm() {
      const name = (document.getElementById("trpName").value || "").trim();
      if (!name) { showToast("請輸入品名", "warn"); return; }
      const hasJp = /[\u3040-\u30ff\u4e00-\u9fff]/.test(name);
      const item = sanitizeTrendItem({
        id: "user-" + Date.now().toString(36),
        track: document.getElementById("trpTrack").value,
        brand: "", name_zh: name, name_jp: hasJp ? name : "",
        model: "", media: "自建", retailer: document.getElementById("trpRetailer").value,
        family_tag: document.getElementById("trpFamily").value,
        jpy_est: Number(document.getElementById("trpPrice").value) || 0,
        carry_flag: window.__trpCarry || "cabin",
        note: (document.getElementById("trpNote").value || "").trim()
      });
      window.__trpCarry = null;
      if (!item) return;
      USER_TRENDS.unshift(item);
      saveUserTrends();
      closeStudioModal();
      renderTrends();
      showToast("已新增自建選物卡（可隨 LINE 同步連結帶給家人）", "ok");
    }
    function deleteUserTrend(id) {
      USER_TRENDS = USER_TRENDS.filter(t => t.id !== id);
      saveUserTrends();
      renderTrends();
      showToast("已刪除自建選物卡", "info");
    }

    // Trip-kit integration: recommended shopping channels for the focused region/city
    function renderTripkitTrendsHtml(regObj) {
      if (!TRENDS_DATA) { loadTrendsData(); return `<div class="card" style="margin-top:14px;font-size:0.76rem;color:var(--muted);">日雜選物資料載入中…</div>`; }
      const cityKey = resolveRegionCity(regObj.id);
      const cityLabel = cityKey ? (CURATION.cities[cityKey].city_zh || cityKey) : regObj.label;
      const items = getAllTrendItems();
      const rows = TREND_RETAILERS.map(r => ({ r, list: items.filter(x => x.retailer === r) })).filter(x => x.list.length).slice(0, 7);
      return `<div class="tk-section-h" style="margin-top:16px;">
          <span>🛍 本趟推薦逛街通路・日雜精選（${escapeHtml(cityLabel)}）</span>
          <button class="btn" style="padding:2px 8px;font-size:0.7rem;" onclick="switchAppMode('trends')">進日雜選物 ➔</button>
        </div>
        <div class="sa-cards">${rows.map(({ r, list }) => `<article class="sa-card">
          <strong class="serif">${escapeHtml(r)}</strong>
          <div style="font-size:0.73rem;color:var(--ink-soft);">精選 ${list.length} 項：${escapeHtml(list.slice(0, 2).map(x => x.name_zh).join("、"))}</div>
          <div class="sa-card-actions" style="margin-top:auto;">
            <button class="btn active" style="flex:1;padding:4px 8px;font-size:0.72rem;" data-act="tr-retailer" data-v="${escapeHtml(r)}">看精選選物</button>
            <button class="btn" style="padding:4px 8px;font-size:0.72rem;" data-act="tr-retailer-map" data-v="${escapeHtml(r)}">地圖</button>
          </div></article>`).join("")}</div>`;
    }
