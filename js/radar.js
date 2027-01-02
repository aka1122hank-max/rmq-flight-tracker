// v7.4 js/radar.js — Flight Radar, Chart.js Guard, Clearance Calendar, promos.json & Curation Atelier
    const SCHOOL_CONFLICTS_2027 = [
      ["2027-05-15", "2027-05-16", "卡國中會考(5/15-16)"],
      ["2027-06-08", "2027-06-11", "卡畢典區間(6/8-11)"]
    ];

    function detectSchoolConflictJs(depStr, retStr, timeSlot = "", airline = "") {
      if (!depStr || !retStr || depStr.includes("彈性")) return null;
      if (depStr <= "2027-05-15" && retStr >= "2027-05-15") return "卡國中會考(5/15-16)";
      if (depStr === "2027-05-16") {
        const m = String(timeSlot || "").match(/(\d{1,2}):\d{2}/);
        const depH = m ? Number(m[1]) : null;
        const isTiger = /虎航|tigerair/i.test(airline || "");
        if (depH !== null && depH < 13 && !isTiger) return "5/16上午卡會考(改下午飛)";
      }
      if (depStr <= "2027-06-11" && retStr >= "2027-06-08") return "卡畢典區間(6/8-11)";
      return null;
    }

    function classifyWindowClient(depStr, retStr, timeSlot = "", airline = "") {
      const conflict = detectSchoolConflictJs(depStr, retStr, timeSlot, airline);
      try {
        const d1 = new Date(depStr + "T00:00:00");
        const d2 = new Date(retStr + "T00:00:00");
        if (isNaN(d1)) throw new Error("bad date");
        const mid = new Date((d1.getTime() + d2.getTime()) / 2);
        const mm = mid.getMonth() + 1, dd = mid.getDate();
        const key = mm * 100 + dd;
        if (key >= 120 && key <= 216) return { code: "winter_family", badge: "寒假・親子全家/母女", short: "寒假檔", conflict };
        if (depStr === "2027-05-16" && retStr <= "2027-06-07" && !conflict) {
          return { code: "grad_mother_daughter", badge: "考後直衝・母女黃金檔(5/16午飛)", short: "5/16考後直衝", conflict: null };
        }
        if (depStr >= "2027-05-17" && retStr <= "2027-06-07") {
          return { code: "grad_mother_daughter", badge: "考後畢典前・母女黃金檔", short: "考後母女檔", conflict: null };
        }
        if (depStr >= "2027-06-12" && retStr <= "2027-06-28") {
          return { code: "grad_mother_daughter", badge: "畢典後暑假前・母女輕旅", short: "畢後母女檔", conflict: null };
        }
        if (key >= 517 && key <= 628) {
          return {
            code: "grad_mother_daughter",
            badge: conflict ? `畢業季・注意${conflict}` : "考後畢業季・母女輕旅",
            short: conflict ? "撞期風險" : "母女畢業檔",
            conflict
          };
        }
        if (key >= 629 && key <= 830) return { code: "summer_family", badge: "暑假・全家2-5人/母女", short: "暑假檔", conflict };
      } catch (_) {}
      return { code: "couple", badge: "學期間・2人說走就走", short: "2人說走就走", conflict };
    }

    // 相容舊版 v3.1 dashboard_data.json，確保 100% 補齊飯店與情景欄位
    function normalizeData(dash) {
      const routes = (dash.routes || []).map(r => {
        const nights = r.nights || Math.max((r.trip_days || 5) - 1, 1);
        const hasLiveHotel = r.hotel_price && Number(r.hotel_price) > 0;
        const hp = hasLiveHotel ? Number(r.hotel_price) : (HOTEL_BASELINE_FALLBACK[r.key] || 3800);
        const hSrc = r.hotel_source || (hasLiveHotel ? "live" : "model");
        const hLbl = r.hotel_source_label || (hSrc === "live" ? "實測" : (hSrc === "history" ? "歷史均" : "質感估"));
        const tw = r.travel_window || classifyWindowClient(r.dep_date, r.ret_date, r.time_slot, r.airline);
        const sc = r.school_conflict ?? tw.conflict ?? detectSchoolConflictJs(r.dep_date, r.ret_date, r.time_slot, r.airline);
        const cli = r.climate || evaluateClimateJs(r.region, r.dest, r.dep_date);
        const cleanCity = (r.name || "").replace(/成田|羽田|仁川|關西/g, "");
        const famUrl = r.hotel_family_url || `https://www.google.com/travel/hotels?q=${encodeURIComponent(`${cleanCity} 家庭民宿 公寓式飯店 5人 ${r.dep_date || ""} to ${r.ret_date || ""}`)}`;
        return {
          ...r,
          nights,
          hotel_price: hp,
          hotel_source: hSrc,
          hotel_source_label: hLbl,
          is_expensive_hotel: hp > 5000,
          in_sweet_spot: hp >= 3000 && hp <= 5000,
          travel_window: tw,
          school_conflict: sc,
          climate: cli,
          hotel_family_url: famUrl
        };
      });

      let arb = dash.arbitrage;
      if (!arb) {
        const map = Object.fromEntries(routes.map(x => [x.key, x]));
        arb = [["NRT", "TPE_NRT", "東京成田"], ["CTS", "TPE_CTS", "札幌"], ["CNX", "TPE_CNX", "清邁"]]
          .filter(([a, b]) => map[a] && map[b])
          .map(([a, b, city]) => {
            const diff = map[a].real_cost - map[b].real_cost;
            return {
              city, rmq_key: a, tpe_key: b,
              rmq_real: map[a].real_cost, tpe_real: map[b].real_cost,
              diff,
              winner: diff >= 1500 ? "TPE" : "RMQ",
              verdict: diff >= 1500 ? `北上省 $${diff.toLocaleString()}/人` : (diff > 0 ? `價差僅 $${diff.toLocaleString()}・留台中省心` : `台中直飛反省 $${Math.abs(diff).toLocaleString()}/人`)
            };
          });
      }
      let openJaw = dash.open_jaw;
      if (!openJaw) {
        const map = Object.fromEntries(routes.map(x => [x.key, x]));
        const ojSpecs = [
          ["NRT", "NGO", "關東➔中部", "台中虎航東京進・名古屋回台中", "5/16 考完下午虎航飛東京玩迪士尼，順搭新幹線去犬山名古屋回台中。"],
          ["TPE_KMQ", "NGO", "北陸➔中部", "小松進・名古屋直飛回台中", "金澤與加賀溫泉一路向南接犬山、名古屋，不走回頭路。"],
          ["KMJ", "TPE_OIT", "九州橫斷", "台中飛熊本進・大分出", "熊本城➔阿蘇火山➔長湯氣泡湯➔別府由布院順路橫貫九州。"],
          ["KMJ", "TPE_KKJ", "九州縱貫", "台中飛熊本進・北九州出", "熊本山鹿溫泉一路向北收小倉與門司港百年洋樓。"],
          ["DAD", "HAN", "越南雙城", "台中飛峴港進・河內直飛回台中", "中越海灘會安接北越千年古都與巴特莊，雙點都從台中直飛。"]
        ];
        openJaw = ojSpecs.filter(([a, b]) => map[a] && map[b]).map(([a, b, tag, title, desc]) => ({
          tag, title, desc, in_key: a, out_key: b,
          in_name: `${map[a].origin_name}➔${map[a].name}`,
          out_name: `${map[b].origin_name}➔${map[b].name}`,
          est_real_1p: Math.round((map[a].real_cost + map[b].real_cost) / 20) * 10,
          avg_hotel: Math.round((map[a].hotel_price + map[b].hotel_price) / 100) * 50,
          dep_sample: map[a].dep_date, ret_sample: map[a].ret_date
        }));
      }
      return { ...dash, routes, arbitrage: arb, open_jaw: openJaw };
    }

    function stayUnitLabel() {
      if (STAY_TYPE === "homestay") return "1戶民宿";
      return `${ROOMS}房`;
    }

    function calcLocalExpenses(r) {
      const days = r.trip_days || (r.nights + 1) || 5;
      const airportLocal = r.origin === "RMQ" ? 1200 : 0;
      const transitPerDay = r.region === "sea" ? 900 : (r.region === "kr" ? 1200 : 1600);
      const foodPerPaxDay = r.region === "sea" ? 900 : (r.region === "kr" ? 1200 : 1500);
      const transitTotal = transitPerDay * days;
      const foodTotal = foodPerPaxDay * PAX * days;
      return {
        airportLocal,
        transitTotal,
        foodTotal,
        total: airportLocal + transitTotal + foodTotal
      };
    }

    // --- v8.1 Hotel Nightly Override, Freshness Badge & 4-Platform Stay Links ---
    const HOTEL_OVERRIDE_KEY = "rmq_hotel_override_v81";
    const HOTEL_SHORTLIST_KEY = "rmq_hotel_shortlist_v81";
    let HOTEL_NIGHTLY_OVERRIDES = (() => {
      try { return JSON.parse(localStorage.getItem(HOTEL_OVERRIDE_KEY) || "{}") || {}; } catch (_) { return {}; }
    })();

    function getHotelTierConfig(tierKey = HOTEL_TIER, stayType = STAY_TYPE, pax = PAX) {
      const k = (tierKey === "boutique" || tierKey === "star") ? tierKey : "light";
      if (stayType === "homestay") {
        const paxPrefix = pax >= 5 ? "5人整層" : `${pax}人整層`;
        const map = {
          light: {
            key: "light",
            label: `輕旅（${paxPrefix} $5,000 以下・預設）`,
            short: `輕旅（${paxPrefix} $5,000 以下）`,
            anchor: 4500, floor: 3200, targetMin: 0, targetMax: 5000,
            mult: 4500 / 4600, budgetDesc: "≤$5K"
          },
          boutique: {
            key: "boutique",
            label: `質感（${paxPrefix} $5,000–$6,000）`,
            short: `質感（${paxPrefix} $5,000–$6,000）`,
            anchor: 5500, floor: 4600, targetMin: 5000, targetMax: 6000,
            mult: 5500 / 4600, budgetDesc: "$5–6K"
          },
          star: {
            key: "star",
            label: `星級（${paxPrefix} $6,000 以上）`,
            short: `星級（${paxPrefix} $6,000 以上）`,
            anchor: 7400, floor: 6200, targetMin: 6000, targetMax: 10000,
            mult: 7400 / 4600, budgetDesc: "$6K+"
          }
        };
        return map[k];
      }
      const map = {
        light: {
          key: "light",
          label: "輕旅（$3,000 以下・預設）",
          short: "輕旅（$3,000 以下）",
          anchor: 2600, floor: 1600, targetMin: 0, targetMax: 3000,
          mult: 2600 / 4600, budgetDesc: "≤$3K"
        },
        boutique: {
          key: "boutique",
          label: "質感（$3,000–$4,000）",
          short: "質感（$3,000–$4,000）",
          anchor: 3550, floor: 2600, targetMin: 3000, targetMax: 4000,
          mult: 3550 / 4600, budgetDesc: "$3–4K"
        },
        star: {
          key: "star",
          label: "星級（$4,000 以上）",
          short: "星級（$4,000 以上）",
          anchor: 5000, floor: 4100, targetMin: 4000, targetMax: 6500,
          mult: 5000 / 4600, budgetDesc: "$4K+"
        }
      };
      return map[k];
    }

    function syncHotelTierOptions() {
      const sel = document.getElementById("selHotelTier");
      if (HOTEL_TIER !== "light" && HOTEL_TIER !== "boutique" && HOTEL_TIER !== "star") {
        HOTEL_TIER = "light";
      }
      if (sel) {
        ["light", "boutique", "star"].forEach(k => {
          const opt = sel.querySelector(`option[value="${k}"]`);
          if (opt) opt.textContent = getHotelTierConfig(k, STAY_TYPE, PAX).label;
        });
        sel.value = HOTEL_TIER;
      }
      HOTEL_MULT = getHotelTierConfig(HOTEL_TIER, STAY_TYPE, PAX).mult;
    }

    let _stayGuardBound = false;
    function bindStayLinksGuard() {
      if (_stayGuardBound) return;
      _stayGuardBound = true;
      document.addEventListener("click", ev => {
        const a = ev.target.closest("#bpStayPlatforms a, #qsStayPlatforms a, #bpHotelLink");
        if (!a) return;
        const rawHref = a.getAttribute("href") || "";
        if (!rawHref || rawHref === "#") {
          const r = (DASH?.routes || []).find(x => x.key === SELECTED_KEY)
            || (DASH?.routes || [])[0]
            || (typeof DEMO_DASH !== "undefined" ? DEMO_DASH.routes?.[0] : null);
          if (!r) return;
          const urls = buildStayPlatformUrls(r, PAX);
          const idMap = {
            bpLinkBooking: urls.booking,
            bpLinkAirbnb: urls.airbnb,
            bpLinkAgoda: urls.agoda,
            bpLinkGHotels: urls.googleHotels,
            qsLinkBooking: urls.booking,
            qsLinkAirbnb: urls.airbnb,
            qsLinkAgoda: urls.agoda,
            qsLinkGHotels: urls.googleHotels,
            bpHotelLink: urls.googleHotels,
          };
          Object.entries(idMap).forEach(([id, u]) => {
            const el = document.getElementById(id);
            if (el) el.href = u;
          });
        }
      }, true);
    }

    function renderQuickStayBar() {
      const bar = document.getElementById("quickStayBar");
      if (!bar) return;
      const r = (DASH?.routes || []).find(x => x.key === SELECTED_KEY)
        || (DASH?.routes || [])[0]
        || (typeof DEMO_DASH !== "undefined" ? DEMO_DASH.routes?.[0] : null);
      if (!r) return;

      const titleEl = document.getElementById("qsRouteTitle");
      if (titleEl) {
        const depS = String(r.dep_date || "").slice(5);
        const retS = String(r.ret_date || "").slice(5);
        titleEl.textContent = `${r.origin_name} ➔ ${r.name}${depS && retS ? `｜${depS}~${retS}` : ""}`;
      }
      const fresh = getFreshnessBadge(r);
      const freshEl = document.getElementById("qsFreshBadge");
      if (freshEl) {
        freshEl.className = "badge " + fresh.cls;
        freshEl.textContent = fresh.text;
        freshEl.title = fresh.title;
      }
      const modeBadge = document.getElementById("qsPaxModeBadge");
      if (modeBadge) {
        modeBadge.textContent = STAY_TYPE === "homestay" ? `${PAX}人整層` : `${PAX}人輕旅`;
      }
      const toggleBtn = document.getElementById("qsTogglePaxBtn");
      if (toggleBtn) {
        toggleBtn.textContent = STAY_TYPE === "homestay" ? "切換 2 人輕旅" : "切換 5 人整層";
      }
      const urls = buildStayPlatformUrls(r, PAX);
      const bk = document.getElementById("qsLinkBooking");
      const ab = document.getElementById("qsLinkAirbnb");
      const ag = document.getElementById("qsLinkAgoda");
      const gh = document.getElementById("qsLinkGHotels");
      if (bk) bk.href = urls.booking;
      if (ab) ab.href = urls.airbnb;
      if (ag) ag.href = urls.agoda;
      if (gh) gh.href = urls.googleHotels;

      const qsCnt = document.getElementById("qsShortlistCount");
      if (qsCnt) qsCnt.textContent = String((loadHotelShortlist()[r.key] || []).length);
    }

    function toggleQuickStayPaxMode() {
      applyPreset(STAY_TYPE === "homestay" ? "couple" : "family5");
    }

    function _hotelOverrideSlot(routeKey) {
      return `${routeKey}:${STAY_TYPE}:${PAX}:${HOTEL_TIER}`;
    }
    function getHotelNightlyOverride(routeKey) {
      const v = Number(HOTEL_NIGHTLY_OVERRIDES[_hotelOverrideSlot(routeKey)] || 0);
      return Number.isFinite(v) && v > 0 ? v : 0;
    }
    function setHotelNightlyOverride(routeKey, val) {
      const num = Math.round(Number(val) / 50) * 50;
      if (!Number.isFinite(num) || num <= 0) delete HOTEL_NIGHTLY_OVERRIDES[_hotelOverrideSlot(routeKey)];
      else HOTEL_NIGHTLY_OVERRIDES[_hotelOverrideSlot(routeKey)] = Math.min(Math.max(num, 1000), 50000);
      try { localStorage.setItem(HOTEL_OVERRIDE_KEY, JSON.stringify(HOTEL_NIGHTLY_OVERRIDES)); } catch (_) {}
    }

    function getFreshnessBadge(r) {
      const sd = (typeof r?.stale_days === "number" && Number.isFinite(r.stale_days))
        ? r.stale_days
        : (r?.source === "stale_cache" ? parseInt((r?.label || "").match(/(\d+)d/)?.[1] || "2", 10) : 0);
      const fa = r?.fetched_at || "";
      if (sd <= 0 && r?.source !== "stale_cache") {
        return { cls: "b-fresh-live", text: "即時", title: fa ? `更新於 ${fa}` : "當日即時報價" };
      }
      if (sd <= 2) {
        const dTxt = Math.max(sd, 1);
        return { cls: "b-fresh-cache", text: `快取 ${dTxt} 天`, title: fa ? `抓取於 ${fa}（${dTxt} 天前快取）` : "近期快取" };
      }
      return { cls: "b-fresh-stale", text: "已逾 48h", title: fa ? `抓取於 ${fa}（${sd} 天前）` : "超過 48 小時未更新" };
    }

    function buildStayPlatformUrls(r, pax) {
      const dep = r?.dep_date || "";
      const ret = r?.ret_date || "";
      const nights = Math.max(Number(r?.nights) || 4, 1);
      const p = Math.max(Number(pax) || 2, 1);
      const city = String(r?.name || "").trim();
      const enc = encodeURIComponent;
      const stayLabel = (STAY_TYPE === "homestay" || p >= 4) ? "整層公寓 民宿" : "飯店";
      return {
        booking: `https://www.booking.com/searchresults.zh-tw.html?ss=${enc(city)}&checkin=${enc(dep)}&checkout=${enc(ret)}&group_adults=${p}&no_rooms=1&group_children=0&nflt=${enc("ht_id=201;ht_id=220")}`,
        airbnb: `https://www.airbnb.com.tw/s/${enc(city)}/homes?checkin=${enc(dep)}&checkout=${enc(ret)}&adults=${p}&room_types%5B%5D=Entire%20home%2Fapt`,
        agoda: `https://www.agoda.com/zh-tw/search?textToSearch=${enc(city)}&checkIn=${enc(dep)}&los=${nights}&adults=${p}&rooms=1&children=0`,
        googleHotels: `https://www.google.com/travel/hotels?q=${enc(`${city} ${stayLabel} ${p}人 ${dep} to ${ret}`)}`,
      };
    }

    const TPE_FREE_PARK_KEY = "rmq_tpe_free_park_v83";
    let TPE_FREE_PARK = (() => {
      try { return localStorage.getItem(TPE_FREE_PARK_KEY) === "1"; } catch (_) { return false; }
    })();

    function syncTpeFreeParkUI() {
      const chk = document.getElementById("chkTpeFreePark");
      if (chk) chk.checked = !!TPE_FREE_PARK;
    }

    function toggleTpeFreePark(checked) {
      TPE_FREE_PARK = typeof checked === "boolean" ? checked : !TPE_FREE_PARK;
      try { localStorage.setItem(TPE_FREE_PARK_KEY, TPE_FREE_PARK ? "1" : "0"); } catch (_) {}
      syncTpeFreeParkUI();
      renderAll();
      if (typeof showToast === "function") {
        showToast(TPE_FREE_PARK ? "已套用信用卡免費停車（桃園整車僅計油資過路 NT$1,000）" : "已恢復桃園機場停車費計價（NT$150/日）");
      }
    }

    function getRouteTpeCarTotal(r) {
      if (!r || r.origin !== "TPE") return 0;
      const cm = DASH?.cost_model || {};
      const fuelToll = Number(cm.tpe_car_fuel_toll) || 1000;
      const parkPerDay = Number(cm.tpe_parking_per_day) || 150;
      const days = Math.max(Number(r.trip_days) || 6, 1);
      return fuelToll + (TPE_FREE_PARK ? 0 : parkPerDay * days);
    }

    function getRouteBagUnit(r, pax = PAX) {
      if (!r || r.is_fsc) return 0;
      const cm = DASH?.cost_model || {};
      if (pax >= 5) {
        if (r.bag_cost_5p != null) return Number(r.bag_cost_5p) || 0;
        const pooled = Number(cm.lcc_bag_5p_total) || 5800;
        return Math.round(pooled / 5);
      }
      return Number(r.bag_cost ?? cm.lcc_baggage ?? 2200) || 0;
    }

    function getActionSignalBadge(sig) {
      if (sig === "buy") return { cls: "b-sig-buy", text: "🟢鎖票" };
      if (sig === "watch") return { cls: "b-sig-watch", text: "🟡觀察" };
      return { cls: "b-sig-hold", text: "⚪盤整" };
    }

    function calcRoutePackage(r, withLocal = false) {
      const tier = getHotelTierConfig(HOTEL_TIER, STAY_TYPE, PAX);
      const baseHotel = Number(r.hotel_price) || 4600;
      const scaled = Math.round((baseHotel * tier.mult) / 50) * 50;
      const defaultNightly = Math.max(scaled, tier.floor);
      const ov = getHotelNightlyOverride(r.key);
      const nightly = ov > 0 ? ov : defaultNightly;
      const units = STAY_TYPE === "homestay" ? 1 : ROOMS;
      const hotelTotal = nightly * r.nights * units;
      const ticketSum = (Number(r.price) || 0) * PAX;
      const bagUnit = getRouteBagUnit(r, PAX);
      const bagSum = bagUnit * PAX;
      const tpeCarTotal = getRouteTpeCarTotal(r);
      const tpeSum = tpeCarTotal; // 整車分攤（總價為整車地面費，單人 = tpeCarTotal / PAX）
      const tpePerPax = Math.round(tpeCarTotal / Math.max(PAX, 1));
      const realCostUnit = (Number(r.price) || 0) + bagUnit + tpePerPax;
      const flightTotal = ticketSum + bagSum + tpeSum;
      const local = calcLocalExpenses(r);
      const baseTotal = flightTotal + hotelTotal;
      const grandTotal = withLocal ? baseTotal + local.total : baseTotal;
      const lcc5pWarning = (!r.is_fsc && PAX >= 5) ? "5 人同訂請實查多席跳艙價（估 +10% 緩衝）" : "";
      return {
        tier,
        targetMax: tier.targetMax,
        isExpensive: nightly > tier.targetMax,
        nightly,
        defaultNightly,
        isOverridden: ov > 0,
        units,
        ticketSum,
        bagUnit,
        bagSum,
        tpeCarTotal,
        tpeSum,
        tpePerPax,
        realCostUnit,
        lcc5pWarning,
        hotelTotal,
        flightTotal,
        local,
        baseTotal,
        pkgTotal: grandTotal,
        perPax: Math.round(grandTotal / PAX)
      };
    }

    function onHotelNightlySlider(val) {
      if (!SELECTED_KEY) return;
      setHotelNightlyOverride(SELECTED_KEY, val);
      const numEl = document.getElementById("bpHotelNum");
      if (numEl) numEl.value = String(getHotelNightlyOverride(SELECTED_KEY));
      renderInspector();
      renderList();
    }

    function onHotelNightlyInput(val) {
      if (!SELECTED_KEY) return;
      const n = Number(val);
      if (!Number.isFinite(n) || n < 1000) return;
      setHotelNightlyOverride(SELECTED_KEY, n);
      const slEl = document.getElementById("bpHotelSlider");
      if (slEl) slEl.value = String(Math.min(Math.max(getHotelNightlyOverride(SELECTED_KEY), Number(slEl.min) || 1500), Number(slEl.max) || 25000));
      renderInspector();
      renderList();
    }

    function resetHotelNightlyOverride() {
      if (!SELECTED_KEY) return;
      delete HOTEL_NIGHTLY_OVERRIDES[_hotelOverrideSlot(SELECTED_KEY)];
      try { localStorage.setItem(HOTEL_OVERRIDE_KEY, JSON.stringify(HOTEL_NIGHTLY_OVERRIDES)); } catch (_) {}
      renderInspector();
      renderList();
      if (typeof showToast === "function") showToast("已還原預設住宿估價");
    }

    // --- v8.1 Candidate Homestay 3-Pick-1 Comparison Card (rmq_hotel_shortlist_v81) ---
    function loadHotelShortlist() {
      try { return JSON.parse(localStorage.getItem(HOTEL_SHORTLIST_KEY) || "{}") || {}; } catch (_) { return {}; }
    }
    function saveHotelShortlist(map) {
      try { localStorage.setItem(HOTEL_SHORTLIST_KEY, JSON.stringify(map || {})); } catch (_) {}
    }
    function updateShortlistBadgeCount(cityKey) {
      const cnt = String((loadHotelShortlist()[cityKey || SELECTED_KEY] || []).length);
      const cntEl = document.getElementById("bpShortlistCount");
      if (cntEl) cntEl.textContent = cnt;
      const qsEl = document.getElementById("qsShortlistCount");
      if (qsEl) qsEl.textContent = cnt;
    }
    function openHotelShortlistModal(cityKey) {
      const ck = cityKey || SELECTED_KEY || "NRT";
      const r = (DASH?.routes || []).find(x => x.key === ck);
      const cityName = r?.name || CURATION?.cities?.[ck]?.city_zh || ck;
      const nights = Math.max(Number(r?.nights) || 4, 1);
      const allMap = loadHotelShortlist();
      const items = allMap[ck] || [];
      const cardsHtml = items.length ? `<div class="hs-grid">${items.map(it => {
        const total = Number(it.nightly || 0) * nights;
        const amenHtml = (it.amenities || []).map(a => `<span class="badge b-b" style="font-size:0.65rem;">${escapeHtml(a)}</span>`).join("");
        return `<div class="hs-card ${it.selected ? "is-selected" : ""}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
            <strong class="serif" style="font-size:0.86rem;">${escapeHtml(it.name)}</strong>
            ${it.selected ? '<span class="badge b-fresh-live">已選定</span>' : ""}
          </div>
          <div style="color:var(--muted);font-size:0.71rem;">${escapeHtml(it.address || "未填寫地址")}</div>
          <div class="nums" style="font-weight:700;color:var(--teal);">NT$ ${Number(it.nightly || 0).toLocaleString()} / 晚 <span style="font-weight:500;color:var(--muted);font-size:0.7rem;">（${nights}晚約 NT$ ${total.toLocaleString()}）</span></div>
          <div style="font-size:0.72rem;color:var(--ink-soft);">🚶 距車站步行 ${it.walkMin ? escapeHtml(String(it.walkMin)) + " 分" : "未填"}</div>
          <div class="hs-tags">${amenHtml || '<span style="font-size:0.68rem;color:var(--muted);">未勾選設備</span>'}</div>
          ${it.note ? `<div style="font-size:0.7rem;color:var(--muted);">${escapeHtml(it.note)}</div>` : ""}
          <div style="display:flex;gap:6px;margin-top:auto;padding-top:4px;">
            <button type="button" class="st-btn-main" style="flex:1;padding:6px 8px;font-size:0.72rem;" data-act="select-shortlist-stay" data-city="${escapeHtml(ck)}" data-id="${escapeHtml(it.id)}">✓ 選定此民宿</button>
            <button type="button" class="btn" style="padding:5px 8px;font-size:0.7rem;" data-act="del-shortlist-stay" data-city="${escapeHtml(ck)}" data-id="${escapeHtml(it.id)}">刪除</button>
          </div>
        </div>`;
      }).join("")}</div>` : `<div style="padding:12px;text-align:center;color:var(--muted);font-size:0.78rem;background:var(--surface-warm);border-radius:10px;margin-bottom:10px;">尚未加入 ${escapeHtml(cityName)} 的候選民宿，最多可並排比較 3 間。</div>`;

      const formHtml = items.length >= 3
        ? `<div style="font-size:0.74rem;color:var(--muted);padding-top:8px;border-top:1px dashed var(--border-strong);">已達 3 間候選上限，請先刪除其中一間再新增。</div>`
        : `<div class="hs-form">
            <strong style="font-size:0.78rem;">＋ 新增候選民宿（${escapeHtml(cityName)}）</strong>
            <input class="st-input" id="hsName" placeholder="民宿／整層公寓名稱（必填）" />
            <input class="st-input" id="hsAddr" placeholder="日文地址或車站周邊說明（會帶入司機卡）" />
            <div class="hs-row-2">
              <input class="st-input nums" type="number" id="hsNightly" placeholder="每晚總價 NT$（例：9200）" min="500" step="100" />
              <input class="st-input nums" type="number" id="hsWalk" placeholder="距車站步行分鐘（例：6）" min="1" max="60" />
            </div>
            <div class="hs-checks">
              <label><input type="checkbox" id="hsWasher" checked /> 洗衣機</label>
              <label><input type="checkbox" id="hsKitchen" checked /> 廚房</label>
              <label><input type="checkbox" id="hsElevator" /> 電梯</label>
            </div>
            <input class="st-input" id="hsNote" placeholder="備註（例：可寄放行李、2 衛浴、含停車位）" />
            <button type="button" class="st-btn-main" data-act="add-shortlist-stay" data-city="${escapeHtml(ck)}">＋ 加入候選比較</button>
          </div>`;

      openStudioModal(`候選民宿 3 選 1 對比卡｜${escapeHtml(cityName)}（${items.length}/3）`, cardsHtml + formHtml);
    }
    function addHotelShortlistItem(cityKey) {
      const ck = cityKey || SELECTED_KEY || "NRT";
      const name = (document.getElementById("hsName")?.value || "").trim();
      if (!name) { if (typeof showToast === "function") showToast("請填寫民宿名稱", "err"); return; }
      const address = (document.getElementById("hsAddr")?.value || "").trim();
      const nightly = Math.max(0, Number(document.getElementById("hsNightly")?.value) || 0);
      const walkMin = Math.max(0, Number(document.getElementById("hsWalk")?.value) || 0);
      const amenities = [];
      if (document.getElementById("hsWasher")?.checked) amenities.push("洗衣機");
      if (document.getElementById("hsKitchen")?.checked) amenities.push("廚房");
      if (document.getElementById("hsElevator")?.checked) amenities.push("電梯");
      const note = (document.getElementById("hsNote")?.value || "").trim();

      const allMap = loadHotelShortlist();
      const list = allMap[ck] || [];
      if (list.length >= 3) { if (typeof showToast === "function") showToast("每座城市最多保留 3 間候選"); return; }
      list.push({ id: "hs_" + Date.now(), name, address, nightly, walkMin, amenities, note, selected: false });
      allMap[ck] = list;
      saveHotelShortlist(allMap);
      updateShortlistBadgeCount(ck);
      openHotelShortlistModal(ck);
      if (typeof showToast === "function") showToast(`已加入候選「${name}」`, "ok");
    }
    function deleteShortlistHomestay(cityKey, itemId) {
      const allMap = loadHotelShortlist();
      allMap[cityKey] = (allMap[cityKey] || []).filter(it => it.id !== itemId);
      saveHotelShortlist(allMap);
      updateShortlistBadgeCount(cityKey);
      openHotelShortlistModal(cityKey);
    }
    function selectShortlistHomestay(cityKey, itemId) {
      const allMap = loadHotelShortlist();
      const list = allMap[cityKey] || [];
      const item = list.find(it => it.id === itemId);
      if (!item) return;
      list.forEach(it => { it.selected = (it.id === itemId); });
      allMap[cityKey] = list;
      saveHotelShortlist(allMap);

      const r = (DASH?.routes || []).find(x => x.key === cityKey);
      const cityName = r?.name || CURATION?.cities?.[cityKey]?.city_zh || cityKey;
      const taxiKey = (typeof CUSTOM_TAXI_KEY !== "undefined") ? CUSTOM_TAXI_KEY : "rmq_custom_taxi_hotel_v72";
      const taxiObj = {
        name_jp: item.name,
        addr_jp: item.address || `${cityName}（請點下方地圖開啟導航）`,
        tel: "",
        note: [
          item.walkMin ? `距車站步行 ${item.walkMin} 分` : "",
          (item.amenities || []).join("・"),
          item.note || ""
        ].filter(Boolean).join("｜")
      };
      try { localStorage.setItem(taxiKey, JSON.stringify(taxiObj)); } catch (_) {}
      if (typeof populateTaxiHotelSelect === "function") populateTaxiHotelSelect();

      // Sync daily stay into Studio (load target city so STUDIO_STATE is initialized even if never opened)
      const targetStudioCity = (CURATION?.cities?.[cityKey]) ? cityKey : (STUDIO_CITY || "NRT");
      if (typeof loadStudioCity === "function") {
        if (STUDIO_CITY !== targetStudioCity || !STUDIO_STATE) loadStudioCity(targetStudioCity);
      }
      if (STUDIO_STATE && Array.isArray(STUDIO_STATE.days)) {
        STUDIO_STATE.days.forEach(d => { d.stay = item.name; });
        if (typeof saveStudioState === "function") saveStudioState();
        if (typeof renderStudioItinerary === "function" && APP_MODE === "studio") renderStudioItinerary();
      }

      if (item.nightly > 0) {
        setHotelNightlyOverride(cityKey, item.nightly);
      }
      updateShortlistBadgeCount(cityKey);
      renderInspector();
      renderList();
      openHotelShortlistModal(cityKey);
      if (typeof showToast === "function") showToast(`已選定「${item.name}」並寫入司機飯店卡與每日住宿 ✓`, "ok");
    }

    function applyPreset(name) {
      ACTIVE_PRESET = name;
      document.querySelectorAll(".preset-pill").forEach(el => {
        el.classList.toggle("active", el.dataset.preset === name);
      });
      if (name === "couple") {
        PAX = 2; ROOMS = 1; STAY_TYPE = "hotel";
        document.getElementById("fWindow").value = "ALL";
      } else if (name === "mother_daughter") {
        PAX = 2; ROOMS = 1; STAY_TYPE = "hotel";
        const hasGrad = (DASH?.routes || []).some(r => r.travel_window?.code === "grad_mother_daughter");
        document.getElementById("fWindow").value = hasGrad ? "grad_mother_daughter" : "ALL";
      } else if (name === "family4") {
        PAX = 4; ROOMS = 1; STAY_TYPE = "homestay";
        document.getElementById("fWindow").value = "ALL";
      } else if (name === "family5") {
        PAX = 5; ROOMS = 1; STAY_TYPE = "homestay";
        document.getElementById("fWindow").value = "ALL";
      }
      document.getElementById("selPax").value = String(PAX);
      document.getElementById("selStayMode").value = STAY_TYPE === "homestay" ? "1_homestay" : `${ROOMS}_hotel`;
      syncHotelTierOptions();
      renderAll();
    }

    function onCustomConfig() {
      PAX = Number(document.getElementById("selPax").value) || 2;
      const mode = document.getElementById("selStayMode").value;
      if (mode === "1_homestay") { ROOMS = 1; STAY_TYPE = "homestay"; }
      else if (mode === "2_hotel") { ROOMS = 2; STAY_TYPE = "hotel"; }
      else { ROOMS = 1; STAY_TYPE = "hotel"; }
      const rawTier = document.getElementById("selHotelTier").value;
      HOTEL_TIER = (rawTier === "boutique" || rawTier === "star") ? rawTier : "light";
      syncHotelTierOptions();
      document.querySelectorAll(".preset-pill").forEach(el => el.classList.remove("active"));
      renderAll();
    }

    // --- v8.3 Sniper Missions Strip (missions.json + local overrides rmq_mission_overrides_v83) ---
    const MISSIONS_OVERRIDE_KEY = "rmq_mission_overrides_v83";
    let MISSIONS_DATA = [];
    let MISSION_OVERRIDES = (() => {
      try { return JSON.parse(localStorage.getItem(MISSIONS_OVERRIDE_KEY) || "{}") || {}; } catch (_) { return {}; }
    })();

    function saveMissionOverrides() {
      try { localStorage.setItem(MISSIONS_OVERRIDE_KEY, JSON.stringify(MISSION_OVERRIDES)); } catch (_) {}
    }

    function getMergedMissions() {
      const base = (MISSIONS_DATA && MISSIONS_DATA.length)
        ? MISSIONS_DATA
        : (Array.isArray(DASH?.missions_status) ? DASH.missions_status : []);
      const statusMap = new Map((DASH?.missions_status || []).map(x => [x.id, x]));
      return base.map(m => {
        const st = statusMap.get(m.id);
        const ov = MISSION_OVERRIDES[m.id] || {};
        return {
          ...m,
          best: m.best || st?.best || null,
          ...ov,
          status: ov.status || m.status || "hunting",
        };
      });
    }

    function renderMissionsStrip() {
      const grid = document.getElementById("missionsGrid");
      const badge = document.getElementById("missionsCountBadge");
      if (!grid) return;
      const list = getMergedMissions();
      const huntCnt = list.filter(m => m.status !== "booked").length;
      const bookedCnt = list.length - huntCnt;
      if (badge) badge.textContent = `${huntCnt} 狙擊中${bookedCnt ? `・${bookedCnt} 已開票` : ""}`;
      if (!list.length) {
        grid.innerHTML = `<div style="font-size:0.76rem;color:var(--muted);">尚未載入任務設定檔（missions.json）。</div>`;
        return;
      }
      grid.innerHTML = list.map(m => {
        const isBooked = m.status === "booked";
        if (isBooked) {
          const cityKey = (m.route_keys || [])[0] || "NRT";
          const fakeRoute = {
            key: cityKey,
            name: (cityKey.replace(/^TPE_/, "") === "CNX" ? "清邁" : cityKey.replace(/^TPE_/, "") === "NRT" || cityKey.replace(/^TPE_/, "") === "HND" ? "東京" : cityKey.replace(/^TPE_/, "")),
            dep_date: m.bookedDep || "2027-05-16",
            ret_date: m.bookedRet || "2027-05-21",
          };
          const matchedRoute = (DASH?.routes || []).find(r => (m.route_keys || []).includes(r.key));
          if (matchedRoute) fakeRoute.name = matchedRoute.name;
          const urls = buildStayPlatformUrls(fakeRoute, Number(m.pax) || 2);
          return `<article class="mission-card is-booked" data-mission-id="${escapeHtml(m.id)}">
            <div class="mission-title-row">
              <strong style="font-size:0.84rem;">${escapeHtml(m.title)}</strong>
              <span class="badge b-a">✈️ 已開票</span>
            </div>
            <div class="mission-meta nums">確定檔期：${escapeHtml(fakeRoute.dep_date)} ~ ${escapeHtml(fakeRoute.ret_date)} ｜ ${escapeHtml(String(m.pax || 2))}人 ｜ 機票總價 ${m.bookedTotal ? fmt(Number(m.bookedTotal)) : "已登錄"}</div>
            <div class="mission-actions">
              <a class="btn" href="${urls.booking}" target="_blank" rel="noopener">Booking</a>
              <a class="btn" href="${urls.airbnb}" target="_blank" rel="noopener">Airbnb 整層</a>
              <a class="btn" href="${urls.agoda}" target="_blank" rel="noopener">Agoda</a>
              <a class="btn" href="${urls.googleHotels}" target="_blank" rel="noopener">Google Hotels</a>
            </div>
            <div class="mission-actions">
              <button type="button" class="btn active" onclick="applyBookedMissionToStudio('${escapeHtml(m.id)}')">寫入手冊＋倒數列</button>
              <button type="button" class="btn" onclick="resetMissionStatus('${escapeHtml(m.id)}')">恢復追蹤</button>
            </div>
          </article>`;
        }

        // Hunting mode: compute live best match if DASH available
        const liveMatches = (DASH?.routes || []).filter(r => (m.route_keys || []).includes(r.key));
        const liveBest = liveMatches.sort((a, b) => (b.score || 0) - (a.score || 0))[0] || null;
        let bestLine = "暫無命中（待下次掃描補狙）";
        if (liveBest) {
          const savedPax = PAX, savedStay = STAY_TYPE, savedRooms = ROOMS;
          const mPax = Number(m.pax) || 2;
          PAX = mPax;
          STAY_TYPE = mPax >= 4 ? "homestay" : "hotel";
          ROOMS = 1;
          const mp = calcRoutePackage(liveBest);
          PAX = savedPax; STAY_TYPE = savedStay; ROOMS = savedRooms;
          const tgt = Number(m.target_pkg_total) || 0;
          const diff = tgt > 0 ? mp.pkgTotal - tgt : 0;
          const diffTxt = tgt > 0 ? (diff <= 0 ? `｜達標省 ${fmtShort(Math.abs(diff))}` : `｜差目標 ${fmtShort(diff)}`) : "";
          bestLine = `${escapeHtml(liveBest.origin_name)}➔${escapeHtml(liveBest.name)} ${liveBest.score}分｜${mPax}人估 ${fmt(mp.pkgTotal)}${diffTxt}`;
        } else if (m.best) {
          bestLine = `${escapeHtml(m.best.origin_name)}➔${escapeHtml(m.best.name)} ${m.best.score}分｜估 ${fmt(m.best.pkg_total)}`;
        }
        return `<article class="mission-card" data-mission-id="${escapeHtml(m.id)}">
          <div class="mission-title-row">
            <strong style="font-size:0.84rem;">${escapeHtml(m.title)}</strong>
            <span class="badge b-b">🎯 狙擊中・${m.pax}人</span>
          </div>
          <div class="mission-meta nums">目標窗：${escapeHtml(m.target_window || "-")} ｜ 目標整包 ${fmtShort(Number(m.target_pkg_total) || 0)}</div>
          <div class="mission-price-line nums">${bestLine}</div>
          <div class="mission-actions">
            ${liveBest ? `<button type="button" class="btn" onclick="jumpToMissionRoute('${escapeHtml(liveBest.key)}', ${Number(m.pax) || 2})">看航線</button>` : ""}
            <button type="button" class="btn active" onclick="openMissionBookModal('${escapeHtml(m.id)}')">✈️ 標記已開票</button>
          </div>
        </article>`;
      }).join("");
    }

    function jumpToMissionRoute(routeKey, pax) {
      applyPreset((Number(pax) || 2) >= 5 ? "family5" : "couple");
      setRadarDepth("commander");
      selectRoute(routeKey);
    }

    function openMissionBookModal(missionId) {
      const m = getMergedMissions().find(x => x.id === missionId);
      if (!m) return;
      const winStart = String(m.target_window || "").split("~")[0]?.trim() || "2027-05-16";
      const d = new Date(winStart + "T00:00:00");
      const defRet = isNaN(d.getTime()) ? "2027-05-21" : (() => {
        d.setDate(d.getDate() + 5);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      })();
      openStudioModal(`標記已開票｜${escapeHtml(m.title)}`, `
        <form onsubmit="saveMissionBooked(event, '${escapeHtml(m.id)}')" style="display:flex;flex-direction:column;gap:9px;font-size:0.82rem;">
          <div style="color:var(--ink-soft);">切換後將停止該任務機票追蹤，改為「確定日期 4 大平台查房捷徑」並可一鍵寫入行程手冊與倒數列。</div>
          <label>確定出發日<input class="st-input" type="date" id="mbDepDate" value="${escapeHtml(m.bookedDep || winStart)}" required /></label>
          <label>確定回程日<input class="st-input" type="date" id="mbRetDate" value="${escapeHtml(m.bookedRet || defRet)}" required /></label>
          <label>已購機票總價（NT$，含稅與行李）<input class="st-input nums" type="number" id="mbTicketTotal" min="0" step="100" value="${escapeHtml(String(m.bookedTotal || m.target_pkg_total || 30000))}" required /></label>
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:4px;">
            <button type="button" class="btn" onclick="closeStudioModal()">取消</button>
            <button type="submit" class="btn active">確認切換已開票模式</button>
          </div>
        </form>
      `);
    }

    function saveMissionBooked(ev, missionId) {
      ev.preventDefault();
      const dep = document.getElementById("mbDepDate")?.value || "";
      const ret = document.getElementById("mbRetDate")?.value || "";
      const tot = Number(document.getElementById("mbTicketTotal")?.value || 0);
      if (!dep || !ret) return;
      MISSION_OVERRIDES[missionId] = {
        status: "booked",
        bookedDep: dep,
        bookedRet: ret,
        bookedTotal: tot,
        bookedAt: new Date().toISOString().slice(0, 10),
      };
      saveMissionOverrides();
      closeStudioModal();
      renderMissionsStrip();
      if (typeof showToast === "function") showToast("已切換為「已開票」確定日期查房模式");
    }

    function resetMissionStatus(missionId) {
      delete MISSION_OVERRIDES[missionId];
      saveMissionOverrides();
      renderMissionsStrip();
      if (typeof showToast === "function") showToast("已恢復為狙擊追蹤中");
    }

    function applyBookedMissionToStudio(missionId) {
      const m = getMergedMissions().find(x => x.id === missionId);
      if (!m) return;
      const cityKey = (m.route_keys || []).find(k => CURATION?.cities?.[k]) || (m.route_keys || [])[0] || "NRT";
      openCityInStudio(cityKey);
      if (typeof STUDIO_STATE === "object" && STUDIO_STATE) {
        if (m.bookedDep) STUDIO_STATE.depDate = m.bookedDep;
        if (m.bookedRet) STUDIO_STATE.retDate = m.bookedRet;
        if (m.bookedDep) {
          if (!Array.isArray(STUDIO_STATE.milestones)) STUDIO_STATE.milestones = [];
          const exists = STUDIO_STATE.milestones.some(x => x.title && x.title.includes(m.title));
          if (!exists) {
            STUDIO_STATE.milestones.unshift({
              id: "ms_m_" + Date.now(),
              title: `${m.title} 出發日確認（訂房・eSIM）`,
              date: m.bookedDep,
              done: false,
            });
          }
        }
        if (typeof saveStudioState === "function") saveStudioState();
        if (typeof renderStudioAll === "function") renderStudioAll();
      }
      if (typeof showToast === "function") showToast(`已將「${m.title}」確定日期寫入行程手冊與倒數列`);
    }

    async function loadData() {

      try {
        const tRes = await fetch("./travelogues.json?t=" + Date.now());
        if (tRes.ok) {
          const tData = await tRes.json();
          const tVer = (!Array.isArray(tData) && tData?.updated_at) ? String(tData.updated_at) : "";
          await initTravelogues(Array.isArray(tData) ? tData : tData?.trips, tVer);
        } else {
          await initTravelogues(null, "");
        }
      } catch (_) {
        await initTravelogues(null);
      }
      
      const bust = "?t=" + Date.now();
      try {
        const [dRes, lRes, cRes, mRes, fRes, diRes, liRes, clRes] = await Promise.all([
          fetch("./dashboard_data.json" + bust),
          fetch("./price_ledger.json" + bust),
          fetch("./travel_curation.json" + bust).catch(() => ({ ok: false })),
          fetch("./missions.json" + bust).catch(() => ({ ok: false })),
          fetch("./forward_calendar.json" + bust).catch(() => ({ ok: false })),
          fetch("./data/dest_intel_2027.json" + bust).catch(() => ({ ok: false })),
          fetch("./data/live_intel.json" + bust).catch(() => ({ ok: false })),
          fetch("./data/clearance_live.json" + bust).catch(() => ({ ok: false }))
        ]);
        CURATION = (cRes && cRes.ok) ? await cRes.json() : FALLBACK_CURATION;
        if (mRes && mRes.ok) {
          const mJson = await mRes.json();
          MISSIONS_DATA = Array.isArray(mJson?.missions) ? mJson.missions : [];
          if (Array.isArray(mJson?.wall_default_cities) && mJson.wall_default_cities.length) {
            WALL_DEFAULT_CITIES = mJson.wall_default_cities.map(c => String(c || "").trim().toUpperCase()).filter(Boolean);
            try {
              if (!localStorage.getItem(WALL_PINS_KEY)) WALL_PINS = WALL_DEFAULT_CITIES.slice();
            } catch (_) {}
          }
        }
        if (fRes && fRes.ok) {
          FORWARD_CAL = await fRes.json();
        }
        if (diRes && diRes.ok) {
          DEST_INTEL = await diRes.json();
        }
        if (liRes && liRes.ok) {
          LIVE_INTEL = await liRes.json();
        }
        if (clRes && clRes.ok) {
          const clJson = await clRes.json();
          CLEARANCE_LIVE_DEALS = Array.isArray(clJson?.deals) ? clJson.deals : [];
        }
        if (!dRes.ok) throw new Error("missing");
        DASH = normalizeData(await dRes.json());
        LEDGER = lRes.ok ? await lRes.json() : { series: {} };
      } catch (_) {
        CURATION = CURATION || FALLBACK_CURATION;
        DASH = normalizeData(DEMO_DASH);
        LEDGER = DEMO_LEDGER;
        document.getElementById("demoBanner").style.display = "block";
      }
      if (DASH.routes.length && !SELECTED_KEY) SELECTED_KEY = DASH.routes[0].key;
      if (CURATION?.cities?.[SELECTED_KEY]) ACTIVE_CURATION_KEY = SELECTED_KEY;
      renderAll();
    
      handleUrlDeepLink();
      renderInspectorFootprintRef();

    }

    function renderAll() {
      syncHotelTierOptions();
      syncTpeFreeParkUI();
      renderHeaderAndKpis();
      renderArbitrage();
      renderOpenJaw();
      renderVipCards();
      renderList();
      renderInspector();
      renderCurationAtelier();
      renderCompareDock();
      renderHealth();
    
      renderV7DecisionStudio();
      renderQuickStayBar();
      renderMissionsStrip();
      renderForwardWall();
      if (APP_MODE === "atlas") renderSakeAtlas();
      if (APP_MODE === "overview" && typeof renderOverviewDashboard === "function") renderOverviewDashboard();
    }

    function renderHeaderAndKpis() {
      const h = DASH.health || {};
      const cb = DASH.circuit_breaker || {};
      const ws = DASH.weekly_summary || {};
      const tier = getHotelTierConfig(HOTEL_TIER, STAY_TYPE, PAX);
      const tierText = tier.short;

      document.getElementById("updatedMeta").textContent =
        `最後更新 ${DASH.updated_at} ｜ 窗口 ${(DASH.windows || []).join("・")}（${DASH.duration_bucket || "-"}）`;
      const gradHint = ACTIVE_PRESET === "mother_daughter"
        ? " ｜ 2027 會考 5/16午起可直衝・畢典避雷 6/8-11・黃金窗 5/16午-6/7 & 6/12-28"
        : (TPE_FREE_PARK ? "（桃園自駕整車分攤・信用卡免停車僅計油資過路 $1,000）" : "（桃園自駕整車分攤：$1,000 油資過路＋$150/日停車）");
      document.getElementById("scenarioNote").textContent =
        `目前試算：${PAX} 人・${stayUnitLabel()}・${tierText}${gradHint}`;

      const kpiEye = document.getElementById("kpiHotelEyebrow");
      if (kpiEye) {
        kpiEye.textContent = STAY_TYPE === "homestay"
          ? `FAMILY STAY・${tier.short} 水位`
          : `BOUTIQUE STAY・${tier.short} 水位`;
      }

      const fx = DASH.fx_rates || {};
      const fxLive = LIVE_INTEL?.fx_to_twd || {};
      const fxEl = document.getElementById("fxChips");
      fxEl.innerHTML = "";
      const jpy = fxLive.JPY || fx.JPY;
      const thb = fxLive.THB || fx.THB;
      const krw = fxLive.KRW || fx.KRW;
      const vnd1k = fx.VND_1K || (fxLive.VND ? Number(fxLive.VND) * 1000 : null);
      if (jpy) fxEl.innerHTML += `<span class="fx-pill nums">JPY ${Number(jpy).toFixed(3)}</span>`;
      if (thb) fxEl.innerHTML += `<span class="fx-pill nums">THB ${Number(thb).toFixed(2)}</span>`;
      if (krw) fxEl.innerHTML += `<span class="fx-pill nums">KRW ${Number(krw).toFixed(4)}</span>`;
      if (vnd1k) fxEl.innerHTML += `<span class="fx-pill nums">千盾 ${Number(vnd1k).toFixed(2)}</span>`;

      const routes = DASH.routes || [];
      if (routes.length) {
        const champ = [...routes].sort((a, b) => b.score - a.score)[0];
        const cp = calcRoutePackage(champ);
        document.getElementById("kpiChamp").textContent = `${champ.origin_name} ➔ ${champ.name}`;
        document.getElementById("kpiChampSub").textContent = `${champ.grade}級・機落地 ${fmtShort(champ.real_cost)}｜${PAX}人全包 ${fmtShort(cp.pkgTotal)}`;

        const floor = [...routes].sort((a, b) => calcRoutePackage(a).pkgTotal - calcRoutePackage(b).pkgTotal)[0];
        const fp = calcRoutePackage(floor);
        document.getElementById("kpiFloor").textContent = fmt(fp.pkgTotal);
        document.getElementById("kpiFloorSub").textContent = `${floor.origin_name}➔${floor.name}（${floor.nights}晚・均 ${fmtShort(fp.perPax)}/人）`;

        const sweetCount = routes.filter(r => {
          const n = calcRoutePackage(r).nightly;
          return tier.key === "star" ? (n >= tier.targetMin && n <= tier.targetMax) : (n <= tier.targetMax);
        }).length;
        const liveCount = routes.filter(r => r.hotel_source === "live").length;
        document.getElementById("kpiHotel").textContent = `${sweetCount} / ${routes.length} 城達標`;
        document.getElementById("kpiHotelSub").textContent = `實測 ${liveCount} 城・其餘歷史/精品模型補全`;
      }

      const ra = ws.region_avg || {};
      const jpTxt = ra.jp != null ? `日${ra.jp > 0 ? "+" : ""}${ra.jp}%` : "日累積中";
      document.getElementById("kpiPulse").textContent = `剩 ${h.serpapi_left ?? "N/A"} 次`;
      document.getElementById("kpiPulseSub").textContent = `${jpTxt} ｜ 覆蓋 ${h.coverage_pct ?? 0}% ｜ LINE ${h.line_quota || "N/A"}`;
    }

    function renderArbitrage() {
      const pairs = DASH.arbitrage || [];
      const sec = document.getElementById("arbSection");
      if (!pairs.length) { sec.style.display = "none"; return; }
      sec.style.display = "block";
      document.getElementById("arbGrid").innerHTML = pairs.map(p => `
        <div class="card arb-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong class="serif">${p.city}</strong>
            <span class="badge ${p.winner === "RMQ" ? "b-a" : "b-s"}">${p.verdict}</span>
          </div>
          <div class="arb-row nums">
            <span style="color:var(--muted);">台中直飛落地</span><strong>${fmt(p.rmq_real)}/人</strong>
          </div>
          <div class="arb-row nums">
            <span style="color:var(--muted);">桃園北上落地</span><strong>${fmt(p.tpe_real)}/人</strong>
          </div>
        </div>
      `).join("");
    }

    function renderVipCards() {
      const vipKeys = ["TPE_KKJ", "TPE_OIT", "TPE_KMQ"];
      const map = Object.fromEntries((DASH.routes || []).map(r => [r.key, r]));
      const meta = DASH.route_meta || {};
      document.getElementById("vipGrid").innerHTML = vipKeys.map(k => {
        const r = map[k];
        const m = meta[k] || { origin_name: "桃園", name: k };
        if (!r) {
          return `<div class="card vip-card">
            <div class="route-iata">TPE ✈ ${k.replace("TPE_", "")}</div>
            <div class="route-city serif">${m.origin_name} ➔ ${m.name}</div>
            <div class="kpi-sub" style="margin-top:6px;">本日無直飛報價</div>
          </div>`;
        }
        const pkg = calcRoutePackage(r);
        const gCls = "b-" + r.grade.toLowerCase();
        return `<div class="card vip-card ${r.grade === 'S' ? 'is-s-tier' : ''}" onclick="selectRoute('${r.key}')">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="route-iata">${r.origin} ✈ ${r.dest}</span>
            <span class="badge ${gCls}">${r.grade === 'S' ? '✦ S 臻選' : r.grade + '級'} ${r.score}</span>
          </div>
          <div class="route-city serif" style="margin:3px 0 6px;">${r.origin_name} ➔ ${r.name}
            <span class="badge ${r.travel_window.code === 'grad_mother_daughter' ? 'b-grad' : 'b-window'}">${r.travel_window.short}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:baseline;">
            <div>
              <span class="col-label">${PAX}人 ${stayUnitLabel()} 機＋酒全包</span>
              <span class="col-pkg nums ${r.grade === 'S' ? 'hot' : ''}">${fmt(pkg.pkgTotal)}</span>
            </div>
            <div style="text-align:right;">
              <span class="col-label">單人機 / 宿每晚</span>
              <span class="nums" style="font-size:0.8rem;font-weight:700;">${fmtShort(r.real_cost)} / ${fmtShort(pkg.nightly)}</span>
            </div>
          </div>
        </div>`;
      }).join("");
    }

    function buildSparklineSvg(key) {
      const pts = (LEDGER?.series?.[key] || []).slice(-14).map(p => p.r);
      if (pts.length < 2) {
        return `<svg width="68" height="24" viewBox="0 0 68 24"><line x1="4" y1="12" x2="64" y2="12" stroke="var(--border-strong)" stroke-dasharray="3 3" stroke-width="1.5"/></svg>`;
      }
      const min = Math.min(...pts), max = Math.max(...pts), span = Math.max(max - min, 1);
      const coords = pts.map((v, i) => {
        const x = 3 + (i / (pts.length - 1)) * 62;
        const y = 21 - ((v - min) / span) * 17;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(" ");
      const down = pts[pts.length - 1] <= pts[0];
      const stroke = down ? "var(--teal)" : "var(--terra)";
      return `<svg width="68" height="24" viewBox="0 0 68 24" aria-hidden="true">
        <polyline fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${coords}" />
      </svg>`;
    }

    let _routeSearchTimer = null;
    function onRouteSearchInput() {
      clearTimeout(_routeSearchTimer);
      _routeSearchTimer = setTimeout(() => renderList(), 120);
    }

    const FSC_BENCH_FALLBACK = {
      OKA: 10500, NGO: 13000, TAK: 12500, KMJ: 13000, NRT: 14500, CTS: 17500,
      DAD: 12000, HAN: 10500, PQC: 12000, CNX: 13500, ICN: 11500,
      TPE_KKJ: 12500, TPE_OIT: 13000, TPE_KMQ: 13000,
      TPE_BKK: 12500, TPE_CNX: 13500,
      TPE_CTS: 17500, TPE_HKD: 15500, TPE_AKJ: 15500, TPE_SDJ: 14000,
      TPE_HNA: 13500, TPE_AXT: 13500, TPE_FKS: 13500, TPE_KIJ: 13500,
      TPE_IBR: 13500, TPE_NRT: 14500, TPE_HND: 14500, TPE_KIX: 13000,
      TPE_OKJ: 12500, TPE_YGJ: 13000, TPE_KCZ: 13000, TPE_FUK: 13000,
      TPE_HSG: 12500, TPE_KMI: 12500, TPE_ISG: 10000,
    };

    function getRouteFscMeta(r) {
      if (!r) return { refPrice: 13000, refSource: "benchmark", spread: 0, verdict: "lcc_win", valueScore: 0, bestQuote: null };
      if (r.fsc_verdict && r.fsc_ref_price != null && r.fsc_spread != null) {
        return {
          refPrice: Number(r.fsc_ref_price) || 13000,
          refSource: r.fsc_ref_source || "benchmark",
          spread: Number(r.fsc_spread) || 0,
          verdict: r.fsc_verdict,
          valueScore: Number(r.fsc_value_score) || 0,
          switched: !!r.switched_from_inverted_lcc,
          bestQuote: r.best_fsc_quote || null,
        };
      }
      // Graceful fallback for older dashboard_data.json snapshots before next scan
      const bench = Number(r.fsc_benchmark) || FSC_BENCH_FALLBACK[r.key] || Number(r.real_market) || 13000;
      const real = Number(r.real_cost) || 0;
      const isFsc = !!r.is_fsc;
      let verdict = "fsc_direct";
      let spread = bench - real;
      if (!isFsc) {
        if (spread <= 0) verdict = "lcc_inverted";
        else if (spread <= 2000) verdict = "fsc_better";
        else verdict = "lcc_win";
      }
      const discPct = bench > 0 ? ((bench - (isFsc ? real : bench)) / bench * 100) : 0;
      const bonus = verdict === "fsc_direct" ? 15 : (verdict === "lcc_inverted" ? 12 : (verdict === "fsc_better" ? 8 : -20));
      const valueScore = Math.max(0, Math.min(100, Math.round((50 + discPct * 1.4 + bonus + (r.priority ? 6 : 0)) * 10) / 10));
      return {
        refPrice: bench,
        refSource: "benchmark",
        spread: Math.round(spread),
        verdict,
        valueScore,
        switched: false,
        bestQuote: null,
      };
    }

    function getFscSpreadCapsule(r) {
      const m = getRouteFscMeta(r);
      const absS = Math.abs(Math.round(m.spread)).toLocaleString();
      if (m.verdict === "fsc_direct") {
        return {
          cls: "b-fsc-direct",
          text: m.spread > 0 ? `✨ 傳航首選（比均價省 $${absS}）` : `✈️ 傳航直飛（均價 $${m.refPrice.toLocaleString()}）`,
          meta: m,
        };
      }
      if (m.verdict === "lcc_inverted") {
        return {
          cls: "b-fsc-invert",
          text: `⚠️ 廉航倒掛（貴傳航 $${absS}）・建議直上傳航`,
          meta: m,
        };
      }
      if (m.verdict === "fsc_better") {
        return {
          cls: "b-fsc-better",
          text: `✈️ 距傳航僅差 $${absS}・建議改買傳航`,
          meta: m,
        };
      }
      return {
        cls: "b-fsc-lccwin",
        text: `🏷️ 廉航省 $${absS}（vs 傳航）`,
        meta: m,
      };
    }

    // ==========================================
    // v8.5.0 Go-Readiness Gate (Visa + BOCA Risk + Holidays + Monthly Climate)
    // ==========================================
    const DEST_TO_COUNTRY_FALLBACK = {
      NRT: "JP", HND: "JP", TYO: "JP", KIX: "JP", NGO: "JP", FUK: "JP", OKA: "JP",
      CTS: "JP", TAK: "JP", KMJ: "JP", OIT: "JP", HSG: "JP", KKJ: "JP", KMQ: "JP",
      SDJ: "JP", OKJ: "JP", ISG: "JP", HKD: "JP", AKJ: "JP", KMI: "JP", YGJ: "JP",
      KCZ: "JP", HNA: "JP", AXT: "JP", FKS: "JP", KIJ: "JP", IBR: "JP",
      ICN: "KR", PUS: "KR", GMP: "KR",
      BKK: "TH", DMK: "TH", CNX: "TH", HKT: "TH",
      DAD: "VN", HAN: "VN", PQC: "VN", CXR: "VN", SGN: "VN",
      HKG: "HK", MFM: "MO", SIN: "SG", KUL: "MY"
    };

    function _stripOriginPrefix(code) {
      const c = String(code || "").trim().toUpperCase();
      return c.replace(/^(?:RMQ|TPE|KHH|TSA|TNN)_/, "");
    }

    function resolveIntelCityCode(destCode) {
      const raw = _stripOriginPrefix(destCode);
      if (DEST_INTEL?.cities?.[raw]) return raw;
      const aliased = DEST_INTEL?.city_aliases?.[raw];
      if (aliased && DEST_INTEL?.cities?.[aliased]) return aliased;
      return raw;
    }

    function getCountryCodeForDest(destCode) {
      const raw = _stripOriginPrefix(destCode);
      const resolved = resolveIntelCityCode(raw);
      return DEST_INTEL?.cities?.[resolved]?.country || DEST_TO_COUNTRY_FALLBACK[raw] || DEST_TO_COUNTRY_FALLBACK[resolved] || "JP";
    }

    function getVisaInfoForDest(destCode) {
      const raw = _stripOriginPrefix(destCode);
      const cc = getCountryCodeForDest(raw);
      const cObj = DEST_INTEL?.countries?.[cc];
      const base = cObj?.visa_tw || {
        type: cc === "VN" ? "e-Visa" : "免簽",
        stay_days: cc === "JP" || cc === "KR" ? 90 : (cc === "TH" ? 60 : 30),
        processing_workdays: cc === "VN" && raw !== "PQC" ? 5 : 0,
        fee_note: cc === "VN" && raw !== "PQC" ? "US$25" : "免費",
        digital_card: cc === "JP" ? "VJW" : (cc === "TH" ? "TDAC" : ""),
        go_now_48h: !(cc === "VN" && raw !== "PQC"),
        note: ""
      };
      if (base.exceptions && base.exceptions[raw]) {
        return { ...base, ...base.exceptions[raw], isException: true, countryCode: cc, countryName: cObj?.name_zh || cc };
      }
      return { ...base, isException: false, countryCode: cc, countryName: cObj?.name_zh || cc };
    }

    function evaluateVisaReadiness(destCode, depDateStr) {
      const visaInfo = getVisaInfoForDest(destCode);
      const workdays = Number(visaInfo.processing_workdays) || 0;
      let daysUntil = null;
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(depDateStr || ""))) {
        const now = new Date();
        const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const depMs = new Date(depDateStr + "T00:00:00").getTime();
        daysUntil = Math.round((depMs - todayMs) / 86400000);
      }
      const needCalDays = workdays > 0 ? Math.ceil(workdays * 1.45) + 2 : 0;
      if (workdays <= 0) {
        return {
          status: "go_now",
          label: "可說走就走",
          tone: "ok",
          daysUntil,
          workdays: 0,
          visaInfo,
          detail: `${visaInfo.type} ${visaInfo.stay_days}天`
        };
      }
      if (daysUntil !== null && daysUntil <= needCalDays) {
        return {
          status: "visa_urgent",
          label: "簽證急件風險",
          tone: "danger",
          daysUntil,
          workdays,
          visaInfo,
          detail: `距出發 ${Math.max(daysUntil, 0)} 天，${visaInfo.type} 需約 ${workdays} 工作天`
        };
      }
      return {
        status: "visa_advance",
        label: "需提前辦簽",
        tone: "warn",
        daysUntil,
        workdays,
        visaInfo,
        detail: `${visaInfo.type} 約需 ${workdays} 工作天`
      };
    }

    function getBocaAlertForDest(destCode) {
      const cc = getCountryCodeForDest(destCode);
      const entry = LIVE_INTEL?.boca_alerts?.[cc];
      const level = String(entry?.level || "gray").toLowerCase();
      const demoteScore = level === "red" ? -35 : (level === "orange" ? -18 : 0);
      return {
        country: cc,
        name_zh: entry?.name_zh || DEST_INTEL?.countries?.[cc]?.name_zh || cc,
        level,
        level_num: Number(entry?.level_num) || (level === "red" ? 4 : level === "orange" ? 3 : level === "yellow" ? 2 : 1),
        label: entry?.label || (level === "gray" ? "灰色提醒" : level === "yellow" ? "黃色注意" : level === "orange" ? "橙色避免前往" : "紅色不宜前往"),
        effective_date: entry?.effective_date || "",
        summary: entry?.summary || "",
        sub_alerts: Array.isArray(entry?.sub_alerts) ? entry.sub_alerts : [],
        source: entry?.source || "BOCA",
        source_url: entry?.source_url || "https://www.boca.gov.tw/sp-trwa-list-1.html",
        visible: level !== "gray",
        demoteScore
      };
    }

    function getHolidaysInRange(countryCode, startYmd, endYmd) {
      const list = DEST_INTEL?.countries?.[countryCode]?.holidays_2027 || [];
      if (!startYmd || !endYmd) return [];
      return list.filter(h => h.start <= endYmd && h.end >= startYmd);
    }

    function getMonthlyClimateForDest(destCode, monthNum) {
      const resolved = resolveIntelCityCode(destCode);
      const arr = DEST_INTEL?.cities?.[resolved]?.climate_monthly || [];
      return arr.find(x => Number(x.m) === Number(monthNum)) || null;
    }

    function getFilteredRoutesWithPkg() {
      const fOrigin = document.getElementById("fOrigin").value;
      const fRegion = document.getElementById("fRegion").value;
      const fWindow = document.getElementById("fWindow").value;
      const fGrade = document.getElementById("fGrade").value;
      const fSort = document.getElementById("fSort").value;
      const fSearch = document.getElementById("fSearch").value.trim().toLowerCase();

      const list = [...(DASH.routes || [])].filter(r => {
        if (fOrigin !== "ALL" && r.origin !== fOrigin) return false;
        if (fRegion !== "ALL" && r.region !== fRegion) return false;
        if (fWindow !== "ALL" && r.travel_window?.code !== fWindow) return false;
        if (fGrade === "S" && r.grade !== "S") return false;
        if (fGrade === "A" && !["S", "A"].includes(r.grade)) return false;
        if (fGrade === "B" && !["S", "A", "B"].includes(r.grade)) return false;
        if (CURATED_ONLY && !CURATION?.cities?.[r.key]) return false;
        if (S_GRADE_ONLY && r.grade !== "S") return false;
        if (BUY_ONLY && r.action_signal !== "buy" && r.grade !== "S") return false;
        if (FSC_ONLY) {
          const v = getRouteFscMeta(r).verdict;
          if (!["fsc_direct", "fsc_better", "lcc_inverted"].includes(v)) return false;
        }
        if (fSearch && !`${r.origin_name}${r.name}${r.airline}${r.dest}`.toLowerCase().includes(fSearch)) return false;
        return true;
      });

      const pkgMap = new Map();
      list.forEach(r => pkgMap.set(r.key, calcRoutePackage(r)));

      list.sort((a, b) => {
        if (fSort === "fsc_value" || FSC_ONLY) return getRouteFscMeta(b).valueScore - getRouteFscMeta(a).valueScore;
        if (fSort === "pkg_total") return pkgMap.get(a.key).pkgTotal - pkgMap.get(b.key).pkgTotal;
        if (fSort === "real_cost") return a.real_cost - b.real_cost;
        if (fSort === "hotel_price") return pkgMap.get(a.key).nightly - pkgMap.get(b.key).nightly;
        if (fSort === "leave_days") return (a.leave_days ?? 99) - (b.leave_days ?? 99);
        const effB = (Number(b.score) || 0) + getBocaAlertForDest(b.dest).demoteScore;
        const effA = (Number(a.score) || 0) + getBocaAlertForDest(a.dest).demoteScore;
        return effB - effA;
      });
      return { list, pkgMap };
    }

    function getFilteredRoutes() {
      return getFilteredRoutesWithPkg().list;
    }

    const EXPANDED_CARD_TAGS = new Set();

    function toggleRouteSubTags(key) {
      if (EXPANDED_CARD_TAGS.has(key)) EXPANDED_CARD_TAGS.delete(key);
      else EXPANDED_CARD_TAGS.add(key);
      renderList();
    }

    function renderList() {
      syncRadarQuickFilterUI();
      const { list, pkgMap } = getFilteredRoutesWithPkg();
      document.getElementById("rowCount").textContent = list.length;
      const container = document.getElementById("routeList");

      if (!list.length) {
        container.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);padding:26px;">目前篩選條件下無符合航線，請切換「全部檔期情景」或放寬篩選。</div>`;
        return;
      }

      if (!list.some(r => r.key === SELECTED_KEY)) {
        SELECTED_KEY = list[0].key;
      }

      container.innerHTML = list.map(r => {
        const pkg = pkgMap.get(r.key) || calcRoutePackage(r);
        const gCls = "b-" + r.grade.toLowerCase();
        const isSel = r.key === SELECTED_KEY;
        const twCls = r.travel_window.code === "grad_mother_daughter" ? "b-grad" : "b-window";
        const hotelHi = pkg.nightly > pkg.targetMax;
        const momTxt = r.momentum_pct != null ? `${r.momentum_pct > 0 ? "↗+" : "↘"}${r.momentum_pct}%` : "平穩";
        const fresh = getFreshnessBadge(r);
        const sig = getActionSignalBadge(r.action_signal || (r.grade === "S" ? "buy" : (r.grade === "A" ? "watch" : "hold")));
        const fscCap = getFscSpreadCapsule(r);
        const isEarlyTpe = Boolean((r.is_early_flight || /0[5-7]:\d{2}|08:[0-2]\d/.test(String(r.time_slot || ""))) && r.origin === "TPE");
        const boca = getBocaAlertForDest(r.dest);
        const visaGate = evaluateVisaReadiness(r.dest, r.dep_date);

        const cli = r.climate || { code: "golden", short: "黃金季" };
        const cliCls = "b-cli-" + (cli.code || "golden");
        const isPinned = PINNED_KEYS.includes(r.key);
        const cNote = CUSTOM_NOTES[r.key] || {};
        const customHit = cNote.target && Number(cNote.target) > 0 && pkg.realCostUnit <= Number(cNote.target);
        const showRecordLow = Boolean(r.is_record_low) && r.grade !== "C" && !["lcc_inverted", "fsc_better"].includes(fscCap.meta.verdict);

        // Layer 1 priority alert (at most 1 in core status row; overflow goes to subTags)
        const priorityAlerts = [];
        if (boca.level === "red" || boca.level === "orange") {
          priorityAlerts.push(`<span class="badge b-boca-${boca.level}" title="${escapeHtml(boca.summary)}">⚠ ${escapeHtml(boca.label)}</span>`);
        }
        if (visaGate.status === "visa_urgent") {
          priorityAlerts.push(`<span class="badge b-s" title="${escapeHtml(visaGate.detail)}">⚠ 簽證急件風險</span>`);
        }
        if (r.school_conflict) priorityAlerts.push(`<span class="badge b-s">⚠ ${escapeHtml(r.school_conflict)}</span>`);
        if (customHit) priorityAlerts.push('<span class="badge b-custom-hit">★ 達自訂目標</span>');
        if (showRecordLow) priorityAlerts.push('<span class="badge b-s">史低</span>');
        const primaryAlertHtml = priorityAlerts[0] || "";
        const extraAlerts = priorityAlerts.slice(1);

        // Layer 2 contextual secondary tags (max 3 visible by default + "+N" inline expand)
        const subTags = [
          `<span class="badge ${fscCap.cls}" data-fsc-verdict="${fscCap.meta.verdict}">${escapeHtml(fscCap.text)}</span>`,
          `<span class="badge ${fresh.cls}" title="${escapeHtml(fresh.title)}">${escapeHtml(fresh.text)}</span>`,
          `<span class="badge ${twCls}">${escapeHtml(r.travel_window.short)}</span>`
        ];
        if (boca.level === "yellow") subTags.push(`<span class="badge b-boca-yellow" title="${escapeHtml(boca.summary)}">⚠ 黃燈注意</span>`);
        if (visaGate.status === "visa_advance") subTags.push(`<span class="badge b-visa-warn" title="${escapeHtml(visaGate.detail)}">需提前辦簽</span>`);
        if (isEarlyTpe) subTags.push('<span class="badge b-early">🌙 凌晨發車</span>');
        if (r.has_peak_night) subTags.push(`<span class="badge b-hotel-hi">連假/週六×${r.peak_nights_count || 1}晚</span>`);
        subTags.push(`<span class="badge ${cliCls}">${escapeHtml(cli.short)}</span>`);
        if (CURATION?.cities?.[r.key]) subTags.push('<span class="badge b-curated">✦ 策展</span>');
        extraAlerts.forEach(a => subTags.push(a));

        const isTagsExpanded = EXPANDED_CARD_TAGS.has(r.key);
        const maxVisibleSub = 3;
        const shownSubTags = isTagsExpanded ? subTags : subTags.slice(0, maxVisibleSub);
        const hiddenSubCount = Math.max(0, subTags.length - shownSubTags.length);
        const moreBtnHtml = (!isTagsExpanded && hiddenSubCount > 0)
          ? `<button type="button" class="badge b-more-tags" onclick="event.stopPropagation();toggleRouteSubTags('${r.key}')" aria-expanded="false" title="展開其餘 ${hiddenSubCount} 項情景標籤">+${hiddenSubCount}</button>`
          : (isTagsExpanded && subTags.length > maxVisibleSub
            ? `<button type="button" class="badge b-more-tags is-open" onclick="event.stopPropagation();toggleRouteSubTags('${r.key}')" aria-expanded="true">收合</button>`
            : "");

        return `<article class="route-item ${r.grade === 'S' ? 'is-s-tier' : ''} ${isSel ? 'selected' : ''}" data-route-key="${r.key}" onclick="selectRoute('${r.key}')">
          <div class="route-head-cell">
            <div class="route-core-row">
              <div class="route-core-badges">
                <span class="route-iata">${r.origin} ✈ ${escapeHtml(r.dest)}</span>
                <span class="badge ${gCls}">${r.grade === 'S' ? '✦ S 臻選' : r.grade + '級'}</span>
                <span class="badge ${sig.cls}">${sig.text}</span>
                ${primaryAlertHtml}
              </div>
              <button class="pin-btn ${isPinned ? 'pinned' : ''}" onclick="event.stopPropagation();togglePin('${r.key}')">${isPinned ? '★ 已釘選' : '☆ 比較'}</button>
            </div>
            <div class="route-city serif">${r.origin_name} ➔ ${escapeHtml(r.name)}${cNote.note ? ` <span style="font-size:0.72rem;font-family:sans-serif;font-weight:500;color:var(--teal);">✎ ${escapeHtml(cNote.note.slice(0, 14))}</span>` : ''}</div>
            <div class="route-meta nums">${r.dep_date.slice(5)}~${r.ret_date.slice(5)}・${r.trip_days}天（請${r.leave_days ?? "-"}天）｜${escapeHtml(r.airline)}${r.time_quality_label ? `・${escapeHtml(r.time_quality_label)}` : ""}</div>
            <div class="route-sub-tags">${shownSubTags.join("")}${moreBtnHtml}</div>
          </div>

          <div>
            <span class="col-label">單人落地機票 (${PAX}人分攤)</span>
            <span class="col-price nums">${fmt(pkg.realCostUnit)}</span>
            <span class="col-sub nums">票面 ${fmtShort(r.price)}・${r.is_fsc ? "含託運" : (PAX >= 5 ? "共享託運" : "+行李")}</span>
          </div>

          <div>
            <span class="col-label">${PAX}人 ${stayUnitLabel()} 機＋酒全包</span>
            <span class="col-pkg nums ${r.grade === 'S' ? 'hot' : ''}">${fmt(pkg.pkgTotal)}</span>
            <span class="col-sub nums">
              宿 ${fmtShort(pkg.nightly)}/晚${pkg.isOverridden ? "✎" : ""}
              <span class="badge ${hotelHi ? 'b-hotel-hi' : 'b-hotel-ok'}" style="padding:0 5px;font-size:0.65rem;">${r.hotel_source_label}</span>
            </span>
          </div>

          <div class="spark-wrap">
            ${buildSparklineSvg(r.key)}
            <span class="col-sub nums">${momTxt}</span>
          </div>
        </article>`;
      }).join("");
    
      if (CAL_VIEW_ON) renderClearanceCalendar();
    }

    function selectRoute(key) {
      SELECTED_KEY = key;
      if (CURATION?.cities?.[key]) ACTIVE_CURATION_KEY = key;
      renderList();
      renderInspector();
      renderCurationAtelier();
      if (window.innerWidth <= 1040) {
        document.getElementById("inspectorPanel").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    function isTwHolidayJs(dateObj) {
      const y = dateObj.getFullYear(), m = String(dateObj.getMonth() + 1).padStart(2, "0"), d = String(dateObj.getDate()).padStart(2, "0");
      const s = `${y}-${m}-${d}`;
      return TW_HOLIDAYS_JS.some(([a, b]) => s >= a && s <= b);
    }

    function renderInspector() {
      const r = (DASH.routes || []).find(x => x.key === SELECTED_KEY) || (DASH.routes || [])[0];
      if (!r) return;
      const pkg = calcRoutePackage(r, INCLUDE_LOCAL);
      const gCls = "b-" + r.grade.toLowerCase();

      document.getElementById("bpCodes").textContent = `${r.origin} ✈ ${escapeHtml(r.dest)}`;
      const fresh = getFreshnessBadge(r);
      const freshEl = document.getElementById("bpFreshBadge");
      if (freshEl) {
        freshEl.className = "badge " + fresh.cls;
        freshEl.textContent = fresh.text;
        freshEl.title = fresh.title;
      }
      const badgeEl = document.getElementById("bpGradeBadge");
      badgeEl.className = "badge " + gCls;
      badgeEl.textContent = `${r.grade === "S" ? "✦ S 臻選" : r.grade + "級"}・${r.score}分`;
      document.getElementById("inspectorPanel").classList.toggle("is-s-tier", r.grade === "S");
      document.getElementById("bpCityName").textContent = `${r.origin_name} ➔ ${escapeHtml(r.name)}${r.priority ? "（VIP 航點）" : ""}`;
      document.getElementById("bpWindowTag").textContent = r.travel_window.badge;

      document.getElementById("bpDates").textContent = `${r.dep_date.slice(5)} ~ ${r.ret_date.slice(5)}`;
      document.getElementById("bpAirline").textContent = r.time_slot ? `${escapeHtml(r.airline)} ${r.time_slot}` : r.airline;
      document.getElementById("bpLeave").textContent = `${r.trip_days}天${r.nights}夜・請${r.leave_days ?? "-"}天`;

      const stayWord = STAY_TYPE === "homestay" ? "1戶全家民宿" : `${ROOMS}房質感旅宿`;
      document.getElementById("bpBudgetLabel").textContent =
        `${PAX}人 ${stayWord}・機票＋${r.nights}晚住宿${INCLUDE_LOCAL ? "＋當地花費" : "全包"}`;
      const totEl = document.getElementById("bpBudgetTotal");
      totEl.textContent = fmt(pkg.pkgTotal);
      totEl.className = "budget-total nums" + (r.grade === "S" ? " hot" : "");
      document.getElementById("bpPerPax").textContent = fmt(pkg.perPax);

      const cli = r.climate || { code: "golden", label: "乾爽黃金季", tip: "氣候合宜適合出發。" };
      const cliBadge = document.getElementById("bpClimateBadge");
      cliBadge.className = "badge b-cli-" + (cli.code || "golden");
      cliBadge.textContent = cli.label || cli.short;
      document.getElementById("bpClimateTip").textContent = cli.tip || "";

      document.getElementById("chkLocalExp").checked = INCLUDE_LOCAL;
      document.getElementById("bpLocalSum").textContent = INCLUDE_LOCAL
        ? `+${fmt(pkg.local.total)}`
        : `估 +${fmtShort(pkg.local.total)}`;

      const hotelOver = pkg.nightly > pkg.targetMax;
      const srcLabel = pkg.isOverridden ? "自訂試算" : r.hotel_source_label;
      const budgetTag = hotelOver
        ? `超 ${fmtShort(pkg.targetMax)} 預算`
        : `符合 ${pkg.tier.budgetDesc}`;
      document.getElementById("bpHotelNote").textContent = `${fmtShort(pkg.nightly)}/晚（${srcLabel}・${budgetTag}）`;
      document.getElementById("bpHotelNote").style.color = hotelOver ? "var(--terra)" : "var(--teal)";

      const slEl = document.getElementById("bpHotelSlider");
      if (slEl && document.activeElement !== slEl) {
        slEl.value = String(Math.min(Math.max(pkg.nightly, Number(slEl.min) || 1500), Number(slEl.max) || 25000));
      }
      const numEl = document.getElementById("bpHotelNum");
      if (numEl && document.activeElement !== numEl) {
        numEl.value = String(pkg.nightly);
      }
      const rstBtn = document.getElementById("bpHotelResetBtn");
      if (rstBtn) {
        rstBtn.style.opacity = pkg.isOverridden ? "1" : "0.55";
        rstBtn.disabled = !pkg.isOverridden;
      }

      const ticketSum = pkg.ticketSum;
      const bagSum = pkg.bagSum;
      const tpeSum = pkg.tpeSum;
      const hotelSum = pkg.hotelTotal;
      const localSum = INCLUDE_LOCAL ? pkg.local.total : 0;
      const denom = Math.max(ticketSum + bagSum + tpeSum + hotelSum + localSum, 1);
      const tpeLabel = tpeSum
        ? (TPE_FREE_PARK ? `桃園自駕(${PAX}人分攤・免停)` : `桃園自駕(${PAX}人分攤・含停)`)
        : "台中免接駁";
      const bagLabel = bagSum
        ? (PAX >= 5 ? "5人共享託運(40/60kg)" : "行李還原")
        : "已含託運";
      const isEarlyTpe = Boolean((r.is_early_flight || /0[5-7]:\d{2}|08:[0-2]\d/.test(String(r.time_slot || ""))) && r.origin === "TPE");

      document.getElementById("bpStackBar").innerHTML = `
        <div class="seg-ticket" style="width:${(ticketSum / denom * 100).toFixed(1)}%"></div>
        <div class="seg-bag" style="width:${(bagSum / denom * 100).toFixed(1)}%"></div>
        <div class="seg-tpe" style="width:${(tpeSum / denom * 100).toFixed(1)}%"></div>
        <div class="seg-hotel" style="width:${(hotelSum / denom * 100).toFixed(1)}%"></div>
        ${localSum ? `<div class="seg-local" style="width:${(localSum / denom * 100).toFixed(1)}%"></div>` : ""}
      `;
      document.getElementById("bpLegend").innerHTML = `
        <div class="leg-item"><span><i class="dot" style="background:var(--teal)"></i>票面 (${PAX}人)</span><strong>${fmtShort(ticketSum)}</strong></div>
        <div class="leg-item"><span><i class="dot" style="background:var(--terra)"></i>${STAY_TYPE === "homestay" ? "全家民宿" : "旅宿"} (${r.nights}晚×${pkg.units}${STAY_TYPE === "homestay" ? "戶" : "房"})</span><strong>${fmtShort(hotelSum)}</strong></div>
        <div class="leg-item"><span><i class="dot" style="background:#5B8C85"></i>${bagLabel}</span><strong>${bagSum ? fmtShort(bagSum) : "已含託運"}</strong></div>
        <div class="leg-item"><span><i class="dot" style="background:var(--sand)"></i>${tpeLabel}</span><strong>${tpeSum ? `${fmtShort(tpeSum)} (${fmtShort(pkg.tpePerPax)}/人)` : "台中免接駁"}</strong></div>
        ${isEarlyTpe ? `<div class="leg-item" style="grid-column:1/-1;color:#4A3B5C;"><span>🌙 凌晨發車提醒</span><strong>桃園早班機（${escapeHtml(r.time_slot || "<08:30")}）</strong></div>` : ""}
        ${pkg.lcc5pWarning ? `<div class="leg-item" style="grid-column:1/-1;color:var(--terra);"><span>⚠ 廉航多席提醒</span><strong>${pkg.lcc5pWarning}</strong></div>` : ""}
        ${localSum ? `<div class="leg-item" style="grid-column:1/-1;"><span><i class="dot" style="background:var(--plum)"></i>當地預估（停車${fmtShort(pkg.local.airportLocal)}＋交通${fmtShort(pkg.local.transitTotal)}＋餐飲${fmtShort(pkg.local.foodTotal)}）</span><strong>${fmtShort(localSum)}</strong></div>` : ""}
      `;

      const savedNote = CUSTOM_NOTES[r.key] || {};
      document.getElementById("inpCustomTarget").value = savedNote.target || "";
      document.getElementById("inpCustomNote").value = savedNote.note || "";

      // Mini leave calendar
      const calEl = document.getElementById("bpCalStrip");
      calEl.innerHTML = "";
      try {
        const d1 = new Date(r.dep_date + "T00:00:00");
        const d2 = new Date(r.ret_date + "T00:00:00");
        const days = Math.min(Math.max(Math.round((d2 - d1) / 86400000) + 1, 1), 10);
        for (let i = 0; i < days; i++) {
          const cur = new Date(d1.getTime() + i * 86400000);
          const off = cur.getDay() === 0 || cur.getDay() === 6 || isTwHolidayJs(cur);
          const mmdd = `${cur.getMonth() + 1}/${cur.getDate()}`;
          calEl.innerHTML += `<span class="cal-day ${off ? 'off' : ''}">${mmdd}(${WEEKDAYS_ZH[cur.getDay()]})${off ? '' : '假'}</span>`;
        }
      } catch (_) {}

      document.getElementById("bpAdvice").textContent = r.advice || "點擊下方按鈕即時核對時刻與質感旅宿空房。";
      updateInspectorCurationPreview(r);
      document.getElementById("bpFlightLink").href = r.flight_url || "https://www.google.com/travel/flights";

      const stayUrls = buildStayPlatformUrls(r, PAX);
      const hLink = document.getElementById("bpHotelLink");
      if (hLink) {
        hLink.href = stayUrls.googleHotels;
        hLink.textContent = STAY_TYPE === "homestay" ? `挑 ${PAX} 人整層民宿` : "挑質感飯店";
      }
      const elBk = document.getElementById("bpLinkBooking");
      const elAb = document.getElementById("bpLinkAirbnb");
      const elAg = document.getElementById("bpLinkAgoda");
      const elGh = document.getElementById("bpLinkGHotels");
      if (elBk) elBk.href = stayUrls.booking;
      if (elAb) elAb.href = stayUrls.airbnb;
      if (elAg) elAg.href = stayUrls.agoda;
      if (elGh) elGh.href = stayUrls.googleHotels;

      const fscBox = document.getElementById("bpFscBox");
      if (fscBox) {
        const fscCap = getFscSpreadCapsule(r);
        const fm = fscCap.meta;
        const isSwitchRec = fm.verdict === "fsc_better" || fm.verdict === "lcc_inverted";
        const refTag = fm.refSource === "live" ? "實測傳航參考" : "傳航常態均價";
        const fscSearchUrl = `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights to ${r.dest} from ${r.origin} on ${r.dep_date} through ${r.ret_date} nonstop`)}`;
        const liveQuoteHtml = fm.bestQuote
          ? `<div style="font-size:0.73rem;color:var(--ink-soft);">同區間實測傳航：<strong>${escapeHtml(fm.bestQuote.airline)}</strong> ${escapeHtml(fm.bestQuote.dep_date.slice(5))}~${escapeHtml(fm.bestQuote.ret_date.slice(5))} 落地 <strong class="nums">${fmt(fm.bestQuote.real_cost)}</strong>${fm.bestQuote.time_quality_label ? `（${escapeHtml(fm.bestQuote.time_quality_label)}）` : ""}</div>`
          : `<div style="font-size:0.72rem;color:var(--muted);">${refTag}：<strong class="nums">${fmt(fm.refPrice)}/人</strong>（含行李基準，無須另加託運）</div>`;
        fscBox.style.display = "flex";
        fscBox.className = "bp-fsc-box" + (isSwitchRec ? " is-alert" : "");
        fscBox.innerHTML = `
          <div class="bp-fsc-row">
            <span class="badge ${fscCap.cls}" data-fsc-verdict="${fm.verdict}">${escapeHtml(fscCap.text)}</span>
            <span class="nums" style="font-size:0.72rem;color:var(--muted);">傳航 CP ${fm.valueScore} 分</span>
          </div>
          ${liveQuoteHtml}
          ${isSwitchRec ? `<div class="bp-fsc-row"><span style="font-size:0.72rem;color:var(--terra);font-weight:700;">這筆廉航優勢不明顯，建議直接比傳統航空！</span><a class="bp-fsc-btn" id="bpSwitchFscBtn" href="${fm.bestQuote?.link || fscSearchUrl}" target="_blank" rel="noopener">✈️ 改查傳統航空</a></div>` : ""}
        `;
      }

      updateShortlistBadgeCount(r.key);
      renderQuickStayBar();

      renderChart();
    
      renderPromoDrawer();
    
      renderInspectorFootprintRef();
    }

    function switchChartMode(mode) {
      CHART_MODE = mode;
      document.getElementById("tabRouteBtn").classList.toggle("active", mode === "route");
      document.getElementById("tabRegionBtn").classList.toggle("active", mode === "region");
      renderChart();
    }

    function showChartOfflineHint(canvasEl) {
      try {
        const hint = document.getElementById("chartHint");
        if (hint) hint.textContent = "離線／Chart.js 未載入";
        if (!canvasEl || !canvasEl.parentElement) return;
        canvasEl.style.display = "none";
        if (!document.getElementById("chartOfflineBox")) {
          const d = document.createElement("div");
          d.id = "chartOfflineBox";
          d.className = "chart-offline";
          d.textContent = "圖表元件目前離線無法載入（不影響其他功能）。恢復連線後重新整理即可看到走勢圖。";
          canvasEl.parentElement.appendChild(d);
        }
      } catch (_) {}
    }
    function clearChartOfflineHint() {
      document.getElementById("chartOfflineBox")?.remove();
      const c = document.getElementById("mainChart");
      if (c) c.style.display = "";
    }

    function renderChart() {
      const canvasEl = document.getElementById("mainChart");
      if (typeof Chart === "undefined" || !canvasEl || !canvasEl.getContext) {
        showChartOfflineHint(canvasEl);
        return;
      }
      clearChartOfflineHint();
      const ctx = canvasEl.getContext("2d");
      if (CHART) CHART.destroy();

      const isCabin = document.documentElement.getAttribute("data-theme") === "cabin";
      const gridCol = isCabin ? "rgba(147,160,178,0.14)" : "rgba(28,35,43,0.07)";
      const tickCol = isCabin ? "#93A0B2" : "#7C776F";
      const tealCol = isCabin ? "#62B6AA" : "#245953";
      const terraCol = isCabin ? "#E28B68" : "#B85C38";

      if (CHART_MODE === "route") {
        const key = SELECTED_KEY;
        const pts = (LEDGER?.series?.[key]) || [];
        const r = (DASH.routes || []).find(x => x.key === key);
        const labels = pts.map(p => p.d.slice(5));
        const realData = pts.map(p => p.r);
        const targetVal = r?.real_target || null;

        document.getElementById("chartHint").textContent = pts.length ? `單人落地 60 天走勢（${pts.length} 筆）` : "持續累積歷史快照中";

        const datasets = [{
          label: "單人真實落地",
          data: realData,
          borderColor: tealCol,
          backgroundColor: isCabin ? "rgba(98,182,170,0.14)" : "rgba(36,89,83,0.10)",
          fill: true,
          tension: 0.28,
          borderWidth: 2.3,
          pointRadius: 3
        }];
        if (targetVal && labels.length) {
          datasets.push({
            label: `系統目標 (${fmtShort(targetVal)})`,
            data: labels.map(() => targetVal),
            borderColor: terraCol,
            borderDash: [4, 4],
            pointRadius: 0,
            borderWidth: 1.4
          });
        }
        const customT = Number(CUSTOM_NOTES?.[key]?.target) || 0;
        if (customT > 0 && labels.length) {
          datasets.push({
            label: `★ 自訂目標 (${fmtShort(customT)})`,
            data: labels.map(() => customT),
            borderColor: "#8C6B43",
            borderDash: [2, 2],
            pointRadius: 0,
            borderWidth: 1.8
          });
        }

        CHART = new Chart(ctx, {
          type: "line",
          data: { labels, datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: { legend: { labels: { color: tickCol, boxWidth: 12, font: { size: 11 } } } },
            scales: {
              x: { ticks: { color: tickCol, font: { size: 10 } }, grid: { display: false } },
              y: { ticks: { color: tickCol, font: { size: 10 }, callback: v => "$" + v.toLocaleString() }, grid: { color: gridCol } }
            }
          }
        });
      } else {
        const byDate = {};
        const meta = DASH.route_meta || {};
        for (const [rk, pts] of Object.entries(LEDGER?.series || {})) {
          const reg = meta[rk]?.region || (DASH.routes || []).find(x => x.key === rk)?.region;
          if (reg !== "jp" && reg !== "sea") continue;
          for (const p of pts) {
            if (!byDate[p.d]) byDate[p.d] = { jp: [], sea: [] };
            byDate[p.d][reg].push(p.r);
          }
        }
        const dates = Object.keys(byDate).sort();
        const avg = arr => arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null;
        document.getElementById("chartHint").textContent = `單人落地區域均價（${dates.length} 日）`;

        CHART = new Chart(ctx, {
          type: "line",
          data: {
            labels: dates.map(d => d.slice(5)),
            datasets: [
              { label: "日本線均價", data: dates.map(d => avg(byDate[d].jp)), borderColor: tealCol, tension: 0.28, borderWidth: 2.2, spanGaps: true },
              { label: "越泰線均價", data: dates.map(d => avg(byDate[d].sea)), borderColor: terraCol, tension: 0.28, borderWidth: 2.2, spanGaps: true }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: { legend: { labels: { color: tickCol, boxWidth: 12, font: { size: 11 } } } },
            scales: {
              x: { ticks: { color: tickCol, font: { size: 10 } }, grid: { display: false } },
              y: { ticks: { color: tickCol, font: { size: 10 }, callback: v => "$" + v.toLocaleString() }, grid: { color: gridCol } }
            }
          }
        });
      }
    }

    function renderHealth() {
      const h = DASH.health || {};
      const cb = DASH.circuit_breaker || {};
      document.getElementById("cbBadge").textContent = cb.label || "運行正常";
      const items = [
        ["執行時間", h.timestamp || "-"],
        ["模式 / 耗時", `${h.mode || "-"} / ${h.duration_sec ?? "-"}s`],
        ["API 呼叫 / 重試", `${h.api_calls ?? 0} 次 / 重試 ${h.retries ?? 0}`],
        ["補狙嘗試", (h.sniper?.attempted || []).join("、") || "無"],
        ["補狙命中", (h.sniper?.hits || []).join("、") || "無"],
        ["資料引擎", (h.engines_used || ["SerpApi"]).join(" ＋ ")],
        ["LINE 月額度", h.line_quota || "N/A"]
      ];
      document.getElementById("healthGrid").innerHTML = items.map(([k, v]) =>
        `<div class="health-cell"><div style="font-size:0.7rem;color:var(--muted);">${k}</div><div style="font-weight:700;margin-top:2px;">${v}</div></div>`
      ).join("");

      const missed = h.missed_routes || [];
      document.getElementById("missedList").innerHTML = missed.length
        ? missed.map(m => `<span class="badge b-c">${m}</span>`).join("")
        : '<span class="badge b-a">本次主動掃描零漏網</span>';
    }


    function toggleFscOnly() {
      FSC_ONLY = !FSC_ONLY;
      document.getElementById("fscOnlyBtn")?.classList.toggle("active", FSC_ONLY);
      if (FSC_ONLY) {
        const sortEl = document.getElementById("fSort");
        if (sortEl) sortEl.value = "fsc_value";
      }
      renderList();
      if (typeof showToast === "function") {
        showToast(FSC_ONLY ? "已切換至「✈️ 傳航推薦榜」（依傳航價差優勢排序）" : "已顯示全部航線");
      }
    }

    function toggleSGradeOnly() {
      S_GRADE_ONLY = !S_GRADE_ONLY;
      document.getElementById("sGradeOnlyBtn").classList.toggle("active", S_GRADE_ONLY);
      renderList();
      renderInspector();
    }

    function syncRadarQuickFilterUI() {
      const origin = document.getElementById("fOrigin")?.value || "ALL";
      const region = document.getElementById("fRegion")?.value || "ALL";
      const win = document.getElementById("fWindow")?.value || "ALL";
      const grade = document.getElementById("fGrade")?.value || "ALL";
      const search = (document.getElementById("fSearch")?.value || "").trim();
      const isAll = origin === "ALL" && region === "ALL" && win === "ALL" && grade === "ALL" && !search && !S_GRADE_ONLY && !BUY_ONLY && !FSC_ONLY && !CURATED_ONLY;

      document.getElementById("rqfAllBtn")?.classList.toggle("active", isAll);
      document.getElementById("rqfRmqBtn")?.classList.toggle("active", origin === "RMQ");
      document.getElementById("rqfSBtn")?.classList.toggle("active", S_GRADE_ONLY);
      document.getElementById("rqfBuyBtn")?.classList.toggle("active", BUY_ONLY);

      const advCount = (region !== "ALL" ? 1 : 0) + (win !== "ALL" ? 1 : 0) + (grade !== "ALL" ? 1 : 0)
        + (search ? 1 : 0) + (FSC_ONLY ? 1 : 0) + (CURATED_ONLY ? 1 : 0) + (origin === "TPE" ? 1 : 0);
      const advBtn = document.getElementById("radarAdvFilterBtn");
      if (advBtn) {
        const isOpen = document.getElementById("radarFilterBar")?.classList.contains("is-open");
        advBtn.textContent = advCount > 0 ? `進階篩選(${advCount}) ${isOpen ? "▴" : "▾"}` : `進階篩選 ${isOpen ? "▴" : "▾"}`;
        advBtn.classList.toggle("active", Boolean(isOpen || advCount > 0));
      }
    }

    function applyRadarQuickFilter(mode) {
      const fOrigin = document.getElementById("fOrigin");
      if (mode === "all") {
        if (fOrigin) fOrigin.value = "ALL";
        const fRegion = document.getElementById("fRegion");
        const fWindow = document.getElementById("fWindow");
        const fGrade = document.getElementById("fGrade");
        const fSearch = document.getElementById("fSearch");
        if (fRegion) fRegion.value = "ALL";
        if (fWindow) fWindow.value = "ALL";
        if (fGrade) fGrade.value = "ALL";
        if (fSearch) fSearch.value = "";
        S_GRADE_ONLY = false;
        BUY_ONLY = false;
        FSC_ONLY = false;
        CURATED_ONLY = false;
        document.getElementById("sGradeOnlyBtn")?.classList.remove("active");
        document.getElementById("fscOnlyBtn")?.classList.remove("active");
        document.getElementById("curatedOnlyBtn")?.classList.remove("active");
      } else if (mode === "rmq") {
        if (fOrigin) fOrigin.value = fOrigin.value === "RMQ" ? "ALL" : "RMQ";
      } else if (mode === "s") {
        S_GRADE_ONLY = !S_GRADE_ONLY;
        document.getElementById("sGradeOnlyBtn")?.classList.toggle("active", S_GRADE_ONLY);
      } else if (mode === "buy") {
        BUY_ONLY = !BUY_ONLY;
      }
      renderList();
      renderInspector();
    }

    function toggleRadarAdvancedFilters(forceState) {
      const bar = document.getElementById("radarFilterBar");
      const btn = document.getElementById("radarAdvFilterBtn");
      if (!bar || !btn) return;
      const shouldOpen = typeof forceState === "boolean" ? forceState : !bar.classList.contains("is-open");
      bar.classList.toggle("is-open", shouldOpen);
      btn.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
      syncRadarQuickFilterUI();
    }

    function toggleCuratedOnly() {
      CURATED_ONLY = !CURATED_ONLY;
      document.getElementById("curatedOnlyBtn").classList.toggle("active", CURATED_ONLY);
      renderList();
      renderInspector();
      renderCurationAtelier();
    }

    function scrollToAtelier() {
      document.getElementById("curationAtelier").scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function getSeasonKeyJs(depStr) {
      let m = new Date().getMonth() + 1;
      if (depStr && /^\d{4}-\d{2}-\d{2}$/.test(depStr)) m = Number(depStr.slice(5, 7));
      if (m >= 3 && m <= 5) return "spring";
      if (m >= 6 && m <= 8) return "summer";
      if (m >= 9 && m <= 11) return "autumn";
      return "winter";
    }

    function jsIsoWeekday(dateObj) {
      const d = dateObj.getDay();
      return d === 0 ? 7 : d;
    }

    function nthWeekdayInMonthJs(year, month1, nth, isoWd) {
      const first = new Date(year, month1 - 1, 1);
      const offset = (isoWd - jsIsoWeekday(first) + 7) % 7;
      const day = 1 + offset + (nth - 1) * 7;
      const cand = new Date(year, month1 - 1, day);
      if (cand.getMonth() !== month1 - 1) return null;
      return cand;
    }

    function evaluateSpotScheduleJs(rule, depStr, retStr) {
      if (!rule) return { text: "營業中", cls: "sp-ok" };
      const validDates = depStr && retStr && /^\d{4}-\d{2}-\d{2}$/.test(depStr) && /^\d{4}-\d{2}-\d{2}$/.test(retStr);
      if (!validDates) {
        if (rule.type === "reservation_only" || rule.reservation) return { text: "須事前預約", cls: "sp-rsv" };
        return { text: "依現場營業", cls: "sp-ok" };
      }
      const d1 = new Date(depStr + "T00:00:00");
      const d2 = new Date(retStr + "T00:00:00");
      const days = [];
      for (let cur = new Date(d1); cur <= d2 && days.length <= 14; cur.setDate(cur.getDate() + 1)) {
        days.push(new Date(cur));
      }
      const fmtDay = d => `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAYS_ZH[d.getDay()]})`;

      if (rule.type === "open_weekdays") {
        const allowed = new Set(rule.weekdays || []);
        const hits = days.filter(d => allowed.has(jsIsoWeekday(d))).map(fmtDay);
        if (hits.length) return { text: `✓ 本檔期可約：${hits.slice(0, 3).join("、")}`, cls: "sp-ok" };
        return { text: "⚠ 本檔期無開館日", cls: "sp-warn" };
      }
      if (rule.type === "closed_weekdays") {
        const closed = new Set(rule.weekdays || []);
        const hits = days.filter(d => closed.has(jsIsoWeekday(d))).map(fmtDay);
        if (hits.length) return { text: `避開 ${hits.slice(0, 2).join("、")} 公休`, cls: "sp-note" };
        return { text: rule.reservation ? "✓ 全程開放・須預約" : "✓ 本檔期全程開放", cls: "sp-ok" };
      }
      if (rule.type === "closed_nth_weekday") {
        const isoWd = rule.weekday || 3;
        const altSet = new Set(rule.alt_months || []);
        const hits = [];
        for (const d of days) {
          const m1 = d.getMonth() + 1;
          const nth = altSet.has(m1) ? (rule.alt_nth || rule.nth || 1) : (rule.nth || 1);
          const target = nthWeekdayInMonthJs(d.getFullYear(), m1, nth, isoWd);
          if (target && target.getDate() === d.getDate()) hits.push(fmtDay(d));
        }
        if (hits.length) return { text: `避開 ${hits[0]} ${rule.partial || "公休"}`, cls: "sp-note" };
        return { text: "✓ 本檔期正常開放", cls: "sp-ok" };
      }
      if (rule.type === "reservation_only") {
        return { text: "事前預約限定", cls: "sp-rsv" };
      }
      return { text: "✓ 全程開放", cls: "sp-ok" };
    }

    function updateInspectorCurationPreview(route) {
      const box = document.getElementById("bpCurationPreview");
      const city = CURATION?.cities?.[route?.key];
      if (!city) {
        box.style.display = "none";
        return;
      }
      box.style.display = "block";
      const sk = getSeasonKeyJs(route.dep_date);
      const sInfo = city.seasons?.[sk] || {};
      const l3 = city.tiers?.L3?.[0];
      const sched = l3 ? evaluateSpotScheduleJs(l3.rule, route.dep_date, route.ret_date) : null;
      document.getElementById("bpCurSeason").textContent = `✦ ${sInfo.label || "當季私房策展"}`;
      document.getElementById("bpCurText").innerHTML =
        `${sInfo.line_teaser || city.subtitle}` +
        (l3 ? `<div style="margin-top:4px;">秘境「<strong>${l3.name}</strong>」<span class="sched-pill ${sched.cls}" style="margin-left:4px;">${sched.text}</span></div>` : "");
    }

    function switchCurationCity(key) {
      ACTIVE_CURATION_KEY = key;
      const matched = (DASH?.routes || []).find(r => r.key === key);
      if (matched) {
        SELECTED_KEY = key;
        renderList();
        renderInspector();
      }
      renderCurationAtelier();
    }

    function renderSpotCard(spot, depStr, retStr) {
      const sched = evaluateSpotScheduleJs(spot.rule, depStr, retStr);
      return `<div class="spot-card">
        <div class="spot-top">
          <div class="spot-name">${spot.name}</div>
          <span class="sched-pill ${sched.cls}">${sched.text}</span>
        </div>
        <div class="spot-hours">${spot.hours}</div>
        <p class="spot-desc">${spot.desc}</p>
        <div class="spot-tip">禮賓建議：${spot.tip}</div>
      </div>`;
    }

    function renderCurationAtelier() {
      const cities = CURATION?.cities || {};
      const keys = Object.keys(cities);
      if (!keys.length) return;
      if (!cities[ACTIVE_CURATION_KEY]) ACTIVE_CURATION_KEY = keys[0];

      const city = cities[ACTIVE_CURATION_KEY];
      const route = (DASH?.routes || []).find(r => r.key === ACTIVE_CURATION_KEY);
      const depStr = route?.dep_date || "";
      const retStr = route?.ret_date || "";

      document.getElementById("atCityTabs").innerHTML = keys.map(k => {
        const c = cities[k];
        return `<button class="city-tab ${k === ACTIVE_CURATION_KEY ? 'active' : ''}" onclick="switchCurationCity('${k}')">${c.city_zh} ${c.iata}</button>`;
      }).join("");

      document.getElementById("atCityTitle").textContent = `${city.city_zh}・${city.prefecture}（${city.subtitle}）`;
      document.getElementById("atQuote").textContent = city.vibe_quote;

      const sk = getSeasonKeyJs(depStr);
      const sInfo = city.seasons?.[sk] || Object.values(city.seasons || {})[0] || {};
      const dateBanner = depStr && retStr ? ` ｜ 同步比對檔期 ${depStr.slice(5)} ~ ${retStr.slice(5)}` : " ｜ 自由檢視模式";
      document.getElementById("atSeasonLabel").textContent = `${sInfo.label || "季節策展"}${dateBanner}`;
      document.getElementById("atSeasonNote").textContent = sInfo.note || sInfo.line_teaser || "";

      let scKey = "couple";
      if (ACTIVE_PRESET === "mother_daughter" || route?.travel_window?.code === "grad_mother_daughter") scKey = "grad_mother_daughter";
      else if (ACTIVE_PRESET === "family4" || ACTIVE_PRESET === "family5" || PAX >= 4) {
        scKey = sk === "summer" ? "summer_family" : "winter_family";
      } else if (route?.travel_window?.code === "summer_family") scKey = "summer_family";
      else if (route?.travel_window?.code === "winter_family") scKey = "winter_family";

      const scNames = {
        couple: "同行情景・2人說走就走",
        grad_mother_daughter: "同行情景・母女考後／畢後輕旅",
        winter_family: "同行情景・寒假親子全家",
        summer_family: "同行情景・暑假親子避暑"
      };
      document.getElementById("atScenarioLabel").textContent = scNames[scKey] || "同行情景節奏";
      document.getElementById("atScenarioNote").textContent = city.scenarios?.[scKey] || city.scenarios?.couple || "";

      document.getElementById("tierL1").innerHTML = (city.tiers?.L1 || []).map(s => renderSpotCard(s, depStr, retStr)).join("");
      document.getElementById("tierL2").innerHTML = (city.tiers?.L2 || []).map(s => renderSpotCard(s, depStr, retStr)).join("");
      document.getElementById("tierL3").innerHTML = (city.tiers?.L3 || []).map(s => renderSpotCard(s, depStr, retStr)).join("");

      document.getElementById("atItinTitle").textContent = `${city.city_zh} 5 日質感慢旅骨架`;
      document.getElementById("atDayList").innerHTML = (city.itinerary_5d || []).map(d => `
        <div class="day-row">
          <div class="day-badge nums">${d.day}</div>
          <div>
            <div class="day-title">${d.title}</div>
            <div class="day-plan">${d.plan}</div>
          </div>
        </div>
      `).join("");

      document.getElementById("atGourmetList").innerHTML = (city.gourmet || []).map(g => `<li>${g}</li>`).join("");
      const useFamilyStay = STAY_TYPE === "homestay" || PAX >= 4;
      document.getElementById("atStayKicker").textContent = useFamilyStay
        ? "FAMILY HOMESTAY・全家 1 戶民宿 ($3,000–$5,000/晚)"
        : "BOUTIQUE STAY・雙人質感旅宿 ($3,000–$5,000/晚)";
      document.getElementById("atStayTitle").textContent = useFamilyStay
        ? "1 戶包棟／公寓民宿心法"
        : "精品雙人房與泡湯心法";
      document.getElementById("atStayVibe").textContent = (useFamilyStay && city.stay_family)
        ? city.stay_family
        : (city.stay_vibe || "-");
    
      renderAtelierPillarBody();
    }

    async function copyItineraryText() {
      const city = CURATION?.cities?.[ACTIVE_CURATION_KEY];
      if (!city) return;
      const route = (DASH?.routes || []).find(r => r.key === ACTIVE_CURATION_KEY);
      const header = `✈️ 【${city.city_zh}・${city.prefecture} 5 日質感行程】` +
        (route ? `\n參考檔期：${route.dep_date} ~ ${route.ret_date}（${PAX}人 ${stayUnitLabel()}全包 ${fmt(calcRoutePackage(route).pkgTotal)}）` : "");
      const days = (city.itinerary_5d || []).map(d => `${d.day}｜${d.title}\n  ${d.plan}`).join("\n");
      const l3 = city.tiers?.L3?.[0] ? `\n✦ 秘境亮點：${city.tiers.L3[0].name}（${city.tiers.L3[0].hours}）` : "";
      const txt = `${header}\n\n${days}${l3}`;
      try {
        await navigator.clipboard.writeText(txt);
        const btn = document.getElementById("copyItinBtn");
        btn.textContent = "已複製行程 ✓";
        setTimeout(() => btn.textContent = "複製 5 日行程摘要", 1800);
      } catch (_) {
        alert(txt);
      }
    }


    function evaluateClimateJs(region, dest, depStr) {
      let m = new Date().getMonth() + 1;
      if (depStr && /^\d{4}-\d{2}-\d{2}$/.test(depStr)) m = Number(depStr.slice(5, 7));
      if (dest === "DAD") {
        if (m >= 2 && m <= 5) return { code: "golden", short: "黃金季", label: "乾爽黃金季", tip: "中越晴朗少雨、海色最藍，沙灘與古鎮皆宜。" };
        if (m >= 6 && m <= 8) return { code: "indoor", short: "避暑型", label: "藍海避暑型", tip: "晴朗少雨但正午日照強，建議清晨玩海、中午巴拿山或室內 SPA。" };
        return { code: "rainy", short: "雨季提醒", label: "中越雨季提醒", tip: "9–12 月中越易降雨，建議排好室內咖啡與飯店設施備案。" };
      }
      if (dest === "HAN") {
        if (m >= 10 || m <= 4) return { code: "golden", short: "黃金季", label: "涼爽黃金季", tip: "北越乾爽微涼，極適合還劍湖慢步與寧平、下龍灣遊船。" };
        if (m >= 5 && m <= 8) return { code: "indoor", short: "避暑型", label: "盛夏避暑型", tip: "北越夏季炎熱偶有陣雨，白天鎖定巴特莊陶瓷館與西湖咖啡館。" };
        return { code: "cool", short: "換季微雨", label: "換季舒爽", tip: "夏末轉秋漸涼，備妥輕便摺疊傘即可輕鬆出遊。" };
      }
      if (dest === "PQC") {
        if (m >= 11 || m <= 4) return { code: "golden", short: "黃金季", label: "乾季黃金期", tip: "富國島全年最晴朗無風浪時段，極適合海島度假。" };
        if (m >= 6 && m <= 10) return { code: "rainy", short: "雨季提醒", label: "季風雨季提醒", tip: "西南季風易有短時強陣雨，建議挑選設施豐富的度假村。" };
        return { code: "indoor", short: "換季暖熱", label: "暖熱換季", tip: "氣溫偏高偶有陣雨，正午適合泳池與飯店 SPA。" };
      }
      if (region === "sea") {
        if (m >= 11 || m <= 2) return { code: "golden", short: "黃金季", label: "乾爽涼季", tip: "泰國全年最舒爽少雨時節，白日戶外與夜市都輕鬆。" };
        if (m >= 3 && m <= 5) return { code: "indoor", short: "避暑型", label: "熱季避暑型", tip: "日間高溫，優先安排冷氣商場、精品咖啡與傍晚活動。" };
        return { code: "rainy", short: "午後雷雨", label: "雨季午後陣雨", tip: "多為午後短時雷陣雨，彈性安排室內按摩與咖啡館即可。" };
      }
      if (["CTS", "HKD", "AKJ"].includes(dest)) {
        if (m >= 6 && m <= 9) return { code: "golden", short: "避暑黃金", label: "盛夏避暑黃金", tip: "北海道夏季乾爽不悶熱，是日本最理想的暑假避暑勝地。" };
        if (m === 12 || m <= 2) return { code: "cool", short: "雪國湯旅", label: "粉雪溫泉季", tip: "白雪配露天風呂極具氛圍，注意防滑鞋與防風外套。" };
        return { code: "golden", short: "舒爽好行", label: "春秋舒爽季", tip: "氣溫涼爽遊客較少，適合自駕慢遊。" };
      }
      if (["OKA", "ISG"].includes(dest)) {
        if ([3, 4, 5, 10, 11].includes(m)) return { code: "golden", short: "黃金季", label: "海島黃金季", tip: "海風宜人不酷熱，避開颱風高峰期最輕鬆。" };
        if (m === 6) return { code: "rainy", short: "梅雨留意", label: "沖繩梅雨季", tip: "6 月較易降雨，預留水族館與室內咖啡備案。" };
        if (m >= 7 && m <= 9) return { code: "indoor", short: "海泳防曬", label: "盛夏海泳型", tip: "海水最藍但須防曬並留意夏季颱風動態。" };
        return { code: "cool", short: "暖冬慢旅", label: "暖冬舒適", tip: "冬季約 18–21°C 少雨舒服，適合純放鬆慢遊。" };
      }
      if ([3, 4, 5, 10, 11].includes(m)) return { code: "golden", short: "黃金季", label: "春秋黃金季", tip: "氣溫乾爽舒適，庭園散策、溫泉與戶外體驗皆在巔峰。" };
      if (m === 6) return { code: "rainy", short: "梅雨微雨", label: "初夏梅雨季", tip: "6 月偶有細雨但氣溫溫和且繡球花盛開，排室內美術館超詩意。" };
      if (m >= 7 && m <= 9) return { code: "indoor", short: "避暑型", label: "盛夏室內避暑", tip: "正午偏熱，建議清晨逛戶外名園、中午轉進冷氣美術館與湯屋。" };
      return { code: "cool", short: "冬日暖湯", label: "晴冷溫泉季", tip: "晴冷少雨、能見度極佳，泡露天溫泉與品嚐冬季海鮮最對味。" };
    }

    function renderOpenJaw() {
      const combos = DASH.open_jaw || [];
      const sec = document.getElementById("openJawSection");
      if (!combos.length) { sec.style.display = "none"; return; }
      sec.style.display = "block";
      const units = STAY_TYPE === "homestay" ? 1 : ROOMS;
      document.getElementById("openJawGrid").innerHTML = combos.map(c => {
        const nightly = Math.round((c.avg_hotel * HOTEL_MULT) / 50) * 50;
        const estPkg = c.est_real_1p * PAX + nightly * 5 * units;
        return `<div class="card oj-card" onclick="inspectOpenJaw('${c.in_key}','${c.out_key}')">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span class="badge b-grad">${c.tag}</span>
            <span class="nums" style="font-size:0.75rem;color:var(--muted);">均機 ${fmtShort(c.est_real_1p)}/人</span>
          </div>
          <div class="serif" style="font-weight:700;font-size:0.96rem;">${c.title}</div>
          <div style="font-size:0.76rem;color:var(--ink-soft);">${c.desc}</div>
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:4px;padding-top:6px;border-top:1px dashed var(--border);">
            <span style="font-size:0.72rem;color:var(--muted);">${PAX}人 ${stayUnitLabel()}・5晚估</span>
            <strong class="nums" style="color:var(--teal);font-size:0.95rem;">${fmt(estPkg)}</strong>
          </div>
        </div>`;
      }).join("");
    }

    function inspectOpenJaw(kIn, kOut) {
      PINNED_KEYS = [kIn, kOut].filter(k => (DASH?.routes || []).some(r => r.key === k));
      renderList();
      renderCompareDock();
      if (PINNED_KEYS.length >= 2) openCompareModal();
      else selectRoute(kIn);
    }

    function toggleLocalExpenses() {
      INCLUDE_LOCAL = document.getElementById("chkLocalExp").checked;
      renderInspector();
    }

    function savePersonalNote() {
      if (!SELECTED_KEY) return;
      const tVal = document.getElementById("inpCustomTarget").value.trim();
      const nVal = document.getElementById("inpCustomNote").value.trim();
      if (!tVal && !nVal) delete CUSTOM_NOTES[SELECTED_KEY];
      else CUSTOM_NOTES[SELECTED_KEY] = { target: tVal ? Number(tVal) : "", note: nVal };
      try { localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(CUSTOM_NOTES)); } catch (_) {}
      const tag = document.getElementById("personalSavedTag");
      tag.style.opacity = "1";
      clearTimeout(window._noteTimer);
      window._noteTimer = setTimeout(() => { tag.style.opacity = "0"; }, 1200);
      renderList();
      renderChart();
    }

    function togglePin(key) {
      const idx = PINNED_KEYS.indexOf(key);
      if (idx >= 0) PINNED_KEYS.splice(idx, 1);
      else {
        if (PINNED_KEYS.length >= 3) PINNED_KEYS.shift();
        PINNED_KEYS.push(key);
      }
      renderList();
      renderCompareDock();
    }

    function clearPins() {
      PINNED_KEYS = [];
      closeCompareModal();
      renderList();
      renderCompareDock();
    }

    function renderCompareDock() {
      const dock = document.getElementById("compareDock");
      const routes = DASH?.routes || [];
      PINNED_KEYS = PINNED_KEYS.filter(k => routes.some(r => r.key === k));
      if (!PINNED_KEYS.length) {
        dock.style.display = "none";
        return;
      }
      dock.style.display = "flex";
      document.getElementById("dockCount").textContent = PINNED_KEYS.length;
      document.getElementById("dockChips").innerHTML = PINNED_KEYS.map(k => {
        const r = routes.find(x => x.key === k);
        return `<span class="dock-chip">${r.origin_name}➔${r.name} <button onclick="togglePin('${k}')">×</button></span>`;
      }).join("");
    }

    function openCompareModal() {
      if (!PINNED_KEYS.length) return;
      const routes = PINNED_KEYS.map(k => (DASH?.routes || []).find(r => r.key === k)).filter(Boolean);
      const stayWord = STAY_TYPE === "homestay" ? "1戶全家民宿" : `${ROOMS}房精品飯店`;
      document.getElementById("pkModalTitle").textContent = `候選行程並排 PK（${PAX}人・${stayWord}${INCLUDE_LOCAL ? "＋當地花費" : ""}）`;

      const pkgs = routes.map(r => calcRoutePackage(r, INCLUDE_LOCAL));
      const minPkg = Math.min(...pkgs.map(p => p.pkgTotal));

      document.getElementById("pkGrid").innerHTML = routes.map((r, idx) => {
        const p = pkgs[idx];
        const isBest = p.pkgTotal === minPkg && routes.length > 1;
        const city = CURATION?.cities?.[r.key];
        const l3 = city?.tiers?.L3?.[0];
        const l3Sched = l3 ? evaluateSpotScheduleJs(l3.rule, r.dep_date, r.ret_date) : null;
        const cli = r.climate || { code: "golden", label: "乾爽黃金季" };
        const hUrl = STAY_TYPE === "homestay" ? (r.hotel_family_url || r.hotel_url) : r.hotel_url;
        return `<div class="pk-col" style="${isBest ? 'border-color:var(--teal);box-shadow:0 0 0 2px var(--teal-soft);' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="route-iata">${r.origin} ✈ ${r.dest}</span>
            ${isBest ? '<span class="badge b-a">最省預算勝出</span>' : `<span class="badge b-${r.grade.toLowerCase()}">${r.grade}級 ${r.score}</span>`}
          </div>
          <div class="serif" style="font-size:1.12rem;font-weight:700;">${r.origin_name} ➔ ${r.name}</div>
          <div class="nums" style="font-size:1.38rem;font-weight:800;color:${r.grade === 'S' ? 'var(--terra)' : 'var(--teal)'};">${fmt(p.pkgTotal)}</div>
          <div style="font-size:0.74rem;color:var(--muted);margin-top:-4px;">人均 ${fmt(p.perPax)}・${r.nights}晚${stayUnitLabel()}</div>

          <div class="pk-kv"><span class="pk-k">出發檔期</span><strong class="nums">${r.dep_date.slice(5)}~${r.ret_date.slice(5)} (${r.trip_days}天)</strong></div>
          <div class="pk-kv"><span class="pk-k">請假 / 情景</span><strong>請${r.leave_days ?? "-"}天・${r.travel_window.short}</strong></div>
          ${r.school_conflict ? `<div class="pk-kv"><span class="pk-k">行事曆避雷</span><strong style="color:var(--terra);">⚠ ${r.school_conflict}</strong></div>` : ""}
          <div class="pk-kv"><span class="pk-k">氣候體感</span><span class="badge b-cli-${cli.code}">${cli.label}</span></div>
          <div class="pk-kv"><span class="pk-k">單人機票落地</span><strong class="nums">${fmt(r.real_cost)} (${r.airline})</strong></div>
          <div class="pk-kv"><span class="pk-k">住宿每晚</span><strong class="nums">${fmt(p.nightly)} (${r.hotel_source_label})</strong></div>
          <div class="pk-kv"><span class="pk-k">私房秘境</span><span style="text-align:right;font-size:0.74rem;">${l3 ? `${l3.name.split("（")[0]}<br><span class="sched-pill ${l3Sched.cls}">${l3Sched.text}</span>` : "一般航點"}</span></div>

          <div class="cta-row" style="margin-top:auto;padding-top:6px;">
            <a class="cta-btn cta-primary" href="${r.flight_url}" target="_blank" rel="noopener">查航班</a>
            <a class="cta-btn cta-secondary" href="${hUrl}" target="_blank" rel="noopener">${STAY_TYPE === "homestay" ? "挑民宿" : "挑飯店"}</a>
          </div>
        </div>`;
      }).join("");

      document.getElementById("pkModalBackdrop").style.display = "flex";
    }

    function closeCompareModal() {
      document.getElementById("pkModalBackdrop").style.display = "none";
    }

    let ATELIER_PILLAR = "restaurants";

    function switchAtelierPillar(pt) {
      ATELIER_PILLAR = pt;
      document.querySelectorAll("#atPillarTabs .pillar-tab").forEach(b => b.classList.toggle("active", b.dataset.pt === pt));
      renderAtelierPillarBody();
    }


    function renderAtelierPillarBody() {
      const city = CURATION?.cities?.[ACTIVE_CURATION_KEY];
      const box = document.getElementById("atPillarBody");
      if (!city || !box) return;
      const ck = ACTIVE_CURATION_KEY;

      if (ATELIER_PILLAR === "restaurants") {
        const rows = city.table_restaurants || [];
        box.innerHTML = `<div class="gourmet-table-wrap"><table class="gourmet-table">
          <thead><tr><th>嚴選餐廳</th><th>料理與指標</th><th>預約門檻</th><th>必點無雷主菜</th><th>快速動作</th></tr></thead>
          <tbody>${rows.map(r => `<tr>
            <td><strong>${escapeHtml(r.name)}</strong><div style="font-size:0.71rem;color:var(--muted);">${r.area || city.city_zh}</div></td>
            <td>${r.cuisine}<div style="margin-top:3px;"><span class="badge b-a">${r.badge}</span></div></td>
            <td><span class="badge ${/須|預約/.test(r.reserve) ? 'b-s' : 'b-window'}">${r.reserve}</span></td>
            <td>${r.must_order}</td>
            <td style="white-space:nowrap;">
              <a class="btn" style="padding:3px 7px;font-size:0.72rem;text-decoration:none;display:inline-block;margin-bottom:4px;" href="${gmapUrl(r.name + ' ' + city.city_zh)}" target="_blank" rel="noopener">地圖</a>
              <button class="btn" style="padding:3px 7px;font-size:0.72rem;" data-act="qa" data-args="${escapeHtml(JSON.stringify([`${ck}`,`day`,`${r.name}`,`美食`,`${(r.area||city.city_zh)}`,`${(r.must_order||'')}`]))}">＋行程</button>
            </td>
          </tr>`).join("")}</tbody>
        </table></div>`;
        return;
      }
      if (ATELIER_PILLAR === "shrines") {
        const list = city.shrines_sanctuary || [];
        box.innerHTML = `<div class="pillar-card-grid">${list.map(s => `<div class="pillar-card">
          <div class="pillar-card-top">
            <strong style="font-size:0.93rem;">${escapeHtml(s.name)}</strong>
            <span class="badge b-grad">${s.wish_tag}</span>
          </div>
          <div style="font-size:0.77rem;color:var(--ink-soft);">${s.vibe}</div>
          <div class="spot-tip">必買御守／結緣：${s.omamori}</div>
          <div style="font-size:0.73rem;color:var(--muted);">最佳靜心時段：${s.best_time}</div>
          <div style="font-size:0.74rem;color:var(--ink-soft);">${escapeHtml(s.note)}</div>
          <div style="display:flex;gap:6px;margin-top:auto;padding-top:4px;">
            <a class="btn" style="padding:4px 8px;font-size:0.73rem;text-decoration:none;" href="${gmapUrl(s.name + ' ' + city.city_zh)}" target="_blank" rel="noopener">Google 地圖</a>
            <button class="btn active" style="padding:4px 8px;font-size:0.73rem;" data-act="qa" data-args="${escapeHtml(JSON.stringify([`${ck}`,`day`,`${s.name}`,`景點`,`${escapeHtml(city.city_zh)}`,`必收御守：${s.omamori}`]))}">＋加入行程</button>
          </div>
        </div>`).join("")}</div>`;
        return;
      }
      if (ATELIER_PILLAR === "sake") {
        const list = city.local_sake || [];
        box.innerHTML = `<div class="pillar-card-grid">${list.map(j => `<div class="pillar-card">
          <div class="pillar-card-top">
            <strong style="font-size:0.92rem;">${escapeHtml(j.name)}</strong>
            <span class="badge b-b">${j.type}</span>
          </div>
          <div style="font-size:0.78rem;color:var(--ink-soft);">風味筆記：${j.flavor}</div>
          <div style="font-size:0.74rem;color:var(--teal);font-weight:600;">入手／小酌：${escapeHtml(j.where)}</div>
          <div style="margin-top:auto;padding-top:4px;">
            <button class="btn" style="padding:4px 9px;font-size:0.73rem;" data-act="qa" data-args="${escapeHtml(JSON.stringify([`${ck}`,`wish`,`${j.name}`,`購物`,`${escapeHtml(city.city_zh)}`,`${(j.where + '｜' + j.flavor)}`]))}">＋收入採買願望</button>
          </div>
        </div>`).join("")}</div>`;
        return;
      }
      const goods = city.lifestyle_goods || [];
      box.innerHTML = `<div class="pillar-card-grid">${goods.map(g => `<div class="pillar-card">
        <div class="pillar-card-top">
          <strong style="font-size:0.92rem;">${escapeHtml(g.name)}</strong>
          <span class="badge b-a">${g.category}</span>
        </div>
        <div style="font-size:0.78rem;color:var(--ink-soft);">${g.why}</div>
        <div style="font-size:0.74rem;color:var(--muted);">購買處：${escapeHtml(g.where)}</div>
        <div style="margin-top:auto;padding-top:4px;">
          <button class="btn" style="padding:4px 9px;font-size:0.73rem;" data-act="qa" data-args="${escapeHtml(JSON.stringify([`${ck}`,`wish`,`${g.name}`,`購物`,`${escapeHtml(city.city_zh)}`,`${(g.where + '｜' + g.why)}`]))}">＋收入採買願望</button>
        </div>
      </div>`).join("")}</div>`;
    }


    // ==========================================
    // v7.2 雙軌清倉引擎（FB/LINE 貼文秒解析 ＋ 月曆航司/席次/落地切換 ＋ 折扣碼效期與淨價試算）
    // ==========================================
    let CAL_VIEW_ON = false;
    let CAL_YEAR = 2026;
    let CAL_MONTH = 12;
    let CAL_AIRLINE = "ALL";
    let CAL_SHOW_REAL = true;

    const CLEARANCE_STORAGE_KEY = "rmq_clearance_deals_v6";
    const CLEARANCE_HIDDEN_KEY = "rmq_clearance_hidden_v851";
    const PROMO_STORAGE_KEY = "rmq_promos_v6";

    // Minimal offline fallback only; full defaults load dynamically from ./promos.json
    const PROMO_FALLBACK = [
      { id: "p6", brand: "KKday", label: "全站滿2500享92折", code: "KKJAYDI92", kind: "ticket", pct: 8, expires_at: "2027-03-31" },
      { id: "p7", brand: "KKday", label: "機票滿7000折300", code: "KKJAYP", kind: "flight", flat: 300, expires_at: "2027-03-31" }
    ];
    let DEFAULT_PROMOS = PROMO_FALLBACK.slice();
    let PROMOS_LOADED = false;

    let USER_CLEARANCE_DEALS = [];
    try { USER_CLEARANCE_DEALS = JSON.parse(localStorage.getItem(CLEARANCE_STORAGE_KEY) || "[]") || []; } catch (_) { USER_CLEARANCE_DEALS = []; }
    let HIDDEN_CLEARANCE_KEYS = [];
    try {
      const parsedHidden = JSON.parse(localStorage.getItem(CLEARANCE_HIDDEN_KEY) || "[]");
      HIDDEN_CLEARANCE_KEYS = Array.isArray(parsedHidden) ? parsedHidden.map(String) : [];
    } catch (_) { HIDDEN_CLEARANCE_KEYS = []; }

    let USER_PROMOS = null;
    let USER_PROMOS_CUSTOM = false;
    try { USER_PROMOS = JSON.parse(localStorage.getItem(PROMO_STORAGE_KEY) || "null"); } catch (_) { USER_PROMOS = null; }
    if (Array.isArray(USER_PROMOS) && USER_PROMOS.length) USER_PROMOS_CUSTOM = true;
    else USER_PROMOS = DEFAULT_PROMOS.slice();

    async function loadPromosData() {
      try {
        const res = await fetch("./promos.json?t=" + Date.now());
        if (res.ok) {
          const d = await res.json();
          if (Array.isArray(d.promos) && d.promos.length) {
            DEFAULT_PROMOS = d.promos;
            PROMOS_LOADED = true;
            if (!USER_PROMOS_CUSTOM) USER_PROMOS = DEFAULT_PROMOS.slice();
          }
        }
      } catch (_) {}
      renderPromoDrawer();
    }

    let PENDING_PARSED_DEALS = [];
    let CLEARANCE_HIDE_GROUP_TOUR = true;

    const CITY_DICT_V6 = [
      ["東京成田", "NRT", "jp", 4600], ["東京羽田", "HND", "jp", 4800], ["東京", "NRT", "jp", 4600], ["成田", "NRT", "jp", 4600], ["羽田", "HND", "jp", 4800],
      ["大阪關西", "KIX", "jp", 4200], ["大阪", "KIX", "jp", 4200], ["關西", "KIX", "jp", 4200],
      ["名古屋", "NGO", "jp", 3700], ["高松", "TAK", "jp", 3500], ["熊本", "KMJ", "jp", 3600],
      ["福岡", "FUK", "jp", 4100], ["北九州", "KKJ", "jp", 3300], ["大分", "OIT", "jp", 3900],
      ["小松", "KMQ", "jp", 3800], ["沖繩", "OKA", "jp", 4100], ["那霸", "OKA", "jp", 4100],
      ["石垣島", "ISG", "jp", 4500], ["石垣", "ISG", "jp", 4500], ["札幌", "CTS", "jp", 4300], ["北海道", "CTS", "jp", 4300],
      ["函館", "HKD", "jp", 3800], ["仙台", "SDJ", "jp", 3600], ["秋田", "AXT", "jp", 3300],
      ["岡山", "OKJ", "jp", 3400], ["佐賀", "HSG", "jp", 3300],
      ["峴港", "DAD", "sea", 3600], ["河內", "HAN", "sea", 3200], ["富國島", "PQC", "sea", 4200], ["芽莊", "CXR", "sea", 3400],
      ["曼谷", "BKK", "sea", 3600], ["清邁", "CNX", "sea", 3300],
      ["首爾", "ICN", "kr", 3900], ["釜山", "PUS", "kr", 3500],
      ["香港", "HKG", "sea", 4500], ["澳門", "MFM", "sea", 4200], ["新加坡", "SIN", "sea", 5200], ["吉隆坡", "KUL", "sea", 3200]
    ];

    const AIRLINE_DICT_V6 = [
      ["星宇航空", "星宇", true], ["星宇", "星宇", true], ["JX", "星宇", true],
      ["台灣虎航", "虎航", false], ["虎航", "虎航", false], ["IT", "虎航", false],
      ["長榮航空", "長榮", true], ["長榮", "長榮", true], ["BR", "長榮", true],
      ["中華航空", "華航", true], ["華航", "華航", true], ["CI", "華航", true],
      ["星悅航空", "星悅", true], ["星悅", "星悅", true],
      ["樂桃航空", "樂桃", false], ["樂桃", "樂桃", false], ["MM", "樂桃", false],
      ["捷星日本", "捷星", false], ["捷星", "捷星", false], ["GK", "捷星", false],
      ["酷航", "酷航", false], ["TR", "酷航", false],
      ["泰越捷", "泰越捷", false], ["越捷航空", "越捷", false], ["越捷", "越捷", false], ["VJ", "越捷", false],
      ["泰亞航", "泰亞航", false], ["亞航", "亞航", false], ["FD", "泰亞航", false], ["AK", "亞航", false],
      ["德威航空", "德威", false], ["德威", "德威", false], ["濟州航空", "濟州", false], ["真航空", "真航空", false], ["釜山航空", "釜山", false],
      ["韓亞航空", "韓亞", true], ["大韓航空", "大韓", true],
      ["日航", "日航", true], ["全日空", "ANA", true], ["國泰", "國泰", true]
    ];

    function getClearanceDealKey(d) {
      if (!d) return "";
      return `${d.dep_date || ""}_${d.origin || ""}_${d.dest || d.dest_name || ""}_${d.airline || ""}_${d.price || 0}_${d.deal_type || ""}`;
    }

    function getClearanceDealCreatedMs(d) {
      if (!d) return null;
      const raw = d.created_at || d.saved_at || d.parsed_at || d.updated_at;
      if (raw) {
        const ms = typeof raw === "number" ? raw : Date.parse(String(raw));
        if (Number.isFinite(ms)) return ms;
      }
      const m = String(d.id || "").match(/^clr_(\d{13})_/);
      if (m) return Number(m[1]);
      return null;
    }

    function isClearanceDealStale12h(d) {
      const ms = getClearanceDealCreatedMs(d);
      if (!ms) return false;
      return (Date.now() - ms) >= 12 * 3600 * 1000;
    }

    function isClearanceDealHidden(d) {
      if (!d) return false;
      const sig = getClearanceDealKey(d);
      return HIDDEN_CLEARANCE_KEYS.includes(sig) || (d.id && HIDDEN_CLEARANCE_KEYS.includes(String(d.id)));
    }

    function saveHiddenClearanceKeys() {
      try { localStorage.setItem(CLEARANCE_HIDDEN_KEY, JSON.stringify(HIDDEN_CLEARANCE_KEYS.slice(-150))); } catch (_) {}
    }

    function hideClearanceDealAsSoldOut(dealKey, dealId = "") {
      const k = String(dealKey || "").trim();
      const id = String(dealId || "").trim();
      if (k && !HIDDEN_CLEARANCE_KEYS.includes(k)) HIDDEN_CLEARANCE_KEYS.push(k);
      if (id && !HIDDEN_CLEARANCE_KEYS.includes(id)) HIDDEN_CLEARANCE_KEYS.push(id);
      saveHiddenClearanceKeys();
      if (PENDING_PARSED_DEALS.length) {
        PENDING_PARSED_DEALS = PENDING_PARSED_DEALS.filter(d => !isClearanceDealHidden(d));
        renderParsedClearancePreview(PENDING_PARSED_DEALS);
      }
      if (typeof renderClearanceCalendar === "function" && CAL_VIEW_ON) renderClearanceCalendar();
      if (APP_MODE === "overview" && typeof renderOverviewDashboard === "function") renderOverviewDashboard();
      if (typeof showToast === "function") showToast("已標記售罄並隱藏（本機記憶）");
    }

    function restoreHiddenClearanceDeals() {
      HIDDEN_CLEARANCE_KEYS = [];
      saveHiddenClearanceKeys();
      if (typeof renderClearanceCalendar === "function" && CAL_VIEW_ON) renderClearanceCalendar();
      if (APP_MODE === "overview" && typeof renderOverviewDashboard === "function") renderOverviewDashboard();
      if (typeof showToast === "function") showToast("已還原先前隱藏的清倉紀錄");
    }

    function getAllClearanceDeals() {
      const fromDash = Array.isArray(DASH?.clearance_deals) ? DASH.clearance_deals : [];
      const fromLive = Array.isArray(CLEARANCE_LIVE_DEALS) ? CLEARANCE_LIVE_DEALS : [];
      const merged = [...USER_CLEARANCE_DEALS, ...fromLive, ...fromDash];
      const seen = new Set();
      return merged.filter(d => {
        if (!d || isClearanceDealHidden(d)) return false;
        const sig = getClearanceDealKey(d);
        if (seen.has(sig)) return false;
        seen.add(sig);
        return true;
      });
    }

    function saveUserClearanceDeals() {
      try { localStorage.setItem(CLEARANCE_STORAGE_KEY, JSON.stringify(USER_CLEARANCE_DEALS)); } catch (_) {}
    }

    function toggleClearanceParser() {
      const p = document.getElementById("clearanceParserPanel");
      const btn = document.getElementById("parserToggleBtn");
      const isOpen = p.classList.toggle("active");
      btn.classList.toggle("active", isOpen);
      if (isOpen) document.getElementById("clearancePasteInput").focus();
    }

    async function pasteClipboardAndParseClearance() {
      const ta = document.getElementById("clearancePasteInput");
      const hintEl = document.getElementById("clrClipboardHint");
      const setHint = (msg, isWarn = false) => {
        if (!hintEl) return;
        hintEl.textContent = msg;
        hintEl.style.display = msg ? "block" : "none";
        hintEl.classList.toggle("is-warn", Boolean(isWarn));
      };
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") {
        if (ta) { ta.focus(); ta.select(); }
        setHint("此瀏覽器不支援自動讀取剪貼簿，請直接於上方輸入框貼上（長按或 Ctrl+V）後點「1 秒解析試算」。", true);
        if (typeof showToast === "function") showToast("請直接手動貼上文案後點「1 秒解析試算」", "warn");
        return;
      }
      try {
        const text = await navigator.clipboard.readText();
        if (!String(text || "").trim()) {
          if (ta) ta.focus();
          setHint("剪貼簿目前為空，請先複製 FB／LINE 清倉貼文後再試。", true);
          if (typeof showToast === "function") showToast("剪貼簿目前為空，請先複製貼文", "warn");
          return;
        }
        if (ta) ta.value = text;
        setHint("");
        previewParsedClearance();
        if (typeof showToast === "function") showToast("已讀取剪貼簿並完成 1 秒解析比價！");
      } catch (_) {
        if (ta) { ta.focus(); ta.select(); }
        setHint("瀏覽器未授權讀取剪貼簿：已自動聚焦輸入框，請直接長按或按 Ctrl+V 貼上後點「1 秒解析試算」。", true);
        if (typeof showToast === "function") showToast("未授權剪貼簿，請直接貼上文案再秒算", "warn");
      }
    }

    function toggleClearanceHideGroupTour(checked) {
      CLEARANCE_HIDE_GROUP_TOUR = typeof checked === "boolean" ? checked : !CLEARANCE_HIDE_GROUP_TOUR;
      if (PENDING_PARSED_DEALS.length) renderParsedClearancePreview(PENDING_PARSED_DEALS);
      if (APP_MODE === "overview" && typeof renderOverviewDashboard === "function") renderOverviewDashboard();
    }

    function fillSampleClearancePost(kind) {
      const ta = document.getElementById("clearancePasteInput");
      if (kind === "package") {
        ta.value = `【限時機酒套裝】01/23 中華航空 清邁6日自由行 含早含宿\n桃園出發 兩人一室 NT$ 18,911/人\n✅含稅 ✅含託運行李23kg ✅含5晚精選飯店與早餐`;
      } else if (kind === "single") {
        ta.value = `✈️搭星宇 東京5天機票 11800\n🚨限量6席 只賣到今天\n💵：11,800/席 📅：12/28\n老K清倉機票\n▶️去程 JX1800 桃園 10:00 ➔ 成田14:10\n▶️回程 JX801 成田 13:45 ➔ 桃園 16:50\n✅含稅 ✅含機上餐 均為現金價\n🎒含托運行李23公斤/件+手提行李7公斤\n🌟訂單一經確認無法退款、改期、換人`;
      } else if (kind === "openjaw") {
        ta.value = `12/09 虎航 | 大分進／佐賀出 5日 | IT750 / IT247 | 6999→4 | 含託運20kg+手提10kg\n11/26 虎航 | 小松進／名古屋出 5日 | IT252 / IT209 | 9888→2 | 含託運20kg`;
      } else if (kind === "compound") {
        ta.value = `✈️ 星宇航空 東京5天純機票（桃園出發・含託運23kg）\n15,999/席：2/08、2/09\n17,999/席：2/07\n去程 02:30 ➔ 06:40 紅眼班機｜現金價｜不可退改\n---\n【超值團體旅遊】團號 KR270118 首爾5日 韓亞航空 桃園出發\n01/18 NT$ 14,900/人｜不進人蔘、保密切結書、特色合菜景點全覽\n---\n01/05 越捷航空 | 台中峴港5日 | 6,999→3 | 現金價 不可退改`;
      } else {
        ta.value = `12/26 虎航 | 石垣島5日 | 4999→2\n12/26 華航 | 高雄高松6日 | 7999→8\n12/28 星宇航空 | 東京5日 | 11800→6\n12/31 樂桃 | 名古屋5日 | 9800→3\n12/31 長榮 | 小松5日 | 12800→8`;
      }
      previewParsedClearance();
    }

    function inferYearForMonthDay(m, d) {
      const now = new Date();
      let y = now.getFullYear();
      const cand = new Date(y, m - 1, d);
      const diffDays = (cand - now) / 86400000;
      if (diffDays < -30) y += 1;
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }

    function addDaysStr(ymd, add) {
      const dt = new Date(ymd + "T00:00:00");
      dt.setDate(dt.getDate() + add);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    }

    function computeClearanceRealCost(originCode, price, hasBag, tripDays = 6) {
      const bagCost = hasBag ? 0 : (PAX >= 5 ? Math.round((Number(DASH?.cost_model?.lcc_bag_5p_total) || 5800) / 5) : 2200);
      let transferCost = 0;
      if (originCode === "TPE") {
        const fuelToll = Number(DASH?.cost_model?.tpe_car_fuel_toll) || 1000;
        const parkPerDay = Number(DASH?.cost_model?.tpe_parking_per_day) || 150;
        const carTotal = fuelToll + (TPE_FREE_PARK ? 0 : parkPerDay * Math.max(Number(tripDays) || 6, 1));
        transferCost = Math.round(carTotal / Math.max(PAX, 1));
      } else if (originCode !== "RMQ") {
        transferCost = Math.round(2000 / Math.max(PAX, 1));
      }
      return { bagCost, transferCost, realCost: price + bagCost + transferCost };
    }

    function classifyClearanceDealType(chunk) {
      const s = String(chunk || "");
      if (/團體旅遊|跟團|團號|不進人蔘|不進購物|無購物站|保密切結書|合菜|導遊|領隊|拉車|走訪.{0,8}景點|保證出團|小費.{0,6}元\/天|團體行程/.test(s)) {
        return "group_tour";
      }
      if (/機酒|機加酒|自由行|含早|含宿|含\s*\d+\s*晚|飯店|兩人一室|2人一室|酒店/.test(s)) {
        return "flight_hotel";
      }
      return "flight_only";
    }

    function detectRedEyeFlight(chunk, timeSlots) {
      const s = String(chunk || "");
      if (/紅眼|凌晨機|午夜飛|\+1\b|隔日抵|跨日回/.test(s)) return true;
      for (const slot of (timeSlots || [])) {
        const m = String(slot).match(/^(\d{1,2}):(\d{2})➔(\d{1,2}):(\d{2})$/);
        if (m) {
          const outH = Number(m[1]), arrH = Number(m[3]);
          if (outH < 5) return true;
          if (outH >= 22 && arrH < 6) return true;
        }
      }
      return false;
    }

    function _extractCompoundPriceDatePairs(chunk) {
      const pairs = [];
      const lines = String(chunk || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      for (const line of lines) {
        const cleanedLine = line.replace(/[A-Z]{2}\d{3,4}/gi, " ").replace(/\d{1,2}:\d{2}/g, " ").replace(/202\d/g, " ");
        // Pattern A: "15,999/席：2/08、2/09" or "$15,999：2/08, 2/09"
        const mA = cleanedLine.match(/(?:NT\$|\$)?\s*(\d{1,2},?\d{3,4})\s*(?:元|\/[席人位])?\s*[：:]\s*(.+)$/);
        if (mA) {
          const p = Number(mA[1].replace(/,/g, ""));
          const dates = [...mA[2].matchAll(/(\d{1,2})\/(\d{1,2})/g)].map(dm => inferYearForMonthDay(Number(dm[1]), Number(dm[2])));
          if (p >= 2500 && p <= 65000 && dates.length) {
            dates.forEach(d => pairs.push({ depDate: d, price: p }));
            continue;
          }
        }
        // Pattern B: "2/08、2/09 ... 15,999" (multi-dates on one line with a single price)
        const datesB = [...cleanedLine.matchAll(/(\d{1,2})\/(\d{1,2})/g)].map(dm => inferYearForMonthDay(Number(dm[1]), Number(dm[2])));
        if (datesB.length >= 2) {
          const pm = [...cleanedLine.matchAll(/(?:NT\$|\$|：|:|\s|^)(\d{1,2},?\d{3,4})(?=\s|元|\/|→|-|$)/g)]
            .map(x => Number(x[1].replace(/,/g, "")))
            .filter(v => v >= 2500 && v <= 65000);
          if (pm.length) {
            const p = Math.min(...pm);
            datesB.forEach(d => pairs.push({ depDate: d, price: p }));
          }
        }
      }
      // Deduplicate exact (depDate, price)
      const seen = new Set();
      return pairs.filter(x => {
        const k = `${x.depDate}_${x.price}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    }

    function parseClearanceText(rawText) {
      const text = (rawText || "").trim();
      if (!text) return [];
      // Support multiple posts separated by horizontal rule "---"
      const postBlocks = /\n\s*---+\s*\n/.test(text)
        ? text.split(/\n\s*---+\s*\n/).map(s => s.trim()).filter(Boolean)
        : [text];

      const chunks = [];
      for (const blk of postBlocks) {
        const lines = blk.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const batchLines = lines.filter(l => /\d{1,2}\/\d{1,2}/.test(l) && /\|/.test(l) && /\d{4,5}/.test(l));
        if (batchLines.length >= 2) chunks.push(...batchLines);
        else chunks.push(blk);
      }

      const out = [];

      for (const chunk of chunks) {
        const dayM = chunk.match(/(\d+)\s*[天日]/);
        const tripDays = dayM ? Math.max(2, Math.min(14, Number(dayM[1]))) : 5;

        let airline = "直飛航空", airlineShort = "航空", isFsc = false;
        for (const [kw, shortName, fscFlag] of AIRLINE_DICT_V6) {
          if (chunk.toUpperCase().includes(kw.toUpperCase())) {
            airline = kw.length <= 2 ? shortName + "航空" : kw;
            airlineShort = shortName;
            isFsc = fscFlag;
            break;
          }
        }

        let originCode = "TPE", originName = "桃園";
        if (/台中|清泉崗|RMQ/.test(chunk)) { originCode = "RMQ"; originName = "台中"; }
        else if (/高雄|小港|KHH/.test(chunk)) { originCode = "KHH"; originName = "高雄"; }
        else if (/台南|TNN/.test(chunk)) { originCode = "TNN"; originName = "台南"; }
        else if (/松山|TSA/.test(chunk)) { originCode = "TSA"; originName = "松山"; }

        let destName = "日本", destCode = "TYO", region = "jp", hotelBase = 4000;
        let retDestName = "", retDestCode = "", isOpenJaw = false;
        const ojMatch = chunk.match(/([\u4e00-\u9fff]{2,4})進[／/、\s➔→-]*([\u4e00-\u9fff]{2,4})出/);
        if (ojMatch) {
          const inHit = CITY_DICT_V6.find(([cn]) => ojMatch[1].includes(cn) || cn.includes(ojMatch[1]));
          const outHit = CITY_DICT_V6.find(([cn]) => ojMatch[2].includes(cn) || cn.includes(ojMatch[2]));
          if (inHit) { [destName, destCode, region, hotelBase] = inHit; }
          if (outHit && outHit[1] !== destCode) {
            retDestName = outHit[0]; retDestCode = outHit[1]; isOpenJaw = true;
            hotelBase = Math.round((hotelBase + outHit[3]) / 100) * 50;
          }
        } else {
          for (const [cname, iata, reg, hb] of CITY_DICT_V6) {
            if (chunk.includes(cname)) {
              destName = cname; destCode = iata; region = reg; hotelBase = hb;
              break;
            }
          }
        }

        // Seats left: 限量6席 / 剩2席 / →6 / -6
        let seats = null;
        const sm1 = chunk.match(/(?:限量|剩餘|僅剩|剩)\s*(\d{1,2})\s*[席位張]/);
        const sm2 = chunk.match(/\d{4,5}\s*(?:→|➔|->|-)\s*(\d{1,2})(?:\b|$)/);
        if (sm1) seats = Number(sm1[1]);
        else if (sm2) seats = Number(sm2[1]);

        // Flight numbers & time slots
        const flNums = [...chunk.matchAll(/\b([A-Z]{2}\d{3,4})\b/g)].map(m => m[1]);
        const timeSlots = [...chunk.matchAll(/(\d{1,2}:\d{2})\s*(?:➔|→|->|~|-)\s*[^\d\n]{0,4}(\d{1,2}:\d{2})/g)]
          .map(m => `${m[1]}➔${m[2]}`);

        const dealType = classifyClearanceDealType(chunk);
        const isPackage = dealType !== "flight_only";
        const doubleRoomPkg = isPackage && /兩人一室|2人一室|雙人房/.test(chunk);
        const hasBagMention = /(?:托運|託運|行李)\s*\d+\s*(?:公斤|kg)/i.test(chunk) || /含行李|含託運|含托運/.test(chunk);
        const hasBag = isFsc || isPackage || hasBagMention;
        const nonRefund = /無法退款|不可退|無法退改|改期、換人|不可改期|不可退改/.test(chunk);
        const cashOnly = /現金價|限現金/.test(chunk);
        const todayOnly = /只賣到今天|限今日|今日止/.test(chunk);
        const isRedEye = detectRedEyeFlight(chunk, timeSlots);

        // Check compound multi-price x multi-date pairs first
        let priceDatePairs = !/\|/.test(chunk) ? _extractCompoundPriceDatePairs(chunk) : [];
        if (!priceDatePairs.length) {
          const dm = chunk.match(/(\d{1,2})\/(\d{1,2})/);
          if (!dm) continue;
          const depDate = inferYearForMonthDay(Number(dm[1]), Number(dm[2]));
          const cleanedForPrice = chunk
            .replace(/[A-Z]{2}\d{3,4}/gi, " ")
            .replace(/\d{1,2}:\d{2}/g, " ")
            .replace(/202\d/g, " ");
          const priceMatches = [...cleanedForPrice.matchAll(/(?:NT\$|\$|：|:|\||\s|^)(\d{1,2},?\d{3,4})(?=\s|元|\/|→|-|$)/g)]
            .map(m => Number(m[1].replace(/,/g, "")))
            .filter(v => v >= 2500 && v <= 65000);
          if (!priceMatches.length) continue;
          priceDatePairs = [{ depDate, price: Math.min(...priceMatches) }];
        }

        const bocaAlert = getBocaAlertForDest(destCode);

        for (const pair of priceDatePairs) {
          const depDate = pair.depDate;
          const price = pair.price;
          const retDate = addDaysStr(depDate, tripDays - 1);
          const cost = computeClearanceRealCost(originCode, price, hasBag, tripDays);
          const leadDays = Math.round((new Date(depDate + "T00:00:00") - new Date().setHours(0, 0, 0, 0)) / 86400000);
          const visaCheck = evaluateVisaReadiness(destCode, depDate);

          out.push({
            id: "clr_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
            source: "clearance",
            deal_type: dealType,
            is_package: isPackage,
            double_room_pkg: doubleRoomPkg,
            is_redeye: isRedEye,
            origin: originCode,
            origin_name: originName,
            dest: destCode,
            dest_name: destName,
            ret_dest: retDestCode,
            ret_dest_name: retDestName,
            is_open_jaw: isOpenJaw,
            region,
            airline,
            airline_short: airlineShort,
            flight_nos: flNums.join(" / "),
            time_slot: timeSlots.join(" ｜ "),
            dep_date: depDate,
            ret_date: retDate,
            trip_days: tripDays,
            nights: Math.max(tripDays - 1, 1),
            lead_days: leadDays,
            price,
            bag_cost: cost.bagCost,
            transfer_cost: cost.transferCost,
            real_cost: cost.realCost,
            has_bag: hasBag,
            seats,
            hotel_price: hotelBase,
            non_refund: nonRefund,
            cash_only: cashOnly,
            today_only: todayOnly,
            visa_status: visaCheck.status,
            boca_level: bocaAlert.level,
            created_at: new Date().toISOString(),
            raw_excerpt: chunk.slice(0, 140)
          });
        }
      }
      return out;
    }

    function _findMatchingDiyRouteForDeal(d) {
      const routes = DASH?.routes || [];
      const aliases = _destAliasSet(d.dest);
      return routes.find(r => r.origin === d.origin && (aliases.has(r.dest) || r.name === d.dest_name)) || null;
    }

    function _parseYmdDayNum(ymd) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd || ""))) return null;
      return Math.floor(Date.parse(ymd + "T00:00:00Z") / 86400000);
    }

    function _destAliasSet(code) {
      const c = String(code || "").toUpperCase();
      if (["TYO", "NRT", "HND"].includes(c)) return new Set(["TYO", "NRT", "HND"]);
      return new Set([c]);
    }

    function _getClearanceLccBagUnit(pax = PAX) {
      const cm = DASH?.cost_model || {};
      if (pax >= 5) return Math.round((Number(cm.lcc_bag_5p_total) || 5800) / 5);
      return Number(cm.lcc_baggage ?? 2200) || 2200;
    }

    function compareClearanceAgainstScan(deal) {
      const lccBag = _getClearanceLccBagUnit(PAX);
      const clrBag = deal.has_bag ? 0 : lccBag;
      const clrPerPax = (Number(deal.price) || 0) + clrBag;
      const clrBagLabel = deal.has_bag
        ? (deal.is_package ? "含託運／宿" : "含託運")
        : (PAX >= 5 ? `5人共享+$${clrBag.toLocaleString()}` : `+行李$${clrBag.toLocaleString()}`);

      const aliases = _destAliasSet(deal.dest);
      const candidates = [];
      const seenCand = new Set();
      const pushCand = (c) => {
        if (!c || !(c.perPax > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(c.depDate || "")) return;
        const sig = `${c.depDate}_${c.retDate}_${c.airline}_${c.perPax}_${c.isFsc ? 1 : 0}`;
        if (seenCand.has(sig)) return;
        seenCand.add(sig);
        candidates.push(c);
      };

      const cm = DASH?.cost_model || {};
      const tpeFuel = Number(cm.tpe_car_fuel_toll) || 1000;
      const tpePark = Number(cm.tpe_parking_per_day) || 150;

      // Pool 1: forward_calendar.json (6-month multi-date scanned points)
      const fcRoutes = FORWARD_CAL?.routes || {};
      Object.values(fcRoutes).forEach(rt => {
        if (!rt || rt.origin !== deal.origin || !aliases.has(String(rt.dest || "").toUpperCase())) return;
        (rt.points || []).forEach(pt => {
          const td = Math.max(Number(pt.td) || 5, 1);
          const retDate = /^\d{4}-\d{2}-\d{2}$/.test(pt.r || "") ? pt.r : addDaysStr(pt.d, td - 1);
          if (Number(pt.p) > 0) {
            const isFsc = !!pt.fsc;
            const bag = isFsc ? 0 : lccBag;
            pushCand({
              depDate: pt.d,
              retDate,
              tripDays: td,
              airline: pt.al || (isFsc ? "傳統航空" : "廉價航空"),
              isFsc,
              perPax: Math.round(Number(pt.p) + bag),
              bagLabel: isFsc ? "含託運" : (PAX >= 5 ? `廉航共享+$${bag.toLocaleString()}` : `廉航+行李$${bag.toLocaleString()}`)
            });
          }
          if (!pt.fsc && Number(pt.fp) > 0 && pt.fal) {
            const backendTpe2p = rt.origin === "TPE" ? Math.round((tpeFuel + tpePark * td) / 2) : 0;
            const fscPerPax = Math.round(Number(pt.fp) - backendTpe2p);
            if (fscPerPax > 0) {
              pushCand({
                depDate: pt.d,
                retDate,
                tripDays: td,
                airline: pt.fal,
                isFsc: true,
                perPax: fscPerPax,
                bagLabel: "含託運"
              });
            }
          }
        });
      });

      // Pool 2: dashboard_data.json main scan snapshot (including best_fsc_quote)
      (DASH?.routes || []).forEach(r => {
        if (!r || r.origin !== deal.origin || !aliases.has(String(r.dest || "").toUpperCase())) return;
        const td = Math.max(Number(r.trip_days) || 5, 1);
        if (Number(r.price) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(r.dep_date || "")) {
          const isFsc = !!r.is_fsc;
          const bag = isFsc ? 0 : getRouteBagUnit(r, PAX);
          pushCand({
            depDate: r.dep_date,
            retDate: r.ret_date || addDaysStr(r.dep_date, td - 1),
            tripDays: td,
            airline: r.airline || (isFsc ? "傳統航空" : "廉價航空"),
            isFsc,
            perPax: Math.round(Number(r.price) + bag),
            bagLabel: isFsc ? "含託運" : (PAX >= 5 ? `廉航共享+$${bag.toLocaleString()}` : `廉航+行李$${bag.toLocaleString()}`)
          });
        }
        const fq = r.best_fsc_quote;
        if (fq && Number(fq.price) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(fq.dep_date || "")) {
          const ftd = Math.max(Number(fq.trip_days) || td, 1);
          pushCand({
            depDate: fq.dep_date,
            retDate: fq.ret_date || addDaysStr(fq.dep_date, ftd - 1),
            tripDays: ftd,
            airline: fq.airline || "傳統航空",
            isFsc: true,
            perPax: Math.round(Number(fq.price)),
            bagLabel: "含託運"
          });
        }
      });

      const dealDepN = _parseYmdDayNum(deal.dep_date);
      const dealRetN = _parseYmdDayNum(deal.ret_date) ?? (dealDepN != null ? dealDepN + (Number(deal.trip_days) || 5) - 1 : null);
      const dealMonth = String(deal.dep_date || "").slice(0, 7);
      const dealDays = Math.max(Number(deal.trip_days) || 5, 1);

      const pickLowest = (arr) => arr.slice().sort((a, b) => a.perPax - b.perPax)[0] || null;

      let chosen = null;
      let matchTier = "avg";
      let matchLabel = "無對應原掃描紀錄";

      if (candidates.length && dealDepN != null) {
        const tier1 = candidates.filter(c => {
          const cDepN = _parseYmdDayNum(c.depDate);
          const cRetN = _parseYmdDayNum(c.retDate) ?? (cDepN != null ? cDepN + c.tripDays - 1 : null);
          if (cDepN == null || cRetN == null) return false;
          const overlap = cDepN <= dealRetN && dealDepN <= cRetN;
          const nearDep = Math.abs(cDepN - dealDepN) <= 3;
          const nearLen = Math.abs(c.tripDays - dealDays) <= 2;
          return (overlap || nearDep) && nearLen;
        });
        if (tier1.length) {
          chosen = pickLowest(tier1);
          matchTier = "overlap";
          matchLabel = "同區間";
        }
      }

      if (!chosen && candidates.length && /^\d{4}-\d{2}$/.test(dealMonth)) {
        const tier2 = candidates.filter(c => c.depDate.slice(0, 7) === dealMonth);
        if (tier2.length) {
          chosen = pickLowest(tier2);
          matchTier = "month";
          matchLabel = "同月最低";
        }
      }

      if (!chosen && candidates.length) {
        chosen = pickLowest(candidates);
        matchTier = "route";
        matchLabel = "同航線跨月參考";
      }

      if (chosen) {
        return {
          refType: "scan",
          matchTier,
          matchLabel,
          clrPerPax,
          clrBag,
          clrBagLabel,
          refPrice: chosen.perPax,
          diff: Math.round(clrPerPax - chosen.perPax),
          refAirline: chosen.airline,
          refDates: `${chosen.depDate.slice(5)}~${chosen.retDate.slice(5)}(${chosen.tripDays}天)`,
          refBagLabel: chosen.bagLabel
        };
      }

      const routeKey = deal.origin === "RMQ" ? deal.dest : `${deal.origin}_${deal.dest}`;
      const sameOriginRoute = (DASH?.routes || []).find(r => r.key === routeKey);
      const anyDestRoute = (DASH?.routes || []).find(r => aliases.has(String(r.dest || "").toUpperCase()));
      const avgVal = Math.round(
        Number(sameOriginRoute?.real_market) ||
        Number(sameOriginRoute?.fsc_benchmark) ||
        FSC_BENCH_FALLBACK[routeKey] ||
        FSC_BENCH_FALLBACK["TPE_" + deal.dest] ||
        FSC_BENCH_FALLBACK[deal.dest] ||
        Number(anyDestRoute?.real_market) ||
        (deal.region === "jp" ? 12500 : (deal.region === "kr" ? 11000 : 10500))
      );
      return {
        refType: "avg",
        matchTier: "avg",
        matchLabel: "無對應原掃描紀錄",
        clrPerPax,
        clrBag,
        clrBagLabel,
        refPrice: avgVal,
        diff: Math.round(clrPerPax - avgVal),
        refAirline: "",
        refDates: "",
        refBagLabel: ""
      };
    }

    function buildClearanceCompareBarHtml(deal, cmp) {
      const diff = Math.round(cmp.diff);
      const absDiff = Math.abs(diff).toLocaleString();
      const deltaTxt = diff < 0 ? `省 NT$ ${absDiff}` : (diff > 0 ? `貴 NT$ ${absDiff}` : "持平");
      const dealType = deal.deal_type || (deal.is_package ? "flight_hotel" : "flight_only");
      const flags = [];
      if (deal.is_open_jaw) flags.push("不同點參考");
      if (dealType === "group_tour") flags.push("團體旅遊");
      else if (deal.is_package) flags.push("機酒已含宿");
      const flagSuffix = flags.length ? `・${flags.join("・")}` : "";

      if (cmp.refType === "scan") {
        const tone = diff < 0 ? "is-save" : (diff > 0 ? "is-more" : "is-even");
        return `<div class="clr-compare-bar ${tone} nums" data-cmp-tier="${cmp.matchTier}">
          <span class="clr-cmp-lead">vs 原掃描最低價（${deltaTxt}）</span>
          <span class="clr-cmp-meta">${escapeHtml(cmp.matchLabel)}｜${escapeHtml(cmp.refAirline)} ${fmt(cmp.refPrice)}・${escapeHtml(cmp.refDates)}・${escapeHtml(cmp.refBagLabel)}${flagSuffix}</span>
        </div>`;
      }
      return `<div class="clr-compare-bar is-avg nums" data-cmp-tier="avg">
        <span class="clr-cmp-lead">vs 均價（${deltaTxt}）</span>
        <span class="clr-cmp-meta">均價 ${fmt(cmp.refPrice)}・無對應原掃描紀錄${flagSuffix}</span>
      </div>`;
    }

    function previewParsedClearance() {
      const raw = document.getElementById("clearancePasteInput").value;
      const parsed = parseClearanceText(raw);
      PENDING_PARSED_DEALS = parsed;
      renderParsedClearancePreview(parsed);
    }

    function renderParsedClearancePreview(parsed) {
      const box = document.getElementById("parsedPreviewBox");
      if (!box) return;
      if (!parsed.length) {
        box.innerHTML = `<div class="parsed-card" style="color:var(--terra);">未偵測到有效「日期(MM/DD)＋金額」組合，請確認貼文包含出發日與票價。</div>`;
        return;
      }
      const groupCount = parsed.filter(d => (d.deal_type || "flight_only") === "group_tour").length;
      const visible = CLEARANCE_HIDE_GROUP_TOUR
        ? parsed.filter(d => (d.deal_type || "flight_only") !== "group_tour")
        : parsed;

      const filterBar = groupCount > 0 ? `<div class="clr-filter-strip">
        <label class="tpe-park-toggle" style="margin:0;">
          <input type="checkbox" id="chkHideGroupTour" ${CLEARANCE_HIDE_GROUP_TOUR ? "checked" : ""} onchange="toggleClearanceHideGroupTour(this.checked)" />
          <span>隱藏團體旅遊（已偵測 ${groupCount} 筆跟團）</span>
        </label>
        <span style="font-size:0.71rem;color:var(--muted);">共解析 ${parsed.length} 筆・目前顯示 ${visible.length} 筆</span>
      </div>` : "";

      const stayWord = STAY_TYPE === "homestay" ? "1戶民宿" : `${ROOMS}房`;
      const units = STAY_TYPE === "homestay" ? 1 : ROOMS;
      const cardsHtml = visible.length ? visible.map(d => {
        const tier = getHotelTierConfig(HOTEL_TIER, STAY_TYPE, PAX);
        const nightly = Math.max(Math.round((d.hotel_price * tier.mult) / 50) * 50, tier.floor);
        const dynCost = computeClearanceRealCost(d.origin, d.price, d.has_bag, d.trip_days);
        const cmp = compareClearanceAgainstScan(d);
        const compareBarHtml = buildClearanceCompareBarHtml(d, cmp);
        const dealType = d.deal_type || (d.is_package ? "flight_hotel" : "flight_only");
        const dealTypeLabel = dealType === "group_tour" ? "團體旅遊" : (dealType === "flight_hotel" ? "機酒自由行" : "純機票");
        const visaGate = evaluateVisaReadiness(d.dest, d.dep_date);
        const boca = getBocaAlertForDest(d.dest);

        const postPkgTotal = d.is_package
          ? dynCost.realCost * PAX
          : dynCost.realCost * PAX + nightly * d.nights * units;

        let pkgRefereeHtml = "";
        if (dealType === "flight_hotel") {
          const matched = _findMatchingDiyRouteForDeal(d);
          let diyTotal = 0;
          let diyLabel = "同航點均價自組推估";
          if (matched) {
            const mp = calcRoutePackage(matched);
            diyTotal = mp.pkgTotal;
            diyLabel = `戰情室 ${matched.origin_name}➔${matched.name}(${matched.airline})`;
          } else {
            const tpeAll = d.origin === "TPE"
              ? ((Number(DASH?.cost_model?.tpe_car_fuel_toll) || 1000) + (TPE_FREE_PARK ? 0 : (Number(DASH?.cost_model?.tpe_parking_per_day) || 150) * d.trip_days))
              : 0;
            diyTotal = cmp.refPrice * PAX + tpeAll + nightly * d.nights * units;
          }
          const pkgDiff = postPkgTotal - diyTotal;
          const isWin = pkgDiff <= -300;
          pkgRefereeHtml = isWin
            ? `<div class="referee-verdict is-win">✅ 機酒已含宿・整包比自組省約 NT$ ${Math.abs(Math.round(pkgDiff)).toLocaleString()}（建議直接問位）<span style="font-weight:500;opacity:0.85;">｜對標：${escapeHtml(diyLabel)} 自組 ${fmt(diyTotal)}</span></div>`
            : `<div class="referee-verdict is-skip">⚠️ 機酒已含宿・整包較自組貴 NT$ ${Math.max(0, Math.round(pkgDiff)).toLocaleString()}（建議略過）<span style="font-weight:500;opacity:0.85;">｜對標：${escapeHtml(diyLabel)} 自組 ${fmt(diyTotal)}</span></div>`;
        }

        const splitWarn = (PAX >= 5 && d.is_package)
          ? `<div class="referee-warn">⚠️ 5 人家庭提醒：此貼文多為兩人一室計價，5 人需留意拆房（2＋3 人房或單人房差）與加床費風險！</div>`
          : "";

        const risks = [];
        if (d.is_redeye) risks.push("紅眼班機");
        if (d.non_refund) risks.push("不可退改");
        if (d.cash_only) risks.push("現金價");
        if (d.today_only) risks.push("只賣今天");
        if (!d.has_bag) risks.push("廉航未含託運");

        const seatTxt = d.seats != null
          ? `<span class="clr-seat-inline ${d.seats <= 3 ? 'is-hot' : ''}">剩 ${d.seats} 席</span>`
          : "";
        const routeTypeTxt = [dealTypeLabel, d.is_open_jaw ? "A進B出" : ""].filter(Boolean).join("・");
        const transferSub = dynCost.transferCost
          ? `另計${d.origin_name}自駕分攤 +$${dynCost.transferCost.toLocaleString()}/人（含接駁 ${fmt(dynCost.realCost)}/人）`
          : "台中直飛免北上";

        const visaCls = visaGate.status === "visa_urgent" ? "b-s" : (visaGate.status === "visa_advance" ? "b-visa-warn" : "b-a");
        const bocaHtml = boca.visible
          ? `<span class="badge b-boca-${boca.level}" title="${escapeHtml(boca.summary)}">⚠ ${escapeHtml(boca.label)}</span>`
          : "";

        return `<div class="parsed-card ${dealType === 'group_tour' ? 'is-group-tour' : ''}" data-clearance-source="clearance" data-deal-type="${dealType}" data-visa-status="${visaGate.status}">
          <div class="clr-card-head">
            <div class="clr-card-title">
              <span class="badge b-clr-src">清倉秒算</span>
              <strong>${escapeHtml(d.origin_name)}(${escapeHtml(d.origin)}) ➔ ${d.is_open_jaw ? `${escapeHtml(d.dest_name)}進/${escapeHtml(d.ret_dest_name)}出` : escapeHtml(d.dest_name)}</strong>
              <span class="clr-card-al">${escapeHtml(d.airline)}${d.flight_nos ? ` (${escapeHtml(d.flight_nos)})` : ""}・${escapeHtml(routeTypeTxt)}</span>
            </div>
            <div class="clr-card-right nums">${d.dep_date.slice(5)}~${d.ret_date.slice(5)}・${d.trip_days}天${seatTxt ? `・${seatTxt}` : ""}</div>
          </div>
          <div class="clr-card-price-row nums">
            <span>單人含行李落地 <strong style="color:var(--terra);font-size:0.9rem;">${fmt(cmp.clrPerPax)}/人</strong> <span style="color:var(--muted);">（票面 ${fmt(d.price)}・${escapeHtml(cmp.clrBagLabel)}）</span></span>
            <span style="color:var(--teal);font-weight:700;">${PAX}人${d.is_package ? (dealType === "group_tour" ? "團費總計" : "機酒套裝總計") : `${stayWord}機酒估`} ${fmt(postPkgTotal)}</span>
          </div>
          <div class="clr-card-subline nums" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span>${escapeHtml(transferSub)}</span>
            <span class="badge ${visaCls}" title="${escapeHtml(visaGate.detail)}">${escapeHtml(visaGate.label)}</span>
            ${bocaHtml}
          </div>
          ${compareBarHtml}
          ${pkgRefereeHtml}
          ${splitWarn}
          ${d.time_slot ? `<div style="font-size:0.72rem;color:var(--ink-soft);margin-top:4px;">時刻：${escapeHtml(d.time_slot)}</div>` : ""}
          ${risks.length ? `<div style="font-size:0.72rem;color:var(--terra);margin-top:3px;font-weight:700;">條件／防雷：${risks.join("・")}</div>` : ""}
        </div>`;
      }).join("") : `<div class="parsed-card" style="color:var(--muted);">所有解析項目皆為團體旅遊，已依設定隱藏；取消勾選上方「隱藏團體旅遊」即可檢視。</div>`;

      box.innerHTML = filterBar + cardsHtml + `
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
          <button class="btn active" onclick="commitParsedClearance()">寫入清艙月曆（共 ${visible.length} 筆）</button>
        </div>`;
    }

    function commitParsedClearance() {
      const nowIso = new Date().toISOString();
      const toSave = (CLEARANCE_HIDE_GROUP_TOUR
        ? PENDING_PARSED_DEALS.filter(d => (d.deal_type || "flight_only") !== "group_tour")
        : PENDING_PARSED_DEALS).map(d => ({ ...d, created_at: d.created_at || nowIso }));
      if (!toSave.length) {
        if (typeof showToast === "function") showToast("目前沒有可寫入的非跟團清倉項目", "warn");
        return;
      }
      USER_CLEARANCE_DEALS = [...toSave, ...USER_CLEARANCE_DEALS].slice(0, 60);
      saveUserClearanceDeals();
      const first = toSave[0];
      CAL_YEAR = Number(first.dep_date.slice(0, 4));
      CAL_MONTH = Number(first.dep_date.slice(5, 7));
      PENDING_PARSED_DEALS = [];
      document.getElementById("parsedPreviewBox").innerHTML = "";
      document.getElementById("clearancePasteInput").value = "";
      document.getElementById("clearanceParserPanel").classList.remove("active");
      document.getElementById("parserToggleBtn").classList.remove("active");
      if (!CAL_VIEW_ON) toggleCalView();
      else renderClearanceCalendar();
      if (APP_MODE === "overview" && typeof renderOverviewDashboard === "function") renderOverviewDashboard();
    }

    function inspectClearanceDeal(dealId) {
      const d = getAllClearanceDeals().find(x => x.id === dealId);
      if (!d) return;
      const stayWord = STAY_TYPE === "homestay" ? "1戶全家民宿" : `${ROOMS}房精品飯店`;
      const units = STAY_TYPE === "homestay" ? 1 : ROOMS;
      const tier = getHotelTierConfig(HOTEL_TIER, STAY_TYPE, PAX);
      const nightly = Math.max(Math.round((d.hotel_price * tier.mult) / 50) * 50, tier.floor);
      const dynCost = computeClearanceRealCost(d.origin, d.price, d.has_bag, d.trip_days);
      const cmp = compareClearanceAgainstScan(d);
      const compareBarHtml = buildClearanceCompareBarHtml(d, cmp);
      const pkg = d.is_package
        ? dynCost.realCost * PAX
        : dynCost.realCost * PAX + nightly * d.nights * units;
      const isUserOwned = USER_CLEARANCE_DEALS.some(x => x.id === dealId);
      const isStale12h = isClearanceDealStale12h(d);
      const dealKey = getClearanceDealKey(d);
      const risks = [];
      if (d.non_refund) risks.push("訂單確認後無法退款／改期／換人");
      if (d.cash_only) risks.push("現金價（注意刷卡手續費）");
      if (d.today_only) risks.push("限時快閃（只賣今天）");
      if (!d.has_bag) risks.push(`廉航票價未明列託運行李，已自動加計 $${cmp.clrBag.toLocaleString()}/人`);

      openStudioModal(`清倉秒算剖析｜${d.origin_name}➔${d.is_open_jaw ? `${d.dest_name}進/${d.ret_dest_name}出` : d.dest_name}`, `
        <div style="display:flex;flex-direction:column;gap:8px;font-size:0.8rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="badge b-clr-src">清倉秒算</span>
              ${isStale12h ? `<span class="badge b-clr-stale">已逾 12h・請先確認餘位</span>` : ""}
              <strong>${escapeHtml(d.airline)} ${escapeHtml(d.flight_nos || "")}</strong>
            </div>
            <span class="nums" style="font-size:0.74rem;color:var(--ink-soft);font-weight:700;">${d.seats != null ? `剩餘 ${d.seats} 席` : (d.is_package ? "機酒套裝" : "清倉團票")}</span>
          </div>
          <div class="nums">日期：<strong>${d.dep_date} ~ ${d.ret_date}</strong>（${d.trip_days}天${d.nights}夜）</div>
          ${d.time_slot ? `<div class="nums">時刻：${escapeHtml(d.time_slot)}</div>` : ""}
          <div style="background:var(--surface-warm);border:1px solid var(--border);border-radius:10px;padding:9px 11px;">
            <div class="nums">單人含行李落地：<strong style="color:var(--terra);">${fmt(cmp.clrPerPax)}/人</strong>（票面 ${fmt(d.price)}・${escapeHtml(cmp.clrBagLabel)}）</div>
            <div class="nums" style="color:var(--ink-soft);margin-top:2px;">${dynCost.transferCost ? `含${escapeHtml(d.origin_name)}自駕分攤 +$${dynCost.transferCost.toLocaleString()}/人 ➔ ${fmt(dynCost.realCost)}/人` : "台中直飛免北上"}</div>
            <div class="nums" style="color:var(--teal);font-weight:700;margin-top:2px;">${PAX}人 ${d.is_package ? "機酒套裝總計" : `${stayWord}機酒全包估`}：${fmt(pkg)}（人均 ${fmt(Math.round(pkg / PAX))}）</div>
          </div>
          ${compareBarHtml}
          ${risks.length ? `<div style="background:var(--terra-soft);color:var(--terra);border-radius:9px;padding:7px 10px;font-size:0.74rem;font-weight:700;">防雷檢核：${risks.join("；")}</div>` : ""}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px;">
            <button class="st-btn-main" onclick="copyClearanceShare('${d.id}','family')">複製家人分享卡</button>
            <button class="st-btn-main sec" onclick="copyClearanceShare('${d.id}','inquiry')">複製訂購公版</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="st-m-btn" style="flex:1;padding:6px;" data-hide-clr-key="${escapeHtml(dealKey)}" data-hide-clr-id="${escapeHtml(d.id || "")}" onclick="closeStudioModal();hideClearanceDealAsSoldOut(this.dataset.hideClrKey, this.dataset.hideClrId)">已售罄 / 隱藏</button>
            ${isUserOwned ? `<button type="button" class="st-m-btn del" style="flex:1;padding:6px;" onclick="deleteClearanceDeal('${d.id}')">從本機月曆移除此筆</button>` : ""}
          </div>
        </div>
      `);
    }

    async function copyClearanceShare(dealId, mode) {
      const d = getAllClearanceDeals().find(x => x.id === dealId);
      if (!d) return;
      const units = STAY_TYPE === "homestay" ? 1 : ROOMS;
      const nightly = Math.round((d.hotel_price * HOTEL_MULT) / 50) * 50;
      const pkg = d.real_cost * PAX + nightly * d.nights * units;
      const txt = mode === "inquiry"
        ? [
            "【清倉機票訂購／詢價公版】",
            "姓名：",
            `航司＋航點：${d.airline} ${d.flight_nos || ""}（${d.origin_name}➔${d.dest_name}）`,
            `張數：${PAX} 張`,
            "聯絡電話：",
            `出發日期：${d.dep_date}（${d.trip_days}天，報價 NT$ ${d.price.toLocaleString()}）`,
            "備註："
          ].join("\n")
        : [
            `✈️【清倉快閃評估】${d.origin_name}➔${d.dest_name}（${d.airline} ${d.flight_nos || ""}）`,
            `📅 ${d.dep_date} ~ ${d.ret_date}（${d.trip_days}天${d.seats != null ? `・剩${d.seats}席` : ""}）`,
            d.time_slot ? `🕒 ${d.time_slot}` : "",
            `💰 表面 $${d.price.toLocaleString()} ➔ 台中真實落地 $${d.real_cost.toLocaleString()}/人`,
            `🏨 ${PAX}人機＋酒全包估 NT$ ${Math.round(pkg).toLocaleString()}`,
            d.non_refund ? "⚠️ 提醒：清倉票確認後無法退款、改期、換人" : ""
          ].filter(Boolean).join("\n");
      try {
        await navigator.clipboard.writeText(txt);
        closeStudioModal();
        showToast(mode === "inquiry" ? "已複製訂購／詢價公版！" : "已複製家人評估分享卡！");
      } catch (_) {
        alert(txt);
      }
    }

    function deleteClearanceDeal(dealId) {
      USER_CLEARANCE_DEALS = USER_CLEARANCE_DEALS.filter(x => x.id !== dealId);
      saveUserClearanceDeals();
      closeStudioModal();
      renderClearanceCalendar();
    }

    function toggleCalView() {
      CAL_VIEW_ON = !CAL_VIEW_ON;
      document.getElementById("calViewBtn").classList.toggle("active", CAL_VIEW_ON);
      document.getElementById("routeList").style.display = CAL_VIEW_ON ? "none" : "flex";
      document.getElementById("calViewWrap").classList.toggle("active", CAL_VIEW_ON);
      if (CAL_VIEW_ON) {
        const allC = getAllClearanceDeals();
        const list = getFilteredRoutes();
        const firstDate = allC[0]?.dep_date || list.find(r => /^\d{4}-\d{2}-\d{2}$/.test(r.dep_date || ""))?.dep_date;
        if (firstDate) {
          CAL_YEAR = Number(firstDate.slice(0, 4));
          CAL_MONTH = Number(firstDate.slice(5, 7));
        }
        renderClearanceCalendar();
      }
    }

    function toggleCalPriceMode() {
      CAL_SHOW_REAL = !CAL_SHOW_REAL;
      document.getElementById("calPriceModeBtn").textContent = CAL_SHOW_REAL ? "目前：台中真實落地價" : "目前：表面票面價";
      renderClearanceCalendar();
    }

    function setCalAirlineFilter(al) {
      CAL_AIRLINE = al;
      renderClearanceCalendar();
    }

    function shiftCalMonth(delta) {
      CAL_MONTH += delta;
      if (CAL_MONTH < 1) { CAL_MONTH = 12; CAL_YEAR -= 1; }
      if (CAL_MONTH > 12) { CAL_MONTH = 1; CAL_YEAR += 1; }
      renderClearanceCalendar();
    }

    function renderClearanceCalendar() {
      const wrap = document.getElementById("calGrid");
      if (!wrap) return;
      document.getElementById("calMonthTitle").textContent = `${CAL_YEAR}年${CAL_MONTH}月`;

      const alOptions = ["ALL", "虎航", "星宇", "長榮", "華航", "樂桃", "酷航", "越捷", "星悅"];
      document.getElementById("calAirlinePills").innerHTML = alOptions.map(a =>
        `<button class="al-pill ${CAL_AIRLINE === a ? 'active' : ''}" onclick="setCalAirlineFilter('${a}')">${a === "ALL" ? "全部航司" : a}</button>`
      ).join("");

      const clrDeals = getAllClearanceDeals();
      document.getElementById("calClearanceCount").textContent = `清倉 ${clrDeals.length} 筆`;

      const byDay = {};
      const matchAl = alStr => CAL_AIRLINE === "ALL" || String(alStr || "").includes(CAL_AIRLINE);

      // 1) Merge clearance deals first (highest visual priority)
      clrDeals.forEach(d => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dep_date || "") || !matchAl(d.airline)) return;
        const y = Number(d.dep_date.slice(0, 4)), m = Number(d.dep_date.slice(5, 7)), day = Number(d.dep_date.slice(8, 10));
        if (y === CAL_YEAR && m === CAL_MONTH) {
          (byDay[day] = byDay[day] || []).push({ ...d, _kind: "clearance" });
        }
      });

      // 2) Merge filtered radar routes
      getFilteredRoutes().forEach(r => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(r.dep_date || "") || !matchAl(r.airline)) return;
        const y = Number(r.dep_date.slice(0, 4)), m = Number(r.dep_date.slice(5, 7)), day = Number(r.dep_date.slice(8, 10));
        if (y === CAL_YEAR && m === CAL_MONTH) {
          (byDay[day] = byDay[day] || []).push({ ...r, _kind: "radar" });
        }
      });

      const dows = ["日", "一", "二", "三", "四", "五", "六"];
      let out = dows.map(w => `<div class="cal-dow">${w}</div>`).join("");
      const firstDow = new Date(CAL_YEAR, CAL_MONTH - 1, 1).getDay();
      const daysInMonth = new Date(CAL_YEAR, CAL_MONTH, 0).getDate();

      for (let i = 0; i < firstDow; i++) out += `<div class="cal-cell empty"></div>`;
      for (let d = 1; d <= daysInMonth; d++) {
        const deals = byDay[d] || [];
        const hasSoon = deals.some(x => (x.lead_days ?? 999) <= 14 && (x.lead_days ?? 0) >= 0);
        const dealsHtml = deals.slice(0, 4).map(it => {
          const shownPrice = CAL_SHOW_REAL ? it.real_cost : it.price;
          if (it._kind === "clearance") {
            const seatHtml = it.seats != null
              ? `<span class="seat-tag ${it.seats <= 3 ? 'seat-hot' : 'seat-warn'}">剩${it.seats}</span>`
              : `<span class="seat-tag seat-warn">清倉</span>`;
            return `<div class="cal-deal is-clearance" onclick="inspectClearanceDeal('${it.id}')">
              <strong>${it.is_open_jaw ? `${it.dest_name}/${it.ret_dest_name}` : it.dest_name}</strong> ${fmtShort(shownPrice)}${seatHtml}<br/>
              <span style="color:var(--muted);">${it.airline_short || it.airline.slice(0, 2)}・${it.origin_name}${it.trip_days}日</span>
            </div>`;
          }
          const isStale = it.source === "stale_cache";
          return `<div class="cal-deal ${it.grade === 'S' ? 's-grade' : ''} ${isStale ? 'is-stale' : ''}" onclick="selectRoute('${it.key}')">
            <strong>${escapeHtml(it.name)}</strong> ${fmtShort(shownPrice)}<br/>
            <span style="color:var(--muted);">${it.airline.slice(0, 4)}・${isStale ? "參考" : it.trip_days + "天"}</span>
          </div>`;
        }).join("") + (deals.length > 4 ? `<div style="font-size:0.62rem;color:var(--muted);">+${deals.length - 4} 筆</div>` : "");
        out += `<div class="cal-cell ${hasSoon ? 'is-soon' : ''}">
          <div class="cal-cell-num"><span>${d}</span>${hasSoon ? '<span style="color:var(--terra);font-size:0.6rem;">即期</span>' : ''}</div>
          ${dealsHtml}
        </div>`;
      }
      wrap.innerHTML = out;
    
      renderPlanDealsStrip();
    }

    function getLocalTodayYmd() {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const d = String(now.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }

    function getPromoDaysLeft(p) {
      const exp = String(p?.expires_at || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(exp)) return null;
      const todayStr = getLocalTodayYmd();
      const t0 = new Date(todayStr + "T00:00:00").getTime();
      const t1 = new Date(exp + "T00:00:00").getTime();
      return Math.round((t1 - t0) / 86400000);
    }

    function isPromoExpired(p) {
      const d = getPromoDaysLeft(p);
      return d !== null && d < 0;
    }

    function isPromoExpiringSoon(p) {
      const d = getPromoDaysLeft(p);
      return d !== null && d >= 0 && d <= 14;
    }

    function promoExpiryNoticeHtml(expiredCnt) {
      const parts = [];
      if (expiredCnt > 0) {
        parts.push(`<div class="promo-retired-notice" id="promoRetiredNotice">
          <span>已有 ${expiredCnt} 組折扣碼過期並自動停用，可更新 <code>promos.json</code> 或點下方新增 2027 Q1 新碼</span>
          <button type="button" class="btn active" style="padding:2px 9px;font-size:0.71rem;" onclick="openAddPromoPrompt()">＋ 新增 2027 Q1 新碼</button>
        </div>`);
      }
      const today = getLocalTodayYmd();
      const defaultCodes = new Set(DEFAULT_PROMOS.map(p => p.code));
      const yearEndActive = USER_PROMOS.filter(p => !isPromoExpired(p) && p.expires_at === "2026-12-31" && defaultCodes.has(p.code));
      if (yearEndActive.length && today <= "2026-12-31") {
        parts.push(`<div class="promo-notice" style="font-size:0.74rem;margin-bottom:8px;padding:8px 10px;border:1px dashed var(--gold-accent);border-radius:10px;color:var(--ink-soft);">
          ⏳ ${yearEndActive.length} 組預設折扣碼將於 2026-12-31 到期，可提前到各平台確認 2027 新碼並更新。</div>`);
      }
      return parts.join("");
    }

    function renderPromoRowHtml(p, exp) {
      const daysLeft = getPromoDaysLeft(p);
      const soon = !exp && daysLeft !== null && daysLeft >= 0 && daysLeft <= 14;
      const soonBadge = soon
        ? `<span class="badge-exp-soon">${daysLeft === 0 ? "今日到期" : `剩 ${daysLeft} 天`}</span>`
        : "";
      return `<div class="promo-row ${exp ? 'expired' : ''}">
        <div>
          <strong>${escapeHtml(p.brand)}</strong> <span style="color:var(--muted);font-size:0.71rem;">${escapeHtml(p.label)}</span>${soonBadge}
          <div style="font-size:0.66rem;color:${exp ? 'var(--terra)' : 'var(--muted)'};">${exp ? '已過期' : '有效至'} ${escapeHtml(p.expires_at || '長期')}</div>
        </div>
        <div style="display:flex;gap:4px;align-items:center;">
          <button class="btn" style="padding:2px 7px;font-size:0.7rem;" data-act="copy-promo" data-code="${escapeHtml(p.code)}" ${exp ? 'disabled' : ''}>${escapeHtml(p.code)}</button>
        </div>
      </div>`;
    }

    function renderPromoDrawer() {
      const box = document.getElementById("promoGridBody");
      if (!box) return;
      const showExp = document.getElementById("chkShowExpiredPromos")?.checked;
      const activeList = USER_PROMOS.filter(p => !isPromoExpired(p));
      const expiredList = USER_PROMOS.filter(p => isPromoExpired(p));
      document.getElementById("promoActiveCount").textContent = `有效 ${activeList.length} 組`;

      const activeHtml = activeList.length
        ? activeList.map(p => renderPromoRowHtml(p, false)).join("")
        : `<div style="font-size:0.74rem;color:var(--muted);padding:4px 0;">目前無尚未過期的折扣碼，可點「＋自訂折扣碼」新增最新月度碼。</div>`;

      const expiredHtml = expiredList.length
        ? `<details class="promo-expired-details" id="promoExpiredDetails" ${showExp ? "open" : ""}>
            <summary>已過期折扣碼（${expiredList.length} 組，待換季更新）</summary>
            <div class="promo-grid">${expiredList.map(p => renderPromoRowHtml(p, true)).join("")}</div>
          </details>`
        : "";

      box.innerHTML = promoExpiryNoticeHtml(expiredList.length) + activeHtml + expiredHtml;

      // Compute dynamic net savings strictly from ACTIVE (non-expired) promos!
      const r = (DASH?.routes || []).find(x => x.key === SELECTED_KEY);
      const bar = document.getElementById("bpPromoSavingsBar");
      if (!r || !bar) return;
      const pkg = calcRoutePackage(r, false);
      const ticketSum = r.price * PAX;
      const bestFlightSave = activeList.filter(p => p.kind === "flight").reduce((mx, p) => {
        const sv = p.flat ? (ticketSum >= 7000 ? p.flat : 0) : Math.round(ticketSum * (p.pct || 0) / 100);
        return Math.max(mx, sv);
      }, 0);
      const bestHotelSave = activeList.filter(p => p.kind === "hotel").reduce((mx, p) => {
        const sv = Math.round(pkg.hotelTotal * (p.pct || 0) / 100);
        return Math.max(mx, sv);
      }, 0);
      const totSave = bestFlightSave + bestHotelSave;
      document.getElementById("bpPromoSavingsVal").textContent = totSave > 0
        ? `估省 NT$ ${totSave.toLocaleString()}（折後約 ${fmt(pkg.pkgTotal - totSave)}）`
        : "請更新有效機票／訂房折扣碼";
    }

    function openAddPromoPrompt() {
      openStudioModal("新增／更新 OTA 折扣碼", `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <input class="st-input" id="mPrBrand" placeholder="平台（例：Trip.com / KKday / Klook / 易遊網）" />
          <input class="st-input" id="mPrLabel" placeholder="優惠說明（例：機票 2% 折扣）" />
          <input class="st-input" id="mPrCode" placeholder="折扣碼（例：TRIP2027F）" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <select class="st-input" id="mPrKind">
              <option value="flight">機票折扣</option>
              <option value="hotel">訂房折扣</option>
              <option value="ticket">票券/全站</option>
            </select>
            <input class="st-input" type="number" id="mPrPct" placeholder="折抵 %（例：5）" value="5" />
          </div>
          <input class="st-input" type="date" id="mPrExp" value="2027-03-31" />
          <button class="st-btn-main" onclick="saveNewPromo()">儲存折扣碼</button>
        </div>
      `);
    }

    function saveNewPromo() {
      const code = document.getElementById("mPrCode").value.trim();
      if (!code) return;
      USER_PROMOS.unshift({
        id: "up_" + Date.now(),
        brand: document.getElementById("mPrBrand").value.trim() || "OTA",
        label: document.getElementById("mPrLabel").value.trim() || "專屬折扣",
        code,
        kind: document.getElementById("mPrKind").value,
        pct: Number(document.getElementById("mPrPct").value) || 0,
        expires_at: document.getElementById("mPrExp").value || "2027-12-31"
      });
      USER_PROMOS_CUSTOM = true;
      try { localStorage.setItem(PROMO_STORAGE_KEY, JSON.stringify(USER_PROMOS)); } catch (_) {}
      closeStudioModal();
      renderPromoDrawer();
    }

    async function copyPromoCode(code, btnEl) {
      try {
        await navigator.clipboard.writeText(code);
        const old = btnEl.textContent;
        btnEl.textContent = "已複製 ✓";
        setTimeout(() => { btnEl.textContent = old; }, 1200);
      } catch (_) {
        prompt("請手動複製折扣碼：", code);
      }
    }

    async function copyInquiryTemplate() {
      const r = (DASH?.routes || []).find(x => x.key === SELECTED_KEY);
      if (!r) return;
      const pkg = calcRoutePackage(r, INCLUDE_LOCAL);
      const stayWord = STAY_TYPE === "homestay" ? "1戶全家民宿" : `${ROOMS}房精品飯店`;
      const txt = [
        "【機票／機酒詢價與揪團公版】",
        `航司＋航點：${r.airline}｜${r.origin_name}(${r.origin}) ➔ ${r.name}(${r.dest})`,
        `出發～回程：${r.dep_date} ~ ${r.ret_date}（${r.trip_days}天${r.nights}夜，請${r.leave_days ?? "-"}天）`,
        `人數與住宿：${PAX} 人・${stayWord}`,
        `單人落地估算：NT$ ${Math.round(r.real_cost).toLocaleString()}（票面 NT$ ${Math.round(r.price).toLocaleString()}）`,
        `整趟機＋酒估算：NT$ ${Math.round(pkg.pkgTotal).toLocaleString()}（人均約 NT$ ${Math.round(pkg.perPax).toLocaleString()}）`,
        "姓名：",
        "聯絡電話：",
        "備註："
      ].join("\n");
      try {
        await navigator.clipboard.writeText(txt);
        const btn = document.getElementById("bpCopyQuoteBtn");
        btn.textContent = "已複製詢價公版 ✓";
        setTimeout(() => { btn.textContent = "複製詢價／揪團公版（自動帶入航線與機酒估算）"; }, 1800);
      } catch (_) {
        alert(txt);
      }
    }

    function renderPlanDealsStrip() {
      const wrap = document.getElementById("planDealsWrap");
      const grid = document.getElementById("planDealsGrid");
      if (!wrap || !grid) return;
      const plans = Array.isArray(DASH?.clearance_plans) ? DASH.clearance_plans : [];
      if (!plans.length) {
        wrap.style.display = "none";
        return;
      }
      wrap.style.display = "block";
      document.getElementById("planDealsCount").textContent = `${plans.length} 檔可訂`;
      grid.innerHTML = plans.map(p => `
        <div class="plan-deal-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
            <strong>${p.origin_name}➔${p.dest_name}・${p.airline_short}</strong>
            <span class="badge b-a">${p.source_name || "電商計畫票"}</span>
          </div>
          <div style="color:var(--muted);font-size:0.7rem;">${escapeHtml(p.title || "")}</div>
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:auto;padding-top:4px;">
            <span class="nums">表面 <strong>${fmtShort(p.price)}</strong> ➔ 落地 <strong style="color:var(--terra);">${fmtShort(p.real_cost)}</strong></span>
            <a class="btn" style="padding:2px 8px;font-size:0.68rem;text-decoration:none;" href="${p.source_url}" target="_blank" rel="noopener">直結 ↗</a>
          </div>
        </div>
      `).join("");
    }

    function renderInspectorFootprintRef() {
      const box = document.getElementById("bpMemoryRef");
      if (!box) return;
      const r = (DASH?.routes || []).find(x => x.key === SELECTED_KEY);
      if (!r || !TRAVELOGUES.length) {
        box.style.display = "none";
        return;
      }
      const hit = TRAVELOGUES.find(t => (t.route_keys || []).includes(r.key))
        || TRAVELOGUES.find(t => (t.city_zh || "").includes(r.name));
      if (!hit) {
        box.style.display = "none";
        MATCHED_JOURNAL_ID = null;
        return;
      }
      MATCHED_JOURNAL_ID = hit.id;
      box.style.display = "block";
      const b = hit.budget || {};
      const actTot = (b.act_flight || 0) + (b.act_hotel || 0) + (b.act_local || 0);
      const rev = (hit.memories || []).filter(m => m.tag === "revisit").slice(0, 2).map(m => m.name.split("（")[0]);
      const nxt = (hit.memories || []).filter(m => m.tag === "next").slice(0, 1).map(m => m.name.split("（")[0]);
      const avd = (hit.memories || []).filter(m => m.tag === "avoid").slice(0, 1).map(m => m.name);
      document.getElementById("bpMemTitle").textContent = `✦ 過往足跡參考：${escapeHtml(hit.title)} (${hit.dates.slice(0, 7)})`;
      document.getElementById("bpMemBody").innerHTML = [
        actTot ? `<div class="nums">上次 ${hit.pax} 人 ${hit.days} 天實花合計 <strong>${fmt(actTot)}</strong>（人均 ${fmt(Math.round(actTot / Math.max(hit.pax || 1, 1)))}）</div>` : "",
        rev.length ? `<div><span class="badge tag-revisit">★ 必回訪</span> ${rev.join("・")}</div>` : "",
        nxt.length ? `<div style="margin-top:2px;"><span class="badge tag-next">◎ 下次補完</span> ${nxt.join("・")}</div>` : "",
        avd.length ? `<div style="margin-top:2px;"><span class="badge tag-avoid">✕ 避開筆記</span> ${avd[0]}</div>` : ""
      ].filter(Boolean).join("");
    }

    function openMatchedJournal() {
      if (MATCHED_JOURNAL_ID) ACTIVE_JOURNAL_ID = MATCHED_JOURNAL_ID;
      switchAppMode("journal");
    }


    const V7_DEPTH_KEY = "rmq_v7_depth_pref";

    let V7_RADAR_DEPTH = "brief";
    try { V7_RADAR_DEPTH = localStorage.getItem(V7_DEPTH_KEY) || "brief"; } catch (_) { V7_RADAR_DEPTH = "brief"; }

    // --- 2. Dual View Depth (Brief 3-Second Decision Mode vs Commander Full Radar) ---
    function setRadarDepth(depth) {
      V7_RADAR_DEPTH = depth === "commander" ? "commander" : "brief";
      try { localStorage.setItem(V7_DEPTH_KEY, V7_RADAR_DEPTH); } catch (_) {}
      applyRadarDepthUI();
    }

    function toggleRadarDepth() {
      setRadarDepth(V7_RADAR_DEPTH === "brief" ? "commander" : "brief");
      if (V7_RADAR_DEPTH === "commander") {
        setTimeout(() => document.getElementById("commanderWorkspace")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      }
    }

    function applyRadarDepthUI() {
      const isBrief = V7_RADAR_DEPTH === "brief";
      document.getElementById("depthBriefBtn")?.classList.toggle("active", isBrief);
      document.getElementById("depthCommanderBtn")?.classList.toggle("active", !isBrief);
      const cw = document.getElementById("commanderWorkspace");
      if (cw) cw.style.display = isBrief ? "none" : "block";
      const barTxt = document.getElementById("v7CommanderBarText");
      const barBtn = document.getElementById("v7ToggleCommanderBtn");
      if (barTxt && barBtn) {
        barTxt.textContent = isBrief
          ? "目前為「簡約決策模式」，已收合完整航線矩陣、60 天走勢圖與清倉解析，幫家人 3 秒看懂本日重點。"
          : "目前為「指揮官完整戰情模式」，下方已展開全航線矩陣、60 天趨勢、清倉月曆與 9 城三層策展。";
        barBtn.textContent = isBrief ? "展開指揮官完整戰情室 ↓" : "收合回簡約決策模式 ↑";
      }
    }

    function jumpToCommanderRoute(routeKey, presetName) {
      if (presetName) applyPreset(presetName);
      setRadarDepth("commander");
      selectRoute(routeKey);
      setTimeout(() => {
        const el = document.getElementById("inspectorPanel") || document.getElementById("commanderWorkspace");
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 90);
    }

    function findRouteMemoryHint(routeKey) {
      const list = (typeof TRAVELOGUES !== "undefined" && TRAVELOGUES.length) ? TRAVELOGUES : FALLBACK_TRAVELOGUES;
      const hit = list.find(t => (t.route_keys || []).includes(routeKey));
      if (!hit) return "";
      const nextItem = (hit.memories || []).find(m => m.tag === "next");
      if (nextItem) return `✦ 足跡遺珠反哺：上次 ${hit.dates.slice(0, 7)} 造訪過「${hit.city_zh}」，尚有遺珠「${nextItem.name}」待解鎖！`;
      const rev = (hit.memories || []).find(m => m.tag === "revisit");
      if (rev) return `✦ 過往足跡參考：${hit.dates.slice(0, 7)} 曾訪「${hit.city_zh}」（必回訪：${rev.name}）`;
      return "";
    }

    function renderV7DecisionStudio() {
      const grid = document.getElementById("v7DecisionGrid");
      if (!grid || !DASH?.routes?.length) return;
      const routes = DASH.routes;
      const sRoutes = routes.filter(r => r.grade === "S").sort((a, b) => b.score - a.score);
      const pulseEl = document.getElementById("v7STierPulse");
      if (pulseEl) pulseEl.textContent = sRoutes.length ? `✦ 今日 S 臻選 ${sRoutes.length} 條` : `今日最高 A 級甜價`;

      // Card 1: Top Pick (S-tier champion or highest score)
      const pick1 = sRoutes[0] || [...routes].sort((a, b) => b.score - a.score)[0];
      const pkg1 = (() => {
        const nightly = Math.round(pick1.hotel_price / 50) * 50;
        const total = pick1.real_cost * 2 + nightly * pick1.nights;
        return { total, perPax: Math.round(total / 2), nightly };
      })();

      // Card 2: Mother-Daughter Exam/Grad Window (avoiding 5/15-16 exam & 6/8-11 grad)
      const gradPool = routes.filter(r => r.travel_window?.code === "grad_mother_daughter" && !r.school_conflict);
      const pick2 = gradPool.sort((a, b) => b.score - a.score)[0] || routes.find(r => r.key === "NRT") || routes[1] || pick1;
      const pkg2 = (() => {
        const nightly = Math.round(pick2.hotel_price / 50) * 50;
        const total = pick2.real_cost * 2 + nightly * pick2.nights;
        return { total, perPax: Math.round(total / 2), nightly };
      })();

      // Card 3: Family 5-Pax 1-Homestay Best Value (preferring 5-7 days)
      const famPool = routes.filter(r => (r.trip_days || 6) >= 5 && (r.trip_days || 6) <= 7);
      const famCand = famPool.length ? famPool : routes;
      const pick3 = [...famCand].sort((a, b) => {
        const ha = Math.min(Math.max(Math.round(a.hotel_price / 50) * 50, 3200), 5000);
        const hb = Math.min(Math.max(Math.round(b.hotel_price / 50) * 50, 3200), 5000);
        return (a.real_cost * 5 + ha * a.nights) - (b.real_cost * 5 + hb * b.nights);
      })[0];
      const pkg3 = (() => {
        const nightly = Math.min(Math.max(Math.round(pick3.hotel_price / 50) * 50, 3200), 5000);
        const total = pick3.real_cost * 5 + nightly * pick3.nights;
        return { total, perPax: Math.round(total / 5), nightly };
      })();

      const cards = [
        {
          eyebrow: "01・本日 S 級質感首選",
          badge: pick1.grade === "S" ? `✦ S 臻選・省 ${pick1.discount_pct || 15}%` : `${pick1.grade}級・${pick1.score}分`,
          badgeCls: pick1.grade === "S" ? "b-s" : "b-a",
          isS: pick1.grade === "S",
          route: pick1,
          stayDesc: `2人 1 房質感旅宿・${pick1.nights}晚`,
          pkg: pkg1,
          preset: "couple",
          story: `${pick1.dep_date.slice(5)}～${pick1.ret_date.slice(5)}（${pick1.trip_days}天・請${pick1.leave_days ?? "-"}天）｜${pick1.airline}｜${pick1.climate?.label || "適遊季"}。${pick1.is_record_low ? "創監控史低，最值得先看。" : "目前整體 CP 評分奪冠。"}`,
          memory: findRouteMemoryHint(pick1.key)
        },
        {
          eyebrow: "02・母女考後／畢後專屬窗",
          badge: pick2.school_conflict ? `⚠ ${pick2.school_conflict}` : "✓ 避開會考＆畢典",
          badgeCls: pick2.school_conflict ? "b-s" : "b-grad",
          isS: pick2.grade === "S",
          route: pick2,
          stayDesc: `母女 2 人 1 房・${pick2.nights}晚`,
          pkg: pkg2,
          preset: "mother_daughter",
          story: `${pick2.dep_date.slice(5)}～${pick2.ret_date.slice(5)}（${pick2.trip_days}天）｜${pick2.airline}｜${pick2.travel_window?.badge || "考後黃金檔"}。免搶暑假天價，節奏優雅不累人。`,
          memory: findRouteMemoryHint(pick2.key)
        },
        {
          eyebrow: "03・全家 5 人說走就走（1戶民宿）",
          badge: `${pick3.trip_days}天節奏剛好`,
          badgeCls: "b-a",
          isS: pick3.grade === "S",
          route: pick3,
          stayDesc: `全家 5 人・1 戶整層民宿 ${pick3.nights}晚`,
          pkg: pkg3,
          preset: "family5",
          story: `${pick3.dep_date.slice(5)}～${pick3.ret_date.slice(5)}｜${pick3.airline}｜單戶整層住一起（估宿 ${fmtShort(pkg3.nightly)}/晚），比拆訂兩間飯店省近半預算。`,
          memory: findRouteMemoryHint(pick3.key) || "✦ 家族實戰經驗：5 人同行優先選單戶整層公寓，天數鎖定 5–7 天最剛好。"
        }
      ];

      grid.innerHTML = cards.map(c => {
        const r = c.route;
        const hasStudio = !!CURATION?.cities?.[r.key];
        return `<article class="v7-pick-card ${c.isS ? 'is-s-tier' : ''}">
          <div class="v7-pick-eyebrow">
            <span>${c.eyebrow}</span>
            <span class="badge ${c.badgeCls}">${c.badge}</span>
          </div>
          <div class="v7-pick-city serif">${r.origin_name} ➔ ${r.name} <span style="font-size:0.76rem;font-family:sans-serif;font-weight:600;color:var(--muted);">${r.origin}✈${r.dest}</span></div>
          <div class="v7-pick-price-box">
            <div>
              <div style="font-size:0.7rem;color:var(--muted);font-weight:700;">${c.stayDesc}</div>
              <div class="v7-pick-total nums">${fmt(c.pkg.total)}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:0.69rem;color:var(--muted);">人均含宿</div>
              <div class="nums" style="font-size:0.95rem;font-weight:700;">${fmtShort(c.pkg.perPax)}</div>
            </div>
          </div>
          <div class="v7-pick-story">${c.story}</div>
          ${c.memory ? `<div class="v7-pick-memory">${c.memory}</div>` : ""}
          <div class="v7-pick-actions">
            <button class="btn active" onclick="jumpToCommanderRoute('${r.key}','${c.preset}')">看完整試算 ➔</button>
            ${hasStudio
              ? `<button class="btn" onclick="openCityInStudio('${r.key}')">5分頁手冊</button>`
              : `<a class="btn" style="text-align:center;text-decoration:none;" href="${r.flight_url || '#'}" target="_blank" rel="noopener">查即時航班</a>`
            }
          </div>
        </article>`;
      }).join("");
      applyRadarDepthUI();
    }

    // ==========================================
    // v8.4 Interactive 6-Month Forward Price Wall
    // ==========================================
    const WALL_PINS_KEY = "rmq_wall_pins_v84";
    let WALL_DEFAULT_CITIES = ["TYO", "NGO", "FUK", "BKK", "CNX", "DAD"];
    let WALL_VIEW = "all"; // all | fsc | pkg
    let WALL_ORIGIN = "ALL"; // ALL | RMQ | TPE
    let WALL_PINS = (() => {
      try {
        const saved = JSON.parse(localStorage.getItem(WALL_PINS_KEY) || "null");
        if (Array.isArray(saved) && saved.length) {
          return saved.map(c => String(c || "").trim().toUpperCase()).filter(Boolean);
        }
      } catch (_) {}
      return WALL_DEFAULT_CITIES.slice();
    })();
    let LAST_WALL_ROWS = [];

    const WALL_CITY_GROUPS = [
      { code: "TYO", label: "東京", region: "jp", dests: ["NRT", "HND"] },
      { code: "NGO", label: "名古屋", region: "jp", dests: ["NGO"] },
      { code: "FUK", label: "福岡", region: "jp", dests: ["FUK"] },
      { code: "BKK", label: "曼谷", region: "sea", dests: ["BKK", "DMK"] },
      { code: "CNX", label: "清邁", region: "sea", dests: ["CNX"] },
      { code: "DAD", label: "峴港", region: "sea", dests: ["DAD"] },
      { code: "OKA", label: "沖繩", region: "jp", dests: ["OKA"] },
      { code: "CTS", label: "札幌", region: "jp", dests: ["CTS"] },
      { code: "KIX", label: "大阪", region: "jp", dests: ["KIX"] },
      { code: "TAK", label: "高松", region: "jp", dests: ["TAK"] },
      { code: "KMJ", label: "熊本", region: "jp", dests: ["KMJ"] },
      { code: "PQC", label: "富國島", region: "sea", dests: ["PQC"] },
      { code: "HAN", label: "河內", region: "sea", dests: ["HAN"] },
      { code: "ICN", label: "首爾", region: "kr", dests: ["ICN"] },
      { code: "KKJ", label: "北九州", region: "jp", dests: ["KKJ"] },
      { code: "OIT", label: "大分", region: "jp", dests: ["OIT"] },
      { code: "KMQ", label: "小松", region: "jp", dests: ["KMQ"] },
      { code: "SDJ", label: "仙台", region: "jp", dests: ["SDJ"] },
      { code: "OKJ", label: "岡山", region: "jp", dests: ["OKJ"] },
      { code: "HKD", label: "函館", region: "jp", dests: ["HKD"] },
      { code: "ISG", label: "石垣島", region: "jp", dests: ["ISG"] }
    ];

    const FW_DEFAULT_HOLIDAYS = [
      { id: "winter", label: "寒假", start: "2027-01-21", end: "2027-02-14" },
      { id: "cny", label: "春節", start: "2027-02-05", end: "2027-02-11" },
      { id: "228", label: "228", start: "2027-02-27", end: "2027-03-01" },
      { id: "qingming", label: "清明", start: "2027-04-03", end: "2027-04-06" },
      { id: "dragon", label: "端午", start: "2027-06-09", end: "2027-06-09" },
      { id: "summer", label: "暑假", start: "2027-07-01", end: "2027-08-30" }
    ];
    const FW_DEFAULT_PEAKS_JP = [
      { id: "sakura", label: "櫻花季", start: "2027-03-25", end: "2027-04-10" },
      { id: "gw", label: "黃金週", start: "2027-04-29", end: "2027-05-05" },
      { id: "obon", label: "盂蘭盆", start: "2027-08-12", end: "2027-08-16" }
    ];

    function fwCityGroupOf(dest, key) {
      const d = String(dest || "").toUpperCase();
      if (d === "NRT" || d === "HND") return "TYO";
      if (d === "BKK" || d === "DMK") return "BKK";
      if (d) return d;
      return String(key || "").replace(/^TPE_/, "").toUpperCase();
    }

    function getWallCityCatalog() {
      const list = WALL_CITY_GROUPS.map(g => ({ code: g.code, label: g.label, kind: "group", sub: g.code }));
      const seenCodes = new Set(list.map(x => x.code));
      const metaMap = DASH?.route_meta || {};
      const keys = Object.keys(metaMap).length ? Object.keys(metaMap) : Object.keys(HOTEL_BASELINE_FALLBACK || {});
      keys.forEach(rk => {
        const up = String(rk || "").toUpperCase();
        if (!up || seenCodes.has(up)) return;
        const m = metaMap[rk];
        const orig = m?.origin_name || (up.startsWith("TPE_") ? "桃園" : "台中");
        const name = m?.name || up;
        list.push({ code: up, label: `${name}`, kind: "route", sub: `${orig}・${up}` });
        seenCodes.add(up);
      });
      return list;
    }

    function getAirlineBrandStyle(airlineName) {
      const s = String(airlineName || "");
      let color = "#3F5149";
      if (/華航|中華|China Airlines/i.test(s)) color = "#B54B6E";
      else if (/長榮|EVA/i.test(s)) color = "#1F6E43";
      else if (/星宇|STARLUX/i.test(s)) color = "#2C3E50";
      else if (/國泰|Cathay/i.test(s)) color = "#006564";
      else if (/虎航|Tigerair/i.test(s)) color = "#C96A1E";
      else if (/樂桃|Peach/i.test(s)) color = "#A1427A";
      else if (/酷航|Scoot/i.test(s)) color = "#B8840E";
      else if (/日本航空|JAL/i.test(s)) color = "#9B2D30";
      else if (/全日空|ANA/i.test(s)) color = "#1D4E89";
      else if (/泰航|Thai/i.test(s)) color = "#5B3B8C";
      else if (/越捷|Vietjet/i.test(s)) color = "#B55239";
      else if (/越南|Vietnam/i.test(s)) color = "#1D6B78";
      const short = s.replace(/航空|台灣/g, "").replace("泰國亞洲", "泰亞航").slice(0, 4) || "直飛";
      return { color, short };
    }

    function fwTodayIso() {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const d = String(now.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }

    function fwParseMs(iso) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return NaN;
      return Date.parse(iso + "T00:00:00Z");
    }

    function fwAddDaysIso(iso, days) {
      const ms = fwParseMs(iso);
      if (!Number.isFinite(ms)) return iso;
      const dt = new Date(ms + days * 86400000);
      return dt.toISOString().slice(0, 10);
    }

    function fwCalcTripDays(dep, ret) {
      const a = fwParseMs(dep), b = fwParseMs(ret);
      if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
      return Math.round((b - a) / 86400000) + 1;
    }

    function fwIsFscName(name) {
      return /長榮|中華|華航|星宇|日本航空|全日空|國泰|泰航|越南航空|大韓|韓亞|星悅|EVA|China Airlines|STARLUX|JAL|ANA|Cathay|Thai|Korean|Asiana|Starflyer/i.test(String(name || ""));
    }

    function buildNormalizedForwardCal() {
      const today = fwTodayIso();
      const fc = (FORWARD_CAL && typeof FORWARD_CAL === "object") ? FORWARD_CAL : {};
      const rangeStart = /^\d{4}-\d{2}-\d{2}$/.test(fc.range_start || "") ? fc.range_start : fwAddDaysIso(today, 1);
      const rangeEnd = /^\d{4}-\d{2}-\d{2}$/.test(fc.range_end || "") ? fc.range_end : fwAddDaysIso(today, 180);
      const holidays = Array.isArray(fc.holidays_tw) && fc.holidays_tw.length ? fc.holidays_tw : FW_DEFAULT_HOLIDAYS;
      const peaksJp = Array.isArray(fc.peaks_jp) && fc.peaks_jp.length ? fc.peaks_jp : FW_DEFAULT_PEAKS_JP;

      const routesOut = {};
      const srcRoutes = fc.routes || {};
      Object.keys(srcRoutes).forEach(rk => {
        const rd = srcRoutes[rk];
        if (!rd || !Array.isArray(rd.points)) return;
        const cleanPts = rd.points.filter(pt => {
          const td = Number(pt?.td) || fwCalcTripDays(pt?.d, pt?.r);
          return pt && /^\d{4}-\d{2}-\d{2}$/.test(pt.d || "") && pt.d > today && td >= 5 && td <= 7;
        }).sort((a, b) => a.d.localeCompare(b.d));
        if (!cleanPts.length) return;
        routesOut[rk] = {
          key: rk,
          origin: rd.origin || (rk.startsWith("TPE_") ? "TPE" : "RMQ"),
          origin_name: rd.origin_name || (rk.startsWith("TPE_") ? "桃園" : "台中"),
          dest: rd.dest || rk.replace(/^TPE_/, ""),
          city_group: rd.city_group || fwCityGroupOf(rd.dest, rk),
          name: rd.name || rk,
          region: rd.region || "jp",
          reasonable_cap: Number(rd.reasonable_cap) || 12000,
          points: cleanPts
        };
      });

      // Fallback supplement from DASH.routes & LEDGER.series (honest future 5-7d points only, never fabricated)
      (DASH?.routes || []).forEach(r => {
        if (!r?.key || !/^\d{4}-\d{2}-\d{2}$/.test(r.dep_date || "") || r.dep_date <= today) return;
        const td = Number(r.trip_days) || fwCalcTripDays(r.dep_date, r.ret_date);
        if (td < 5 || td > 7) return;
        const target = routesOut[r.key] || (routesOut[r.key] = {
          key: r.key,
          origin: r.origin || "RMQ",
          origin_name: r.origin_name || "台中",
          dest: r.dest || r.key.replace(/^TPE_/, ""),
          city_group: fwCityGroupOf(r.dest, r.key),
          name: r.name || r.key,
          region: r.region || "jp",
          reasonable_cap: Number(r.real_market) || Number(r.fsc_benchmark) || 12000,
          points: []
        });
        if (!target.points.some(p => p.d === r.dep_date)) {
          target.points.push({
            d: r.dep_date,
            r: r.ret_date || fwAddDaysIso(r.dep_date, td - 1),
            td,
            lv: Number(r.leave_days) || 0,
            p: Number(r.price) || 0,
            rc: Number(r.real_cost) || Number(r.price) || 0,
            rc5: Number(r.real_cost_5p) || Number(r.real_cost) || Number(r.price) || 0,
            al: r.airline || "直飛航空",
            fsc: !!r.is_fsc,
            fp: r.is_fsc ? (Number(r.real_cost) || Number(r.price) || 0) : (r.best_fsc_quote?.real_cost || null),
            fal: r.is_fsc ? (r.airline || "傳統航空") : (r.best_fsc_quote?.airline || null),
            hp: Number(r.hotel_price) || HOTEL_BASELINE_FALLBACK[r.key] || 3800,
            seen: today
          });
          target.points.sort((a, b) => a.d.localeCompare(b.d));
        }
      });

      const ledgerSeries = LEDGER?.series || {};
      Object.keys(ledgerSeries).forEach(rk => {
        const meta = DASH?.route_meta?.[rk];
        if (!meta) return;
        (ledgerSeries[rk] || []).forEach(lp => {
          if (!lp || lp.src === "stale_cache" || !/^\d{4}-\d{2}-\d{2}$/.test(lp.dep || "") || lp.dep <= today) return;
          const td = Number(lp.td) || fwCalcTripDays(lp.dep, lp.ret);
          if (td < 5 || td > 7) return;
          const price = Number(lp.p) || 0;
          if (price <= 0) return;
          const target = routesOut[rk] || (routesOut[rk] = {
            key: rk,
            origin: rk.startsWith("TPE_") ? "TPE" : "RMQ",
            origin_name: meta.origin_name || (rk.startsWith("TPE_") ? "桃園" : "台中"),
            dest: rk.replace(/^TPE_/, ""),
            city_group: fwCityGroupOf(rk.replace(/^TPE_/, ""), rk),
            name: meta.name || rk,
            region: meta.region || "jp",
            reasonable_cap: Number(meta.real_market) || 12000,
            points: []
          });
          if (!target.points.some(p => p.d === lp.dep)) {
            const al = lp.al || "直飛航空";
            const fsc = fwIsFscName(al);
            target.points.push({
              d: lp.dep,
              r: lp.ret || fwAddDaysIso(lp.dep, td - 1),
              td,
              lv: 0,
              p: price,
              rc: Number(lp.r) || price,
              rc5: Number(lp.r) || price,
              al,
              fsc,
              fp: fsc ? (Number(lp.r) || price) : null,
              fal: fsc ? al : null,
              hp: Number(lp.h) || meta.hotel_baseline || 3800,
              seen: lp.d || today
            });
            target.points.sort((a, b) => a.d.localeCompare(b.d));
          }
        });
      });

      return {
        updated_at: fc.updated_at || DASH?.updated_at || "",
        range_start: rangeStart,
        range_end: rangeEnd,
        holidays_tw: holidays,
        peaks_jp: peaksJp,
        routes: routesOut
      };
    }

    function evalWallPoint(routeMeta, pt, viewMode = WALL_VIEW) {
      if (!routeMeta || !pt) return null;
      const cm = DASH?.cost_model || {};
      const td = Math.max(Number(pt.td) || fwCalcTripDays(pt.d, pt.r) || 6, 1);
      const nights = Math.max(td - 1, 1);
      const fuelToll = Number(cm.tpe_car_fuel_toll) || 1000;
      const parkPerDay = Number(cm.tpe_parking_per_day) || 150;
      const isTpe = routeMeta.origin === "TPE";
      const tpeCarDefault = isTpe ? (fuelToll + parkPerDay * td) : 0;
      const tpeDefault2p = isTpe ? Math.round(tpeCarDefault / 2) : 0;
      const tpeCarLive = isTpe ? (fuelToll + (TPE_FREE_PARK ? 0 : parkPerDay * td)) : 0;
      const tpeUnitLive = isTpe ? Math.round(tpeCarLive / Math.max(PAX, 1)) : 0;
      const lccBagUnit = PAX >= 5 ? Math.round((Number(cm.lcc_bag_5p_total) || 5800) / 5) : (Number(cm.lcc_baggage) || 2200);

      const baseP = Number(pt.p) || 0;
      const rcLiveAll = baseP + (pt.fsc ? 0 : lccBagUnit) + tpeUnitLive;
      const fpLive = (pt.fp != null && Number(pt.fp) > 0)
        ? Math.max(0, Number(pt.fp) - tpeDefault2p + tpeUnitLive)
        : (pt.fsc ? rcLiveAll : null);

      let landed = rcLiveAll;
      let al = pt.al || "直飛";
      let isFsc = !!pt.fsc;
      if (viewMode === "fsc") {
        if (fpLive == null) return null;
        landed = fpLive;
        al = pt.fal || pt.al || "傳統航空";
        isFsc = true;
      } else if (fpLive != null && fpLive < rcLiveAll) {
        landed = fpLive;
        al = pt.fal || pt.al || "傳統航空";
        isFsc = true;
      }

      const tier = getHotelTierConfig(HOTEL_TIER, STAY_TYPE, PAX);
      const baseHp = Number(pt.hp) || HOTEL_BASELINE_FALLBACK[routeMeta.key] || 3800;
      const nightly = Math.max(Math.round((baseHp * tier.mult) / 50) * 50, tier.floor);
      const units = STAY_TYPE === "homestay" ? 1 : ROOMS;
      const hotelTotal = nightly * nights * units;
      const pkgTotal = landed * PAX + hotelTotal;
      const fscRefBench = Number(DASH?.route_meta?.[routeMeta.key]?.fsc_benchmark) || 0;
      const fscSpread = fpLive != null && !isFsc ? (fpLive - landed) : (fscRefBench > 0 ? fscRefBench - landed : 0);

      return {
        d: pt.d,
        r: pt.r,
        td,
        nights,
        lv: Number(pt.lv) || 0,
        al,
        isFsc,
        landed,
        nightly,
        hotelTotal,
        pkgTotal,
        fscSpread,
        val: viewMode === "pkg" ? pkgTotal : landed
      };
    }

    function pickWallRowForPin(pinCode, normCal) {
      const code = String(pinCode || "").toUpperCase();
      const routesMap = normCal.routes || {};
      const matched = Object.values(routesMap).filter(rd => {
        if (WALL_ORIGIN !== "ALL" && rd.origin !== WALL_ORIGIN) return false;
        return rd.key === code || rd.city_group === code || rd.dest === code;
      });

      const evaluatedCandidates = [];
      matched.forEach(rd => {
        const pts = rd.points.map(p => evalWallPoint(rd, p, WALL_VIEW)).filter(Boolean);
        if (!pts.length) return;
        const vals = pts.map(x => x.val).sort((a, b) => a - b);
        const minV = vals[0];
        const maxV = vals[vals.length - 1];
        const mid = Math.floor(vals.length / 2);
        const commonV = vals.length % 2 === 1 ? vals[mid] : Math.round((vals[mid - 1] + vals[mid]) / 2);
        const ranked = pts.slice().sort((a, b) => a.val - b.val || a.d.localeCompare(b.d));
        const baseCap = Number(rd.reasonable_cap) || maxV;
        let capV = baseCap;
        if (WALL_VIEW === "pkg") {
          const p65 = vals[Math.max(0, Math.min(vals.length - 1, Math.floor(0.65 * (vals.length - 1))))];
          capV = Math.min(p65, baseCap * PAX + 4200 * 5 * (STAY_TYPE === "homestay" ? 1 : ROOMS));
        } else if (WALL_VIEW === "fsc") {
          const p65 = vals[Math.max(0, Math.min(vals.length - 1, Math.floor(0.65 * (vals.length - 1))))];
          capV = p65;
        }
        evaluatedCandidates.push({
          code,
          route: rd,
          pts,
          minV,
          commonV,
          maxV,
          capV,
          bestPt: ranked[0],
          cheapest: ranked.slice(0, 3)
        });
      });

      if (evaluatedCandidates.length) {
        evaluatedCandidates.sort((a, b) => a.minV - b.minV);
        return evaluatedCandidates[0];
      }

      // Honest empty placeholder so pinned default city remains visible
      const g = WALL_CITY_GROUPS.find(x => x.code === code);
      const meta = DASH?.route_meta?.[code];
      const fallbackName = g?.label || meta?.name || code;
      const fallbackOrig = meta?.origin_name || (WALL_ORIGIN === "ALL" ? "" : (WALL_ORIGIN === "RMQ" ? "台中" : "桃園"));
      return {
        code,
        route: {
          key: meta ? code : (g ? g.code : code),
          origin: WALL_ORIGIN === "ALL" ? (code.startsWith("TPE_") ? "TPE" : "RMQ") : WALL_ORIGIN,
          origin_name: fallbackOrig,
          name: fallbackName,
          region: g?.region || meta?.region || "jp",
          reasonable_cap: meta?.real_market || 12000
        },
        pts: [],
        minV: 0,
        commonV: 0,
        maxV: 0,
        capV: meta?.real_market || 12000,
        bestPt: null,
        cheapest: [],
        isEmpty: true
      };
    }

    function buildWallAxisSvg(normCal) {
      const sMs = fwParseMs(normCal.range_start), eMs = fwParseMs(normCal.range_end);
      const span = Math.max(eMs - sMs, 86400000);
      const W = 600;
      const xOf = iso => ((fwParseMs(iso) - sMs) / span) * W;
      const usedX = [];
      const holLabels = [];
      (normCal.holidays_tw || []).forEach(h => {
        const hs = Math.max(fwParseMs(h.start), sMs);
        const he = Math.min(fwParseMs(h.end), eMs);
        if (he < sMs || hs > eMs) return;
        const cx = ((hs + he) / 2 - sMs) / span * W;
        if (usedX.some(px => Math.abs(cx - px) < 42)) return;
        usedX.push(cx);
        const lbl = h.id === "winter" ? "寒假/春節" : h.label;
        holLabels.push(`<text x="${cx.toFixed(1)}" y="11" text-anchor="middle">${escapeHtml(lbl)}</text>`);
      });

      const months = [];
      const cur = new Date(sMs);
      cur.setUTCDate(1);
      if (cur.getTime() < sMs) cur.setUTCMonth(cur.getUTCMonth() + 1);
      while (cur.getTime() <= eMs) {
        const iso = cur.toISOString().slice(0, 10);
        const mx = xOf(iso);
        if (mx >= 0 && mx <= W) {
          months.push(`<text x="${mx.toFixed(1)}" y="21" text-anchor="middle" opacity="0.72">${cur.getUTCMonth() + 1}月</text>`);
        }
        cur.setUTCMonth(cur.getUTCMonth() + 1);
      }
      return `<div></div><svg class="fw-axis-svg" viewBox="0 0 ${W} 24" preserveAspectRatio="none">${holLabels.join("")}${months.join("")}</svg><div></div>`;
    }

    function buildWallRowSvg(row, normCal, opts = {}) {
      const W = opts.width || 600;
      const H = opts.height || 68;
      const padT = 8, padB = 8;
      const plotH = H - padT - padB;
      const sMs = fwParseMs(normCal.range_start), eMs = fwParseMs(normCal.range_end);
      const span = Math.max(eMs - sMs, 86400000);
      const xOf = iso => ((fwParseMs(iso) - sMs) / span) * W;

      const pts = row.pts || [];
      const yBaseLo = pts.length ? Math.min(row.minV, row.capV) : row.capV * 0.7;
      const yBaseHi = pts.length ? Math.max(row.maxV, row.capV) : row.capV * 1.25;
      const yLo = Math.max(0, yBaseLo * 0.86);
      const yHi = Math.max(yBaseHi, yLo + 2000) * 1.12;
      const yOf = val => padT + (1 - (val - yLo) / Math.max(yHi - yLo, 1)) * plotH;

      const bgParts = [];
      (normCal.holidays_tw || []).forEach(h => {
        const hs = Math.max(fwParseMs(h.start), sMs);
        const he = Math.min(fwParseMs(h.end), eMs);
        if (he < sMs || hs > eMs) return;
        const x1 = ((hs - sMs) / span) * W;
        const x2 = Math.max(x1 + 3, ((he - sMs) / span) * W);
        bgParts.push(`<rect x="${x1.toFixed(1)}" y="0" width="${(x2 - x1).toFixed(1)}" height="${H}" fill="#EFE9DC" opacity="0.88" />`);
      });

      if (row.route.region === "jp") {
        (normCal.peaks_jp || []).forEach(pk => {
          const pm = fwParseMs(pk.start);
          if (pm >= sMs && pm <= eMs) {
            const px = ((pm - sMs) / span) * W;
            bgParts.push(`<line x1="${px.toFixed(1)}" y1="0" x2="${px.toFixed(1)}" y2="${H}" stroke="#CFA9A9" stroke-width="1" stroke-dasharray="2,2" />`);
          }
        });
      }

      const capClamped = Math.max(yLo, Math.min(row.capV, yHi));
      const yCap = yOf(capClamped);
      bgParts.push(`<rect x="0" y="${yCap.toFixed(1)}" width="${W}" height="${Math.max(0, H - padB - yCap).toFixed(1)}" fill="#C4D7C8" opacity="0.52" />`);
      bgParts.push(`<line x1="0" y1="${yCap.toFixed(1)}" x2="${W}" y2="${yCap.toFixed(1)}" stroke="#8FB096" stroke-width="1" stroke-dasharray="4,3" />`);

      if (!pts.length) {
        const msg = WALL_VIEW === "fsc" ? "本區間暫無純傳航報價" : "待下次掃描累積未來日期";
        return `<svg class="${opts.cls || 'fw-row-svg'}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${bgParts.join("")}<text x="${W / 2}" y="${H / 2 + 4}" text-anchor="middle" fill="#6B6860" font-size="11" font-weight="600">${escapeHtml(msg)}</text></svg>`;
      }

      const pathParts = [];
      let seg = [];
      let prevMs = null;
      pts.forEach(p => {
        const pm = fwParseMs(p.d);
        if (prevMs !== null && (pm - prevMs) / 86400000 > 21) {
          if (seg.length >= 2) pathParts.push(`<polyline fill="none" stroke="#1F4E3D" stroke-width="${opts.strokeW || 2}" points="${seg.join(" ")}" />`);
          seg = [];
        }
        seg.push(`${xOf(p.d).toFixed(1)},${yOf(p.val).toFixed(1)}`);
        prevMs = pm;
      });
      if (seg.length >= 2) pathParts.push(`<polyline fill="none" stroke="#1F4E3D" stroke-width="${opts.strokeW || 2}" points="${seg.join(" ")}" />`);
      if (pts.length === 1) {
        const y0 = yOf(pts[0].val);
        pathParts.push(`<line x1="0" y1="${y0.toFixed(1)}" x2="${W}" y2="${y0.toFixed(1)}" stroke="#1F4E3D" stroke-width="1.2" stroke-dasharray="4,3" opacity="0.55" />`);
      }

      const lowDate = row.bestPt?.d;
      const dots = pts.map(p => {
        const isLow = p.d === lowDate && p.val === row.minV;
        const cx = xOf(p.d).toFixed(1);
        const cy = yOf(p.val).toFixed(1);
        const r = isLow ? (opts.lowR || 6) : (opts.dotR || 3.4);
        return `<circle class="fw-dot ${isLow ? 'is-low' : ''}" cx="${cx}" cy="${cy}" r="${r}" fill="${isLow ? '#C99A3B' : '#1F4E3D'}" stroke="#FFFFFF" stroke-width="${isLow ? 2 : 1}" data-act="fw-dot" data-rk="${escapeHtml(row.route.key)}" data-code="${escapeHtml(row.code)}" data-d="${escapeHtml(p.d)}" data-r="${escapeHtml(p.r)}" data-td="${p.td}" data-lv="${p.lv}" data-al="${escapeHtml(p.al)}" data-val="${p.val}" data-landed="${p.landed}" data-pkg="${p.pkgTotal}" data-nightly="${p.nightly}" data-fsc="${p.isFsc ? '1' : '0'}" data-fsp="${Math.round(p.fscSpread || 0)}" />`;
      }).join("");

      return `<svg class="${opts.cls || 'fw-row-svg'}" viewBox="0 0 ${W} ${H}">${bgParts.join("")}${pathParts.join("")}${dots}</svg>`;
    }

    function renderForwardWall() {
      const container = document.getElementById("fwRowsContainer");
      if (!container) return;
      const normCal = buildNormalizedForwardCal();

      document.querySelectorAll("#fwViewGroup [data-fw-view]").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.fwView === WALL_VIEW);
      });
      document.querySelectorAll("#fwOriginGroup [data-fw-origin]").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.fwOrigin === WALL_ORIGIN);
      });
      const cntEl = document.getElementById("fwPinCount");
      if (cntEl) cntEl.textContent = String(WALL_PINS.length);

      const metaEl = document.getElementById("fwMetaLine");
      if (metaEl) {
        const viewTxt = WALL_VIEW === "fsc" ? "純傳航" : (WALL_VIEW === "pkg" ? `機＋酒（${PAX}人）` : "綜合最優落地");
        const parkTxt = TPE_FREE_PARK ? "・已免停" : "";
        metaEl.textContent = `${normCal.updated_at ? `更新 ${normCal.updated_at}｜` : ""}${viewTxt}${parkTxt}・嚴格 5–7 天直飛`;
      }

      const axisEl = document.getElementById("fwHeaderAxis");
      if (axisEl) axisEl.innerHTML = buildWallAxisSvg(normCal);

      const rows = WALL_PINS.map(code => pickWallRowForPin(code, normCal));
      LAST_WALL_ROWS = rows;

      const maxPts = rows.reduce((m, r) => Math.max(m, r.pts.length), 0);
      const noticeEl = document.getElementById("fwFallbackNotice");
      if (noticeEl) {
        if (maxPts < 3) {
          noticeEl.style.display = "block";
          noticeEl.textContent = "目前僅含現有快照資料（待下次掃描累積完整 6 個月日期點位）。已顯示最新實測值，絕不造假補值。";
        } else {
          noticeEl.style.display = "none";
        }
      }

      container.innerHTML = rows.map(row => {
        const alName = row.bestPt?.al || "待更新";
        const bs = getAirlineBrandStyle(alName);
        const cityDisplay = String(row.route.name || row.code).replace(/成田|關西|仁川/g, "");
        const origLabel = row.route.origin_name || "";
        const priceHtml = row.pts.length
          ? `<div class="fw-stat-low nums">最低 $${row.minV.toLocaleString()}</div><div class="fw-stat-common nums">常見 $${row.commonV.toLocaleString()}</div>`
          : `<div class="fw-stat-common">待掃描累積</div>`;
        const rightHtml = row.pts.length
          ? `<div class="fw-scale-max">最高<strong class="nums">$${row.maxV.toLocaleString()}</strong></div><div class="fw-scale-cap">合理價<strong class="nums">$${row.capV.toLocaleString()}</strong></div>`
          : `<div class="fw-scale-cap">參考<strong class="nums">$${row.capV.toLocaleString()}</strong></div>`;
        return `<div class="fw-row" data-act="fw-row" data-code="${escapeHtml(row.code)}" data-rk="${escapeHtml(row.route.key)}">
          <div class="fw-row-left">
            <div class="fw-city-line"><span class="fw-city-name serif">${escapeHtml(cityDisplay)}</span><span class="fw-orig-tag">${escapeHtml(origLabel)}</span></div>
            <span class="fw-airline-pill" style="background:${row.pts.length ? bs.color : '#8E928C'};">${escapeHtml(row.pts.length ? bs.short : '待更新')}</span>
            ${priceHtml}
          </div>
          <div class="fw-svg-wrap">${buildWallRowSvg(row, normCal)}</div>
          <div class="fw-row-right">${rightHtml}</div>
        </div>`;
      }).join("");
    }

    function setForwardWallView(view) {
      WALL_VIEW = (view === "fsc" || view === "pkg") ? view : "all";
      closeForwardWallPopover();
      renderForwardWall();
    }

    function setForwardWallOrigin(origin) {
      WALL_ORIGIN = (origin === "RMQ" || origin === "TPE") ? origin : "ALL";
      closeForwardWallPopover();
      renderForwardWall();
    }

    function closeForwardWallPopover() {
      const pop = document.getElementById("fwPointPopover");
      if (pop) pop.style.display = "none";
    }

    function openForwardWallPointPopover(el) {
      const pop = document.getElementById("fwPointPopover");
      if (!pop || !el) return;
      const d = el.dataset;
      const row = LAST_WALL_ROWS.find(x => x.route.key === d.rk) || LAST_WALL_ROWS.find(x => x.code === d.code);
      const cityName = row?.route?.name || d.code;
      const origName = row?.route?.origin_name || (String(d.rk).startsWith("TPE_") ? "桃園" : "台中");
      const origCode = row?.route?.origin || (String(d.rk).startsWith("TPE_") ? "TPE" : "RMQ");
      const destCode = row?.route?.dest || String(d.rk).replace(/^TPE_/, "");
      const isFsc = d.fsc === "1";
      const fsp = Number(d.fsp) || 0;
      const fscTxt = isFsc
        ? `<span class="badge b-fsc-direct">✈️ 傳統航空</span>`
        : (fsp > 2000 ? `<span class="badge b-fsc-lccwin">廉航省傳航 $${fsp.toLocaleString()}</span>` : (fsp > 0 ? `<span class="badge b-fsc-better">距傳航差 $${fsp.toLocaleString()}</span>` : `<span class="badge b-fsc-invert">留意傳航價差</span>`));

      const flightUrl = safeHttpUrl(`https://www.google.com/travel/flights?q=Flights%20to%20${destCode}%20from%20${origCode}%20on%20${d.d}%20through%20${d.r}%20nonstop`);
      const stayUrls = buildStayPlatformUrls({ name: cityName, dep_date: d.d, ret_date: d.r, nights: Math.max((Number(d.td) || 6) - 1, 1) }, PAX);
      const bs = getAirlineBrandStyle(d.al);

      pop.innerHTML = `
        <div class="fw-pop-head">
          <div>
            <div style="font-weight:800;font-size:0.9rem;">${escapeHtml(origName)} ➔ ${escapeHtml(cityName)}</div>
            <div style="font-size:0.72rem;opacity:0.78;">${escapeHtml(d.d)} ～ ${escapeHtml(d.r)}（${escapeHtml(d.td)}天・需請 ${escapeHtml(d.lv)} 天假）</div>
          </div>
          <button type="button" class="fw-pop-close" data-act="fw-pop-close" aria-label="關閉">✕</button>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
          <span class="fw-airline-pill" style="background:${bs.color};">${escapeHtml(d.al)}</span>
          ${fscTxt}
        </div>
        <div class="fw-pop-price nums">${WALL_VIEW === "pkg" ? `${PAX}人機酒 $${Number(d.pkg).toLocaleString()}` : `單人落地 $${Number(d.landed).toLocaleString()}`}</div>
        <div style="font-size:0.71rem;opacity:0.82;">${WALL_VIEW === "pkg" ? `單人機票落地 $${Number(d.landed).toLocaleString()}・估宿 $${Number(d.nightly).toLocaleString()}/晚` : `${PAX}人機＋酒試算 $${Number(d.pkg).toLocaleString()}（估宿 $${Number(d.nightly).toLocaleString()}/晚）`}</div>
        <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">
          <a class="btn active" style="flex:1;text-align:center;text-decoration:none;font-size:0.72rem;" href="${flightUrl}" target="_blank" rel="noopener">查該日機票</a>
          <button type="button" class="btn" style="flex:1;font-size:0.72rem;" data-act="fw-pop-jump" data-rk="${escapeHtml(d.rk)}">登機證詳情</button>
        </div>
        <div class="fw-pop-stays">
          <a href="${safeHttpUrl(stayUrls.booking)}" target="_blank" rel="noopener">Booking.com</a>
          <a href="${safeHttpUrl(stayUrls.airbnb)}" target="_blank" rel="noopener">Airbnb 整層</a>
          <a href="${safeHttpUrl(stayUrls.agoda)}" target="_blank" rel="noopener">Agoda</a>
          <a href="${safeHttpUrl(stayUrls.googleHotels)}" target="_blank" rel="noopener">Google Hotels</a>
        </div>`;

      pop.style.display = "block";
      const rect = el.getBoundingClientRect();
      const pw = pop.offsetWidth || 320;
      const ph = pop.offsetHeight || 240;
      let left = rect.left + rect.width / 2 - pw / 2;
      let top = rect.bottom + 8;
      if (left < 12) left = 12;
      if (left + pw > window.innerWidth - 12) left = window.innerWidth - pw - 12;
      if (top + ph > window.innerHeight - 12) top = Math.max(12, rect.top - ph - 8);
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    }

    function openForwardWallSpotlight(code, rk) {
      const normCal = buildNormalizedForwardCal();
      const row = LAST_WALL_ROWS.find(x => x.code === code) || pickWallRowForPin(code, normCal);
      if (!row) return;
      const hasDashRoute = (DASH?.routes || []).some(r => r.key === (rk || row.route.key));
      const boxes = (row.cheapest || []).map(cd => {
        const rangeTxt = `${cd.d.slice(5).replace("-", "/")}–${cd.r.slice(5).replace("-", "/")}`;
        return `<div class="fw-spot-box"><strong>${escapeHtml(rangeTxt)} $${cd.val.toLocaleString()}</strong><span>${cd.td}天・請 ${cd.lv} 天假・${escapeHtml(cd.al)}</span></div>`;
      }).join("");
      const jumpRk = hasDashRoute ? (rk || row.route.key) : "";
      openStudioModal(`${row.route.origin_name || ""} ➔ ${row.route.name}・6 個月走勢詳解`, `
        <div style="font-size:0.76rem;color:var(--muted);margin-bottom:8px;">
          ${row.pts.length ? `最低 $${row.minV.toLocaleString()} ｜ 常見 $${row.commonV.toLocaleString()} ｜ 最高 $${row.maxV.toLocaleString()} ｜ 合理價上緣 $${row.capV.toLocaleString()}` : "目前尚無符合 5–7 天條件的未過期報價。"}
        </div>
        ${buildWallRowSvg(row, normCal, { width: 680, height: 195, cls: "fw-spot-svg", strokeW: 2.6, lowR: 7, dotR: 4.2 })}
        ${boxes ? `<div class="fw-spot-dates">${boxes}</div>` : ""}
        <div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end;flex-wrap:wrap;">
          ${jumpRk ? `<button type="button" class="st-btn-main" data-act="fw-spot-jump" data-rk="${escapeHtml(jumpRk)}">切至戰情室登機證詳情 ➔</button>` : ""}
          <button type="button" class="st-btn-main sec" onclick="closeStudioModal()">關閉</button>
        </div>
      `);
    }

    function jumpForwardWallToRoute(rk) {
      if (!rk) return;
      if ((DASH?.routes || []).some(r => r.key === rk)) {
        if (typeof setRadarDepth === "function") setRadarDepth("commander");
        if (typeof selectRoute === "function") selectRoute(rk);
        const targetEl = document.getElementById("commanderWorkspace");
        if (targetEl) targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (typeof showToast === "function") {
        showToast("此航線今日暫無戰情室主報價，已保留走勢紀錄供參考");
      }
    }

    function saveWallPins() {
      try { localStorage.setItem(WALL_PINS_KEY, JSON.stringify(WALL_PINS)); } catch (_) {}
    }

    function toggleForwardWallPin(code) {
      const up = String(code || "").toUpperCase();
      if (!up) return;
      if (WALL_PINS.includes(up)) {
        if (WALL_PINS.length <= 1) {
          if (typeof showToast === "function") showToast("至少保留 1 座城市");
          return;
        }
        WALL_PINS = WALL_PINS.filter(x => x !== up);
      } else {
        WALL_PINS.push(up);
      }
      saveWallPins();
      renderForwardWall();
      openForwardWallPinsModal();
    }

    function moveForwardWallPin(code, dir) {
      const up = String(code || "").toUpperCase();
      const idx = WALL_PINS.indexOf(up);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= WALL_PINS.length) return;
      const arr = WALL_PINS.slice();
      [arr[idx], arr[next]] = [arr[next], arr[idx]];
      WALL_PINS = arr;
      saveWallPins();
      renderForwardWall();
      openForwardWallPinsModal();
    }

    function resetForwardWallPins() {
      WALL_PINS = WALL_DEFAULT_CITIES.slice();
      saveWallPins();
      renderForwardWall();
      openForwardWallPinsModal();
      if (typeof showToast === "function") showToast("已還原預設 6 城走勢牆");
    }

    function openForwardWallPinsModal() {
      const catalog = getWallCityCatalog();
      const nameOf = code => (catalog.find(c => c.code === code)?.label || code);
      const pinnedHtml = WALL_PINS.map((c, idx) => `
        <div class="fw-pin-item">
          <div><strong>${idx + 1}. ${escapeHtml(nameOf(c))}</strong> <span style="color:var(--muted);font-size:0.7rem;">${escapeHtml(c)}</span></div>
          <div style="display:flex;gap:4px;">
            <button type="button" class="btn" style="padding:2px 7px;font-size:0.7rem;" data-act="fw-pin-move" data-code="${escapeHtml(c)}" data-dir="-1" ${idx === 0 ? "disabled" : ""}>↑</button>
            <button type="button" class="btn" style="padding:2px 7px;font-size:0.7rem;" data-act="fw-pin-move" data-code="${escapeHtml(c)}" data-dir="1" ${idx === WALL_PINS.length - 1 ? "disabled" : ""}>↓</button>
            <button type="button" class="btn" style="padding:2px 7px;font-size:0.7rem;color:var(--terra);" data-act="fw-pin-toggle" data-code="${escapeHtml(c)}">移除</button>
          </div>
        </div>`).join("");
      const catalogHtml = catalog.map(item => {
        const pinned = WALL_PINS.includes(item.code);
        return `<button type="button" class="fw-pin-add-btn ${pinned ? 'is-pinned' : ''}" data-act="fw-pin-toggle" data-code="${escapeHtml(item.code)}">${pinned ? "✓ " : "＋ "}${escapeHtml(item.label)}<br/><span style="opacity:0.7;font-size:0.65rem;">${escapeHtml(item.sub)}</span></button>`;
      }).join("");
      openStudioModal(`自訂顯示城市（目前 ${WALL_PINS.length}）`, `
        <div style="font-size:0.75rem;color:var(--muted);margin-bottom:8px;">設定自動存於本機（<code>rmq_wall_pins_v84</code>），隨時可追加 35 條航線或熱門城市組。</div>
        <div style="margin-bottom:10px;">${pinnedHtml}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin:8px 0 4px;">
          <strong style="font-size:0.8rem;">點擊加入／移除城市或單一航線</strong>
          <button type="button" class="btn" style="font-size:0.7rem;" data-act="fw-pin-reset">還原預設 6 城</button>
        </div>
        <div class="fw-pin-catalog">${catalogHtml}</div>
      `);
    }

    function exportForwardWallPng() {
      const normCal = buildNormalizedForwardCal();
      const rows = WALL_PINS.map(code => pickWallRowForPin(code, normCal));
      if (!rows.length) {
        if (typeof showToast === "function") showToast("目前沒有可匯出的城市");
        return;
      }
      const W = 1080;
      const rowH = 148, rowGap = 14, headH = 165, footH = 195;
      const H = Math.max(1350, headH + rows.length * rowH + Math.max(rows.length - 1, 0) * rowGap + footH);
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const rr = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };

      ctx.fillStyle = "#FAF7F0";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#9E7018";
      ctx.font = "bold 18px 'Noto Sans TC', sans-serif";
      ctx.fillText("TAICHUNG TRAVEL CONCIERGE v8.4", 48, 52);
      ctx.fillStyle = "#1C2420";
      ctx.font = "bold 40px 'Noto Sans TC', sans-serif";
      ctx.fillText("未來 6 個月便宜日期一次看", 48, 102);
      const viewTxt = WALL_VIEW === "fsc" ? "純傳航比價" : (WALL_VIEW === "pkg" ? `機＋酒總價（${PAX}人）` : "綜合最優落地");
      ctx.fillStyle = "#6B6860";
      ctx.font = "18px 'Noto Sans TC', sans-serif";
      ctx.fillText(`${normCal.updated_at || fwTodayIso()} ｜ ${viewTxt} ｜ 嚴格 5–7 天直飛`, 48, 136);

      // Legend
      ctx.fillStyle = "#C4D7C8"; ctx.fillRect(720, 82, 24, 14);
      ctx.fillStyle = "#1C2420"; ctx.font = "16px 'Noto Sans TC', sans-serif"; ctx.fillText("合理價帶", 752, 95);
      ctx.fillStyle = "#EFE9DC"; ctx.fillRect(838, 82, 24, 14);
      ctx.fillStyle = "#1C2420"; ctx.fillText("台灣假期", 870, 95);
      ctx.fillStyle = "#C99A3B"; ctx.beginPath(); ctx.arc(964, 89, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#9E7018"; ctx.font = "bold 16px 'Noto Sans TC', sans-serif"; ctx.fillText("最低價", 978, 95);

      const sMs = fwParseMs(normCal.range_start), eMs = fwParseMs(normCal.range_end);
      const span = Math.max(eMs - sMs, 86400000);
      const pxL = 258, pxW = 674;
      const xOf = iso => pxL + ((fwParseMs(iso) - sMs) / span) * pxW;

      rows.forEach((row, idx) => {
        const y0 = headH + idx * (rowH + rowGap);
        rr(44, y0, W - 88, rowH, 16);
        ctx.fillStyle = "#FDFBF7";
        ctx.fill();
        ctx.strokeStyle = "#E6DFD2";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const cityTxt = String(row.route.name || row.code).replace(/成田|關西|仁川/g, "");
        ctx.fillStyle = "#1C2420";
        ctx.font = "bold 24px 'Noto Sans TC', sans-serif";
        ctx.fillText(cityTxt, 66, y0 + 44);
        ctx.fillStyle = "#6B6860";
        ctx.font = "15px 'Noto Sans TC', sans-serif";
        ctx.fillText(row.route.origin_name || "", 152, y0 + 42);

        const bs = getAirlineBrandStyle(row.bestPt?.al || "待更新");
        rr(66, y0 + 58, 96, 26, 13);
        ctx.fillStyle = row.pts.length ? bs.color : "#8E928C";
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 14px 'Noto Sans TC', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(row.pts.length ? bs.short : "待更新", 114, y0 + 76);
        ctx.textAlign = "left";

        if (row.pts.length) {
          ctx.fillStyle = "#9E7018"; ctx.font = "bold 18px 'Noto Sans TC', sans-serif";
          ctx.fillText(`最低 $${row.minV.toLocaleString()}`, 66, y0 + 108);
          ctx.fillStyle = "#6B6860"; ctx.font = "15px 'Noto Sans TC', sans-serif";
          ctx.fillText(`常見 $${row.commonV.toLocaleString()}`, 66, y0 + 131);
        } else {
          ctx.fillStyle = "#6B6860"; ctx.font = "15px 'Noto Sans TC', sans-serif";
          ctx.fillText("待下次掃描", 66, y0 + 114);
        }

        const pTop = y0 + 22, pH = rowH - 44;
        const yBaseLo = row.pts.length ? Math.min(row.minV, row.capV) : row.capV * 0.7;
        const yBaseHi = row.pts.length ? Math.max(row.maxV, row.capV) : row.capV * 1.25;
        const yLo = Math.max(0, yBaseLo * 0.86);
        const yHi = Math.max(yBaseHi, yLo + 2000) * 1.12;
        const yOf = v => pTop + (1 - (v - yLo) / Math.max(yHi - yLo, 1)) * pH;

        (normCal.holidays_tw || []).forEach(h => {
          const hs = Math.max(fwParseMs(h.start), sMs), he = Math.min(fwParseMs(h.end), eMs);
          if (he < sMs || hs > eMs) return;
          const x1 = pxL + ((hs - sMs) / span) * pxW;
          const x2 = Math.max(x1 + 4, pxL + ((he - sMs) / span) * pxW);
          ctx.fillStyle = "#EFE9DC";
          ctx.fillRect(x1, pTop, x2 - x1, pH);
        });

        const capClamped = Math.max(yLo, Math.min(row.capV, yHi));
        const yCap = yOf(capClamped);
        ctx.fillStyle = "rgba(196, 215, 200, 0.56)";
        ctx.fillRect(pxL, yCap, pxW, Math.max(0, pTop + pH - yCap));
        ctx.strokeStyle = "#8FB096"; ctx.lineWidth = 1.2; ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(pxL, yCap); ctx.lineTo(pxL + pxW, yCap); ctx.stroke(); ctx.setLineDash([]);

        if (row.pts.length >= 2) {
          ctx.strokeStyle = "#1F4E3D"; ctx.lineWidth = 2.8;
          let started = false, prevMs = null;
          ctx.beginPath();
          row.pts.forEach(p => {
            const pm = fwParseMs(p.d);
            const px = xOf(p.d), py = yOf(p.val);
            if (!started || (prevMs !== null && (pm - prevMs) / 86400000 > 21)) { ctx.moveTo(px, py); started = true; }
            else ctx.lineTo(px, py);
            prevMs = pm;
          });
          ctx.stroke();
        }
        row.pts.forEach(p => {
          const isLow = row.bestPt && p.d === row.bestPt.d && p.val === row.minV;
          ctx.beginPath();
          ctx.arc(xOf(p.d), yOf(p.val), isLow ? 8.5 : 4.5, 0, Math.PI * 2);
          ctx.fillStyle = isLow ? "#C99A3B" : "#1F4E3D";
          ctx.fill();
          ctx.strokeStyle = "#FFFFFF";
          ctx.lineWidth = isLow ? 2.4 : 1.2;
          ctx.stroke();
        });

        ctx.fillStyle = "#6B6860"; ctx.font = "13px 'Noto Sans TC', sans-serif";
        if (row.pts.length) {
          ctx.fillText("最高", 948, y0 + 38);
          ctx.fillStyle = "#1C2420"; ctx.font = "bold 16px 'Noto Sans TC', sans-serif";
          ctx.fillText(`$${row.maxV.toLocaleString()}`, 948, y0 + 58);
        }
        ctx.fillStyle = "#4B6E54"; ctx.font = "13px 'Noto Sans TC', sans-serif";
        ctx.fillText("合理價", 948, y0 + 102);
        ctx.fillStyle = "#2F593A"; ctx.font = "bold 16px 'Noto Sans TC', sans-serif";
        ctx.fillText(`$${row.capV.toLocaleString()}`, 948, y0 + 122);
      });

      // Bottom champion cheapest dates callout
      const populated = rows.filter(r => r.pts.length);
      const champ = populated.sort((a, b) => a.minV - b.minV)[0];
      const footY = H - footH + 40;
      if (champ && champ.cheapest.length) {
        ctx.fillStyle = "#1C2420";
        ctx.font = "bold 20px 'Noto Sans TC', sans-serif";
        ctx.fillText(`冠軍低價窗：${champ.route.origin_name || ""}→${champ.route.name} 最便宜日期`, 48, footY);
        champ.cheapest.slice(0, 3).forEach((cd, bi) => {
          const bx = 48 + bi * 336;
          rr(bx, footY + 18, 312, 72, 12);
          ctx.fillStyle = "#F3ECE0"; ctx.fill();
          ctx.strokeStyle = "#D8C9AA"; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.fillStyle = "#1F4E3D"; ctx.font = "bold 19px 'Noto Sans TC', sans-serif"; ctx.textAlign = "center";
          ctx.fillText(`${cd.d.slice(5).replace("-", "/")}–${cd.r.slice(5).replace("-", "/")}  $${cd.val.toLocaleString()}`, bx + 156, footY + 50);
          ctx.fillStyle = "#6B6860"; ctx.font = "14px 'Noto Sans TC', sans-serif";
          ctx.fillText(`${cd.td}天・請 ${cd.lv} 天假・${cd.al}`, bx + 156, footY + 74);
          ctx.textAlign = "left";
        });
      }
      ctx.fillStyle = "#6B6860"; ctx.font = "15px 'Noto Sans TC', sans-serif"; ctx.textAlign = "center";
      ctx.fillText("零額外 SerpApi 消耗 ｜ 嚴格 5–7 天直飛 ｜ 缺資料誠實留白斷點", W / 2, H - 30);

      const dataUrl = canvas.toDataURL("image/png");
      window.__LAST_WALL_PNG_LEN = dataUrl.length;
      window.__LAST_WALL_PNG_DIM = { w: W, h: H };
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `rmq_forward_price_wall_v84_${fwTodayIso()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (typeof showToast === "function") showToast("已匯出 1080px 雜誌級走勢海報 PNG！", "ok");
    }

