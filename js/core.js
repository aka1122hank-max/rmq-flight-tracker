// v7.4 js/core.js — Constants, Lock, Theme, Router, PWA, #sync=, Pocket Tools & Event Delegation
    // ==========================================
    // 密碼鎖設定（預設密碼 8616；更動密碼請換 SHA-256 並將 v1 改為 v2）
    // ==========================================
    // ==========================================
    // v7.3 shared UI utilities: HTML escaping, toast, safe URLs
    // ==========================================
    function escapeHtml(str) {
      return String(str ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    }
    function safeHttpUrl(u) {
      try {
        const x = new URL(String(u || ""), location.href);
        return (x.protocol === "https:" || x.protocol === "http:") ? x.href : "";
      } catch (_) { return ""; }
    }
    function showToast(msg, tone = "info", ms = 2800) {
      let host = document.getElementById("toastHost");
      if (!host) {
        host = document.createElement("div");
        host.id = "toastHost";
        host.className = "toast-host";
        host.setAttribute("role", "status");
        host.setAttribute("aria-live", "polite");
        document.body.appendChild(host);
      }
      const el = document.createElement("div");
      el.className = "toast-item tone-" + (["ok", "warn", "info"].includes(tone) ? tone : "info");
      el.textContent = String(msg ?? "");
      host.appendChild(el);
      while (host.children.length > 3) host.removeChild(host.firstChild);
      setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 320); }, ms);
    }

    const PASSCODE_SHA256 = "14bc33c0f01c50400af4395f3811f18624cf606be0e7ce3760c6fae9ed26d4bb";
    const LOCK_STORAGE_KEY = "rmq_radar_unlocked_v1";

    // 前端保底精品房價基準（相容 v3.1 舊版 JSON，確保無縫升級）
    const HOTEL_BASELINE_FALLBACK = {
      OKA: 4100, NGO: 3700, TAK: 3500, KMJ: 3600, NRT: 4600, CTS: 4300,
      DAD: 3600, HAN: 3200, PQC: 4200, CNX: 3300, ICN: 3900,
      TPE_KKJ: 3300, TPE_OIT: 3900, TPE_KMQ: 3800, TPE_BKK: 3600, TPE_CNX: 3300,
      TPE_CTS: 4300, TPE_HKD: 3800, TPE_AKJ: 3600, TPE_SDJ: 3600, TPE_HNA: 3500,
      TPE_AXT: 3300, TPE_FKS: 3200, TPE_KIJ: 3400, TPE_IBR: 3200, TPE_NRT: 4600,
      TPE_HND: 4800, TPE_KIX: 4200, TPE_OKJ: 3400, TPE_YGJ: 3500, TPE_KCZ: 3400,
      TPE_FUK: 4100, TPE_HSG: 3300, TPE_KMI: 3400, TPE_ISG: 4500
    };
    const TW_HOLIDAYS_JS = [
      ["2027-01-01", "2027-01-03"], ["2027-02-05", "2027-02-11"],
      ["2027-02-27", "2027-03-01"], ["2027-04-03", "2027-04-06"],
      ["2027-04-30", "2027-05-02"], ["2027-06-09", "2027-06-09"],
      ["2027-09-15", "2027-09-15"], ["2027-10-09", "2027-10-11"]
    ];
    const WEEKDAYS_ZH = ["日", "一", "二", "三", "四", "五", "六"];

    let DASH = null;
    let LEDGER = null;
    let FORWARD_CAL = null;
    let DEST_INTEL = null;
    let LIVE_INTEL = null;
    let CLEARANCE_LIVE_DEALS = [];
    let PAX = 2;
    let ROOMS = 1;
    let HOTEL_TIER = "light";
    let HOTEL_MULT = 2600 / 4600;
    let ACTIVE_PRESET = "couple";
    let SELECTED_KEY = null;
    let CHART = null;
    let CHART_MODE = "route";
    let DATA_LOADED = false;
    let CURATION = null;
    let ACTIVE_CURATION_KEY = "TAK";
    let CURATED_ONLY = false;
    let S_GRADE_ONLY = false;
    let BUY_ONLY = false;
    let FSC_ONLY = false;
    let STAY_TYPE = "hotel";
    let INCLUDE_LOCAL = false;
    let PINNED_KEYS = [];
    const NOTES_STORAGE_KEY = "rmq_custom_notes_v1";
    let CUSTOM_NOTES = {};
    try { CUSTOM_NOTES = JSON.parse(localStorage.getItem(NOTES_STORAGE_KEY) || "{}") || {}; } catch (_) { CUSTOM_NOTES = {}; }

    const FALLBACK_CURATION = {"schema_version":4,"updated_at":"2026-12-20","cities":{"TAK":{"iata":"TAK","origin":"RMQ","city_zh":"高松","prefecture":"香川・瀨戶內","subtitle":"庭園建築、設計湯屋與瀨戶內海的緩慢節奏","vibe_quote":"把行程減到一天兩個點，留給清晨的栗林公園與午後的佛生山湯煙。","seasons":{"spring":{"label":"春季新綠（3–5月）","line_teaser":"栗林公園新綠＋瀨戶內海微風最舒爽，考後檔完美避開黃金週","note":"氣溫宜人最適合跳島直島與清晨逛園；5 月下旬起梅雨前海風清透，拍照光線最佳。"},"summer":{"label":"盛夏避暑（6–8月）","line_teaser":"早晨逛園＋正午躲進佛生山設計湯屋與室內美術館吹冷氣","note":"中午日照強，建議 07:30 晨遊栗林公園，11:30 後轉進冷氣展館、北濱倉庫咖啡與佛生山溫泉吃刨冰。"},"autumn":{"label":"秋楓藝術（9–11月）","line_teaser":"栗林公園楓紅倒影＋微涼海風最適合跳島看建築","note":"11 月中下旬栗林公園紅葉倒映南湖極美，傍晚氣溫偏涼，正好銜接設計溫泉。"},"winter":{"label":"暖冬湯旅（12–2月）","line_teaser":"暖湯配熱騰騰釜揚手打烏龍與海港老倉庫手沖咖啡","note":"瀨戶內海冬季少雪晴朗，適合泡完佛生山露天風呂後，去老店吃剛起鍋的讚岐烏龍與烤骨付鳥。"}},"scenarios":{"couple":"2人說走就走建議：住高松港海景或佛生山周邊附大浴場質感旅宿，每天只排 2 個核心點，傍晚在北濱倉庫區小酌放空。","grad_mother_daughter":"母女考後／畢後建議：安排栗林公園和船與掬月亭抹茶、北濱 Alley 質感選物店，再挑一天輕裝跳島直島看草間彌生與地中美術館。","winter_family":"寒假親子建議：高松步調平緩不趕車，排入栗林公園遊船、讚岐烏龍麵手打教室與高松港水族館，全家老小都輕鬆。","summer_family":"暑假避暑建議：日間優先安排四國水族館、高松市美術館與琴平室內體驗，黃昏再移動到海港或溫泉湯屋。"},"stay_vibe":"首選高松車站／兵庫町商店街附天然大浴場的精品飯店（如 JR Clement Inn 或 Dormy Inn 質感房型），$3,200–$4,500 區間就能享有海景浴場與便利交通。","gourmet":["手打讚岐烏龍麵（冷掛或釜揚原味，配現炸竹輪天婦羅）","香川名物「骨付鳥」（帶骨烤雞腿，選嫩雞わかどり皮酥多汁配生啤）","瀨戶內海當季鯛魚釜飯與橄欖鰤魚刺身","北濱 Alley 老倉庫手沖單品咖啡與和三盆糖手作甜點"],"tiers":{"L1":[{"name":"栗林公園・掬月亭晨間遊船","tag":"經典必收","hours":"07:00–17:00（依季節微調，全年無休）","desc":"建於 1700 年代的池泉迴遊式大名庭園，六池十三山以紫雲山為借景，是香川最具代表性的慢旅起點。","tip":"建議 07:30 入園避開團客，先搭南湖和船，再去掬月亭喝一碗配和三盆糖的抹茶。","rule":{"type":"always_open"}},{"name":"直島跳島・地中美術館建築巡禮","tag":"瀨戶內經典","hours":"10:00–17:00（多數展館週一公休，須事前預約）","desc":"從高松港搭高速船或渡輪即可抵達，安藤忠雄清水模建築把自然光引入地下，讓莫內《睡蓮》隨天色變化。","tip":"地中美術館採完全時間預約制，確認機票日期後就先上官網卡位。","rule":{"type":"closed_weekdays","weekdays":[1],"reservation":true}}],"L2":[{"name":"佛生山溫泉・天平湯","tag":"在地日常","hours":"平日 11:00–24:00／週末 09:00–24:00（週二公休）","desc":"建築師岡昇平操刀的極簡木構溫泉，高濃度重曹泉讓肌膚滑潤，館內擺滿精選書籍與文青雜貨。","tip":"搭琴電琴平線到佛生山站散步 10 分鐘，泡完湯在休憩區吃季節刨冰，夏天特別消暑。","rule":{"type":"closed_weekdays","weekdays":[2]}},{"name":"北濱 Alley 海港倉庫聚落","tag":"在地質感","hours":"11:00–19:00（各店異，多數週二或週三公休）","desc":"由昭和時代海運倉庫改造的選物店、古書店與獨立咖啡聚落，海風配紅磚鐵皮極具港町生活感。","tip":"傍晚散步順道看瀨戶內海夕陽，接著步行去瓦町吃熱騰騰骨付鳥。","rule":{"type":"closed_weekdays","weekdays":[2]}}],"L3":[{"name":"野口勇庭園美術館","tag":"私房秘境・極稀缺","hours":"僅週二、四、六開放（10:00 / 13:00 / 15:00 三場，須預約）","desc":"日裔美籍雕塑大師野口勇生前最後 20 年的牟禮町工作室與戶外石雕庭園，因門檻極高，連多數當地居民都未曾造訪。","tip":"每場限時 1 小時且至少須提前 2 週預約，只要機票涵蓋二／四／六就值得優先搶約。","rule":{"type":"open_weekdays","weekdays":[2,4,6],"reservation":true}}]},"itinerary_5d":[{"day":"Day 1","title":"抵達高松・海港倉庫夕陽與骨付鳥","plan":"星宇早去午抵寄放行李 ➔ 北濱 Alley 倉庫喝手沖咖啡 ➔ 晚餐老店品嚐香川骨付鳥與在地生啤 ➔ 回飯店泡大浴場。"},{"day":"Day 2","title":"栗林公園晨遊・佛生山極簡溫泉","plan":"07:30 栗林公園和船與掬月亭抹茶 ➔ 午餐手打讚岐烏龍 ➔ 搭琴電赴佛生山町散步 ➔ 佛生山溫泉泡湯放空。"},{"day":"Day 3","title":"直島建築跳島（避開週一休館）","plan":"高松港搭渡輪往直島 ➔ 地中美術館＆李禹煥美術館 ➔ 本村家計畫散策 ➔ 傍晚返高松品嚐瀨戶內鯛魚釜飯。"},{"day":"Day 4","title":"秘境野口勇庭園・屋島眺望內海","plan":"預約場次造訪牟禮町野口勇庭園美術館（二/四/六）➔ 午後登屋島展望台俯瞰瀨戶內群島 ➔ 丸龜町商店街選物。"},{"day":"Day 5","title":"琴平參道或市區慢食・從容返台","plan":"早起吃一碗在地朝烏龍 ➔ 兵庫町採買和三盆與橄欖伴手禮 ➔ 前往高松機場搭午後航班直飛台中。"}],"stay_family":"全家 4–5 人推薦高松車站或栗林公園周邊的「整層公寓式民宿／町家包棟」（附 2 臥室、廚房與洗衣機），1 戶每晚落在 $3,600–$4,800，比訂兩間飯店省下近半預算又自在。","studio":{"theme":"onsen_zen","theme_label":"和風湯煙編輯誌","lat":34.3428,"lon":134.0466,"curr":"JPY","default_dep":"2027-05-24","flight_note":"星宇航空 RMQ ➔ TAK（約 08:50 去 / 13:20 回）","theme_spec":{"kicker":"ONSEN ZEN・和風湯煙","header_bg":"#245953","accent":"#245953","soft_bg":"#EDF5F3","pill_bg":"#DFF0EC","pill_fg":"#1B4641","pace_badge":"湯煙留白・公休防雷慢旅模式","pace_tip":"一天只排 2 個主景點，留出清晨庭園與傍晚大浴場泡湯時間；出發前自動核對美術館與百年湯屋公休日。"}},"table_restaurants":[{"name":"手打十段 うどんバカ一代","cuisine":"手打讚岐烏龍麵","badge":"Tabelog 百名店 3.7+","reserve":"現場排隊（早上人較少）","must_order":"釜バター（奶油黑胡椒溫泉蛋烏龍）、冷掛烏龍配竹輪天婦羅","area":"高松市區"},{"name":"骨付鳥 一鶴（高松店）","cuisine":"香川帶骨炭烤雞腿","badge":"創立 70 年名舖","reserve":"現場候位（建議17:00首批）","must_order":"嫩雞（ひなどり）皮脆多汁、飯糰沾雞油配高麗菜＆生啤","area":"瓦町／兵庫町"},{"name":"郷土料理 瀬戸の味 魚夏","cuisine":"瀨戶內海旬魚割烹","badge":"在地口碑名店","reserve":"建議提前預約","must_order":"瀨戶內真鯛釜飯、當季橄欖鰤魚與車蝦刺身","area":"高松片原町"}],"shrines_sanctuary":[{"name":"金刀比羅宮（こんぴらさん）","vibe":"沿 785 階石階拾級而上，登頂本宮遠眺讚岐平野與瀨戶內山嵐，洗滌煩憂的海上守護神殿","omamori":"「幸福黃色御守＋迷你金刀比羅犬」","wish_tag":"幸福開運・旅途平安","best_time":"上午 08:00 前起登避開團客與烈日","note":"參拜後必去境內資生堂「神椿」咖啡廳吃和三盆聖代歇腳。"},{"name":"田村神社（讚岐國一之宮）","vibe":"千年湧泉龍神信仰的古老一之宮，境內林蔭清涼、充滿在地日常祈福溫度","omamori":"金龍開運守＆十二干支陶鈴","wish_tag":"家運昌隆・財運健康","best_time":"上午 09:00–11:00","note":"距佛生山溫泉車程僅 10 分鐘，剛好串聯「淨心參拜➔設計湯屋」半日線。"}],"local_sake":[{"name":"悅凱陣（丸尾本店）／川鶴 純米吟釀","type":"香川地酒","flavor":"悅凱陣旨味厚實可溫飲；川鶴清爽果香搭瀨戶內白身魚","where":"高松三越 B1 酒專區／栗林庵物產館"},{"name":"小豆島橄欖琴酒（Olive Gin）","type":"瀨戶內工藝烈酒","flavor":"橄欖葉與柑橘草本清香，加氣泡水作餐前酒","where":"高松港栗林庵／高松機場免稅店"}],"lifestyle_goods":[{"name":"香川漆器（輕量日常湯碗與筷子）","category":"傳統生活食器","why":"溫潤木胎上漆不燙手，盛味噌湯或白飯都能讓餐桌升級","where":"北濱 Alley 選物店／丸龜町工藝舖"},{"name":"三谷製糖・羽根讚岐和三盆干菓子","category":"茶席質感伴手","why":"入口即化的細緻手工砂糖，配無糖抹茶或黑咖啡極雅緻","where":"栗林公園掬月亭周邊／高松站"},{"name":"小豆島初榨橄欖護唇膏＆護手霜","category":"天然保養日用品","why":"成分純淨不黏膩，秋冬或機艙乾燥時隨身必備","where":"高松港伴手禮館／高松機場"}]},"NRT":{"iata":"NRT","origin":"RMQ","city_zh":"東京","prefecture":"舞濱・澀谷・銀座","subtitle":"5/16考完虎航午飛、平日迪士尼雙園與韓流朝聖","vibe_quote":"5/16 中午會考一結束直奔清泉崗搭虎航 15:30 飛東京，週一週二平日爽玩迪士尼雙園，回新浦安天然溫泉把雙腿泡軟。","seasons":{"spring":{"label":"春季 5/16 考後直衝黃金檔（3–5月）","line_teaser":"5/16 考完搭虎航 15:30 直飛成田！週一二平日玩新開幕《無敵破壞王》＋海洋美食節","note":"5/16（日）中午會考結束剛好接台中虎航 IT790（15:30去），週一二進迪士尼避開週末人潮、週三順遊根津美術館也避開週一休館，動線滿分。"},"summer":{"label":"盛夏室內避暑與夜間水舞（6–8月）","line_teaser":"白天專攻迪士尼室內設施＆澀谷唱片行冷氣，傍晚賞海洋水舞秀","note":"東京盛夏偏熱，迪士尼建議善用 DPA 減少戶外排隊，正午進主題餐廳或新浦安飯店午休，傍晚再戰夜間遊行。"},"autumn":{"label":"秋爽萬聖遊行與銀杏（9–11月）","line_teaser":"迪士尼萬聖限定遊行＋表參道秋日林蔭＋銀座職人壽司","note":"10–11 月氣候最舒爽，迪士尼萬聖與聖誕檔期氛圍極佳，搭配銀座與表參道散步剛剛好。"},"winter":{"label":"冬日聖誕點燈與暖湯（12–2月）","line_teaser":"迪士尼冬季燈飾＋晴冷能見度遠眺富士山＋新浦安天然溫泉","note":"東京冬季晴朗少雨，白天陽光舒服、夜晚燈飾華麗，玩完雙園回飯店泡天然溫泉最療癒。"}},"scenarios":{"couple":"2人說走就走建議：住銀座或表參道精品飯店，白天逛美術館與伊東屋文具旗艦店，晚上預約職人壽司與隱藏版威士忌吧。","grad_mother_daughter":"母女 5/16 考後直衝建議：5/16（日）考完試直奔清泉崗搭 15:30 虎航 IT790 飛成田，連住新浦安溫泉飯店；5/17（一）與 5/18（二）趁平日人少玩遍迪士尼雙園，5/19（三）衝新大久保＋澀谷 Tower Records 掃 BABYMONSTER 周邊＋根津美術館＋銀座；回程可選 5/21（五）虎航回桃園／星宇回台中（6天），或 5/23（日）虎航 IT791 直飛回台中（8天）。","winter_family":"寒假親子建議：全家 4–5 人住新浦安 1 戶家庭套房或東京灣公寓式飯店（含免費迪士尼接駁車），雙園＋台場室內樂園輕鬆玩。","summer_family":"暑假避暑建議：日間主攻迪士尼室內設施、團隊實驗室 teamLab Planets（全室內冷氣）與銀座百貨，避開正午烈日。"},"stay_vibe":"2 人首選「新浦安站」附大浴場／天然溫泉飯店（如三井花園飯店 PRANA 或東京灣伊夢 Emion），搭 JR 到舞濱僅 3 分鐘且有免費接駁車，平日可控制在 $3,800–$5,000。","stay_family":"全家 4–5 人推薦新浦安「三井花園 PRANA 家庭四人／五人房」或東京灣公寓式旅宿（如 MIMARU 東京系列 1 戶整層），每晚 $4,500–$5,500 就能住下全家免拆兩間房。","gourmet":["銀座職人握壽司與築地場外市場現撈鮮甜海膽、鮪魚丼","銀座 HARBS 季節限定水果千層蛋糕與表參道獨立手沖咖啡","新大久保韓流街現炸無骨蜂蜜炸雞＆牽絲起司熱狗","舞濱與東京市區清爽鯛魚湯拉麵、炭火燒鳥（清爽原味）"],"tiers":{"L1":[{"name":"東京迪士尼樂園 Land・2027 新設施《無敵破壞王》","tag":"經典必收・2027新開幕","hours":"09:00–21:00（全年無休，建議提早 30 分鐘排隊入園）","desc":"2027 年 4 月 15 日全球首座《無敵破壞王》室內互動射擊設施盛大開幕，搭配美女與野獸「城堡奇緣」與夜間電子大遊行。","tip":"入園後第一時間打開官方 App 買好美女與野獸 DPA，並直衝《無敵破壞王》室內冷氣設施。","rule":{"type":"always_open"}},{"name":"東京迪士尼海洋 Sea・夢幻泉鄉＆春季美食節","tag":"經典必收・夢幻泉鄉","hours":"09:00–21:00（全年無休）","desc":"以冰雪奇緣、魔髮奇緣與彼得潘打造的新園區「夢幻泉鄉」，2027 年 4/13 起同步舉辦限定美食節與夜間港灣水舞秀。","tip":"建議連住新浦安溫泉飯店，搭飯店免費接駁車 15 分鐘直達門口，玩到閉園回房直接泡大浴場。","rule":{"type":"always_open"}}],"L2":[{"name":"新大久保韓流街＆澀谷 Tower Records 旗艦店","tag":"母女追星・韓流朝聖","hours":"新大久保多 10:00–21:00／Tower Records 11:00–22:00","desc":"東京最大 K-POP 聚落！拍韓式人生四格、逛偶像周邊，再搭山手線 10 分鐘到澀谷 Tower Records 掃 BABYMONSTER 專輯、手燈與日版限定周邊。","tip":"Tower Records 澀谷店常有 K-POP 專屬大型應援牆與限定小卡，適合安排在週一避開週末人潮。","rule":{"type":"always_open"}},{"name":"銀座伊東屋 Itoya 文具旗艦店＆HARBS 午茶","tag":"在地質感・大人選物","hours":"伊東屋 10:00–20:00（全年無休）／HARBS 11:00–20:00","desc":"12 層樓的百年文具殿堂，從日系鋼筆、紙品到旅人筆記本一應俱全；逛完步行 5 分鐘到 Lumine 或銀座店吃水果千層。","tip":"伊東屋 11 樓藏有室內水耕農場、12 樓有景觀咖啡座，是銀座最優雅的歇腳處。","rule":{"type":"always_open"}}],"L3":[{"name":"表參道・根津美術館（隈研吾竹林茶室秘境）","tag":"私房秘境・建築庭園","hours":"10:00–17:00（週一公休，遇假日順延次日）","desc":"隱身表參道精品街盡頭，穿過隈研吾設計的長竹廊瞬間隔絕東京喧囂，館後藏有一座宛如京都深山的池泉庭園與玻璃茶室 NEZUCAFÉ。","tip":"從澀谷散步過來只要 15 分鐘，記得避開週一公休，在玻璃茶室對著滿眼綠意喝抹茶超療癒。","rule":{"type":"closed_weekdays","weekdays":[1]}}]},"itinerary_5d":[{"day":"Day 1","title":"5/16（日）會考結束直衝！台中虎航 15:30 飛成田","plan":"12:30 會考結束直奔清泉崗 ➔ 15:30 台灣虎航 IT790 台中直飛成田（19:55抵）➔ 利木津巴士直達新浦安溫泉飯店入住泡大浴場。"},{"day":"Day 2","title":"5/17（一）平日東京迪士尼樂園 Land・新設施《無敵破壞王》","plan":"搭飯店免費接駁車入園（避開週末人潮！）➔ 直衝 2027/4/15 新開幕《無敵破壞王》與美女與野獸 ➔ 日間花車＆夜間電子大遊行 ➔ 回飯店泡湯。"},{"day":"Day 3","title":"5/18（二）平日東京迪士尼海洋 Sea・夢幻泉鄉＆美食節","plan":"上午主攻夢幻泉鄉（冰雪奇緣、魔髮奇緣、彼得潘）➔ 中午吃海洋美食節限定料理 ➔ 夜間港灣水舞秀＆採買達菲熊周邊。"},{"day":"Day 4","title":"5/19（三）新大久保韓流 × 澀谷 BABYMONSTER × 根津美術館 × 銀座","plan":"上午新大久保拍人生四格吃蜂蜜炸雞 ➔ 澀谷 Tower Records 掃 BABYMONSTER 專輯手燈 ➔ 表參道根津美術館竹林茶室（週三正常開館）➔ 銀座伊東屋＆HARBS 千層。"},{"day":"Day 5","title":"5/20–21（四/五）舞濱或銀座補貨・彈性返台中","plan":"上午逛舞濱 Ikspiari 或銀座最後採買 ➔ 搭利木津巴士赴成田機場免稅補貨（6天可選虎航回桃園／星宇回台中；若拉長至 5/23（日）則可搭虎航 IT791 直飛回台中）。"}],"studio":{"theme":"storybook","theme_label":"日系粉彩繪本風","lat":35.6329,"lon":139.8804,"curr":"JPY","default_dep":"2027-05-16","flight_note":"台灣虎航 IT790（15:30 台中➔19:55 成田・二日飛）優先","theme_spec":{"kicker":"STORYBOOK DREAM・繪本圓夢","header_bg":"#C46A5B","accent":"#C46A5B","soft_bg":"#FDF2EE","pill_bg":"#FBE3DC","pill_fg":"#9A4235","pace_badge":"分秒必爭・DPA 與開園節奏模式","pace_tip":"迪士尼建議開園前 30 分鐘抵達排隊，入園即開官方 App 搶 DPA，午後善用室內設施與餐廳吹冷氣歇腳。"}},"table_restaurants":[{"name":"銀座 鮨 まんてん（Mantensushi）","cuisine":"江戶前無菜單握壽司","badge":"Tabelog 3.6+・高CP名店","reserve":"須提前線上預約","must_order":"當季旬魚握壽司、北海道海膽、現蒸鮑魚套餐","area":"丸之內／日比谷"},{"name":"真鯛らーめん 麵魚（錦糸町／東京站）","cuisine":"宇和島真鯛清湯拉麵","badge":"Tabelog 百名店","reserve":"現場排隊（避開12點）","must_order":"濃厚真鯛拉麵配煙燻舒肥豬叉燒與鯛魚雜炊","area":"東京站周邊"},{"name":"HARBS 銀座／有樂町店","cuisine":"手作鮮奶油水果千層","badge":"人氣經典午茶","reserve":"現場候位／可外帶","must_order":"經典水果千層蛋糕（Mille Crepes）、季節草莓蛋糕","area":"銀座"}],"shrines_sanctuary":[{"name":"明治神宮・清正井","vibe":"步入原宿車站旁的百年參天巨木林道，瞬間隔絕城市喧囂的東京最強淨化森境","omamori":"「除厄開運守」與木質「神宮楠木錦守」","wish_tag":"考後開運・家宅平安","best_time":"清晨 07:30–09:00（晨光穿林幾乎無團客）","note":"從澀谷／表參道順路可達，參拜後散步去根津美術館氣場一脈相承。"},{"name":"日枝神社（赤坂山王）","vibe":"千本朱紅鳥居與都會靜謐山丘社殿，供奉神猿「まさる（勝）」寓意勝運與消災","omamori":"可愛神猿造型「まさる守（勝守）」","wish_tag":"升學勝運・健康除厄","best_time":"上午 09:00–11:00","note":"設有戶外電扶梯上山完全不費腿力，離銀座搭地鐵僅 5 分鐘。"}],"local_sake":[{"name":"澤乃井（小澤酒造）東京奧多摩純米大吟釀","type":"東京在地清酒","flavor":"湧泉釀造、俐落微辛口，配握壽司合適","where":"銀座松屋／三越地下酒窖（B1 和酒專區）"},{"name":"成田機場免稅限定單一麥芽威士忌","type":"機場限定收藏","flavor":"出境前順逛免稅櫃位比價","where":"成田機場出境免稅店（Fa-So-La／JAL Duty Free）"}],"lifestyle_goods":[{"name":"伊東屋 G.Itoya 原創筆記本與日系金屬筆款","category":"職人書寫文具","why":"12 層樓百年文具殿堂，滑順紙品與極簡筆具每天辦公都會用到","where":"銀座中央通 G.Itoya"},{"name":"中川政七商店・奈良蚊帳織拭布與季節家品","category":"日常織品器物","why":"越洗越柔軟的純棉拭布與優雅餐廚小物，實用又耐看","where":"表參道／東京站 KITTE"},{"name":"合羽橋道具街・日本製輕量不沾玉子燒鍋與削皮刀","category":"實用廚房道具","why":"主廚級手感但價格親民，回家做早餐天天有感","where":"淺草合羽橋或銀座百貨生活層"}]}},"themes":{"storybook":{"kicker":"STORYBOOK DREAM・繪本圓夢","header_bg":"#C46A5B","accent":"#C46A5B","soft_bg":"#FDF2EE","pill_bg":"#FBE3DC","pill_fg":"#9A4235","pace_badge":"分秒必爭・DPA 與開園節奏模式","pace_tip":"迪士尼建議開園前 30 分鐘抵達排隊，入園即開官方 App 搶 DPA，午後善用室內設施與餐廳吹冷氣歇腳。"},"onsen_zen":{"kicker":"ONSEN ZEN・和風湯煙","header_bg":"#245953","accent":"#245953","soft_bg":"#EDF5F3","pill_bg":"#DFF0EC","pill_fg":"#1B4641","pace_badge":"湯煙留白・公休防雷慢旅模式","pace_tip":"一天只排 2 個主景點，留出清晨庭園與傍晚大浴場泡湯時間；出發前自動核對美術館與百年湯屋公休日。"},"heritage_craft":{"kicker":"HERITAGE CRAFT・昭和工藝","header_bg":"#1F2D3D","accent":"#A67647","soft_bg":"#F4EFE6","pill_bg":"#EAE0D0","pill_fg":"#6B4926","pace_badge":"工藝票券・建築與選物巡禮模式","pace_tip":"串聯國寶城池、紅磚洋館、百年文具旗艦店與地酒微醺，白天逛室內工藝名館吹冷氣，入夜輕鬆小酌。"},"tropical_resort":{"kicker":"TROPICAL RESORT・海灣度假","header_bg":"#1E6B7B","accent":"#D47E2A","soft_bg":"#F9F4EA","pill_bg":"#FDEBD2","pill_fg":"#9A5513","pace_badge":"海灣慢活・晨光／正午避暑／黃昏三段模式","pace_tip":"刻意拿掉緊繃分鐘感：清晨看海散步、正午安排冷氣藝廊＋精品咖啡＋精油 SPA，黃昏再出動逛古鎮吃海鮮。"}}};

    const DEMO_DASH = {
      schema_version: 4,
      updated_at: "2026-12-20 13:00 (展示模式)",
      fx_rates: { JPY: 0.2112, THB: 0.94, VND_1K: 1.28 },
      windows: ["1月規劃", "2月規劃"],
      duration_bucket: "標準5-7天",
      circuit_breaker: { level: 0, label: "運行正常", projected_end: 36 },
      weekly_summary: { region_avg: { jp: -4.2, sea: -2.4 }, best_window_text: "【15-30天】最易撿便宜" },
      arbitrage: [
        { city: "東京成田", rmq_key: "NRT", tpe_key: "TPE_NRT", rmq_real: 11200, tpe_real: 11050, diff: 150, winner: "RMQ", verdict: "價差僅 $150・留台中更省心" },
        { city: "清邁", rmq_key: "CNX", tpe_key: "TPE_CNX", rmq_real: 9200, tpe_real: 10300, diff: -1100, winner: "RMQ", verdict: "台中直飛反省 $1,100/人" }
      ],
      health: {
        timestamp: "2026-12-20 13:00:00", mode: "overview", duration_sec: 39.2,
        api_calls: 6, retries: 0, serpapi_left: 128, line_quota: "42/200",
        coverage_hit: 26, coverage_total: 31, coverage_pct: 83.9,
        sniper: { attempted: ["台中➔高松(2027-01-22)", "台中➔峴港(2027-01-24)"], hits: ["台中➔高松", "台中➔峴港"] },
        missed_routes: ["桃園➔茨城"]
      },
      routes: [
        { key: "TAK", origin: "RMQ", origin_name: "台中", dest: "TAK", name: "高松", region: "jp", priority: false, grade: "S", score: 89.8, price: 8616, real_cost: 8616, bag_cost: 0, tpe_cost: 0, is_fsc: true, real_target: 9500, real_market: 10800, discount_pct: 20, prev_min_real: 8877, is_record_low: true, pr_pct: 5, momentum_pct: -6.8, consecutive_drops: 3, dep_date: "2027-01-22", ret_date: "2027-01-27", trip_days: 6, nights: 5, lead_days: 33, leave_days: 4, airline: "星宇航空", duration: "2h30m", time_slot: "08:50➔12:20", hotel_price: 3650, hotel_source: "live", hotel_source_label: "實測", is_expensive_hotel: false, in_sweet_spot: true, travel_window: { code: "winter_family", badge: "寒假・親子全家/母女", short: "寒假檔" }, advice: "創監控以來真實成本新低（省 20%），寒假檔期全家或母女皆宜。", flight_url: "https://www.google.com/travel/flights", hotel_url: "https://www.google.com/travel/hotels" },
        { key: "NGO", origin: "RMQ", origin_name: "台中", dest: "NGO", name: "名古屋", region: "jp", priority: false, grade: "A", score: 79.4, price: 6990, real_cost: 9190, bag_cost: 2200, tpe_cost: 0, is_fsc: false, real_target: 9700, real_market: 10700, discount_pct: 14, prev_min_real: 8900, is_record_low: false, pr_pct: 16, momentum_pct: -3.5, consecutive_drops: 2, dep_date: "2027-03-11", ret_date: "2027-03-16", trip_days: 6, nights: 5, lead_days: 22, leave_days: 4, airline: "台灣虎航", duration: "2h45m", time_slot: "約12:00去/16:45回", hotel_price: 3900, hotel_source: "model", hotel_source_label: "質感估", is_expensive_hotel: false, in_sweet_spot: true, travel_window: { code: "couple", badge: "學期間・2人說走就走", short: "2人說走就走" }, advice: "真實落地達標（省 14%），學期間適合 2 人說走就走、重訪犬山與名古屋質感旅宿。", flight_url: "https://www.google.com/travel/flights", hotel_url: "https://www.google.com/travel/hotels" },
        { key: "TPE_KKJ", origin: "TPE", origin_name: "桃園", dest: "KKJ", name: "北九州", region: "jp", priority: true, grade: "A", score: 78.6, price: 7380, real_cost: 9580, bag_cost: 0, tpe_cost: 2200, is_fsc: true, real_target: 9700, real_market: 11400, discount_pct: 16, prev_min_real: 9400, is_record_low: false, pr_pct: 14, momentum_pct: -4.1, consecutive_drops: 2, dep_date: "2027-05-24", ret_date: "2027-05-29", trip_days: 6, nights: 5, lead_days: 28, leave_days: 5, airline: "星悅航空", duration: "2h15m", time_slot: "", hotel_price: 3450, hotel_source: "live", hotel_source_label: "實測", is_expensive_hotel: false, in_sweet_spot: true, travel_window: { code: "grad_mother_daughter", badge: "考後畢典前・母女黃金檔", short: "考後母女檔" }, school_conflict: null, advice: "星悅含託運達標，考後畢業季非常適合母女雙人慢旅門司港與小倉。", flight_url: "https://www.google.com/travel/flights", hotel_url: "https://www.google.com/travel/hotels" },
        { key: "TPE_OIT", origin: "TPE", origin_name: "桃園", dest: "OIT", name: "大分", region: "jp", priority: true, grade: "A", score: 74.2, price: 5890, real_cost: 10290, bag_cost: 2200, tpe_cost: 2200, is_fsc: false, real_target: 10400, real_market: 11900, discount_pct: 14, prev_min_real: 9900, is_record_low: false, pr_pct: 22, momentum_pct: -2.8, consecutive_drops: 1, dep_date: "2027-03-14", ret_date: "2027-03-19", trip_days: 6, nights: 5, lead_days: 27, leave_days: 5, airline: "台灣虎航", duration: "2h", time_slot: "", hotel_price: 4100, hotel_source: "model", hotel_source_label: "質感估", is_expensive_hotel: false, in_sweet_spot: true, travel_window: { code: "couple", badge: "學期間・2人說走就走", short: "2人說走就走" }, advice: "由布院／別府質感溫泉旅宿落在 $4,100 甜帶，雙人快閃首選。", flight_url: "https://www.google.com/travel/flights", hotel_url: "https://www.google.com/travel/hotels" },
        { key: "TPE_KMQ", origin: "TPE", origin_name: "桃園", dest: "KMQ", name: "小松", region: "jp", priority: true, grade: "B", score: 64.5, price: 6950, real_cost: 11350, bag_cost: 2200, tpe_cost: 2200, is_fsc: false, real_target: 10900, real_market: 12900, discount_pct: 12, prev_min_real: 10500, is_record_low: false, pr_pct: 35, momentum_pct: 0.8, consecutive_drops: 0, dep_date: "2027-06-04", ret_date: "2027-06-09", trip_days: 6, nights: 5, lead_days: 30, leave_days: 3, airline: "台灣虎航", duration: "2h45m", time_slot: "", hotel_price: 3850, hotel_source: "model", hotel_source_label: "質感估", is_expensive_hotel: false, in_sweet_spot: true, travel_window: { code: "grad_mother_daughter", badge: "畢業季・注意卡畢典區間(6/8-11)", short: "撞期風險" }, school_conflict: "卡畢典區間(6/8-11)", advice: "此檔期重疊 6/8-11 畢典候選區間，母女出遊建議改抓 5/17-6/7 或 6/12-28；金澤質感旅宿價格穩定，距機票目標價差 $450 列入優先觀察。", flight_url: "https://www.google.com/travel/flights", hotel_url: "https://www.google.com/travel/hotels" },
        { key: "DAD", origin: "RMQ", origin_name: "台中", dest: "DAD", name: "峴港", region: "sea", priority: false, grade: "A", score: 77.2, price: 7050, real_cost: 7050, bag_cost: 0, tpe_cost: 0, is_fsc: true, real_target: 7200, real_market: 9000, discount_pct: 22, prev_min_real: 7200, is_record_low: true, pr_pct: 8, momentum_pct: -5.4, consecutive_drops: 2, dep_date: "2027-01-24", ret_date: "2027-01-29", trip_days: 6, nights: 5, lead_days: 35, leave_days: 5, airline: "星宇航空", duration: "2h35m", time_slot: "07:50➔10:40", hotel_price: 3650, hotel_source: "live", hotel_source_label: "實測", is_expensive_hotel: false, in_sweet_spot: true, travel_window: { code: "winter_family", badge: "寒假・親子全家/母女", short: "寒假檔" }, advice: "台中星宇直飛破史低，搭配海景精品四星每晚僅 $3,650，全家出遊極具 CP 值。", flight_url: "https://www.google.com/travel/flights", hotel_url: "https://www.google.com/travel/hotels" },
        { key: "KMJ", origin: "RMQ", origin_name: "台中", dest: "KMJ", name: "熊本", region: "jp", priority: false, grade: "A", score: 76.0, price: 10180, real_cost: 10180, bag_cost: 0, tpe_cost: 0, is_fsc: true, real_target: 10500, real_market: 12000, discount_pct: 15, prev_min_real: 9980, is_record_low: false, pr_pct: 18, momentum_pct: -3.2, consecutive_drops: 2, dep_date: "2027-05-21", ret_date: "2027-05-26", trip_days: 6, nights: 5, lead_days: 26, leave_days: 4, airline: "星宇航空", duration: "2h15m", time_slot: "約15:05去/19:15回", hotel_price: 3800, hotel_source: "model", hotel_source_label: "質感估", is_expensive_hotel: false, in_sweet_spot: true, travel_window: { code: "grad_mother_daughter", badge: "考後畢典前・母女黃金檔", short: "考後母女檔" }, school_conflict: null, advice: "台中星宇直飛免託運加價，5月考後檔自駕阿蘇高原與山鹿百年溫泉極舒適。", flight_url: "https://www.google.com/travel/flights", hotel_url: "https://www.google.com/travel/hotels" },
        { key: "HAN", origin: "RMQ", origin_name: "台中", dest: "HAN", name: "河內", region: "sea", priority: false, grade: "A", score: 73.4, price: 5280, real_cost: 7480, bag_cost: 2200, tpe_cost: 0, is_fsc: false, real_target: 7700, real_market: 9000, discount_pct: 17, prev_min_real: 7300, is_record_low: false, pr_pct: 20, momentum_pct: -2.5, consecutive_drops: 1, dep_date: "2027-02-01", ret_date: "2027-02-06", trip_days: 6, nights: 5, lead_days: 38, leave_days: 4, airline: "越捷航空", duration: "2h45m", time_slot: "約16:00去/20:30回", hotel_price: 3350, hotel_source: "model", hotel_source_label: "質感估", is_expensive_hotel: false, in_sweet_spot: true, travel_window: { code: "winter_family", badge: "寒假・親子全家/母女", short: "寒假檔" }, advice: "寒假北越涼爽乾季，全家住西湖兩房公寓每晚不到 $3,500，高 CP 值避寒首選。", flight_url: "https://www.google.com/travel/flights", hotel_url: "https://www.google.com/travel/hotels" },
        { key: "NRT", origin: "RMQ", origin_name: "台中", dest: "NRT", name: "東京成田", region: "jp", priority: false, grade: "S", score: 86.4, price: 7480, real_cost: 9680, bag_cost: 2200, tpe_cost: 0, is_fsc: false, real_target: 10000, real_market: 12000, discount_pct: 19, prev_min_real: 9900, is_record_low: true, pr_pct: 8, momentum_pct: -4.8, consecutive_drops: 2, dep_date: "2027-05-16", ret_date: "2027-05-21", trip_days: 6, nights: 5, lead_days: 28, leave_days: 4, airline: "台灣虎航", duration: "3h25m", time_slot: "約15:30去/11:50回(二日)", hotel_price: 4300, hotel_source: "model", hotel_source_label: "質感估", is_expensive_hotel: false, in_sweet_spot: true, travel_window: { code: "grad_mother_daughter", badge: "考後直衝・母女黃金檔(5/16午飛)", short: "5/16考後直衝" }, school_conflict: null, carrier_compare: "台灣虎航落地$9,680 vs 星宇航空$11,200", advice: "5/16 會考中午結束直衝清泉崗搭虎航 15:30 飛成田（省 19%），週一二平日玩迪士尼免擠週末人潮！（台灣虎航落地$9,680 vs 星宇航空$11,200）", flight_url: "https://www.google.com/travel/flights", hotel_url: "https://www.google.com/travel/hotels" }
      ],
      route_meta: {}
    };

    const DEMO_LEDGER = {
      series: {
        TAK: [
          { d: "2026-12-08", p: 10400, r: 10400 }, { d: "2026-12-11", p: 9900, r: 9900 },
          { d: "2026-12-14", p: 9350, r: 9350 }, { d: "2026-12-17", p: 8877, r: 8877 },
          { d: "2026-12-20", p: 8616, r: 8616 }
        ],
        NGO: [
          { d: "2026-12-09", p: 7900, r: 10100 }, { d: "2026-12-13", p: 7450, r: 9650 },
          { d: "2026-12-17", p: 7150, r: 9350 }, { d: "2026-12-20", p: 6990, r: 9190 }
        ],
        TPE_KKJ: [
          { d: "2026-12-10", p: 8400, r: 10600 }, { d: "2026-12-14", p: 7900, r: 10100 },
          { d: "2026-12-18", p: 7600, r: 9800 }, { d: "2026-12-20", p: 7380, r: 9580 }
        ],
        DAD: [
          { d: "2026-12-10", p: 8100, r: 8100 }, { d: "2026-12-15", p: 7600, r: 7600 },
          { d: "2026-12-20", p: 7050, r: 7050 }
        ]
      }
    };

    function fmt(n) { return n == null || isNaN(n) ? "-" : "NT$ " + Math.round(n).toLocaleString(); }
    function fmtShort(n) { return n == null || isNaN(n) ? "-" : "$" + Math.round(n).toLocaleString(); }

    function initTheme() {
      const saved = localStorage.getItem("rmq_travel_theme_v4") || "ivory";
      document.documentElement.setAttribute("data-theme", saved);
      document.getElementById("themeBtn").textContent = saved === "cabin" ? "和紙晨光" : "夜航艙";
    }

    function toggleTheme() {
      const cur = document.documentElement.getAttribute("data-theme") || "ivory";
      const next = cur === "cabin" ? "ivory" : "cabin";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("rmq_travel_theme_v4", next);
      document.getElementById("themeBtn").textContent = next === "cabin" ? "和紙晨光" : "夜航艙";
      if (DASH) renderChart();
    }

    async function sha256Hex(str) {
      if (window.crypto && window.crypto.subtle) {
        const buf = new TextEncoder().encode(str);
        const hash = await window.crypto.subtle.digest("SHA-256", buf);
        return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
      }
      return null;
    }

    function ensureDataLoaded() {
      if (!DATA_LOADED) {
        DATA_LOADED = true;
        Promise.resolve(loadData()).catch(() => {}).finally(() => {
          // Only after unlock: modular data + any pending LINE sync confirmation dialog
          loadPromosData();
          loadAtlasDataModule();
          loadTrendsData();
          checkIncomingSyncHash();
        });
      } else {
        checkIncomingSyncHash();
      }
    }

    function isUnlocked() {
      try { return localStorage.getItem(LOCK_STORAGE_KEY) === PASSCODE_SHA256; } catch (_) { return false; }
    }

    function checkLock() {
      if (localStorage.getItem(LOCK_STORAGE_KEY) === PASSCODE_SHA256) {
        document.getElementById("lockOverlay").style.display = "none";
        ensureDataLoaded();
        return;
      }
      document.getElementById("lockOverlay").style.display = "flex";
      setTimeout(() => document.getElementById("lockInput")?.focus(), 60);
    }

    async function submitPasscode(e) {
      e.preventDefault();
      const val = (document.getElementById("lockInput").value || "").trim();
      const digest = await sha256Hex(val);
      if (digest === PASSCODE_SHA256) {
        localStorage.setItem(LOCK_STORAGE_KEY, PASSCODE_SHA256);
        document.getElementById("lockOverlay").style.display = "none";
        document.getElementById("lockErr").textContent = "";
        ensureDataLoaded();
      } else if (digest === null) {
        document.getElementById("lockErr").textContent = "請透過 HTTPS 網址開啟以啟用密碼驗證";
      } else {
        document.getElementById("lockErr").textContent = "通行碼錯誤，請再試一次";
      }
    }

    function lockNow() {
      localStorage.removeItem(LOCK_STORAGE_KEY);
      document.getElementById("lockInput").value = "";
      checkLock();
    }

    let APP_MODE = "radar";

    const APP_MODES = {
      overview: { btn: "modeOverviewBtn", shell: "overviewShell" },
      radar:    { btn: "modeRadarBtn",    shell: "radarShell" },
      atlas:    { btn: "modeAtlasBtn",    shell: "atlasShell" },
      studio:   { btn: "modeStudioBtn",   shell: "studioShell" },
      journal:  { btn: "modeJournalBtn",  shell: "journalShell" },
      trends:   { btn: "modeTrendsBtn",   shell: "trendsShell" }
    };

    function syncMobileNavState(mode) {
      document.querySelectorAll("#mobileBottomNav [data-mb-mode]").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.mbMode === mode);
      });
      const isMoreMode = mode === "journal" || mode === "trends";
      document.getElementById("mbMoreBtn")?.classList.toggle("active", isMoreMode);
      document.querySelectorAll("#mobileMoreSheet [data-mb-more]").forEach(item => {
        item.classList.toggle("active", item.dataset.mbMore === mode);
      });
    }

    function toggleHeaderUtilityDrawer(forceState) {
      const drawer = document.getElementById("headerUtilityDrawer");
      const btn = document.getElementById("headerUtilityToggleBtn");
      if (!drawer || !btn) return;
      const isDesktop = window.innerWidth > 768;
      if (isDesktop) {
        const shouldCollapse = typeof forceState === "boolean" ? !forceState : !drawer.classList.contains("is-desktop-collapsed");
        drawer.classList.toggle("is-desktop-collapsed", shouldCollapse);
        btn.classList.toggle("active", !shouldCollapse);
        btn.setAttribute("aria-expanded", shouldCollapse ? "false" : "true");
      } else {
        const shouldOpen = typeof forceState === "boolean" ? forceState : !drawer.classList.contains("is-open");
        drawer.classList.toggle("is-open", shouldOpen);
        btn.classList.toggle("active", shouldOpen);
        btn.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
      }
    }

    function openMobileMoreSheet() {
      const sheet = document.getElementById("mobileMoreSheet");
      const bg = document.getElementById("mobileMoreBackdrop");
      const btn = document.getElementById("mbMoreBtn");
      if (sheet) {
        sheet.classList.add("is-open");
        sheet.setAttribute("aria-hidden", "false");
      }
      if (bg) bg.classList.add("is-open");
      if (btn) btn.setAttribute("aria-expanded", "true");
    }

    function closeMobileMoreSheet() {
      const sheet = document.getElementById("mobileMoreSheet");
      const bg = document.getElementById("mobileMoreBackdrop");
      const btn = document.getElementById("mbMoreBtn");
      if (sheet) {
        sheet.classList.remove("is-open");
        sheet.setAttribute("aria-hidden", "true");
      }
      if (bg) bg.classList.remove("is-open");
      if (btn) btn.setAttribute("aria-expanded", "false");
    }

    function toggleMobileMoreSheet() {
      const sheet = document.getElementById("mobileMoreSheet");
      if (sheet && sheet.classList.contains("is-open")) closeMobileMoreSheet();
      else openMobileMoreSheet();
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeMobileMoreSheet();
    });

    // Single source of truth for the main stages: every shell/button is toggled here, nowhere else.
    function switchAppMode(mode) {
      if (!APP_MODES[mode]) mode = "radar";
      closeMobileMoreSheet();
      if (mode === "atlas" && !ATLAS_USER_PICKED_REG) {
        const focusCity = (STUDIO_STATE && STUDIO_CITY) ? STUDIO_CITY : SELECTED_KEY;
        if (focusCity && CITY_TO_ATLAS_REG[focusCity]) SAKE_REGION = CITY_TO_ATLAS_REG[focusCity];
      }
      APP_MODE = mode;
      Object.entries(APP_MODES).forEach(([key, m]) => {
        document.getElementById(m.btn)?.classList.toggle("active", key === mode);
        const shell = document.getElementById(m.shell);
        if (shell) shell.style.display = key === mode ? "block" : "none";
      });
      syncMobileNavState(mode);
      const nav = document.getElementById("stBottomNav");
      if (nav) nav.style.display = mode === "studio" ? "flex" : "none";
      const dock = document.getElementById("compareDock");
      if (dock) dock.style.display = "none";

      if (mode === "overview") {
        if (typeof renderOverviewDashboard === "function") renderOverviewDashboard();
      } else if (mode === "radar") {
        renderCompareDock();
      } else if (mode === "studio") {
        if (!STUDIO_STATE) loadStudioCity(CURATION?.cities?.[SELECTED_KEY] ? SELECTED_KEY : "NRT");
        else renderStudioAll();
      } else if (mode === "atlas") {
        renderSakeAtlas();
        if (!ATLAS_DATA_LOADED) loadAtlasDataModule();
      } else if (mode === "journal") {
        if (!TRAVELOGUES.length) initTravelogues(null).then(() => renderJournalAll());
        else renderJournalAll();
      } else if (mode === "trends") {
        renderTrends();
        if (!TRENDS_DATA) loadTrendsData();
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }


    function openStudioModal(title, html) {
      document.getElementById("stModalTitle").textContent = title;
      document.getElementById("stModalContent").innerHTML = html;
      document.getElementById("stModalBg").style.display = "flex";
    }
    function closeStudioModal() { document.getElementById("stModalBg").style.display = "none"; }

    function gmapUrl(query) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    }

    function handleUrlDeepLink() {
      try {
        const sp = new URLSearchParams(window.location.search);
        const qCity = (sp.get("city") || "").toUpperCase();
        const qRoute = (sp.get("route") || "").toUpperCase();
        const qPax = Number(sp.get("pax") || 0);
        const qMode = (sp.get("mode") || "").toLowerCase();

        if (qPax === 5 || qPax === 2) {
          applyPreset(qPax === 5 ? "family5" : "couple");
        }
        if (qRoute && (DASH?.routes || []).some(r => r.key === qRoute)) {
          switchAppMode("radar");
          setRadarDepth("commander");
          selectRoute(qRoute);
        } else if (qCity === "KYUSHU_2027") {
          openCityInStudio("KYUSHU_2027");
        } else if (qCity && CURATION?.cities?.[qCity]) {
          SELECTED_KEY = qCity;
          ACTIVE_CURATION_KEY = qCity;
          renderAll();
          if (qMode === "studio") openCityInStudio(qCity);
        } else if (qMode === "studio") {
          switchAppMode("studio");
        }
        if (["overview", "atlas", "journal", "trends"].includes(qMode)) switchAppMode(qMode);
      } catch (_) {}
      handlePwaUrlShortcuts();
    }




    // --- 5. Pocket Travel Utility Modal (Japanese Dietary Card + Tax-Free Calc) ---
    function openPocketToolsModal(tab = "diet") {
      document.getElementById("pocketToolsBg").style.display = "flex";
      switchPocketTab(tab);
    }

    function closePocketToolsModal() {
      document.getElementById("pocketToolsBg").style.display = "none";
    }

    function switchPocketTab(tab) {
      const tabs = ["diet", "taxi", "tax", "shop"];
      if (!tabs.includes(tab)) tab = "diet";
      tabs.forEach(t => {
        const cap = t.charAt(0).toUpperCase() + t.slice(1);
        document.getElementById("ptTab" + cap)?.classList.toggle("active", t === tab);
        const pane = document.getElementById("ptPane" + cap);
        if (pane) pane.style.display = t === tab ? "block" : "none";
      });
      if (tab === "taxi") {
        populateTaxiHotelSelect();
        if (TAXI_HOTEL_DIRECTORY.length <= BUILTIN_TAXI_HOTELS.length) preloadTaxiDirectory(); // works before unlock; no UI side effects
        if (typeof loadTransferCalcInputs === "function") loadTransferCalcInputs();
        if (typeof calcAirportTransfer === "function") calcAirportTransfer();
      }
      if (tab === "tax") {
        const targetCity = getActiveTargetCityKey();
        const cityZh = CURATION?.cities?.[targetCity]?.city_zh || targetCity;
        const badge = document.getElementById("ptLogCityBadge");
        if (badge) badge.textContent = `計入【${cityZh}】`;
        calcPocketTax();
      }
      if (tab === "shop") renderShopCard();
    }

    let DIET_CARD_MODE = "food";
    function switchDietCardMode(mode) {
      DIET_CARD_MODE = (mode === "seat" || mode === "label") ? mode : "food";
      const food = document.getElementById("dietCardJp");
      const seat = document.getElementById("seatCardJp");
      const label = document.getElementById("labelCardJp");
      if (food) food.style.display = DIET_CARD_MODE === "food" ? "block" : "none";
      if (seat) seat.style.display = DIET_CARD_MODE === "seat" ? "block" : "none";
      if (label) label.style.display = DIET_CARD_MODE === "label" ? "flex" : "none";
      document.getElementById("dietModeFoodBtn")?.classList.toggle("active", DIET_CARD_MODE === "food");
      document.getElementById("dietModeSeatBtn")?.classList.toggle("active", DIET_CARD_MODE === "seat");
      document.getElementById("dietModeLabelBtn")?.classList.toggle("active", DIET_CARD_MODE === "label");
    }

    function toggleDietFontSize() {
      const food = document.getElementById("dietCardJp");
      const seat = document.getElementById("seatCardJp");
      const label = document.getElementById("labelCardJp");
      const active = DIET_CARD_MODE === "seat" ? seat : (DIET_CARD_MODE === "label" ? label : food);
      const isXl = active ? active.classList.toggle("is-xl") : false;
      if (food) food.classList.toggle("is-xl", isXl);
      if (seat) seat.classList.toggle("is-xl", isXl);
      if (label) label.classList.toggle("is-xl", isXl);
      document.getElementById("dietSizeBtn").textContent = isXl ? "標準字體" : "放大字體";
    }

    function setPocketJpy(val) {
      document.getElementById("ptJpyInput").value = String(val);
      calcPocketTax();
    }

    function getPocketCurrency() {
      const k = getActiveTargetCityKey();
      return ((STUDIO_STATE && STUDIO_CITY === k) ? STUDIO_STATE.curr : null) || CURATION?.cities?.[k]?.studio?.curr || "JPY";
    }

    function calcPocketTax() {
      const curr = getPocketCurrency();
      const isJpy = curr === "JPY";
      const fx = getStudioFxToTwd(curr);
      document.getElementById("ptFxRateLbl").textContent = fx.toFixed(isJpy ? 4 : 5) + (isJpy ? "" : `（${curr}）`);
      const inp = document.getElementById("ptJpyInput");
      if (inp) inp.placeholder = isJpy ? "輸入日幣含稅價格（例：12800）" : `輸入 ${curr} 含稅金額（本城市非日本，不適用日本免稅）`;
      const basisEl = document.getElementById("ptLogBasis");
      if (basisEl) { if (!isJpy) basisEl.value = "incl"; basisEl.disabled = !isJpy; }
      const amtIn = Number(inp?.value) || 0;
      const freeAmt = isJpy ? Math.round(amtIn / 1.1) : amtIn;
      const twdIncl = Math.round(amtIn * fx);
      const twdFree = Math.round(freeAmt * fx);
      document.getElementById("ptTwdIncl").textContent = "NT$ " + twdIncl.toLocaleString();
      document.getElementById("ptTwdFree").textContent = "NT$ " + twdFree.toLocaleString();
      document.getElementById("ptJpyFree").textContent = isJpy
        ? `免稅 ¥${freeAmt.toLocaleString()}（省 NT$ ${(twdIncl - twdFree).toLocaleString()}）`
        : `${curr} 含稅直接換算台幣（無日本 10% 免稅）`;
      const st = document.getElementById("ptTaxStatus");
      if (!isJpy) {
        st.textContent = `非日本城市（${curr}）：免稅門檻不適用`;
        st.style.color = "var(--muted)";
      } else if (!amtIn) {
        st.textContent = "請輸入金額";
        st.style.color = "var(--muted)";
      } else if (amtIn >= 5500) {
        st.textContent = "✓ 已達 ¥5,500 免稅門檻";
        st.style.color = "var(--teal)";
      } else {
        st.textContent = `差 ¥${(5500 - amtIn).toLocaleString()} 達免稅門檻`;
        st.style.color = "var(--terra)";
      }
      const netPct = getPayCardNetPct();
      const netCard = Math.round(twdFree * (1 - netPct / 100));
      document.getElementById("ptCardNet").textContent = amtIn
        ? `${isJpy ? "免稅價" : "含稅價"}依海外淨回饋 ${netPct.toFixed(1)}% 試算，刷卡實付約 NT$ ${netCard.toLocaleString()}。`
        : `目前設定海外刷卡淨回饋 ${netPct.toFixed(1)}%（總回饋 − 1.5% 手續費）。`;

      renderPayCompare(freeAmt, fx, isJpy, curr);
      renderTaxSealWarning();
    }

    // --- v8.0 Card vs. Cash Quick Compare (rmq_pay_pref_v80) ---
    const PAY_PREF_KEY = "rmq_pay_pref_v80";
    let PAY_PREF = { cashRate: "", cardNetPct: 1.5 };
    try {
      const savedPay = JSON.parse(localStorage.getItem(PAY_PREF_KEY) || "null");
      if (savedPay && typeof savedPay === "object") {
        PAY_PREF = {
          cashRate: savedPay.cashRate === "" || savedPay.cashRate == null ? "" : String(savedPay.cashRate),
          cardNetPct: isFinite(Number(savedPay.cardNetPct)) ? Number(savedPay.cardNetPct) : 1.5
        };
      }
    } catch (_) {}

    function savePayPref() {
      try { localStorage.setItem(PAY_PREF_KEY, JSON.stringify(PAY_PREF)); } catch (_) {}
    }
    function getPayCardNetPct() {
      const v = Number(PAY_PREF.cardNetPct);
      return isFinite(v) ? Math.max(-5, Math.min(20, v)) : 1.5;
    }
    function syncPayPrefInputs() {
      const cr = document.getElementById("ptCashRate");
      const cp = document.getElementById("ptCardNetPct");
      if (cr && document.activeElement !== cr) cr.value = PAY_PREF.cashRate;
      if (cp && document.activeElement !== cp) cp.value = String(PAY_PREF.cardNetPct);
    }
    function onPayPrefInput() {
      PAY_PREF.cashRate = (document.getElementById("ptCashRate")?.value || "").trim();
      const rawPct = document.getElementById("ptCardNetPct")?.value;
      PAY_PREF.cardNetPct = rawPct === "" ? 1.5 : Number(rawPct);
      savePayPref();
      calcPocketTax();
    }
    function renderPayCompare(amt, liveFx, isJpy, curr) {
      const box = document.getElementById("ptPayCompare");
      if (!box) return;
      syncPayPrefInputs();
      const cashFx = (isJpy && Number(PAY_PREF.cashRate) > 0) ? Number(PAY_PREF.cashRate) : liveFx;
      const netPct = getPayCardNetPct();
      const cashTwd = Math.round(amt * cashFx);
      const cardTwd = Math.round(amt * liveFx * (1 - netPct / 100));
      const diff = Math.abs(cashTwd - cardTwd);
      const cardBest = cardTwd <= cashTwd;
      const label = amt > 0
        ? (diff === 0 ? "兩種方式成本相近" : `建議${cardBest ? "刷卡" : "付現"}，省約 NT$ ${diff.toLocaleString()}`)
        : "輸入上方金額即並排比較刷卡與付現";
      box.innerHTML = `<div class="pay-compare-grid">
        <div class="pay-opt ${amt > 0 && !cardBest ? "best" : ""}">
          <span>付現 NT$（均價 ${cashFx.toFixed(isJpy ? 4 : 5)}）</span>
          <strong class="nums">NT$ ${cashTwd.toLocaleString()}</strong>
        </div>
        <div class="pay-opt ${amt > 0 && cardBest ? "best" : ""}">
          <span>刷卡實付（淨回饋 ${netPct.toFixed(1)}%）</span>
          <strong class="nums">NT$ ${cardTwd.toLocaleString()}</strong>
        </div>
      </div>
      <div style="font-size:0.72rem;color:var(--teal);font-weight:700;margin-top:5px;">${escapeHtml(label)}</div>`;
    }
    function renderTaxSealWarning() {
      const warnEl = document.getElementById("ptSealWarn");
      if (!warnEl) return;
      const hasCons = !!document.getElementById("ptCatConsumable")?.checked;
      const hasGen = !!document.getElementById("ptCatGeneral")?.checked;
      if (hasCons && hasGen) {
        warnEl.innerHTML = `<div class="gb-seal-warn">⚠ <strong>防封袋提醒：</strong>同時購買「消耗品」與「一般品」建議分兩筆結帳，避免新鞋或外套與藥妝一起被封進免稅袋、在日本境內無法拆封使用。</div>`;
      } else {
        warnEl.innerHTML = "";
      }
    }

    // --- v8.0 5-Person Baggage Weight Console (rmq_baggage_cfg_v80) ---
    const BAGGAGE_CFG_KEY = "rmq_baggage_cfg_v80";
    let BAGGAGE_CFG = { pax: 5, cabinPerPaxKg: 10, checkedTotalKg: 40, manualExtraG: 0 };
    try {
      const savedBag = JSON.parse(localStorage.getItem(BAGGAGE_CFG_KEY) || "null");
      if (savedBag && typeof savedBag === "object") {
        BAGGAGE_CFG = {
          pax: Math.max(1, Math.min(10, Number(savedBag.pax) || 5)),
          cabinPerPaxKg: Math.max(0, Math.min(20, Number(savedBag.cabinPerPaxKg) || 10)),
          checkedTotalKg: Math.max(1, Math.min(200, Number(savedBag.checkedTotalKg) || 40)),
          manualExtraG: Math.max(0, Math.round(Number(savedBag.manualExtraG) || 0))
        };
      }
    } catch (_) {}

    function saveBaggageCfg() {
      try { localStorage.setItem(BAGGAGE_CFG_KEY, JSON.stringify(BAGGAGE_CFG)); } catch (_) {}
    }
    function updateBaggageCfg(patch) {
      if (!patch || typeof patch !== "object") return;
      if (patch.pax != null) BAGGAGE_CFG.pax = Math.max(1, Math.min(10, Number(patch.pax) || 5));
      if (patch.cabinPerPaxKg != null) BAGGAGE_CFG.cabinPerPaxKg = Math.max(0, Math.min(20, Number(patch.cabinPerPaxKg) || 0));
      if (patch.checkedTotalKg != null) BAGGAGE_CFG.checkedTotalKg = Math.max(1, Math.min(200, Number(patch.checkedTotalKg) || 20));
      if (patch.manualExtraG != null) BAGGAGE_CFG.manualExtraG = Math.max(0, Math.round(Number(patch.manualExtraG) || 0));
      saveBaggageCfg();
      renderBaggageConsole();
    }
    function calcBaggageSummary() {
      const sakeBottles = (typeof SAKE_BAG !== "undefined" ? SAKE_BAG : []).reduce((s, b) => s + (b.qty || 1), 0);
      const sakeG = sakeBottles * 1250; // 720ml bottle incl. glass ~1,250g
      let gbG = 0, gbCount = 0;
      if (typeof GROUPBUY_PICKS !== "undefined" && typeof findTrendItem === "function") {
        GROUPBUY_PICKS.forEach(id => {
          const it = findTrendItem(id);
          if (it) { gbG += Math.max(0, Number(it.weight_g) || 0); gbCount++; }
        });
      }
      const manualG = Math.max(0, Math.round(Number(BAGGAGE_CFG.manualExtraG) || 0));
      const totalG = sakeG + gbG + manualG;
      const limitG = Math.max(1000, BAGGAGE_CFG.checkedTotalKg * 1000);
      const pct = Math.round((totalG / limitG) * 100);
      const level = pct > 95 ? "warn-95" : (pct > 80 ? "warn-80" : "ok");
      const cabinTotalKg = BAGGAGE_CFG.pax * BAGGAGE_CFG.cabinPerPaxKg;
      return { sakeBottles, sakeG, gbCount, gbG, manualG, totalG, limitG, pct, level, cabinTotalKg };
    }
    function renderBaggageConsole() {
      const st = calcBaggageSummary();
      const kg = g => (g / 1000).toFixed(2) + " kg";
      const badgeCls = st.level === "warn-95" ? "b-s" : (st.level === "warn-80" ? "b-window" : "b-a");
      const statusTxt = st.level === "warn-95" ? "🔴 接近超重！" : (st.level === "warn-80" ? "🟡 已逾 80%" : "🟢 餘裕充沛");
      const consoleEl = document.getElementById("saBaggageConsole");
      if (consoleEl) {
        consoleEl.innerHTML = `
          <div class="bag-head">
            <div>
              <strong class="serif" style="font-size:0.9rem;">🧳 5 人廉航行李配重總控台</strong>
              <span class="badge ${badgeCls} nums" style="margin-left:6px;">${kg(st.totalG)} / ${BAGGAGE_CFG.checkedTotalKg} kg（${st.pct}%）${statusTxt}</span>
            </div>
            <span style="font-size:0.72rem;color:var(--muted);">手提額度：${BAGGAGE_CFG.pax} 人 × ${BAGGAGE_CFG.cabinPerPaxKg} kg = ${st.cabinTotalKg} kg</span>
          </div>
          <div class="bag-controls">
            <span>託運總重：</span>
            ${[20, 40, 60].map(k => `<button type="button" class="btn ${BAGGAGE_CFG.checkedTotalKg === k ? "active" : ""}" style="padding:2px 8px;font-size:0.71rem;" data-act="bag-preset" data-kg="${k}">${k}kg</button>`).join("")}
            <label style="margin-left:6px;">手提/人(kg) <input type="number" min="0" max="20" style="width:48px;" value="${BAGGAGE_CFG.cabinPerPaxKg}" onchange="updateBaggageCfg({cabinPerPaxKg:this.value})" /></label>
            <label style="margin-left:4px;">其他戰利品(kg) <input type="number" min="0" step="0.5" style="width:62px;" value="${(st.manualG / 1000).toFixed(1)}" onchange="updateBaggageCfg({manualExtraG:Math.round((Number(this.value)||0)*1000)})" /></label>
            <button type="button" class="btn" style="padding:2px 7px;font-size:0.7rem;" data-act="bag-add-g" data-g="1000">+1kg</button>
          </div>
          <div class="bag-meter-track"><div class="bag-meter-fill ${st.level}" style="width:${Math.min(100, st.pct)}%;"></div></div>
          <div class="bag-breakdown nums">
            <span>清酒 ${st.sakeBottles} 瓶 ≈ ${kg(st.sakeG)}</span>
            <span>團購候補 ${st.gbCount} 項 ≈ ${kg(st.gbG)}</span>
            <span>其他戰利品 ≈ ${kg(st.manualG)}</span>
          </div>`;
      }
      const miniEl = document.getElementById("trBaggageMini");
      if (miniEl) {
        miniEl.innerHTML = `<div class="bag-mini">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <span><strong>🧳 託運配重連動：</strong>團購候補 ${st.gbCount} 項 (${kg(st.gbG)}) ＋ 清酒 ${st.sakeBottles} 瓶 (${kg(st.sakeG)}) ＋ 其他 (${kg(st.manualG)})</span>
            <span class="badge ${badgeCls} nums">${kg(st.totalG)} / ${BAGGAGE_CFG.checkedTotalKg} kg（${st.pct}%）${statusTxt}</span>
          </div>
          <div class="bag-meter-track" style="height:7px;margin:5px 0 0;"><div class="bag-meter-fill ${st.level}" style="width:${Math.min(100, st.pct)}%;"></div></div>
        </div>`;
      }
    }

    // ==========================================
    // v7.2 PWA 離線安裝與連線狀態管理
    // ==========================================
    let DEFERRED_PWA_PROMPT = null;

    function updatePwaConnectionBadge() {
      const el = document.getElementById("pwaStatusBadge");
      if (!el) return;
      if (!navigator.onLine) {
        el.textContent = "✈ 離線模式・行程/忌口卡可用";
        el.classList.add("is-offline");
      } else {
        const swReady = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
        el.textContent = swReady ? "⚡ 離線已就緒" : "⚡ 線上同步中";
        el.classList.remove("is-offline");
      }
    }

    function initPwaOfflineEngine() {
      const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
      const btn = document.getElementById("pwaInstallBtn");
      if (isStandalone && btn) btn.style.display = "none";

      window.addEventListener("beforeinstallprompt", e => {
        e.preventDefault();
        DEFERRED_PWA_PROMPT = e;
        if (btn) {
          btn.style.display = "inline-block";
          btn.textContent = "📲 一鍵安裝 App";
        }
      });

      window.addEventListener("appinstalled", () => {
        DEFERRED_PWA_PROMPT = null;
        if (btn) btn.style.display = "none";
        updatePwaConnectionBadge();
      });

      window.addEventListener("online", updatePwaConnectionBadge);
      window.addEventListener("offline", updatePwaConnectionBadge);

      if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
        navigator.serviceWorker.register("./sw.js", { scope: "./" })
          .then(reg => {
            if (reg && typeof reg.update === "function") reg.update().catch(() => {});
            setTimeout(updatePwaConnectionBadge, 500);
          })
          .catch(() => updatePwaConnectionBadge());
      }
      updatePwaConnectionBadge();
    }

    async function triggerPwaInstall() {
      if (DEFERRED_PWA_PROMPT) {
        DEFERRED_PWA_PROMPT.prompt();
        const choice = await DEFERRED_PWA_PROMPT.userChoice;
        DEFERRED_PWA_PROMPT = null;
        if (choice?.outcome === "accepted") {
          const btn = document.getElementById("pwaInstallBtn");
          if (btn) btn.style.display = "none";
        }
        return;
      }
      const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      openStudioModal("將「台中旅誌」安裝到手機主畫面（離線秒開）", `
        <div style="font-size:0.82rem;color:var(--ink-soft);line-height:1.65;">
          <p style="margin-top:0;">安裝為離線 App 後，在飛機上、地下室或無網路餐廳，一樣能秒開 <strong>5 分頁行程手冊、日文餐桌忌口卡、清酒行李精算與 26 趟遊記</strong>。</p>
          ${isIos
            ? `<div style="background:var(--surface-warm);border:1px solid var(--border);border-radius:12px;padding:11px 13px;margin:10px 0;">
                <strong>iPhone / iPad（Safari）安裝 3 步驟：</strong><br/>
                1. 點擊底部工具列的 <strong>「分享」</strong> 圖示（方框＋向上箭頭）<br/>
                2. 往下滑點選 <strong>「加入主畫面」</strong><br/>
                3. 按右上角 <strong>「新增」</strong>，桌面就會出現專屬羅盤圖示！
              </div>`
            : `<div style="background:var(--surface-warm);border:1px solid var(--border);border-radius:12px;padding:11px 13px;margin:10px 0;">
                <strong>Android Chrome / 桌機 Edge・Chrome 安裝方式：</strong><br/>
                • 點擊瀏覽器右上角選單（⋮）➔ <strong>「安裝應用程式」</strong> 或 <strong>「加到主畫面」</strong>。<br/>
                • 若使用 iPhone，請改用 Safari 開啟並選「分享 ➔ 加入主畫面」。
              </div>`
          }
          <div style="font-size:0.73rem;color:var(--teal);font-weight:700;">提示：請確認 GitHub Pages 根目錄已同步放入 index.html、manifest.json、sw.js 與兩張 icon PNG。</div>
        </div>
      `);
    }

    // URL Deep Links for PWA shortcuts (?pocket=diet | ?pocket=tax | ?layer=interest)
    function handlePwaUrlShortcuts() {
      try {
        const sp = new URLSearchParams(window.location.search);
        const qPocket = (sp.get("pocket") || "").toLowerCase();
        const qLayer = (sp.get("layer") || "").toLowerCase();
        if (qLayer && ["sake", "flight", "footprint", "interest", "tripkit"].includes(qLayer)) {
          switchAppMode("atlas");
          setAtlasLayer(qLayer);
        }
        if (["diet", "tax", "taxi", "shop"].includes(qPocket)) openPocketToolsModal(qPocket);
      } catch (_) {}
    }




    // Built-in fallback hotels (mirror of atlas_data.json taxi_hotels) so the driver card works before unlock / offline
    const BUILTIN_TAXI_HOTELS = [{"id": "ht_nrt_prana", "cityKey": "NRT", "city": "東京・新浦安", "name_zh": "三井花園飯店 PRANA 東京灣", "name_jp": "三井ガーデンホテルプラナ東京ベイ", "addr_jp": "〒279-0014 千葉県浦安市明海6-2-1", "tel": "047-382-3331", "note": "新浦安エリア・大浴場付き"}, {"id": "ht_ngo_indigo", "cityKey": "NGO", "city": "愛知・犬山", "name_zh": "犬山英迪格酒店（Hotel Indigo）", "name_jp": "ホテルインディゴ犬山有楽苑", "addr_jp": "〒484-0082 愛知県犬山市犬山北古券103-1", "tel": "0568-61-2211", "note": "国宝犬山城・有楽苑隣接"}, {"id": "ht_tak_clement", "cityKey": "TAK", "city": "香川・高松", "name_zh": "JR Clement Inn 高松", "name_jp": "JRクレメントイン高松", "addr_jp": "〒760-0011 香川県高松市浜ノ町1-3", "tel": "087-822-7777", "note": "JR高松駅・高松港目の前"}, {"id": "ht_kmj_dormy", "cityKey": "KMJ", "city": "熊本・辛島町", "name_zh": "Dormy Inn 熊本（六花之湯）", "name_jp": "天然温泉 六花の湯 ドーミーイン熊本", "addr_jp": "〒860-0804 熊本県熊本市中央区辛島町3-1", "tel": "096-311-5489", "note": "サクラマチクマモト（桜町バスターミナル）すぐ"}];
    let TAXI_HOTEL_DIRECTORY = BUILTIN_TAXI_HOTELS.slice();
    async function preloadTaxiDirectory() {
      try {
        const res = await fetch("./atlas_data.json");
        if (!res.ok) return;
        const ad = await res.json();
        if (Array.isArray(ad.taxi_hotels) && ad.taxi_hotels.length) {
          TAXI_HOTEL_DIRECTORY = ad.taxi_hotels;
          populateTaxiHotelSelect();
        }
      } catch (_) {}
    }

    // --- M1-A: LINE One-Click Sync Link (gzip + base64url, zero backend!) ---
    function bytesToBase64Url(bytes) {
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }
    function base64UrlToBytes(b64u) {
      let b64 = b64u.replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    async function encodeSyncPayload(obj) {
      const jsonBytes = new TextEncoder().encode(JSON.stringify(obj));
      if (typeof CompressionStream !== "undefined") {
        try {
          const cs = new CompressionStream("gzip");
          const w = cs.writable.getWriter();
          w.write(jsonBytes);
          w.close();
          const compBuf = await new Response(cs.readable).arrayBuffer();
          return "z_" + bytesToBase64Url(new Uint8Array(compBuf));
        } catch (_) {}
      }
      return "u_" + bytesToBase64Url(jsonBytes);
    }
    async function decodeSyncPayload(token) {
      if (!token || token.length < 4) return null;
      const prefix = token.slice(0, 2);
      const body = token.slice(2);
      const bytes = base64UrlToBytes(body);
      if (prefix === "z_" && typeof DecompressionStream !== "undefined") {
        const ds = new DecompressionStream("gzip");
        const w = ds.writable.getWriter();
        w.write(bytes);
        w.close();
        const plainBuf = await new Response(ds.readable).arrayBuffer();
        return JSON.parse(new TextDecoder().decode(plainBuf));
      }
      if (prefix === "u_") {
        return JSON.parse(new TextDecoder().decode(bytes));
      }
      return null;
    }

    async function createStudioSyncLink() {
      if (!STUDIO_STATE) loadStudioCity(SELECTED_KEY && CURATION?.cities?.[SELECTED_KEY] ? SELECTED_KEY : "NRT");
      const payload = {
        v: 80,
        city: STUDIO_CITY,
        ts: new Date().toISOString().slice(0, 16).replace("T", " "),
        st: STUDIO_STATE,
        bag: SAKE_BAG || [],
        notes: CUSTOM_NOTES || {},
        budgetTargets: CUSTOM_BUDGET_TARGETS || {},
        customTaxi: loadCustomTaxiHotel() || null,
        trends: USER_TRENDS || [],
        groupbuyPicks: (typeof GROUPBUY_PICKS !== "undefined" ? GROUPBUY_PICKS : []),
        baggageCfg: BAGGAGE_CFG,
        payPref: PAY_PREF
      };
      try {
        const token = await encodeSyncPayload(payload);
        const baseUrl = location.origin + location.pathname;
        const shareUrl = `${baseUrl}#sync=${token}`;
        const cityZh = CURATION?.cities?.[STUDIO_CITY]?.city_zh || STUDIO_CITY;
        const msg = `✈️ 【${cityZh} 行程＆記帳同步連結】\n點擊即可一鍵同步行程、待辦、記帳與清酒行李清單：\n${shareUrl}`;
        try {
          await navigator.clipboard.writeText(msg);
          openStudioModal(`LINE 同步連結已複製 ✓（${cityZh}）`, `
            <div style="font-size:0.8rem;color:var(--ink-soft);line-height:1.6;">
              <p style="margin-top:0;">已複製可直接貼進 LINE 的同步訊息（壓縮後僅 <strong>${token.length} 字元</strong>，零伺服器即點即同步）！</p>
              <div style="background:var(--surface-warm);border:1px solid var(--border);border-radius:10px;padding:9px;font-size:0.74rem;word-break:break-all;max-height:100px;overflow:auto;">${shareUrl}</div>
              <div style="margin-top:8px;font-size:0.73rem;color:var(--teal);font-weight:700;">對方在手機點開連結後，可自由選擇「完整覆蓋」或「僅合併記帳與願望＋酒單」。</div>
            </div>
          `);
        } catch (_) {
          prompt("請手動複製下方同步連結貼到 LINE：", shareUrl);
        }
      } catch (err) {
        showToast("產生同步連結失敗，請改用「匯出 JSON 備份檔」。");
      }
    }

    let PENDING_SYNC_DATA = null;
    const SYNC_PENDING_KEY = "rmq_pending_sync_token_v73";
    let WINDOW_PENDING_SYNC_TOKEN = "";
    function captureIncomingSyncHash() {
      const h = location.hash || "";
      if (!h.startsWith("#sync=")) return;
      const token = h.slice(6).trim();
      if (token) { try { sessionStorage.setItem(SYNC_PENDING_KEY, token); } catch (_) { WINDOW_PENDING_SYNC_TOKEN = token; } }
      try { history.replaceState(null, "", location.pathname + location.search); } catch (_) {}
    }

    async function checkIncomingSyncHash() {
      if (!isUnlocked()) return; // keep token stashed until unlock completes
      captureIncomingSyncHash();
      let token = "";
      try { token = sessionStorage.getItem(SYNC_PENDING_KEY) || ""; } catch (_) {}
      token = token || WINDOW_PENDING_SYNC_TOKEN;
      if (!token) return;
      try { sessionStorage.removeItem(SYNC_PENDING_KEY); } catch (_) {}
      WINDOW_PENDING_SYNC_TOKEN = "";
      try {
        const parsed = await decodeSyncPayload(token);
        if (!parsed || !parsed.st || !parsed.city) return;
        PENDING_SYNC_DATA = parsed;
        const cityZh = CURATION?.cities?.[parsed.city]?.city_zh || parsed.city;
        const expCnt = (parsed.st.expenses || []).length;
        const wishCnt = (parsed.st.wishlist || []).length;
        const todoDone = (parsed.st.todos || []).filter(t => t.done).length;
        const todoCnt = (parsed.st.todos || []).length;
        const bagBottles = (parsed.bag || []).reduce((s, b) => s + (b.qty || 1), 0);
        const extras = [];
        if (parsed.notes && typeof parsed.notes === "object") extras.push(`備註 ${Object.keys(parsed.notes).length} 筆`);
        if (parsed.budgetTargets && typeof parsed.budgetTargets === "object") extras.push(`預算目標 ${Object.keys(parsed.budgetTargets).length} 筆`);
        if (parsed.customTaxi && parsed.customTaxi.name_jp) extras.push("自訂司機飯店卡");
        if (Array.isArray(parsed.trends) && parsed.trends.length) extras.push(`自建選物卡 ${parsed.trends.length} 張`);
        if (Array.isArray(parsed.groupbuyPicks) && parsed.groupbuyPicks.length) extras.push(`團購候補 ${parsed.groupbuyPicks.length} 項`);
        if (parsed.baggageCfg && typeof parsed.baggageCfg === "object") extras.push("行李配重設定");
        if (parsed.payPref && typeof parsed.payPref === "object") extras.push("刷卡／現金設定");
        if (Array.isArray(parsed.st?.milestones) && parsed.st.milestones.length) extras.push(`行前倒數 ${parsed.st.milestones.length} 項`);

        openStudioModal(`收到家人同步包｜${cityZh}`, `
          <div style="font-size:0.8rem;color:var(--ink-soft);">
            <div>同步產生時間：<strong class="nums">${escapeHtml(parsed.ts || "剛剛")}</strong></div>
            <div class="sync-card-grid">
              <div class="sync-kv"><div style="color:var(--muted);font-size:0.7rem;">行程天數</div><strong>${(parsed.st.days || []).length} 天</strong></div>
              <div class="sync-kv"><div style="color:var(--muted);font-size:0.7rem;">行前待辦</div><strong>${todoDone} / ${todoCnt} 完成</strong></div>
              <div class="sync-kv"><div style="color:var(--muted);font-size:0.7rem;">記帳筆數</div><strong>${expCnt} 筆</strong></div>
              <div class="sync-kv"><div style="color:var(--muted);font-size:0.7rem;">願望／清酒單</div><strong>${wishCnt} 項 / ${bagBottles} 瓶</strong></div>
            </div>
            ${extras.length ? `<div style="font-size:0.73rem;color:var(--teal);margin-top:6px;">另含：${escapeHtml(extras.join("、"))}</div>` : ""}
            <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
              <button class="st-btn-main" data-act="sync-apply" data-mode="replace">完整覆蓋同步（套用對方最新整套行程＋酒單）</button>
              <button class="st-btn-main sec" data-act="sync-apply" data-mode="merge">僅合併記帳・願望・清酒單（保留我本機時間軸）</button>
              <button class="st-m-btn" style="padding:7px;" data-act="sync-dismiss">暫不同步</button>
            </div>
          </div>
        `);
      } catch (_) {}
    }

    function applyIncomingSync(mode) {
      const p = PENDING_SYNC_DATA;
      if (!p) return;
      if (p.city !== "KYUSHU_2027" && !CURATION?.cities?.[p.city]) {
        showToast(`同步包的城市（${p.city}）沒有對應城市手冊，已取消以免錯放。`, "warn");
        PENDING_SYNC_DATA = null; closeStudioModal();
        return;
      }
      const cityKey = p.city;
      if (mode === "replace") {
        STUDIO_CITY = cityKey;
        STUDIO_STATE = p.st;
        saveStudioState();
        if (Array.isArray(p.bag)) { SAKE_BAG = p.bag; saveSakeBag(); }
      } else {
        loadStudioCity(cityKey);
        const curExpIds = new Set((STUDIO_STATE.expenses || []).map(e => e.id));
        (p.st.expenses || []).forEach(e => { if (!curExpIds.has(e.id)) STUDIO_STATE.expenses.unshift(e); });
        const curWishTitles = new Set((STUDIO_STATE.wishlist || []).map(w => w.title));
        (p.st.wishlist || []).forEach(w => { if (!curWishTitles.has(w.title)) STUDIO_STATE.wishlist.unshift(w); });
        saveStudioState();
        if (Array.isArray(p.bag)) {
          p.bag.forEach(nb => {
            const ex = SAKE_BAG.find(b => b.id === nb.id);
            if (ex) ex.qty = Math.max(ex.qty, nb.qty || 1);
            else SAKE_BAG.push(nb);
          });
          saveSakeBag();
        }
      }
      applyIncomingSyncExtras(p, mode);
      PENDING_SYNC_DATA = null;
      closeStudioModal();
      applyStudioTheme(STUDIO_STATE.theme || "storybook");
      renderStudioAll();
      renderDutyFreeBar();
      switchAppMode("studio");
      showToast(mode === "replace" ? "已完成整套行程與酒單覆蓋同步 ✓" : "已合併對方新增的記帳、願望與清酒清單 ✓", "ok");
    }

    // v7.3 optional sync fields — all absent in v7.2 links, so old links stay fully compatible
    function applyIncomingSyncExtras(p, mode) {
      const replace = mode === "replace";
      try {
        if (p.notes && typeof p.notes === "object" && !Array.isArray(p.notes)) {
          CUSTOM_NOTES = replace ? { ...p.notes } : { ...p.notes, ...CUSTOM_NOTES };
          localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(CUSTOM_NOTES));
        }
        if (p.budgetTargets && typeof p.budgetTargets === "object" && !Array.isArray(p.budgetTargets)) {
          CUSTOM_BUDGET_TARGETS = replace ? { ...p.budgetTargets } : { ...p.budgetTargets, ...CUSTOM_BUDGET_TARGETS };
          localStorage.setItem(BUDGET_TARGET_KEY, JSON.stringify(CUSTOM_BUDGET_TARGETS));
        }
        if (p.customTaxi && typeof p.customTaxi === "object" && p.customTaxi.name_jp && (replace || !loadCustomTaxiHotel())) {
          localStorage.setItem(CUSTOM_TAXI_KEY, JSON.stringify({
            name_jp: String(p.customTaxi.name_jp), addr_jp: String(p.customTaxi.addr_jp || ""),
            tel: String(p.customTaxi.tel || ""), note: String(p.customTaxi.note || "")
          }));
        }
        if (Array.isArray(p.trends) && p.trends.length) mergeIncomingUserTrends(p.trends);
        if (Array.isArray(p.groupbuyPicks) && typeof GROUPBUY_PICKS !== "undefined") {
          GROUPBUY_PICKS = replace
            ? [...new Set(p.groupbuyPicks.map(String))]
            : [...new Set([...GROUPBUY_PICKS, ...p.groupbuyPicks.map(String)])];
          if (typeof saveGroupbuyPicks === "function") saveGroupbuyPicks();
        }
        if (p.baggageCfg && typeof p.baggageCfg === "object") {
          BAGGAGE_CFG = { ...BAGGAGE_CFG, ...p.baggageCfg };
          saveBaggageCfg();
        }
        if (p.payPref && typeof p.payPref === "object") {
          PAY_PREF = { ...PAY_PREF, ...p.payPref };
          savePayPref();
          syncPayPrefInputs();
        }
        if (typeof renderBaggageConsole === "function") renderBaggageConsole();
      } catch (_) {}
    }

    // Hook LINE Sync button inside Export Center Modal too

    // --- M1-B: Offline Cache & Self-Healing Sync Center + v8.2 Full-Site Data Vault ---
    let PENDING_VAULT_RESTORE = null;

    function buildFullVaultBackupPayload() {
      const storage = {};
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || !k.startsWith("rmq_") || k === LOCK_STORAGE_KEY) continue;
          storage[k] = localStorage.getItem(k);
        }
      } catch (_) {}
      const keys = Object.keys(storage);
      return {
        schema_version: "8.2",
        exported_at: new Date().toISOString(),
        key_count: keys.length,
        storage,
      };
    }

    function exportFullVaultBackup() {
      const payload = buildFullVaultBackupPayload();
      window._LAST_VAULT_BACKUP = payload;
      const now = new Date();
      const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const filename = `rmq_travel_os_backup_${ymd}.json`;
      try {
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(`已匯出 ${payload.key_count} 項個人資料備份 ✓`, "ok");
      } catch (_) {
        showToast("匯出失敗，請重試", "err");
      }
      return payload;
    }

    function validateVaultBackupPayload(parsed) {
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      if (!parsed.storage || typeof parsed.storage !== "object" || Array.isArray(parsed.storage)) return null;
      const forbidden = new Set([LOCK_STORAGE_KEY, "__proto__", "constructor", "prototype"]);
      const entries = [];
      for (const k of Object.keys(parsed.storage)) {
        if (!Object.prototype.hasOwnProperty.call(parsed.storage, k)) continue;
        if (typeof k !== "string" || !k.startsWith("rmq_") || forbidden.has(k)) continue;
        const rawVal = parsed.storage[k];
        if (rawVal === undefined || rawVal === null) continue;
        const strVal = typeof rawVal === "string" ? rawVal : JSON.stringify(rawVal);
        entries.push([k, strVal]);
      }
      return entries.length ? entries : null;
    }

    function handleVaultRestoreFile(ev) {
      const file = ev?.target?.files?.[0];
      const preview = document.getElementById("vaultRestorePreview");
      if (!file || !preview) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ""));
          const entries = validateVaultBackupPayload(parsed);
          if (!entries) {
            PENDING_VAULT_RESTORE = null;
            preview.innerHTML = `<div class="vault-preview" style="border-color:var(--terra);background:var(--terra-soft);">備份檔格式不符或無有效的 <code>rmq_*</code> 資料可還原。</div>`;
            return;
          }
          PENDING_VAULT_RESTORE = entries;
          const sampleKeys = entries.slice(0, 5).map(([k]) => escapeHtml(k)).join("、");
          const more = entries.length > 5 ? ` 等 ${entries.length} 項` : "";
          preview.innerHTML = `<div class="vault-preview">
            <div><strong>準備覆寫還原 ${entries.length} 項資料</strong>（匯出時間：${escapeHtml(parsed.exported_at || "未標註")}）</div>
            <div style="font-size:0.69rem;color:var(--muted);margin:4px 0 8px;">將寫入：${sampleKeys}${more}（已排除解鎖權杖與危險鍵名）</div>
            <div style="display:flex;gap:7px;flex-wrap:wrap;">
              <button type="button" class="st-btn-main" data-act="vault-confirm-restore" style="flex:1;padding:6px 10px;font-size:0.75rem;">✓ 確認覆寫還原</button>
              <button type="button" class="btn" data-act="vault-cancel-restore" style="padding:6px 10px;font-size:0.75rem;">取消</button>
            </div>
          </div>`;
        } catch (_) {
          PENDING_VAULT_RESTORE = null;
          preview.innerHTML = `<div class="vault-preview" style="border-color:var(--terra);background:var(--terra-soft);">無法解析 JSON 檔案，請確認選擇的是 Travel OS 匯出的備份檔。</div>`;
        }
        ev.target.value = "";
      };
      reader.readAsText(file);
    }

    function confirmVaultRestore() {
      if (!PENDING_VAULT_RESTORE || !PENDING_VAULT_RESTORE.length) return;
      const entries = PENDING_VAULT_RESTORE;
      try {
        entries.forEach(([k, v]) => localStorage.setItem(k, v));
      } catch (_) {}
      PENDING_VAULT_RESTORE = null;
      const preview = document.getElementById("vaultRestorePreview");
      if (preview) preview.innerHTML = "";
      showToast(`已還原 ${entries.length} 項個人資料，正在重新載入...`, "ok");
      setTimeout(() => location.reload(), 650);
    }

    function cancelVaultRestore() {
      PENDING_VAULT_RESTORE = null;
      const preview = document.getElementById("vaultRestorePreview");
      if (preview) preview.innerHTML = "";
    }

    function openOfflineSyncCenter() {
      const isOnline = navigator.onLine;
      const swReady = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
      const photoCnt = (typeof TRAVELOGUES !== "undefined" ? TRAVELOGUES : []).reduce((s, t) => s + (t.photos || []).length, 0);
      const vaultCnt = buildFullVaultBackupPayload().key_count;
      openStudioModal("離線快取與同步自癒中心（v9.0.1）", `
        <div style="font-size:0.8rem;color:var(--ink-soft);line-height:1.6;">
          <div class="sync-card-grid">
            <div class="sync-kv"><div style="color:var(--muted);font-size:0.7rem;">目前連線</div><strong>${isOnline ? "🟢 線上連線中" : "✈ 離線模式"}</strong></div>
            <div class="sync-kv"><div style="color:var(--muted);font-size:0.7rem;">離線引擎</div><strong>${swReady ? "⚡ SW v9.0.1 就緒" : "尚未啟動"}</strong></div>
            <div class="sync-kv"><div style="color:var(--muted);font-size:0.7rem;">圖鑑模組</div><strong>${SAKE_ATLAS_ITEMS.length} 酒 / ${INTEREST_PINS.length} 釘</strong></div>
            <div class="sync-kv"><div style="color:var(--muted);font-size:0.7rem;">本機遊記相片</div><strong>${photoCnt} 張</strong></div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
            <button class="st-btn-main" onclick="forceRefreshPwaCache()">↻ 強制更新最新版網頁與報價（保留本機行程 edits）</button>
            <button class="st-btn-main sec" onclick="resetJournalCacheFromGitHub()">🔄 以 GitHub 最新 travelogues.json 重載遊記（清掉殘留舊圖）</button>
            <button class="st-btn-main tri" onclick="closeStudioModal();createStudioSyncLink()">📲 產生 LINE 同步連結給家人</button>
          </div>
          <div class="vault-box">
            <div style="font-weight:800;font-size:0.84rem;color:var(--ink);margin-bottom:6px;">🔐 全站資料保險箱（備份／還原）<span class="badge b-b" style="margin-left:6px;">目前 ${vaultCnt} 項</span></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
              <button type="button" class="st-btn-main" id="vaultExportBtn" onclick="exportFullVaultBackup()" style="padding:7px 9px;font-size:0.74rem;">⬇ 匯出全站備份（JSON）</button>
              <label class="st-btn-main sec" style="padding:7px 9px;font-size:0.74rem;text-align:center;cursor:pointer;display:flex;align-items:center;justify-content:center;">⬆ 一鍵還原備份<input type="file" id="vaultRestoreFile" accept=".json" style="display:none;" onchange="handleVaultRestoreFile(event)" /></label>
            </div>
            <div id="vaultRestorePreview"></div>
            <div style="font-size:0.69rem;color:var(--muted);margin-top:6px;">自動打包行程、記帳、清酒袋、行李配重、候選民宿、團購候補、選物與遊記等全部 <code>rmq_*</code> 資料；刻意排除解鎖權杖 <code>rmq_radar_unlocked_v1</code>。</div>
          </div>
          <div style="font-size:0.71rem;color:var(--muted);margin-top:8px;">手機沒有 F12 時，點上方按鈕即可立即清除舊版 Service Worker 快取並抓回 GitHub 最新資料。</div>
        </div>
      `);
    }

    async function forceRefreshPwaCache() {
      try {
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map(k => caches.delete(k)));
        }
        if ("serviceWorker" in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map(r => r.update().catch(() => {})));
        }
      } catch (_) {}
      location.reload();
    }

    async function resetJournalCacheFromGitHub() {
      if (!confirm("確定要清空本機遊記快取，直接從 GitHub 最新 travelogues.json 重新同步嗎？（不影響 5 分頁行程手冊）")) return;
      try {
        localStorage.removeItem(JOURNAL_STORAGE_KEY);
        localStorage.removeItem(JOURNAL_REMOTE_VER_KEY);
        if (window.indexedDB) indexedDB.deleteDatabase(JOURNAL_IDB_NAME);
      } catch (_) {}
      await forceRefreshPwaCache();
    }

    // --- M2-A: Japanese Taxi Hotel Address Card ---
    function loadCustomTaxiHotel() {
      try { return JSON.parse(localStorage.getItem(CUSTOM_TAXI_KEY) || "null"); } catch (_) { return null; }
    }

    function populateTaxiHotelSelect() {
      const sel = document.getElementById("taxiHotelSelect");
      if (!sel) return;
      const custom = loadCustomTaxiHotel();
      const activeCity = (APP_MODE === "studio" && STUDIO_CITY) ? STUDIO_CITY : (SELECTED_KEY || "NRT");
      const studioStay = STUDIO_STATE?.days?.[STUDIO_DAY]?.stay || "";

      const opts = [];
      if (custom && custom.name_jp) {
        opts.push({ id: "__custom__", label: `★ 我的自訂飯店｜${custom.name_jp}`, data: custom });
      }
      // Put active city's hotels first
      const sorted = [...TAXI_HOTEL_DIRECTORY].sort((a, b) => (b.cityKey === activeCity ? 1 : 0) - (a.cityKey === activeCity ? 1 : 0));
      sorted.forEach(h => {
        const isToday = studioStay && (studioStay.includes(h.name_zh.slice(0, 4)) || h.cityKey === activeCity);
        opts.push({ id: h.id, label: `${isToday ? "✦ " : ""}[${h.city}${(CURATION && CURATION.cities && !CURATION.cities[h.cityKey]) ? "・無專屬手冊" : ""}] ${h.name_zh}`, data: h });
      });

      if (!opts.length) {
        opts.push({
          id: "fallback_prana",
          label: "[東京・新浦安] 三井花園飯店 PRANA 東京灣",
          data: { name_jp: "三井ガーデンホテルプラナ東京ベイ", addr_jp: "〒279-0014 千葉県浦安市明海6-2-1", tel: "047-382-3331", note: "新浦安エリア" }
        });
      }
      sel.innerHTML = opts.map(o => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.label)}</option>`).join("");
      sel._map = Object.fromEntries(opts.map(o => [o.id, o.data]));
      onSelectTaxiHotel();
    }

    function onSelectTaxiHotel() {
      const sel = document.getElementById("taxiHotelSelect");
      if (!sel || !sel._map) return;
      const h = sel._map[sel.value] || Object.values(sel._map)[0];
      if (!h) return;
      document.getElementById("txJpName").textContent = h.name_jp || h.name_zh || "";
      document.getElementById("txJpAddr").textContent = h.addr_jp || "";
      document.getElementById("txJpTel").textContent = h.tel ? `TEL: ${h.tel}` : "";
      document.getElementById("txJpNote").textContent = h.note || "";
      document.getElementById("txGmapLink").href = gmapUrl(`${h.name_jp || ""} ${h.addr_jp || ""}`);
    }

    function toggleTaxiFontSize() {
      const card = document.getElementById("taxiCardJp");
      const isXl = card.classList.toggle("is-xl");
      document.getElementById("taxiSizeBtn").textContent = isXl ? "標準字體" : "放大字體";
    }

    function toggleCustomTaxiEditor() {
      const ed = document.getElementById("customTaxiEditor");
      const show = ed.style.display === "none";
      ed.style.display = show ? "block" : "none";
      if (show) {
        const cur = loadCustomTaxiHotel() || {};
        document.getElementById("txCustomName").value = cur.name_jp || (STUDIO_STATE?.days?.[STUDIO_DAY]?.stay || "");
        document.getElementById("txCustomAddr").value = cur.addr_jp || "";
        document.getElementById("txCustomTel").value = cur.tel || "";
        document.getElementById("txCustomNote").value = cur.note || "";
      }
    }

    function saveCustomTaxiHotel() {
      const name_jp = document.getElementById("txCustomName").value.trim();
      const addr_jp = document.getElementById("txCustomAddr").value.trim();
      if (!name_jp) { showToast("請填寫飯店名稱"); return; }
      const obj = {
        name_jp,
        addr_jp: addr_jp || "（尚未填寫地址，可點下方開啟地圖導航）",
        tel: document.getElementById("txCustomTel").value.trim(),
        note: document.getElementById("txCustomNote").value.trim()
      };
      try { localStorage.setItem(CUSTOM_TAXI_KEY, JSON.stringify(obj)); } catch (_) {}
      document.getElementById("customTaxiEditor").style.display = "none";
      populateTaxiHotelSelect();
      document.getElementById("taxiHotelSelect").value = "__custom__";
      onSelectTaxiHotel();
    }

    // --- v8.2 5-Pax Airport Charter vs. Express Rail Calculator (rmq_transfer_calc_v82) ---
    const TRANSFER_CALC_KEY = "rmq_transfer_calc_v82";
    const TRANSFER_PRESETS = {
      NRT: { label: "成田 NRT ➔ 市區", railJpy: 2700, charterJpy: 22000, pax: 5, bags: 4 },
      KIX: { label: "關西 KIX ➔ 難波/梅田", railJpy: 1600, charterJpy: 18000, pax: 5, bags: 4 },
      NGO: { label: "中部 NGO ➔ 名古屋榮", railJpy: 1430, charterJpy: 16000, pax: 5, bags: 4 },
      FUK_OKA: { label: "福岡/沖繩 短程市區", railJpy: 500, charterJpy: 4800, pax: 5, bags: 4 },
    };

    function switchTaxiPaneMode(mode) {
      const isTransfer = mode === "transfer";
      const cardPane = document.getElementById("taxiCardPane");
      const tfPane = document.getElementById("taxiTransferPane");
      if (cardPane) cardPane.style.display = isTransfer ? "none" : "block";
      if (tfPane) tfPane.style.display = isTransfer ? "block" : "none";
      document.getElementById("taxiModeCardBtn")?.classList.toggle("active", !isTransfer);
      document.getElementById("taxiModeTransferBtn")?.classList.toggle("active", isTransfer);
      if (isTransfer) {
        loadTransferCalcInputs();
        calcAirportTransfer();
      }
    }

    function loadTransferCalcInputs() {
      const paxEl = document.getElementById("tfPax");
      if (!paxEl) return;
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(TRANSFER_CALC_KEY) || "null"); } catch (_) {}
      if (!saved || typeof saved !== "object") return;
      if (paxEl && saved.pax) paxEl.value = String(saved.pax);
      const rEl = document.getElementById("tfRailJpy");
      const cEl = document.getElementById("tfCharterJpy");
      const bEl = document.getElementById("tfBags");
      if (rEl && saved.railJpy) rEl.value = String(saved.railJpy);
      if (cEl && saved.charterJpy) cEl.value = String(saved.charterJpy);
      if (bEl && saved.bags != null) bEl.value = String(saved.bags);
    }

    function applyTransferPreset(code) {
      const p = TRANSFER_PRESETS[code] || TRANSFER_PRESETS.NRT;
      const paxEl = document.getElementById("tfPax");
      const rEl = document.getElementById("tfRailJpy");
      const cEl = document.getElementById("tfCharterJpy");
      const bEl = document.getElementById("tfBags");
      if (paxEl) paxEl.value = String(p.pax);
      if (rEl) rEl.value = String(p.railJpy);
      if (cEl) cEl.value = String(p.charterJpy);
      if (bEl) bEl.value = String(p.bags);
      document.querySelectorAll("[data-act='tf-preset']").forEach(el => {
        el.classList.toggle("active", el.dataset.airport === code);
      });
      calcAirportTransfer();
    }

    function calcAirportTransfer() {
      const pax = Math.max(1, Number(document.getElementById("tfPax")?.value) || 5);
      const railJpy = Math.max(0, Number(document.getElementById("tfRailJpy")?.value) || 0);
      const charterJpy = Math.max(0, Number(document.getElementById("tfCharterJpy")?.value) || 0);
      const bags = Math.max(0, Number(document.getElementById("tfBags")?.value) || 0);
      const fx = Number(DASH?.fx_rates?.JPY) || 0.212;

      const fxLbl = document.getElementById("tfFxLbl");
      if (fxLbl) fxLbl.textContent = fx.toFixed(4);

      const railTotalTwd = Math.round(railJpy * pax * fx);
      const charterTotalTwd = Math.round(charterJpy * fx);
      const diffTwd = charterTotalTwd - railTotalTwd;
      const perPaxDiff = Math.round(diffTwd / pax);

      const rOut = document.getElementById("tfRailTwd");
      const cOut = document.getElementById("tfCharterTwd");
      const dOut = document.getElementById("tfPerPaxDiff");
      const vOut = document.getElementById("tfVerdictBox");
      if (rOut) rOut.textContent = `NT$ ${railTotalTwd.toLocaleString()}`;
      if (cOut) cOut.textContent = `NT$ ${charterTotalTwd.toLocaleString()}`;
      if (dOut) {
        dOut.textContent = perPaxDiff > 0
          ? `+NT$ ${perPaxDiff.toLocaleString()}/人`
          : (perPaxDiff < 0 ? `省 NT$ ${Math.abs(perPaxDiff).toLocaleString()}/人` : "同價");
      }
      document.getElementById("tfRailBox")?.classList.toggle("best", charterTotalTwd > railTotalTwd);
      document.getElementById("tfCharterBox")?.classList.toggle("best", charterTotalTwd <= railTotalTwd);

      if (vOut) {
        if (perPaxDiff <= 0) {
          vOut.textContent = `🎉 必選包車！${pax} 人包車比搭鐵路還省 NT$ ${Math.abs(diffTwd).toLocaleString()}，${bags} 件大行李免上下樓梯直達民宿。`;
        } else if (perPaxDiff <= 450) {
          vOut.textContent = `🚐 推薦包車！每人僅多 NT$ ${perPaxDiff.toLocaleString()} 即可點對點免搬 ${bags} 件大行李直達民宿，5 人家庭最省力。`;
        } else if (bags >= 4) {
          vOut.textContent = `⚖️ 折衷評估：鐵路省 NT$ ${diffTwd.toLocaleString()}（每人省 NT$ ${perPaxDiff.toLocaleString()}），但拖 ${bags} 件大行李轉乘較累，雨天或晚班機仍建議包車。`;
        } else {
          vOut.textContent = `🚄 鐵路較省：${pax} 人搭特急可省 NT$ ${diffTwd.toLocaleString()}（每人省 NT$ ${perPaxDiff.toLocaleString()}），輕裝出發很划算。`;
        }
      }
      try {
        localStorage.setItem(TRANSFER_CALC_KEY, JSON.stringify({ pax, railJpy, charterJpy, bags }));
      } catch (_) {}
    }

    // Hook switchPocketTab to support 'taxi' & update quick-log city badge

    // --- M2-B: Tax-Free 1-Sec Direct Expense Log ---
    function getActiveTargetCityKey() {
      if (APP_MODE === "studio" && STUDIO_CITY && (STUDIO_CITY === "KYUSHU_2027" || CURATION?.cities?.[STUDIO_CITY])) return STUDIO_CITY;
      if (SELECTED_KEY && CURATION?.cities?.[SELECTED_KEY]) return SELECTED_KEY;
      return "NRT";
    }

    function quickLogTaxToExpense() {
      const targetCity = getActiveTargetCityKey();
      if (!STUDIO_STATE || STUDIO_CITY !== targetCity) loadStudioCity(targetCity);
      const curr = getPocketCurrency();
      const isJpy = curr === "JPY";
      const raw = Number(document.getElementById("ptJpyInput")?.value) || 0;
      if (raw <= 0) { showToast(isJpy ? "請先輸入日幣金額！" : `請先輸入 ${curr} 金額！`, "warn"); return; }
      const basis = isJpy ? document.getElementById("ptLogBasis").value : "incl";
      const amt = (isJpy && basis === "free") ? Math.round(raw / 1.1) : Math.round(raw);
      const title = (document.getElementById("ptLogTitle").value || "").trim() || ((isJpy && basis === "free") ? "免稅採買" : "當地消費");
      const cat = document.getElementById("ptLogCat").value || "購物";
      const payer = document.getElementById("ptLogPayer").value || "媽媽";
      const todayStr = new Date().toISOString().slice(0, 10);
      STUDIO_STATE.expenses.unshift({
        id: "e_tax_" + Date.now(),
        date: todayStr,
        cat,
        title: `${title}${(isJpy && basis === "free") ? "（免稅）" : ""}`,
        amount: amt,
        curr,
        payer
      });
      saveStudioState();
      renderStudioExpenses();

      const twd = Math.round(amt * getStudioFxToTwd(curr));
      const cityZh = CURATION?.cities?.[targetCity]?.city_zh || targetCity;
      const sym = isJpy ? "¥" : curr + " ";
      const stEl = document.getElementById("ptLogStatus");
      if (stEl) stEl.textContent = `✓ 已 1 秒記入【${cityZh}】${cat}：${sym}${amt.toLocaleString()}（≈ NT$ ${twd.toLocaleString()}・${payer}付）`;
      showToast(`已記入【${cityZh}】${cat} ${sym}${amt.toLocaleString()}（≈ NT$ ${twd.toLocaleString()}）`, "ok");
      document.getElementById("ptLogTitle").value = "";
    }


    // --- Shop clerk card (pocket tab "shop") ---
    function openShopCard(id) {
      SHOP_ITEM = findTrendItem(id);
      SHOP_ITEM_LOADED_ID = null;
      openPocketToolsModal("shop");
    }
    function renderShopCard() {
      const curId = SHOP_ITEM ? SHOP_ITEM.id : "__blank__";
      if (SHOP_ITEM_LOADED_ID !== curId) {
        SHOP_ITEM_LOADED_ID = curId;
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ""; };
        set("shopBrand", SHOP_ITEM?.brand);
        set("shopNameJp", SHOP_ITEM?.name_jp);
        set("shopModel", (SHOP_ITEM?.model && SHOP_ITEM.model !== "—") ? SHOP_ITEM.model : "");
      }
      updateShopCard();
    }
    let SHOP_SCENARIO = "general";
    function setShopScenario(scene) {
      SHOP_SCENARIO = ["general", "oshi", "apparel"].includes(scene) ? scene : "general";
      document.querySelectorAll("#shopSceneBar button").forEach(b => {
        b.classList.toggle("active", b.dataset.scene === SHOP_SCENARIO);
      });
      updateShopCard();
    }
    function updateShopCard() {
      const v = id => (document.getElementById(id)?.value || "").trim();
      const brand = v("shopBrand"), name = v("shopNameJp"), model = v("shopModel");
      const box = document.getElementById("shopCardJp");
      if (!box) return;
      const title = [brand, name].filter(Boolean).join(" ") || "（上方輸入品牌與商品名稱）";
      let sceneJp = "店頭に在庫はございますでしょうか。";
      let sceneZh = "請問有現貨嗎？可以辦免稅嗎？護照在這裡。";
      if (SHOP_SCENARIO === "oshi") {
        sceneJp = "こちらの公式グッズ・限定盤、または購入特典（入場特典）の在庫はまだございますでしょうか。";
        sceneZh = "追星應援：請問這項官方周邊、限定盤或購入特典還有庫存嗎？可以辦免稅嗎？";
      } else if (SHOP_SCENARIO === "apparel") {
        sceneJp = "こちらの商品の別のサイズや色違いの在庫はございますか。試着させていただいてもよろしいでしょうか。";
        sceneZh = "服飾代購：請問還有其他尺寸或顏色嗎？方便試穿嗎？可以辦免稅嗎？";
      }
      box.innerHTML = `
        <div style="font-size:0.72em;color:#7C776F;font-weight:700;">店員さんへ（致店員）</div>
        <div>恐れ入ります、こちらの商品を探しております。</div>
        <div class="big" style="margin:4px 0;">${escapeHtml(title)}</div>
        ${model ? `<div>型番：<strong>${escapeHtml(model)}</strong></div>` : ""}
        <div>${sceneJp}</div>
        <div>免税（Tax Free）でお会計をお願いできますか。パスポートをご用意しております。</div>
        <div style="font-size:0.8em;color:#4A4843;margin-top:6px;">ありがとうございます。よろしくお願いいたします。</div>
        <div style="font-size:0.66em;color:#7C776F;margin-top:6px;font-weight:500;">（中文：${sceneZh}）</div>`;
    }
    function toggleShopFontSize() {
      const card = document.getElementById("shopCardJp");
      const xl = card.classList.toggle("is-xl");
      document.getElementById("shopSizeBtn").textContent = xl ? "標準字體" : "放大字體";
    }
    function openShopRetailerMap() {
      openRetailerMap(SHOP_ITEM?.retailer || "百貨選物");
    }


    // v7.3 keyboard: Escape closes the top-most open overlay
    document.addEventListener("keydown", ev => {
      if (ev.key !== "Escape") return;
      const layers = [
        ["jnLightboxBg", () => closePhotoLightbox()],
        ["pocketToolsBg", () => closePocketToolsModal()],
        ["stModalBg", () => closeStudioModal()],
        ["pkModalBackdrop", () => closeCompareModal()],
        ["fwPointPopover", () => { if (typeof closeForwardWallPopover === "function") closeForwardWallPopover(); }]
      ];
      let top = null, topZ = -1;
      layers.forEach(([id, fn]) => {
        const el = document.getElementById(id);
        if (!el) return;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") return;
        const z = Number(cs.zIndex) || 0;
        if (z >= topZ) { topZ = z; top = fn; }
      });
      if (top) { ev.preventDefault(); top(); }
    });

    // v7.3 event delegation: dynamic strings travel via data-* attributes, never inside inline JS
    document.addEventListener("click", ev => {
      const pop = document.getElementById("fwPointPopover");
      if (pop && pop.style.display !== "none" && !ev.target.closest("#fwPointPopover") && !ev.target.closest("[data-act='fw-dot']")) {
        if (typeof closeForwardWallPopover === "function") closeForwardWallPopover();
      }
      const el = ev.target.closest("[data-act]");
      if (!el) return;
      const d = el.dataset;
      switch (d.act) {
        case "copy-promo": copyPromoCode(d.code, el); break;
        case "sync-apply": applyIncomingSync(d.mode); break;
        case "sync-dismiss": PENDING_SYNC_DATA = null; closeStudioModal(); break;
        case "city-pick":
          closeStudioModal();
          if (d.kind === "pin") pushInterestPinToWishlist(d.payload, d.city);
          else if (d.kind === "region-open") openActiveRegionStudio(d.city);
          else if (d.kind === "tripkit-batch") pushAllTripKitToWishlist(d.city);
          break;
        case "qa": { try { quickAddTreasureToStudio(...JSON.parse(d.args)); } catch (_) {} break; }
        case "commit-day": commitQuickTreasureToDay(Number(d.day), d.title, d.note); break;
        case "tr-filter": setTrendFilter(d.key, d.v); break;
        case "tr-shop": openShopCard(d.id); break;
        case "tr-map": openTrendMap(d.id); break;
        case "tr-buy": buyTrendItem(d.id); break;
        case "tr-del": deleteUserTrend(d.id); break;
        case "tr-retailer": openTrendsRetailer(d.v); break;
        case "tr-retailer-map": openRetailerMap(d.v); break;
        case "tr-reload": TRENDS_DATA = null; TRENDS_LOADING = false; loadTrendsData(); break;
        case "wish-filter": setStudioWishFilter(d.key, d.v); break;
        case "jn-save-meta": saveJournalMeta(d.id); break;
        case "jn-del-trip": deleteJournalTrip(d.id); break;
        case "tr-view": setTrendView(d.v); break;
        case "tr-gb-cat": setTrendGbCat(d.v); break;
        case "tr-gb-carry": setTrendGbCarry(d.v); break;
        case "tr-gb-pick": toggleGroupbuyPick(d.id); break;
        case "tr-gb-copy-line": copyGroupbuyLineCopy(); break;
        case "tr-gb-csv": exportGroupbuyCsv(); break;
        case "tr-gb-txt": copyGroupbuyPlainText(); break;
        case "shop-scene": setShopScenario(d.scene); break;
        case "ms-toggle": toggleStudioMilestone(Number(d.idx)); break;
        case "ms-del": delStudioMilestone(Number(d.idx)); break;
        case "bag-preset": updateBaggageCfg({ checkedTotalKg: Number(d.kg) }); break;
        case "bag-add-g": updateBaggageCfg({ manualExtraG: (Number(BAGGAGE_CFG.manualExtraG) || 0) + Number(d.g) }); break;
        case "add-shortlist-stay": addHotelShortlistItem(d.city); break;
        case "select-shortlist-stay": selectShortlistHomestay(d.city, d.id); break;
        case "del-shortlist-stay": deleteShortlistHomestay(d.city, d.id); break;
        case "vault-confirm-restore": confirmVaultRestore(); break;
        case "vault-cancel-restore": cancelVaultRestore(); break;
        case "tf-preset": applyTransferPreset(d.airport); break;
        case "park-start": startParkTimer(d.label, Number(d.mins)); break;
        case "park-custom": startCustomParkTimer(); break;
        case "park-reset": resetParkTimer(); break;
        case "concert-check": toggleConcertCheck(Number(d.idx)); break;
        case "concert-modal": openConcertMeetupModal(); break;
        case "fw-dot":
          ev.stopPropagation();
          if (typeof openForwardWallPointPopover === "function") openForwardWallPointPopover(el);
          break;
        case "fw-row":
          if (!ev.target.closest("[data-act='fw-dot']") && typeof openForwardWallSpotlight === "function") {
            openForwardWallSpotlight(d.code, d.rk);
          }
          break;
        case "fw-pop-close": if (typeof closeForwardWallPopover === "function") closeForwardWallPopover(); break;
        case "fw-pop-jump":
          if (typeof closeForwardWallPopover === "function") closeForwardWallPopover();
          if (typeof jumpForwardWallToRoute === "function") jumpForwardWallToRoute(d.rk);
          break;
        case "fw-spot-jump":
          closeStudioModal();
          if (typeof jumpForwardWallToRoute === "function") jumpForwardWallToRoute(d.rk);
          break;
        case "fw-pin-toggle": if (typeof toggleForwardWallPin === "function") toggleForwardWallPin(d.code); break;
        case "fw-pin-move": if (typeof moveForwardWallPin === "function") moveForwardWallPin(d.code, Number(d.dir)); break;
        case "fw-pin-reset": if (typeof resetForwardWallPins === "function") resetForwardWallPins(); break;
      }
    });
