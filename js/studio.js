// v7.4 js/studio.js — 5-Tab Adaptive Travel Studio, Budget Health & Export Center
    // ==========================================
    // v7.2 ADAPTIVE 5-TAB INTERACTIVE TRAVEL STUDIO ENGINE
    // ==========================================

    let STUDIO_CITY = "NRT";
    let STUDIO_TAB = "home";
    let STUDIO_DAY = 0;
    let STUDIO_HERO_REG = "maihama";
    let STUDIO_WEATHER = "sunny";
    let STUDIO_WISH_FILTER = { cat: "全部", area: "全部" };
    let STUDIO_STATE = null;
    let STUDIO_LIVE_CACHE = {};

    const STUDIO_THEMES = {
      storybook: { label: "日系粉彩繪本風" },
      onsen_zen: { label: "和風湯煙編輯誌" },
      heritage_craft: { label: "昭和古城工藝風" },
      tropical_resort: { label: "南洋海灣度假風" }
    };

    const TOKYO_PRESET_516 = {
      tripTitle: "母女兩人的考後專屬小旅行",
      tripSub: "5/16 考完虎航 15:30 午飛直衝東京・平日迪士尼雙園 × 韓流朝聖",
      regions: [
        { id: "narita", label: "成田・虎航午飛" },
        { id: "maihama", label: "舞濱・迪士尼" },
        { id: "shibuya", label: "新大久保・澀谷" },
        { id: "ginza", label: "銀座・表參道" }
      ],
      days: [
        {
          label: "Day 1", md: "05/16", wd: "日", region: "narita",
          title: "會考結束直衝！台中虎航 15:30 飛成田",
          weather: "18°C – 24°C ｜ 降雨機率 20%",
          stay: "新浦安溫泉飯店（三井花園 PRANA 或 東京灣伊夢 Emion）",
          items: [
            { type: "spot", time: "12:30", name: "國中會考圓滿結束・直奔台中清泉崗", stay: "報到 1.5 小時", note: "提前打包好行李放後車廂，考完直驅機場超順暢" },
            { type: "spot", time: "15:30", name: "台灣虎航 IT790 台中直飛成田", stay: "飛行 3h25m", note: "19:55 抵達成田機場（虎航優先・免請假不趕早！）" },
            { type: "transport", mode: "巴士", duration: "約 65 分鐘", route: "成田機場 ➔ 新浦安溫泉飯店門口" },
            { type: "spot", time: "21:30", name: "飯店入住・大浴場／天然溫泉泡湯暖身", stay: "停留 1 小時", note: "泡湯放鬆考完的緊繃神經，明天平日爽衝迪士尼" }
          ]
        },
        {
          label: "Day 2", md: "05/17", wd: "一", region: "maihama",
          title: "平日東京迪士尼樂園 Land・新開幕《無敵破壞王》",
          weather: "19°C – 25°C ｜ 降雨機率 10%",
          stay: "新浦安溫泉飯店",
          items: [
            { type: "transport", mode: "接駁車", duration: "約 15 分鐘", route: "新浦安飯店 ➔ 東京迪士尼樂園" },
            { type: "spot", time: "08:30", name: "2027 新設施《無敵破壞王》甜蜜衝刺", stay: "停留 1.5 小時", note: "週一平日排隊人潮少一半！2027/4/15 全球首座新開幕室內射擊" },
            { type: "spot", time: "10:30", name: "美女與野獸「城堡奇緣」＋小熊維尼", stay: "停留 2.5 小時", note: "善用官方 App 買 DPA 省下體力" },
            { type: "spot", time: "13:00", name: "午餐：園區主題餐廳吹冷氣歇腳", stay: "停留 1 小時", note: "海鮮義大利麵或米奇鬆餅輕食" },
            { type: "spot", time: "14:30", name: "怪獸電力公司・日間花車遊行＆拍照", stay: "停留 3.5 小時", note: "午後斜陽拍母女城堡合照最美" },
            { type: "spot", time: "18:30", name: "夜間電子大遊行＆城堡煙火", stay: "停留 2.5 小時", note: "閉園搭免費接駁車回飯店直接泡湯" },
            { type: "transport", mode: "接駁車", duration: "約 15 分鐘", route: "東京迪士尼樂園 ➔ 新浦安飯店" }
          ]
        },
        {
          label: "Day 3", md: "05/18", wd: "二", region: "maihama",
          title: "平日東京迪士尼海洋 Sea・夢幻泉鄉＆美食節",
          weather: "18°C – 24°C ｜ 降雨機率 25%",
          stay: "新浦安溫泉飯店",
          items: [
            { type: "transport", mode: "接駁車", duration: "約 15 分鐘", route: "新浦安飯店 ➔ 東京迪士尼海洋" },
            { type: "spot", time: "08:30", name: "夢幻泉鄉（冰雪奇緣・魔髮奇緣・彼得潘）", stay: "停留 3.5 小時", note: "週二平日攻略夢幻泉鄉三大設施超順手" },
            { type: "spot", time: "12:30", name: "2027 春季海洋美食節巡禮", stay: "停留 1.5 小時", note: "各國主題限定小食、海鮮濃湯與特調飲品" },
            { type: "spot", time: "14:30", name: "翱翔：夢幻奇航・玩具總動員・貢多拉", stay: "停留 3.5 小時", note: "威尼斯運河拍照與挑選達菲熊限定周邊" },
            { type: "spot", time: "18:30", name: "夜間港灣水舞秀「堅信！～夢想之海～」", stay: "停留 2.5 小時", note: "雙園圓夢壓軸光影秀" },
            { type: "transport", mode: "接駁車", duration: "約 15 分鐘", route: "東京迪士尼海洋 ➔ 新浦安飯店" }
          ]
        },
        {
          label: "Day 4", md: "05/19", wd: "三", region: "shibuya",
          title: "新大久保韓流 × 澀谷 BABYMONSTER × 根津美術館 × 銀座",
          weather: "20°C – 26°C ｜ 降雨機率 20%",
          stay: "新浦安溫泉飯店（或銀座精品飯店）",
          items: [
            { type: "transport", mode: "電車", duration: "約 45 分鐘", route: "新浦安 ➔ 新大久保站（京葉線轉山手線）" },
            { type: "spot", time: "10:00", name: "新大久保韓流街散策", stay: "停留 2.5 小時", note: "拍韓式人生四格、逛 K-POP 偶像周邊、吃無骨蜂蜜炸雞＆起司熱狗" },
            { type: "transport", mode: "電車", duration: "約 10 分鐘", route: "新大久保 ➔ 澀谷站（JR 山手線）" },
            { type: "spot", time: "13:00", name: "澀谷 Tower Records 旗艦店朝聖", stay: "停留 1.5 小時", note: "專攻 BABYMONSTER 專輯、官方手燈、日版限定周邊與應援牆" },
            { type: "transport", mode: "步行", duration: "約 15 分鐘", route: "澀谷 ➔ 表參道・根津美術館" },
            { type: "spot", time: "15:00", name: "表參道・根津美術館（隈研吾竹林秘境）", stay: "停留 1.5 小時", note: "週三正常開館！穿過長竹廊在玻璃茶室對著綠意喝抹茶" },
            { type: "transport", mode: "電車", duration: "約 15 分鐘", route: "表參道 ➔ 銀座站（地鐵銀座線）" },
            { type: "spot", time: "17:00", name: "銀座伊東屋文具旗艦店＆HARBS 千層", stay: "停留 2 小時", note: "12 層樓百年文具殿堂＋必吃季節水果千層蛋糕" },
            { type: "spot", time: "19:30", name: "晚餐：銀座職人握壽司或清爽鯛魚拉麵", stay: "停留 1.5 小時", note: "高質感收尾母女東京圓夢之夜" },
            { type: "transport", mode: "電車", duration: "約 30 分鐘", route: "銀座 ➔ 新浦安飯店" }
          ]
        },
        {
          label: "Day 5", md: "05/20", wd: "四", region: "ginza",
          title: "彈性慢旅日・補買伴手禮與最後一晚溫泉",
          weather: "19°C – 25°C ｜ 降雨機率 15%",
          stay: "新浦安溫泉飯店",
          items: [
            { type: "spot", time: "10:00", name: "彈性睡飽・飯店早餐與大浴場", stay: "停留 2 小時", note: "連日行程後留一個不趕的早晨，看天氣再決定是否出門" },
            { type: "spot", time: "13:00", name: "舞濱 Ikspiari／Bic Camera 輕鬆補買", stay: "停留 2.5 小時", note: "把想補的伴手禮、文具與藥妝一次買齊，記得保留護照辦免稅" },
            { type: "spot", time: "19:00", name: "最後一晚晚餐（豬／雞／海鮮皆可）", stay: "停留 1.5 小時", note: "避開牛與內臟料理；炸豬排醬汁可請店家另附並改沾鹽" }
          ]
        },
        {
          label: "Day 6", md: "05/21", wd: "五", region: "ginza",
          title: "從容早餐・退房返程（5/21 返台；若玩滿 8 天則 5/23 搭虎航回台中）",
          weather: "19°C – 25°C ｜ 降雨機率 15%",
          stay: "溫暖的家（台中）",
          items: [
            { type: "spot", time: "09:00", name: "舞濱 Ikspiari 商場最後採買＆退房", stay: "停留 1.5 小時", note: "把迪士尼戰利品與手燈妥善收進託運行李" },
            { type: "transport", mode: "巴士", duration: "約 65 分鐘", route: "新浦安飯店 ➔ 東京成田機場" },
            { type: "spot", time: "12:00", name: "成田機場登機＆免稅店補貨返台", stay: "停留 2 小時", note: "6 天檔選虎航回桃園／星宇回台中；若玩滿 8 天則於 5/23(日) 搭虎航 IT791 直飛回台中" }
          ]
        }
      ],
      todos: [
        { id: "t1", title: "鎖定 5/16（日）15:30 台中虎航 IT790 機票", desc: "確認 5/16 中午會考結束直奔清泉崗動線，並決定回程搭 5/21（五）或 5/23（日）IT791。", date: "2027-02-01", done: false },
        { id: "t2", title: "預約東京迪士尼雙園門票（出發前 2 個月）", desc: "搶訂 5/17（一）Land 與 5/18（二）Sea 平日門票並綁定官方 App，準備入園抽 DPA。", date: "2027-03-17", done: false },
        { id: "t3", title: "預訂新浦安溫泉飯店與利木津巴士", desc: "優先三井花園 PRANA 或東京灣伊夢 Emion，確認含大浴場／天然溫泉與免費園區接駁車。", date: "2027-02-15", done: false },
        { id: "t4", title: "辦好 Weverse 官方會員備戰 BABYMONSTER 演唱會", desc: "提早註冊官方會員，待 2027 下半年新巡演或台灣場官宣立刻搶票。", date: "2027-03-01", done: false },
        { id: "t5", title: "確認護照效期、Visit Japan Web 與大容量行動電源", desc: "護照須 6 個月以上效期，出發前 1 週填妥入境海關 QR Code。", date: "2027-05-09", done: false }
      ],
      expenses: [
        { id: "e1", date: "2027-05-16", title: "利木津巴士（成田➔新浦安 2人）", cat: "交通", amount: 4600, curr: "JPY", payer: "媽媽" },
        { id: "e2", date: "2027-05-17", title: "東京迪士尼雙園門票（2人預估）", cat: "門票", amount: 36000, curr: "JPY", payer: "媽媽" }
      ],
      wishlist: [
        { id: "w1", title: "BABYMONSTER 官方手燈與日版專輯", cat: "購物", area: "澀谷", note: "Tower Records 澀谷店旗艦櫃位" },
        { id: "w2", title: "伊東屋 Itoya 旗艦店日系鋼筆與紙品", cat: "購物", area: "銀座", note: "12 層樓百年文具殿堂" },
        { id: "w3", title: "HARBS 季節水果千層蛋糕", cat: "美食", area: "銀座", note: "建議 17:00 前購買免售完" },
        { id: "w4", title: "韓式無骨蜂蜜炸雞＆起司熱狗", cat: "美食", area: "新大久保", note: "逛韓流街必吃＋拍人生四格" },
        { id: "w5", title: "迪士尼樂園《無敵破壞王》2027 新設施", cat: "景點", area: "舞濱", note: "2027/4/15 全球首座新開幕" },
        { id: "w6", title: "表參道・根津美術館竹林茶室", cat: "景點", area: "銀座", note: "週三正常開館，隈研吾建築秘境" }
      ]
    };

    const KYUSHU_PRESET_2027_0105 = {
      tripTitle: "2027 九州雙人放空泡湯 5 天 4 夜",
      tripSub: "1/5–1/9｜佐賀進大分出・嬉野湯豆腐 × 別府放空泡湯 × 大分工藝採買（代表人 TSAI PEIJUNG）",
      theme: "storybook",
      curr: "JPY",
      depDate: "2027-01-05",
      regions: [
        { id: "ureshino", label: "嬉野・湯宿與湯豆腐" },
        { id: "beppu", label: "別府・放空泡湯" },
        { id: "oita", label: "大分・DX2 採買" }
      ],
      days: [
        {
          label: "Day 1", md: "01/05", wd: "二", region: "ureshino",
          title: "桃園飛佐賀・嬉野溫泉湯豆腐與慢泊",
          weather: "1 月乾冷 4°C – 11°C",
          stay: "嬉野温泉 宿屋うちろじ（TA8357248BAE1・自助 Check-in）",
          items: [
            { type: "transport", mode: "自駕", duration: "05:50 前抵一航", route: "清晨自駕停吉鶴卡 × 嘟嘟房配合停車場" },
            { type: "spot", time: "07:50", name: "IT246 桃園 → 佐賀", stay: "11:05 抵", note: "旅行社清倉票 TWD 6,999/人（2 人 TWD 13,998，含 20kg 託運 / 手提 10kg）" },
            { type: "transport", mode: "共乘/接駁", duration: "待回覆", route: "佐賀機場 → 嬉野溫泉（已去信宿屋うちろじ代訂）" },
            { type: "spot", time: "12:30", name: "午餐：溫泉湯豆腐 よこ長", stay: "週二開", note: "無牛・無內臟・無番茄安心享用" },
            { type: "spot", time: "15:00", name: "宿屋うちろじ Check-in → Astala Vista 超市", stay: "刷卡 / PayPay", note: "22:00 後入住需房卡＋對講機" },
            { type: "spot", time: "18:00", name: "晚餐：やきとり戦国", stay: "17:30–23:00", note: "週三休、僅現金" }
          ]
        },
        {
          label: "Day 2", md: "01/06", wd: "三", region: "beppu",
          title: "從容方案：九州號直達博多 → Sonic 進別府",
          weather: "1 月乾冷 3°C – 10°C",
          stay: "REX HOTEL Beppu（Booking 6677.342.698 / PIN ••••）",
          items: [
            { type: "transport", mode: "巴士", duration: "11:09 → 13:11", route: "嬉野溫泉巴士中心 → 博多巴士總站（九州號已訂 KKDAY-20270101-XM8D / ¥4,000 / 電子票 hop2.fun/••••••••）" },
            { type: "spot", time: "13:15–13:25", name: "博多站寄行李＋確認／領取 Sonic 車票", stay: "約 10 分", mapQuery: "博多駅 福岡", note: "1F 中央通路／DEITOS B1F 置物櫃或筑紫口 1F JR 九州寄物櫃檯寄放原行李；若採實體票順手於指定席售票機領取（帶原刷卡實體信用卡＋5 位數預約號），若選 QR チケレス則免取票。" },
            { type: "spot", time: "13:25–13:45", name: "藍瓶咖啡博多店（Blue Bottle Coffee Hakata）", stay: "08:00–20:00", mapQuery: "Blue Bottle Coffee Hakata 福岡", note: "博多口步行 1 分鐘・西日本 City 大樓 1F（博多站前 3-1-1，08:00–20:00）；鎖定博多限定 TSUBAME 藤編馬克杯、手沖咖啡與明太子馬鈴薯吐司。" },
            { type: "spot", time: "13:45–14:25", name: "博多阪急 8F 購買行李箱＋退稅", stay: "先領 5% 券", mapQuery: "博多阪急 福岡", note: "先至 1F 服務台憑護照領 5% 優惠券；目標 PROTECA Aeroflex DX2 71L（保留收據與免稅紀錄供離境確認；若現場無合適款可於友都八喜 1F 備案補買）。" },
            { type: "spot", time: "14:25–15:15", name: "博多站／筑紫口午餐（無牛・無內臟・無番茄）", stay: "避峰午餐", mapQuery: "博多デイトス 福岡", note: "避開正午尖峰，優先挑博多 DEITOS 海鮮丼／烤魚定食、竹乃屋燒鳥重，或站內炸豬排／天婦羅。" },
            { type: "spot", time: "15:15–15:55", name: "友都八喜博多店（Yodobashi Hakata）", stay: "10:00–21:00", mapQuery: "ヨドバシカメラ マルチメディア博多", note: "筑紫口步行 3 分鐘（博多駅中央街 6-12，10:00–21:00）；1F 行李箱／3C、3F 石井運動＆GU、4F LOPIA 超市買車上點心與飲料，戰利品直接裝新箱。" },
            { type: "transport", mode: "JR 特急", duration: "約 2 小時", route: "16:00–16:20 前後｜JR 特急 Sonic 博多 → 別府站", url: "https://www.jrkyushu.co.jp/railway/netyoyaku/", urlLabel: "JR 九州網路訂票官網 ↗", note: "• 首選「九州ネットきっぷ」¥3,500／人（原價 ¥6,910，2 人省 ¥6,820）：限 JR 九州日文官網免費註冊購票，指定席且取票／進站前可手機免費改班次；支援 QR チケレス免取票進站，或刷原付款實體卡＋5 碼預約號於機台取票。\n• 次選「九州ネット早特３」¥2,950／人：搭車 3 日前（1/3 台灣時間 22:00）截止，不可改班次（錯過作廢、退票扣 ¥560），僅確定班次時選用。\n• 現場備案「2 枚きっぷ（自由席）」¥8,500（¥4,250／人）：免註冊、博多站窗口／機台直接買。\n• 約 18:10–18:30 抵別府站（REX HOTEL Beppu 可入住至 22:00、不含晚餐）。" },
            { type: "transport", mode: "計程車", duration: "約 5 分（¥800–1,000）", route: "別府站 → REX HOTEL Beppu（若草町 13-21）" },
            { type: "spot", time: "17:30", name: "關鍵任務：出示日文卡請櫃檯致電 Tokiwa 4F 留貨 DX2 71L 並確認ぶんご營業", stay: "必辦", note: "097-538-1111｜型號 01523（詳細日文卡請開 kyushu-2027.html）" },
            { type: "spot", time: "18:30", name: "晚餐（避開週三休之 やきとり勝）", stay: "建議訂位", note: "首推 Ichiriki（僅現金）；備選 福屋食堂、焼肉いちはし、Jinde；超市 Marumiya" }
          ]
        },
        {
          label: "Day 3", md: "01/07", wd: "四", region: "oita",
          title: "SELECT BEPPU → 大分 Tokiwa 取 DX2 退稅採買",
          weather: "1 月乾冷 3°C – 11°C",
          stay: "AMANEK BEPPU YULA-RE（ORD0033960584 / 1128153341808331）",
          items: [
            { type: "transport", mode: "計程車", duration: "約 5 分", route: "10:00 前 REX 退房 → AMANEK 寄放行李" },
            { type: "spot", time: "11:00", name: "SELECT BEPPU（platform04）＋ Udon Hidaka 午餐", stay: "11:00–15:00", note: "豊泉堂達摩土鈴；Hidaka 週五休、僅現金" },
            { type: "transport", mode: "電車", duration: "約 14 分", route: "別府 → 大分（帶實體護照辦退稅）" },
            { type: "spot", time: "14:00", name: "Tokiwa 本店 4F 取 PROTECA DX2 71L 並退稅 → 民芸の店 ぶんご", stay: "16:30 前", note: "ACE BAGS & LUGGAGE（01523）" },
            { type: "spot", time: "16:00", name: "LARS COFFEE AND BAKERY → AMU PLAZA 大分（4F→1F）→ 松本清站南店", stay: "07:00–23:00", note: "4F 紀伊國屋 → 3F Columbia/Hands/無印/3COINS → 2F Montbell/TNF+/DOORS → 1F BEAMS/SHIPS" },
            { type: "spot", time: "19:15", name: "入住 AMANEK 領 Amazon JP 包裹 → 晚餐 やきとり勝", stay: "PayPay・建議訂位", note: "避開週四休之 Ichiriki；備選 焼き鳥 灯り家、福屋食堂" }
          ]
        },
        {
          label: "Day 4", md: "01/08", wd: "五", region: "beppu",
          title: "宇佐神宮半日輕旅行・午後別府放空泡湯",
          weather: "1 月乾冷 2°C – 10°C",
          stay: "AMANEK BEPPU YULA-RE（第 2 晚）",
          items: [
            { type: "spot", time: "08:45–09:20", name: "友永麵包店買早餐", stay: "08:30–18:00", note: "週日公休；百年老字號人氣麵包" },
            { type: "transport", mode: "電車", duration: "09:40–10:50（約 1h08m）", route: "別府站 → 宇佐神宮（JR 特急 Sonic → 宇佐站轉公車至宇佐八幡 → 步行 10 分）" },
            { type: "spot", time: "10:50–12:40", name: "宇佐神宮參拜＆仲見世通散步", stay: "半日輕旅行", note: "下車先拍回程公車時刻表；餐飲避牛／內臟／番茄" },
            { type: "transport", mode: "電車", duration: "12:45–14:00", route: "返程回別府站（公車接駁宇佐站轉 JR）" },
            { type: "spot", time: "14:15–16:00", name: "SPICA 竹細工＆老宅慢咖啡（冨士屋一也百／茶房信濃屋）", stay: "平日 11:00–17:00", note: "SPICA 週三公休；竹細工搭配老宅咖啡慢歇" },
            { type: "spot", time: "16:00–17:45", name: "AMANEK 頂樓溫水無邊際溫泉泳池＋桑拿", stay: "午後放空泡湯", note: "1 月乾冷傍晚泡溫水無邊際湯池俯瞰別府灣" },
            { type: "spot", time: "18:00–20:00", name: "補吃口袋名單（Ichiriki／やきとり勝／福屋食堂）", stay: "Udon Hidaka 週五休", note: "山田電器 20:00 關、EDION 19:00 關；東洋軒 B1 彈性補《MonoMax》2 月號" },
            { type: "spot", time: "20:30 後", name: "攤平 DX2 71L 終極打包", stay: "託運檢核", note: "液體凝膠髮膜入浴劑全進 DX2 託運；避開高壓氣瓶噴霧；蒸氣眼罩留 2 片隨身" }
          ]
        },
        {
          label: "Day 5", md: "01/09", wd: "六", region: "beppu",
          title: "大分機場巴士 Airliner → IT751 返台",
          weather: "1 月乾冷 3°C – 11°C",
          stay: "溫暖的家（台灣）",
          items: [
            { type: "transport", mode: "巴士", duration: "12:32 → 13:28", route: "主方案：別府駅前 ④ 號（系統 B）→ 大分機場（12:15 候車，¥1,600/人或 2 枚券 ¥3,000）" },
            { type: "transport", mode: "巴士", duration: "13:40 → 14:30", route: "備案：別府北浜 2（系統 K，僅週三/六）→ 大分機場（13:25 前候車）" },
            { type: "spot", time: "16:30", name: "IT751 大分 → 桃園", stay: "18:10 抵", note: "20kg 託運＋10kg 手提" }
          ]
        }
      ],
      todos: [
        { id: "kt1", title: "吉鶴卡 × 嘟嘟房預約與天數/接駁時間", desc: "1/5 清晨 05:50 前抵達桃園一航", date: "2027-01-02", done: false },
        { id: "kt2", title: "宿屋うちろじ入住密碼信 & 1/5 共乘回覆", desc: "預約 TA8357248BAE1", date: "2027-01-03", done: false },
        { id: "kt3", title: "Booking 通知 REX 預計抵達時間（16:30–17:30）", desc: "Booking 6677.342.698", date: "2027-01-03", done: false },
        { id: "kt4", title: "購買 1/6 博多→別府 JR 特急 Sonic", desc: "JR 九州日文官網訂九州ネットきっぷ ¥3,500（彈性可改班次）或 1/3 22:00 前搶早特３ ¥2,950；帶原刷卡實體信用卡。", date: "2027-01-03", done: false },
        { id: "kt5", title: "Visit Japan Web & 5 天 eSIM", desc: "起飛前完成截圖備份", date: "2027-01-04", done: false },
        { id: "kt6", title: "Amazon JP Prime 指定 1/7 或 1/8 送達 AMANEK", desc: "〒874-0935 大分県別府市駅前本町6-35 AMANEK別府ゆらり フロント気付 / 1/7宿泊 TSAI PEIJUNG 様", date: "2027-01-03", done: false },
        { id: "kt7", title: "訂位 Ichiriki / やきとり勝、備足日圓現金與 DX2 託運打包", desc: "避開高壓氣瓶噴霧，蒸氣眼罩留 2 片隨身", date: "2027-01-04", done: false }
      ],
      expenses: [
        { id: "ke1", date: "2027-01-05", title: "機票 2 人（IT246/IT751 含 20kg 託運）", cat: "交通", amount: 13998, curr: "TWD", payer: "公費" },
        { id: "ke2", date: "2027-01-06", title: "REX HOTEL Beppu（¥21,080）", cat: "住宿", amount: 4301, curr: "TWD", payer: "公費" },
        { id: "ke3", date: "2027-01-06", title: "1/6 九州號高速巴士（2 人已訂）", cat: "交通", amount: 4000, curr: "JPY", payer: "公費" },
        { id: "ke4", date: "2027-01-09", title: "1/9 Airliner 大分機場巴士（2 人券 ¥3,000）", cat: "交通", amount: 3000, curr: "JPY", payer: "公費" }
      ],
      wishlist: [
        { id: "kw1", title: "SELECT BEPPU（platform04）", cat: "購物", area: "達摩・工藝", note: "豊泉堂達摩土鈴" },
        { id: "kw2", title: "民芸の店 ぶんご", cat: "購物", area: "達摩・工藝", note: "1/6 先請櫃檯確認營業" },
        { id: "kw3", title: "SPICA（別府竹細工）", cat: "購物", area: "達摩・工藝", note: "平日 11:00–17:00（週三休）" },
        { id: "kw4", title: "Attenir 卸妝油 / ONE BY KOSÉ / d program / Anua PDRN", cat: "購物", area: "藥妝必買", note: "松本清 Across Plaza 大分站南店一次補齊" },
        { id: "kw5", title: "Curél 沐浴屏障霜 / DECORTÉ / CEZANNE / excel / KOSÉ EX+ / ROSY ROSA / Wonjungyo / おいせさん", cat: "購物", area: "藥妝必買", note: "液體噴霧放 DX2 託運" },
        { id: "kw6", title: "友永麵包店 / LARS COFFEE / 冨士屋一也百 / 茶房信濃屋", cat: "美食", area: "特色咖啡", note: "別府與大分慢步調烘焙咖啡" },
        { id: "kw7", title: "Tokiwa 本店 4F ACE（DX2 71L）＆ AMU PLAZA 大分 4F–1F", cat: "購物", area: "大分採買", note: "含 Best Denki / 山田電器 / EDION Beppu" }
      ]
    };

    function studioStoreKey(cityKey) { return `rmq_trip_studio_v43_${cityKey}`; }

    function buildDefaultCityStudioState(cityKey) {
      if (cityKey === "KYUSHU_2027") {
        return JSON.parse(JSON.stringify(KYUSHU_PRESET_2027_0105));
      }
      const city = CURATION?.cities?.[cityKey];
      const meta = city?.studio || { theme: "onsen_zen", curr: "JPY", default_dep: "2027-05-21", flight_note: "" };
      if (cityKey === "NRT") {
        return JSON.parse(JSON.stringify({ ...TOKYO_PRESET_516, theme: "storybook", curr: "JPY", depDate: "2027-05-16" }));
      }
      const route = (DASH?.routes || []).find(r => r.key === cityKey);
      const depStr = (route?.dep_date && /^\d{4}-\d{2}-\d{2}$/.test(route.dep_date)) ? route.dep_date : (meta.default_dep || "2027-05-21");
      const baseD = new Date(depStr + "T00:00:00");
      const stayText = (STAY_TYPE === "homestay" || PAX >= 4)
        ? `${city.city_zh} 1戶家庭民宿／公寓（$3,000–$5,000/晚）`
        : `${city.city_zh} 附大浴場質感精品飯店（$3,000–$5,000/晚）`;

      const days = (city?.itinerary_5d || []).map((d, i) => {
        const dt = new Date(baseD.getTime() + i * 86400000);
        const md = `${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getDate()).padStart(2, "0")}`;
        const wd = WEEKDAYS_ZH[dt.getDay()];
        const steps = (d.plan || "").split("➔").map(s => s.trim()).filter(Boolean);
        const items = [];
        const times = ["09:00", "12:00", "15:00", "18:30", "20:30"];
        steps.forEach((st, si) => {
          if (si > 0) {
            const isSelfDrive = /自駕|租車/.test(d.plan);
            items.push({
              type: "transport",
              mode: isSelfDrive ? "自駕" : (city.iata === "DAD" || city.iata === "HAN" ? "計程車" : "電車"),
              duration: isSelfDrive ? "駕車約 35 分鐘" : "約 20 分鐘",
              route: `前往：${st.slice(0, 14)}`
            });
          }
          items.push({ type: "spot", time: times[si] || "彈性", name: st, stay: "停留 1.5–2 小時", note: "" });
        });
        return {
          label: d.day, md, wd, region: meta.theme,
          title: d.title,
          weather: meta.curr === "VND" ? "23°C – 30°C ｜ 降雨機率 20%" : "17°C – 24°C ｜ 降雨機率 15%",
          stay: i === (city.itinerary_5d.length - 1) ? "溫暖的家（台中）" : stayText,
          items
        };
      });

      const l3 = city?.tiers?.L3?.[0];
      const todos = [
        { id: "t1", title: `鎖定${city.city_zh}直飛機票與行李額度`, desc: meta.flight_note || "確認來回航班時刻與行李件數。", date: depStr, done: false },
        { id: "t2", title: `預訂${city.city_zh}質感旅宿／全家民宿`, desc: (STAY_TYPE === "homestay" ? city.stay_family : city.stay_vibe) || "", date: depStr, done: false },
        ...(l3 ? [{ id: "t3", title: `確認秘境「${l3.name.split("（")[0]}」公休與預約`, desc: `${l3.hours}｜${l3.tip}`, date: depStr, done: false }] : []),
        { id: "t4", title: "確認護照效期、海外網卡與保險", desc: "護照須有 6 個月以上效期，提前辦妥 eSIM 與旅平險。", date: depStr, done: false }
      ];

      const wishlist = [
        ...(city?.tiers?.L1 || []).map((s, i) => ({ id: "wl1_" + i, title: s.name, cat: "景點", area: city.city_zh, note: s.tip })),
        ...(city?.tiers?.L3 || []).map((s, i) => ({ id: "wl3_" + i, title: s.name, cat: "景點", area: "私房秘境", note: s.hours })),
        ...(city?.gourmet || []).slice(0, 3).map((g, i) => ({ id: "wg_" + i, title: g, cat: "美食", area: city.city_zh, note: "在地嚴選風味" }))
      ];

      return {
        theme: meta.theme || "onsen_zen",
        curr: meta.curr || "JPY",
        depDate: depStr,
        tripTitle: `${city.city_zh}・${city.prefecture} 5 日質感慢旅`,
        tripSub: city.subtitle,
        regions: [{ id: meta.theme, label: `${city.city_zh}・${city.prefecture}` }],
        days, todos, expenses: [], wishlist
      };
    }

    function migrateKyushuDay2HakataSonicV902(st) {
      if (!st || !Array.isArray(st.days)) return false;
      let changed = false;
      const defDay2 = KYUSHU_PRESET_2027_0105.days[1];
      const day2 = st.days.find(d => d && (d.md === "01/06" || d.label === "Day 2")) || st.days[1];
      if (day2 && Array.isArray(day2.items) && defDay2 && Array.isArray(defDay2.items)) {
        const hasOldAmu = day2.items.some(it => String(it?.name || "").includes("博多站寄行李＋午餐輕逛 AMU PLAZA 博多"));
        const hasSonicNet = day2.items.some(it => String(it?.note || "").includes("九州ネットきっぷ") || String(it?.route || "").includes("九州ネットきっぷ"));
        if (hasOldAmu || !hasSonicNet) {
          const busIdx = day2.items.findIndex(it => /九州號|嬉野溫泉巴士中心/.test(String(it?.route || "") + String(it?.note || "")));
          const rexIdx = day2.items.findIndex(it => /別府站\s*[→➔-]\s*REX HOTEL|REX HOTEL Beppu/i.test(String(it?.route || "")));
          const headItems = busIdx >= 0 ? day2.items.slice(0, busIdx + 1) : [JSON.parse(JSON.stringify(defDay2.items[0]))];
          const tailItems = rexIdx >= 0 ? day2.items.slice(rexIdx) : JSON.parse(JSON.stringify(defDay2.items.slice(7)));
          const newMidItems = JSON.parse(JSON.stringify(defDay2.items.slice(1, 7)));
          day2.items = [...headItems, ...newMidItems, ...tailItems];
          changed = true;
        }
      }
      if (Array.isArray(st.todos)) {
        const sonicTodo = st.todos.find(t => t && (t.id === "kt4" || t.id === "t5" || /Sonic|音速號/i.test(String(t.title || ""))));
        if (sonicTodo && !String(sonicTodo.desc || "").includes("九州ネットきっぷ")) {
          sonicTodo.desc = "JR 九州日文官網訂九州ネットきっぷ ¥3,500（彈性可改班次）或 1/3 22:00 前搶早特３ ¥2,950；帶原刷卡實體信用卡。";
          changed = true;
        }
      }
      return changed;
    }

    function loadStudioCity(cityKey) {
      STUDIO_CITY = cityKey;
      try {
        const raw = localStorage.getItem(studioStoreKey(cityKey));
        STUDIO_STATE = raw ? JSON.parse(raw) : buildDefaultCityStudioState(cityKey);
        if (cityKey === "KYUSHU_2027" && raw && migrateKyushuDay2HakataSonicV902(STUDIO_STATE)) {
          try { localStorage.setItem(studioStoreKey(cityKey), JSON.stringify(STUDIO_STATE)); } catch (_) {}
        }
      } catch (_) {
        STUDIO_STATE = buildDefaultCityStudioState(cityKey);
      }
      STUDIO_DAY = 0;
      STUDIO_HERO_REG = STUDIO_STATE.days?.[0]?.region || STUDIO_STATE.regions?.[0]?.id || STUDIO_STATE.theme;
      STUDIO_WISH_FILTER = { cat: "全部", area: "全部" };
      applyStudioTheme(STUDIO_STATE.theme || CURATION?.cities?.[cityKey]?.studio?.theme || "onsen_zen");
      renderStudioAll();
      syncStudioCityLiveWeather(cityKey);
    }

    function saveStudioState() {
      try { localStorage.setItem(studioStoreKey(STUDIO_CITY), JSON.stringify(STUDIO_STATE)); } catch (_) {}
      renderStudioHomeStats();
    }


    function openCityInStudio(cityKey) {
      const targetKey = (cityKey === "KYUSHU_2027" || CURATION?.cities?.[cityKey]) ? cityKey : "NRT";
      loadStudioCity(targetKey);
      switchAppMode("studio");
      switchStudioTab("home");
    }

    function applyStudioTheme(themeId) {
      const t = STUDIO_THEMES[themeId] ? themeId : "storybook";
      document.getElementById("studioShell").setAttribute("data-studio-theme", t);
      document.getElementById("stStyleSelect").value = t;
      const city = CURATION?.cities?.[STUDIO_CITY];
      const isAuto = city?.studio?.theme === t;
      document.getElementById("stThemeInfo").textContent =
        `互動風格：${STUDIO_THEMES[t].label}${isAuto ? "（依行程特色自動匹配）" : "（手動預覽）"}`;
    }

    function overrideStudioTheme(themeId) {
      if (STUDIO_STATE) { STUDIO_STATE.theme = themeId; saveStudioState(); }
      applyStudioTheme(themeId);
      renderStudioHero();
    }

    function switchStudioTab(tab) {
      STUDIO_TAB = tab;
      document.querySelectorAll(".st-tab-view").forEach(v => v.classList.toggle("active", v.id === "stab-" + tab));
      document.querySelectorAll(".st-nav-btn").forEach(b => b.classList.toggle("active", b.dataset.stab === tab));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function getStudioHeroSvg(theme, regId) {
      if (regId === "ureshino") {
        return `<svg class="st-hero-svg" viewBox="0 0 480 306" xmlns="http://www.w3.org/2000/svg">
          <rect width="480" height="306" fill="#FAF5EB"/>
          <path d="M0 206 Q110 128 230 190 T480 162 L480 306 L0 306 Z" fill="#D5E7CE" stroke="#3E3A39" stroke-width="2.4"/>
          <rect x="0" y="230" width="480" height="76" fill="#B9DAA5" stroke="#3E3A39" stroke-width="2.6"/>
          <polygon points="92,160 204,104 316,160" fill="#F2A497" stroke="#3E3A39" stroke-width="2.6" stroke-linejoin="round"/>
          <rect x="118" y="160" width="172" height="70" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.6"/>
          <rect x="148" y="178" width="44" height="52" fill="#F6D27A" stroke="#3E3A39" stroke-width="2.2"/>
          <rect x="214" y="178" width="48" height="32" rx="4" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2.2"/>
          <ellipse cx="384" cy="222" rx="54" ry="18" fill="#FFFFFF" stroke="#3E3A39" stroke-width="2.6"/>
          <rect x="352" y="210" width="26" height="16" rx="4" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2"/>
          <rect x="384" y="208" width="28" height="18" rx="4" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2"/>
        </svg>`;
      }
      if (regId === "beppu") {
        return `<svg class="st-hero-svg" viewBox="0 0 480 306" xmlns="http://www.w3.org/2000/svg">
          <rect width="480" height="306" fill="#F6F2E8"/>
          <path d="M0 204 Q120 138 240 182 T480 162 L480 306 L0 306 Z" fill="#D9E8DE" stroke="#3E3A39" stroke-width="2.4"/>
          <path d="M0 226 Q130 210 260 226 T480 220 L480 306 L0 306 Z" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2.4"/>
          <rect x="76" y="164" width="136" height="62" rx="10" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.6"/>
          <rect x="76" y="146" width="136" height="22" rx="8" fill="#F2A497" stroke="#3E3A39" stroke-width="2.4"/>
          <ellipse cx="352" cy="220" rx="68" ry="22" fill="#FFFFFF" stroke="#3E3A39" stroke-width="2.6"/>
          <ellipse cx="352" cy="220" rx="54" ry="15" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2"/>
          <rect x="266" y="122" width="24" height="44" rx="12" fill="#F6D27A" stroke="#3E3A39" stroke-width="2.2"/>
        </svg>`;
      }
      if (regId === "oita") {
        return `<svg class="st-hero-svg" viewBox="0 0 480 306" xmlns="http://www.w3.org/2000/svg">
          <rect width="480" height="306" fill="#F8F3E8"/>
          <rect x="0" y="230" width="480" height="76" fill="#B9DAA5" stroke="#3E3A39" stroke-width="2.6"/>
          <rect x="52" y="128" width="144" height="102" rx="12" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.6"/>
          <rect x="74" y="98" width="100" height="32" rx="8" fill="#F6D27A" stroke="#3E3A39" stroke-width="2.4"/>
          <rect x="268" y="138" width="90" height="92" rx="14" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2.8"/>
          <path d="M294 138 V114 H332 V138" fill="none" stroke="#3E3A39" stroke-width="2.8" stroke-linecap="round"/>
          <rect x="382" y="166" width="54" height="64" rx="10" fill="#F2A497" stroke="#3E3A39" stroke-width="2.5"/>
        </svg>`;
      }
      if (regId === "narita") {
        return `<svg class="st-hero-svg" viewBox="0 0 480 306" xmlns="http://www.w3.org/2000/svg">
          <rect width="480" height="306" fill="#FBF7EE"/>
          <path d="M0 218 Q120 202 240 218 T480 218 L480 306 L0 306 Z" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2.6"/>
          <path d="M40 254 Q75 244 110 254 M200 272 Q240 262 280 272 M350 250 Q390 240 430 250" fill="none" stroke="#FFFCF6" stroke-width="3" stroke-linecap="round"/>
          <rect x="64" y="134" width="26" height="84" rx="4" fill="#EFEAE0" stroke="#3E3A39" stroke-width="2.6"/>
          <polygon points="52,134 102,134 94,112 60,112" fill="#F6D27A" stroke="#3E3A39" stroke-width="2.6" stroke-linejoin="round"/>
          <line x1="77" y1="112" x2="77" y2="92" stroke="#3E3A39" stroke-width="2.6" stroke-linecap="round"/>
          <rect x="134" y="168" width="174" height="58" rx="14" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.8"/>
          <rect x="134" y="196" width="174" height="12" fill="#F6D27A" stroke="#3E3A39" stroke-width="2"/>
          <rect x="148" y="178" width="32" height="14" rx="4" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2"/>
          <rect x="188" y="178" width="32" height="14" rx="4" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2"/>
          <rect x="228" y="178" width="32" height="14" rx="4" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2"/>
          <rect x="268" y="178" width="28" height="14" rx="4" fill="#F2A497" stroke="#3E3A39" stroke-width="2"/>
          <circle cx="174" cy="226" r="12" fill="#3E3A39"/><circle cx="174" cy="226" r="5" fill="#FFFCF6"/>
          <circle cx="272" cy="226" r="12" fill="#3E3A39"/><circle cx="272" cy="226" r="5" fill="#FFFCF6"/>
          <rect x="352" y="170" width="54" height="64" rx="10" fill="#B9DAA5" stroke="#3E3A39" stroke-width="2.6"/>
          <path d="M368 170 V154 H390 V170" fill="none" stroke="#3E3A39" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="364" cy="238" r="4" fill="#3E3A39"/><circle cx="394" cy="238" r="4" fill="#3E3A39"/>
        </svg>`;
      }
      if (regId === "shibuya") {
        return `<svg class="st-hero-svg" viewBox="0 0 480 306" xmlns="http://www.w3.org/2000/svg">
          <rect width="480" height="306" fill="#FBF7EE"/>
          <rect x="0" y="226" width="480" height="80" fill="#E8E3DA" stroke="#3E3A39" stroke-width="2.6"/>
          <g fill="#FFFCF6" stroke="#3E3A39" stroke-width="2">
            <rect x="38" y="242" width="52" height="14" rx="4"/><rect x="122" y="242" width="52" height="14" rx="4"/>
            <rect x="206" y="242" width="52" height="14" rx="4"/><rect x="290" y="242" width="52" height="14" rx="4"/>
            <rect x="374" y="242" width="52" height="14" rx="4"/>
          </g>
          <rect x="64" y="92" width="134" height="134" rx="14" fill="#F6D27A" stroke="#3E3A39" stroke-width="2.8"/>
          <rect x="78" y="108" width="106" height="30" rx="8" fill="#F2A497" stroke="#3E3A39" stroke-width="2.4"/>
          <text x="131" y="128" text-anchor="middle" font-size="13" font-weight="700" fill="#3E3A39">MUSIC POP</text>
          <circle cx="131" cy="182" r="24" fill="#3E3A39"/>
          <circle cx="131" cy="182" r="8" fill="#F2A497" stroke="#FFFCF6" stroke-width="2"/>
          <g transform="translate(268,114) rotate(-10)">
            <rect x="14" y="54" width="16" height="58" rx="8" fill="#3E3A39"/>
            <circle cx="22" cy="34" r="26" fill="#F2A497" stroke="#3E3A39" stroke-width="2.8"/>
            <polygon points="22,16 27,29 40,29 29,37 33,50 22,42 11,50 15,37 4,29 17,29" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2" stroke-linejoin="round"/>
          </g>
          <polygon points="354,148 410,148 400,226 364,226" fill="#D5C3E0" stroke="#3E3A39" stroke-width="2.6" stroke-linejoin="round"/>
          <rect x="348" y="140" width="68" height="12" rx="6" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.4"/>
          <line x1="388" y1="112" x2="380" y2="140" stroke="#3E3A39" stroke-width="3" stroke-linecap="round"/>
        </svg>`;
      }
      if (regId === "ginza") {
        return `<svg class="st-hero-svg" viewBox="0 0 480 306" xmlns="http://www.w3.org/2000/svg">
          <rect width="480" height="306" fill="#FBF7EE"/>
          <rect x="0" y="230" width="480" height="76" fill="#EFEAE0" stroke="#3E3A39" stroke-width="2.6"/>
          <rect x="166" y="110" width="124" height="120" rx="12" fill="#F6F2EB" stroke="#3E3A39" stroke-width="2.8"/>
          <rect x="196" y="66" width="64" height="46" rx="10" fill="#F6D27A" stroke="#3E3A39" stroke-width="2.6"/>
          <circle cx="228" cy="89" r="15" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.4"/>
          <path d="M228 89 V80 M228 89 L235 92" stroke="#3E3A39" stroke-width="2.2" stroke-linecap="round"/>
          <rect x="184" y="134" width="24" height="36" rx="12" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2.2"/>
          <rect x="216" y="134" width="24" height="36" rx="12" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2.2"/>
          <rect x="248" y="134" width="24" height="36" rx="12" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2.2"/>
          <rect x="78" y="176" width="12" height="54" rx="4" fill="#C9A882" stroke="#3E3A39" stroke-width="2.4"/>
          <circle cx="84" cy="156" r="32" fill="#B9DAA5" stroke="#3E3A39" stroke-width="2.6"/>
          <rect x="334" y="164" width="64" height="66" rx="8" fill="#F2A497" stroke="#3E3A39" stroke-width="2.6"/>
          <path d="M352 164 C352 140 380 140 380 164" fill="none" stroke="#3E3A39" stroke-width="2.6" stroke-linecap="round"/>
        </svg>`;
      }
      if (regId === "maihama" || theme === "storybook") {
        return `<svg class="st-hero-svg" viewBox="0 0 480 306" xmlns="http://www.w3.org/2000/svg">
          <rect width="480" height="306" fill="#FBF7EE"/>
          <polygon points="300,230 392,114 470,230" fill="#D5C3E0" stroke="#3E3A39" stroke-width="2.6" stroke-linejoin="round"/>
          <rect x="148" y="148" width="114" height="82" rx="8" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.6"/>
          <rect x="188" y="104" width="34" height="52" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.6"/>
          <polygon points="182,104 205,50 228,104" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2.6" stroke-linejoin="round"/>
          <polygon points="142,148 162,106 182,148" fill="#F2A497" stroke="#3E3A39" stroke-width="2.6" stroke-linejoin="round"/>
          <polygon points="228,148 248,106 268,148" fill="#F2A497" stroke="#3E3A39" stroke-width="2.6" stroke-linejoin="round"/>
          <path d="M190 230 V196 A15 15 0 0 1 220 196 V230 Z" fill="#F6D27A" stroke="#3E3A39" stroke-width="2.4"/>
          <line x1="74" y1="154" x2="86" y2="212" stroke="#3E3A39" stroke-width="2"/>
          <circle cx="72" cy="140" r="18" fill="#F2A497" stroke="#3E3A39" stroke-width="2.4"/>
          <line x1="102" y1="164" x2="86" y2="212" stroke="#3E3A39" stroke-width="2"/>
          <circle cx="104" cy="150" r="15" fill="#F6D27A" stroke="#3E3A39" stroke-width="2.4"/>
          <rect x="0" y="230" width="480" height="76" fill="#B9DAA5" stroke="#3E3A39" stroke-width="2.6"/>
          <line x1="0" y1="256" x2="480" y2="256" stroke="#3E3A39" stroke-width="3"/>
          <rect x="112" y="222" width="230" height="32" rx="14" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.6"/>
          <rect x="114" y="240" width="226" height="7" fill="#F2A497" stroke="#3E3A39" stroke-width="1.6"/>
          <circle cx="152" cy="233" r="5" fill="#A8D3E6" stroke="#3E3A39" stroke-width="1.8"/>
          <circle cx="192" cy="233" r="5" fill="#A8D3E6" stroke="#3E3A39" stroke-width="1.8"/>
          <circle cx="232" cy="233" r="5" fill="#A8D3E6" stroke="#3E3A39" stroke-width="1.8"/>
          <circle cx="272" cy="233" r="5" fill="#A8D3E6" stroke="#3E3A39" stroke-width="1.8"/>
          <circle cx="312" cy="233" r="5" fill="#A8D3E6" stroke="#3E3A39" stroke-width="1.8"/>
        </svg>`;
      }
      if (theme === "onsen_zen") {
        return `<svg class="st-hero-svg" viewBox="0 0 480 306" xmlns="http://www.w3.org/2000/svg">
          <rect width="480" height="306" fill="#F7F4EF"/>
          <path d="M0 226 Q110 142 220 202 T480 184 L480 306 L0 306 Z" fill="#DDE6E1" stroke="#245953" stroke-width="2"/>
          <path d="M0 238 Q160 224 320 238 T480 234 L480 306 L0 306 Z" fill="#B7D2CB" stroke="#245953" stroke-width="2.2"/>
          <polygon points="108,162 214,116 320,162" fill="#245953" stroke="#1C232B" stroke-width="2.4" stroke-linejoin="round"/>
          <rect x="136" y="162" width="156" height="72" fill="#FFFFFF" stroke="#1C232B" stroke-width="2.2"/>
          <rect x="164" y="178" width="44" height="56" fill="#F4EDE0" stroke="#1C232B" stroke-width="2"/>
          <rect x="220" y="178" width="44" height="56" fill="#FCECE5" stroke="#1C232B" stroke-width="2"/>
          <path d="M364 218 Q354 202 366 186 Q378 170 366 154" fill="none" stroke="#B85C38" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M388 222 Q378 206 390 190 Q402 174 390 158" fill="none" stroke="#B85C38" stroke-width="2.6" stroke-linecap="round"/>
          <ellipse cx="378" cy="236" rx="44" ry="12" fill="#E5F1EE" stroke="#245953" stroke-width="2.2"/>
          <path d="M40 264 Q96 226 152 264" fill="none" stroke="#B85C38" stroke-width="6" stroke-linecap="round"/>
        </svg>`;
      }
      if (theme === "heritage_craft") {
        return `<svg class="st-hero-svg" viewBox="0 0 480 306" xmlns="http://www.w3.org/2000/svg">
          <rect width="480" height="306" fill="#F4EFE6"/>
          <rect x="0" y="232" width="480" height="74" fill="#DCE4EC" stroke="#1F2D3D" stroke-width="2.4"/>
          <polygon points="88,232 104,186 196,186 212,232" fill="#A9B4BE" stroke="#1F2D3D" stroke-width="2.4"/>
          <rect x="114" y="144" width="72" height="42" fill="#FFFDF9" stroke="#1F2D3D" stroke-width="2.4"/>
          <polygon points="98,144 150,114 202,144" fill="#1F2D3D"/>
          <rect x="128" y="102" width="44" height="22" fill="#FFFDF9" stroke="#1F2D3D" stroke-width="2.2"/>
          <polygon points="116,102 150,76 184,102" fill="#1F2D3D"/>
          <rect x="268" y="136" width="132" height="96" rx="6" fill="#B07D4F" stroke="#1F2D3D" stroke-width="2.4"/>
          <polygon points="262,136 334,94 406,136" fill="#344E6B" stroke="#1F2D3D" stroke-width="2.4"/>
          <circle cx="334" cy="120" r="11" fill="#FFFDF9" stroke="#1F2D3D" stroke-width="2"/>
          <rect x="290" y="160" width="22" height="32" rx="11" fill="#FFFDF9" stroke="#1F2D3D" stroke-width="2"/>
          <rect x="323" y="160" width="22" height="32" rx="11" fill="#FFFDF9" stroke="#1F2D3D" stroke-width="2"/>
          <rect x="356" y="160" width="22" height="32" rx="11" fill="#FFFDF9" stroke="#1F2D3D" stroke-width="2"/>
        </svg>`;
      }
      return `<svg class="st-hero-svg" viewBox="0 0 480 306" xmlns="http://www.w3.org/2000/svg">
        <rect width="480" height="306" fill="#FAF7F0"/>
        <path d="M0 218 Q130 202 260 218 T480 216 L480 306 L0 306 Z" fill="#89C4CE" stroke="#1E6B7B" stroke-width="2.4"/>
        <path d="M0 256 Q160 242 320 256 T480 252 L480 306 L0 306 Z" fill="#F2DEC1" stroke="#1E6B7B" stroke-width="2.2"/>
        <rect x="160" y="138" width="144" height="84" rx="8" fill="#F4CF7B" stroke="#1F3438" stroke-width="2.4"/>
        <polygon points="148,138 232,96 316,138" fill="#C96D3B" stroke="#1F3438" stroke-width="2.4" stroke-linejoin="round"/>
        <rect x="212" y="170" width="40" height="52" rx="4" fill="#1E6B7B" stroke="#1F3438" stroke-width="2"/>
        <line x1="184" y1="138" x2="184" y2="156" stroke="#1F3438" stroke-width="2"/>
        <ellipse cx="184" cy="166" rx="11" ry="13" fill="#D9822B" stroke="#1F3438" stroke-width="2"/>
        <line x1="280" y1="138" x2="280" y2="156" stroke="#1F3438" stroke-width="2"/>
        <ellipse cx="280" cy="166" rx="11" ry="13" fill="#E36E5A" stroke="#1F3438" stroke-width="2"/>
        <path d="M88 258 Q96 196 112 146" fill="none" stroke="#8C6239" stroke-width="9" stroke-linecap="round"/>
        <path d="M112 146 Q74 128 54 152 M112 146 Q92 108 122 98 M112 146 Q146 122 158 148" fill="none" stroke="#4C8C64" stroke-width="8" stroke-linecap="round"/>
      </svg>`;
    }

    function renderStudioHero() {
      const st = STUDIO_STATE;
      if (!st) return;
      const city = CURATION?.cities?.[STUDIO_CITY];
      const regObj = (st.regions || []).find(r => r.id === STUDIO_HERO_REG) || st.regions?.[0] || { id: st.theme, label: city?.city_zh || "東京" };
      document.getElementById("stHeroRegionLbl").textContent = regObj.label;
      document.getElementById("stHeroSvgWrap").innerHTML = getStudioHeroSvg(st.theme, STUDIO_HERO_REG);

      document.getElementById("stRegionChips").innerHTML = (st.regions || []).map(r =>
        `<button class="st-chip ${r.id === STUDIO_HERO_REG ? 'active' : ''}" onclick="setStudioHeroReg('${r.id}')">${escapeHtml(r.label)}</button>`
      ).join("");
      document.querySelectorAll("#stWeatherChips .st-chip").forEach(b => b.classList.toggle("active", b.dataset.sw === STUDIO_WEATHER));

      const layer = document.getElementById("stWeatherLayer");
      let wHtml = "";
      if (STUDIO_WEATHER !== "rainy") {
        wHtml += `<svg class="st-w-plane" viewBox="0 0 60 32"><path d="M6 18 L52 14 L38 22 L12 22 Z" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.2" stroke-linejoin="round"/><path d="M22 16 L32 6 L37 15" fill="#F2A497" stroke="#3E3A39" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
      }
      if (STUDIO_WEATHER === "sunny") {
        wHtml += `<svg class="st-w-sun" viewBox="0 0 80 80"><circle cx="40" cy="40" r="17" fill="#F6D27A" stroke="#3E3A39" stroke-width="2.8"/><g stroke="#3E3A39" stroke-width="2.8" stroke-linecap="round"><line x1="40" y1="6" x2="40" y2="16"/><line x1="40" y1="64" x2="40" y2="74"/><line x1="6" y1="40" x2="16" y2="40"/><line x1="64" y1="40" x2="74" y2="40"/><line x1="16" y1="16" x2="23" y2="23"/><line x1="57" y1="57" x2="64" y2="64"/><line x1="64" y1="16" x2="57" y2="23"/><line x1="23" y1="57" x2="16" y2="64"/></g></svg>`;
      } else if (STUDIO_WEATHER === "cloudy") {
        wHtml += `<svg class="st-w-cloud" viewBox="0 0 110 54"><path d="M22 44 H88 A14 14 0 0 0 88 18 A20 20 0 0 0 50 14 A16 16 0 0 0 22 22 A12 12 0 0 0 22 44 Z" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.6"/></svg>`;
        wHtml += `<svg class="st-w-cloud c2" viewBox="0 0 110 54"><path d="M22 44 H88 A14 14 0 0 0 88 18 A20 20 0 0 0 50 14 A16 16 0 0 0 22 22 A12 12 0 0 0 22 44 Z" fill="#EDF6FA" stroke="#3E3A39" stroke-width="2.6"/></svg>`;
      } else {
        wHtml += `<svg class="st-w-cloud" viewBox="0 0 110 54"><path d="M22 44 H88 A14 14 0 0 0 88 18 A20 20 0 0 0 50 14 A16 16 0 0 0 22 22 A12 12 0 0 0 22 44 Z" fill="#D5E5EE" stroke="#3E3A39" stroke-width="2.6"/></svg>`;
        for (let i = 0; i < 16; i++) {
          const left = (i * 6.4 + 2).toFixed(1);
          const delay = ((i % 5) * 0.19).toFixed(2);
          const dur = (0.78 + (i % 3) * 0.14).toFixed(2);
          wHtml += `<span class="st-w-rain" style="left:${left}%;animation-delay:-${delay}s;animation-duration:${dur}s;"></span>`;
        }
      }
      layer.innerHTML = wHtml;
    }

    function setStudioHeroReg(reg) { STUDIO_HERO_REG = reg; renderStudioHero(); }
    function setStudioWeather(w) { STUDIO_WEATHER = w; renderStudioHero(); }

    async function syncStudioCityLiveWeather(cityKey) {
      const meta = cityKey === "KYUSHU_2027"
        ? { lat: 33.2795, lon: 131.4975, city_zh: "別府" }
        : CURATION?.cities?.[cityKey]?.studio;
      if (!meta) return;
      const todayKey = new Date().toISOString().slice(0, 10);
      const cKey = `rmq_st_live_${cityKey}_${todayKey}`;
      let live = STUDIO_LIVE_CACHE[cKey];
      if (!live) {
        try { live = JSON.parse(localStorage.getItem(cKey) || "null"); } catch (_) {}
      }
      if (!live) {
        live = cityKey === "KYUSHU_2027"
          ? { tMin: 3, tMax: 11, rain: 15, cond: "sunny" }
          : { tMin: 18, tMax: 25, rain: 20, cond: "sunny" };
        try {
          const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${meta.lat}&longitude=${meta.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode&timezone=auto&forecast_days=1`);
          if (r.ok) {
            const j = await r.json();
            const d = j?.daily;
            if (d) {
              live.tMin = Math.round(d.temperature_2m_min[0]);
              live.tMax = Math.round(d.temperature_2m_max[0]);
              live.rain = Math.round(d.precipitation_probability_max[0] || 0);
              const code = d.weathercode[0];
              live.cond = code >= 51 ? "rainy" : (code >= 2 ? "cloudy" : "sunny");
            }
          }
        } catch (_) {}
        STUDIO_LIVE_CACHE[cKey] = live;
        try { localStorage.setItem(cKey, JSON.stringify(live)); } catch (_) {}
      }
      STUDIO_WEATHER = live.cond || "sunny";
      const wWord = STUDIO_WEATHER === "rainy" ? "陣雨" : (STUDIO_WEATHER === "cloudy" ? "多雲" : "晴朗");
      const city = cityKey === "KYUSHU_2027" ? { city_zh: "九州別府" } : CURATION?.cities?.[cityKey];
      document.getElementById("stHeroWeatherPill").textContent = `${wWord} ${live.tMin}–${live.tMax}°C・雨${live.rain}%`;
      document.getElementById("stLiveCityWeatherLbl").textContent = `${city?.city_zh || ""}當日天氣`;
      document.getElementById("stLiveWeatherVal").textContent = `${live.tMin}°C – ${live.tMax}°C ｜ 降雨機率 ${live.rain}%`;
      renderStudioHero();
    }

    function getStudioFxToTwd(curr) {
      if (curr === "TWD") return 1.0;
      const fx = DASH?.fx_rates || {};
      if (curr === "JPY") return fx.JPY || 0.212;
      if (curr === "VND") return (fx.VND_1K || 1.28) / 1000.0;
      if (curr === "THB") return fx.THB || 0.94;
      return 0.212;
    }

    function renderStudioHomeStats() {
      const st = STUDIO_STATE;
      if (!st) return;
      const city = CURATION?.cities?.[STUDIO_CITY];
      const meta = STUDIO_CITY === "KYUSHU_2027"
        ? { flight_note: "IT246 桃園 07:50→佐賀 11:05 / IT751 大分 16:30→桃園 18:10" }
        : (city?.studio || {});
      document.getElementById("stTripKicker").textContent = `${st.depDate || "2027-05-16"} 出發 ｜ ${escapeHtml(meta.flight_note || "台中出發專屬行程")}`;
      document.getElementById("stTripTitle").textContent = st.tripTitle;
      document.getElementById("stTripSub").textContent = st.tripSub;

      const fxVal = getStudioFxToTwd(st.curr);
      document.getElementById("stLiveFxVal").textContent = st.curr === "VND"
        ? `1,000 VND ≈ ${(fxVal * 1000).toFixed(2)} TWD`
        : `1 ${st.curr} ≈ ${fxVal.toFixed(3)} TWD`;

      const dep = new Date((st.depDate || "2027-05-16") + "T00:00:00");
      const diff = Math.ceil((dep - new Date()) / 86400000);
      document.getElementById("stCountdown").textContent = diff > 0 ? `還有 ${diff} 天` : "出發囉！";

      const done = (st.todos || []).filter(t => t.done).length;
      const twdSum = (st.expenses || []).reduce((acc, e) => acc + Number(e.amount) * getStudioFxToTwd(e.curr), 0);
      document.getElementById("stProgress").textContent = `${done}/${(st.todos || []).length} ・ NT$ ${Math.round(twdSum).toLocaleString()}`;
    }

    function renderStudioAll() {
      const cities = CURATION?.cities || {};
      const kyushuPill = `<button class="st-city-pill ${STUDIO_CITY === 'KYUSHU_2027' ? 'active' : ''}" onclick="loadStudioCity('KYUSHU_2027')">九州泡湯 1/5–1/9</button>`;
      document.getElementById("stCityStrip").innerHTML = kyushuPill + Object.keys(cities).map(k => {
        const c = cities[k];
        return `<button class="st-city-pill ${k === STUDIO_CITY ? 'active' : ''}" onclick="loadStudioCity('${k}')">${c.city_zh} ${c.iata}</button>`;
      }).join("");
      renderStudioHero();
      renderStudioHomeStats();
      renderStudioMilestones();
      if (typeof renderStudioFieldOps === "function") renderStudioFieldOps();
      renderStudioItinerary();
      renderStudioTodos();
      renderStudioExpenses();
      renderStudioWishlist();
    
      renderStudioPillarBody();
      renderStudioPaceBanner();
    }

    function selectStudioDay(idx) {
      STUDIO_DAY = idx;
      STUDIO_HERO_REG = STUDIO_STATE.days[idx]?.region || STUDIO_STATE.theme;
      renderStudioHero();
      renderStudioItinerary();
    }

    function renderStudioItinerary() {
      const days = STUDIO_STATE?.days || [];
      if (!days.length) return;
      if (STUDIO_DAY >= days.length) STUDIO_DAY = 0;

      document.getElementById("stDateStrip").innerHTML = days.map((d, i) => `
        <button class="st-date-pill ${i === STUDIO_DAY ? 'active' : ''}" onclick="selectStudioDay(${i})">
          <div style="font-size:0.69rem;font-weight:700;">${escapeHtml(d.label)} (${d.wd})</div>
          <div style="font-size:0.86rem;font-weight:700;">${d.md}</div>
        </button>
      `).join("");

      const day = days[STUDIO_DAY];
      document.getElementById("stDayBar").innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:0.93rem;">${escapeHtml(day.title)}</strong>
          <span class="st-pill">${day.weather}</span>
        </div>
        <div style="font-size:0.75rem;color:var(--st-ink-soft);margin-top:5px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span>住宿：${escapeHtml(day.stay)}</span>
          <button class="st-m-btn" onclick="editStudioStay()">改住宿</button>
        </div>
      `;

      document.getElementById("stTimeline").innerHTML = (day.items || []).map((it, idx) => {
        if (it.type === "split") {
          const mapHref = it.meetPlace ? gmapUrl(it.meetPlace) : "";
          return `<div class="st-split-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
              <div>
                <span class="st-time-tag">${escapeHtml(it.time || "彈性")}</span>
                <span class="badge b-s" style="margin-left:5px;">兵分兩路</span>
              </div>
              <div style="display:flex;gap:4px;">
                <button class="st-m-btn" onclick="moveStudioItem(${idx},-1)">↑</button>
                <button class="st-m-btn" onclick="moveStudioItem(${idx},1)">↓</button>
                <button class="st-m-btn" onclick="openStudioItemModal('split',${idx})">編輯</button>
                <button class="st-m-btn del" onclick="delStudioItem(${idx})">刪除</button>
              </div>
            </div>
            <div class="st-split-grid">
              <div class="st-split-col group-a">
                <strong style="color:#8C6B43;">A 組｜${escapeHtml(it.groupALabel || "媽媽＋高一姊姊（逛街／追星）")}</strong>
                <div style="margin-top:3px;">${escapeHtml(it.groupAPlan || "待填寫")}</div>
              </div>
              <div class="st-split-col group-b">
                <strong style="color:var(--teal);">B 組｜${escapeHtml(it.groupBLabel || "爸爸＋兄弟（戶外／球場／動漫）")}</strong>
                <div style="margin-top:3px;">${escapeHtml(it.groupBPlan || "待填寫")}</div>
              </div>
            </div>
            <div class="st-split-meet">
              <span>📍 集合：${escapeHtml(it.meetTime || "未定時間")} ｜ ${escapeHtml(it.meetPlace || "未定集合點")}</span>
              ${mapHref ? `<a class="btn active" style="padding:2px 9px;font-size:0.7rem;text-decoration:none;" href="${escapeHtml(mapHref)}" target="_blank" rel="noopener">Google 地圖</a>` : ""}
            </div>
          </div>`;
        }
        if (it.type === "transport") {
          const extUrl = typeof safeHttpUrl === "function" ? safeHttpUrl(it.url) : "";
          return `<div class="st-trans" style="flex-wrap:wrap;align-items:flex-start;">
            <span class="st-trans-tag">${escapeHtml(it.mode)}</span>
            <span style="font-size:0.74rem;font-weight:600;flex:1;min-width:140px;">${escapeHtml(it.route)}（${escapeHtml(it.duration)}）</span>
            <div style="display:flex;gap:4px;">
              ${extUrl ? `<a class="st-m-btn add" href="${escapeHtml(extUrl)}" target="_blank" rel="noopener" style="text-decoration:none;">${escapeHtml(it.urlLabel || "官方連結 ↗")}</a>` : ""}
              <button class="st-m-btn" onclick="moveStudioItem(${idx},-1)">↑</button>
              <button class="st-m-btn" onclick="moveStudioItem(${idx},1)">↓</button>
              <button class="st-m-btn" onclick="openStudioItemModal('transport',${idx})">改</button>
              <button class="st-m-btn del" onclick="delStudioItem(${idx})">刪</button>
            </div>
            ${it.note ? `<div style="flex-basis:100%;font-size:0.73rem;color:var(--st-ink-soft);margin-top:5px;white-space:pre-line;line-height:1.5;">${escapeHtml(it.note)}</div>` : ""}
          </div>`;
        }
        return `<div class="st-spot">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;">
            <span class="st-time-tag">${escapeHtml(it.time || "彈性")}</span>
            <span style="font-size:0.7rem;color:var(--st-muted);font-weight:700;">${escapeHtml(it.stay || "")}</span>
          </div>
          <div style="font-size:0.89rem;font-weight:700;margin:5px 0 3px;">${escapeHtml(it.name)}</div>
          ${it.note ? `<div style="font-size:0.76rem;color:var(--st-ink-soft);white-space:pre-line;">${escapeHtml(it.note)}</div>` : ""}
          <div style="display:flex;gap:4px;justify-content:flex-end;margin-top:6px;flex-wrap:wrap;">
            <a class="st-m-btn" href="${escapeHtml(gmapUrl(it.mapQuery || it.name))}" target="_blank" rel="noopener" style="text-decoration:none;">地圖</a>
            <button class="st-m-btn" onclick="moveStudioItem(${idx},-1)">上移</button>
            <button class="st-m-btn" onclick="moveStudioItem(${idx},1)">下移</button>
            <button class="st-m-btn" onclick="openStudioItemModal('spot',${idx})">編輯</button>
            <button class="st-m-btn del" onclick="delStudioItem(${idx})">刪除</button>
          </div>
        </div>`;
      }).join("");
    
      renderStudioPaceBanner();
      // Tropical Resort gentle 3-period rhythm tags
      if (STUDIO_STATE?.theme === "tropical_resort") {
        document.querySelectorAll("#stTimeline .st-time-tag").forEach(el => {
          const m = (el.textContent || "").match(/^(\d{1,2}):/);
          if (m) {
            const h = Number(m[1]);
            el.textContent = h < 11 ? `晨光 ${el.textContent}` : (h < 16 ? `正午避暑 ${el.textContent}` : `黃昏夜色 ${el.textContent}`);
          }
        });
      }
    
      injectStudioTaxiButton();
    }

    function moveStudioItem(idx, dir) {
      const arr = STUDIO_STATE.days[STUDIO_DAY].items;
      const t = idx + dir;
      if (t < 0 || t >= arr.length) return;
      [arr[idx], arr[t]] = [arr[t], arr[idx]];
      saveStudioState(); renderStudioItinerary();
    }
    function delStudioItem(idx) {
      STUDIO_STATE.days[STUDIO_DAY].items.splice(idx, 1);
      saveStudioState(); renderStudioItinerary();
    }
    function editStudioStay() {
      openStudioModal("編輯當日住宿", `
        <input class="st-input" id="mStStay" value="${escapeHtml(STUDIO_STATE.days[STUDIO_DAY].stay)}" style="margin-bottom:10px;" />
        <button class="st-btn-main" style="width:100%;" onclick="saveStudioStay()">儲存住宿</button>
      `);
    }
    function saveStudioStay() {
      STUDIO_STATE.days[STUDIO_DAY].stay = document.getElementById("mStStay").value.trim() || "未定";
      saveStudioState(); closeStudioModal(); renderStudioItinerary();
    }
    function openStudioItemModal(type, editIdx = null) {
      const ex = editIdx !== null ? STUDIO_STATE.days[STUDIO_DAY].items[editIdx] : null;
      if (type === "transport") {
        const modes = ["電車", "巴士", "接駁車", "步行", "計程車", "自駕"];
        openStudioModal(ex ? "編輯交通段" : "新增交通段", `
          <div style="display:flex;flex-direction:column;gap:8px;">
            <select class="st-input" id="mTMode">${modes.map(m => `<option ${ex?.mode === m ? "selected" : ""}>${m}</option>`).join("")}</select>
            <input class="st-input" id="mTRoute" placeholder="起訖地（例：新浦安 ➔ 舞濱站）" value="${escapeHtml(ex?.route || "")}" />
            <input class="st-input" id="mTDur" placeholder="預估時長（自駕請填駕車時間，例：約 25 分鐘）" value="${escapeHtml(ex?.duration || "")}" />
            <button class="st-btn-main sec" onclick="saveStudioItem('transport', ${editIdx})">儲存交通段</button>
          </div>
        `);
      } else if (type === "split") {
        openStudioModal(ex ? "編輯兵分兩路分組時段" : "新增兵分兩路分組時段", `
          <div style="display:flex;flex-direction:column;gap:8px;">
            <input class="st-input" id="mSpTime" placeholder="分組開始時間（例：13:30）" value="${escapeHtml(ex?.time || "13:30")}" />
            <input class="st-input" id="mSpALbl" placeholder="A 組名稱" value="${escapeHtml(ex?.groupALabel || "媽媽＋高一姊姊（逛街／追星）")}" />
            <input class="st-input" id="mSpAPlan" placeholder="A 組行程（例：澀谷 Tower Records・3COINS・藥妝）" value="${escapeHtml(ex?.groupAPlan || "")}" />
            <input class="st-input" id="mSpBLbl" placeholder="B 組名稱" value="${escapeHtml(ex?.groupBLabel || "爸爸＋兄弟（戶外／球場／動漫）")}" />
            <input class="st-input" id="mSpBPlan" placeholder="B 組行程（例：mont-bell・Alpen・東京巨蛋周邊）" value="${escapeHtml(ex?.groupBPlan || "")}" />
            <div style="display:grid;grid-template-columns:1fr 1.4fr;gap:7px;">
              <input class="st-input" id="mSpMeetTime" placeholder="集合時間（例：17:30）" value="${escapeHtml(ex?.meetTime || "17:30")}" />
              <input class="st-input" id="mSpMeetPlace" placeholder="集合地點（可開地圖）" value="${escapeHtml(ex?.meetPlace || "")}" />
            </div>
            <button class="st-btn-main" onclick="saveStudioItem('split', ${editIdx})">儲存分組時段</button>
          </div>
        `);
      } else {
        openStudioModal(ex ? "編輯景點卡片" : "新增景點卡片", `
          <div style="display:flex;flex-direction:column;gap:8px;">
            <input class="st-input" id="mSTime" placeholder="時間（例：10:30）" value="${escapeHtml(ex?.time || "")}" />
            <input class="st-input" id="mSName" placeholder="景點或餐廳名稱" value="${escapeHtml(ex?.name || "")}" />
            <input class="st-input" id="mSStay" placeholder="預計停留時間（例：停留 2 小時）" value="${escapeHtml(ex?.stay || "")}" />
            <input class="st-input" id="mSNote" placeholder="備註說明" value="${escapeHtml(ex?.note || "")}" />
            <button class="st-btn-main" onclick="saveStudioItem('spot', ${editIdx})">儲存景點</button>
          </div>
        `);
      }
    }
    function saveStudioItem(type, editIdx) {
      const arr = STUDIO_STATE.days[STUDIO_DAY].items;
      const obj = type === "transport"
        ? { type: "transport", mode: document.getElementById("mTMode").value, route: document.getElementById("mTRoute").value.trim() || "移動段", duration: document.getElementById("mTDur").value.trim() || "約 15 分鐘" }
        : (type === "split"
            ? {
                type: "split",
                time: document.getElementById("mSpTime").value.trim() || "彈性",
                groupALabel: document.getElementById("mSpALbl").value.trim() || "媽媽＋高一姊姊（逛街／追星）",
                groupAPlan: document.getElementById("mSpAPlan").value.trim() || "自由逛街行程",
                groupBLabel: document.getElementById("mSpBLbl").value.trim() || "爸爸＋兄弟（戶外／球場／動漫）",
                groupBPlan: document.getElementById("mSpBPlan").value.trim() || "自由探索行程",
                meetTime: document.getElementById("mSpMeetTime").value.trim() || "17:30",
                meetPlace: document.getElementById("mSpMeetPlace").value.trim() || "飯店大廳"
              }
            : { type: "spot", time: document.getElementById("mSTime").value.trim() || "彈性", name: document.getElementById("mSName").value.trim() || "新景點", stay: document.getElementById("mSStay").value.trim(), note: document.getElementById("mSNote").value.trim() });
      if (editIdx !== null && editIdx >= 0) arr[editIdx] = obj;
      else arr.push(obj);
      saveStudioState(); closeStudioModal(); renderStudioItinerary();
    }

    function renderStudioTodos() {
      const list = STUDIO_STATE?.todos || [];
      const done = list.filter(t => t.done).length;
      document.getElementById("stTodoStat").textContent = `${done} / ${list.length} 完成`;
      document.getElementById("stTodoList").innerHTML = list.map((t, idx) => `
        <div class="st-todo ${t.done ? 'done' : ''}" id="st-todo-${idx}">
          <div style="display:flex;align-items:center;gap:10px;cursor:pointer;" onclick="document.getElementById('st-todo-${idx}').classList.toggle('expanded')">
            <input type="checkbox" ${t.done ? "checked" : ""} style="width:19px;height:19px;cursor:pointer;" onclick="event.stopPropagation();toggleStudioTodo(${idx})" />
            <span class="st-todo-title" style="font-size:0.88rem;font-weight:700;flex:1;">${escapeHtml(t.title)}</span>
            <span style="font-size:0.72rem;color:var(--st-muted);">▾</span>
          </div>
          <div class="st-todo-body">
            <div style="margin-bottom:8px;">${escapeHtml(t.desc || "無額外說明")}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="st-m-btn add" onclick="downloadStudioIcs(${idx})">加入手機提醒 (${t.date || "行前"})</button>
              <button class="st-m-btn" onclick="openStudioTodoModal(${idx})">編輯</button>
              <button class="st-m-btn del" onclick="delStudioTodo(${idx})">刪除</button>
            </div>
          </div>
        </div>
      `).join("");
    }
    function toggleStudioTodo(idx) { STUDIO_STATE.todos[idx].done = !STUDIO_STATE.todos[idx].done; saveStudioState(); renderStudioTodos(); }
    function delStudioTodo(idx) { STUDIO_STATE.todos.splice(idx, 1); saveStudioState(); renderStudioTodos(); }
    function openStudioTodoModal(idx = null) {
      const t = idx !== null ? STUDIO_STATE.todos[idx] : null;
      openStudioModal(t ? "編輯待辦事項" : "新增待辦事項", `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <input class="st-input" id="mStTodoT" placeholder="待辦大標題" value="${escapeHtml(t?.title || "")}" />
          <input class="st-input" id="mStTodoD" placeholder="說明文字" value="${escapeHtml(t?.desc || "")}" />
          <input class="st-input" type="date" id="mStTodoDt" value="${t?.date || STUDIO_STATE.depDate || "2027-05-01"}" />
          <button class="st-btn-main tri" onclick="saveStudioTodo(${idx})">儲存待辦</button>
        </div>
      `);
    }
    function saveStudioTodo(idx) {
      const obj = {
        id: "t" + Date.now(),
        title: document.getElementById("mStTodoT").value.trim() || "新待辦",
        desc: document.getElementById("mStTodoD").value.trim(),
        date: document.getElementById("mStTodoDt").value || "2027-05-01",
        done: idx !== null ? STUDIO_STATE.todos[idx].done : false
      };
      if (idx !== null) STUDIO_STATE.todos[idx] = obj;
      else STUDIO_STATE.todos.push(obj);
      saveStudioState(); closeStudioModal(); renderStudioTodos();
    }
    function downloadStudioIcs(idx) {
      const t = STUDIO_STATE.todos[idx];
      const dt = (t.date || "2027-05-01").replace(/-/g, "");
      const ics = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//RMQTravelStudio//ZH","BEGIN:VEVENT",`DTSTART;VALUE=DATE:${dt}`,`DTEND;VALUE=DATE:${dt}`,`SUMMARY:${t.title}`,`DESCRIPTION:${(t.desc||"").replace(/\n/g," ")}`,"END:VEVENT","END:VCALENDAR"].join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
      a.download = `reminder_${STUDIO_CITY}_${dt}.ics`;
      a.click();
    }

    function renderStudioExpenses() {
      const st = STUDIO_STATE;
      if (!st) return;
      const locCurr = st.curr || "JPY";
      document.getElementById("stExpDate").value = document.getElementById("stExpDate").value || st.depDate || "2027-05-16";
      const currSel = document.getElementById("stExpCurr");
      if (!currSel.options.length || currSel.dataset.loc !== locCurr) {
        currSel.dataset.loc = locCurr;
        currSel.innerHTML = `<option value="${locCurr}">${locCurr} 當地幣</option><option value="TWD">TWD 台幣</option>`;
      }
      let totalTwd = 0;
      const byPayer = {};
      const html = (st.expenses || []).map((e, idx) => {
        const twd = Number(e.amount) * getStudioFxToTwd(e.curr);
        totalTwd += twd;
        byPayer[e.payer] = (byPayer[e.payer] || 0) + twd;
        const origStr = `${e.curr === "JPY" ? "¥" : (e.curr === "TWD" ? "NT$" : e.curr)} ${Number(e.amount).toLocaleString()}`;
        return `<div class="st-exp-row">
          <div>
            <div style="font-size:0.85rem;font-weight:700;">${escapeHtml(e.title)}</div>
            <div style="font-size:0.71rem;color:var(--st-muted);">${e.date} ・ ${escapeHtml(e.cat)} ・ ${escapeHtml(e.payer)}付</div>
          </div>
          <div style="text-align:right;">
            <div class="nums" style="font-size:0.86rem;font-weight:700;">${origStr}</div>
            <div class="nums" style="font-size:0.71rem;color:var(--st-accent-deep);">≈ NT$ ${Math.round(twd).toLocaleString()} <button class="st-m-btn del" style="margin-left:4px;" onclick="delStudioExpense(${idx})">刪</button></div>
          </div>
        </div>`;
      }).join("");

      document.getElementById("stExpList").innerHTML = html || `<div class="st-card" style="text-align:center;color:var(--st-muted);">尚未新增花費，可點上方「帶入戰情室機酒預算」快速起帳</div>`;
      document.getElementById("stExpTwd").textContent = "NT$ " + Math.round(totalTwd).toLocaleString();
      const locTotal = totalTwd / getStudioFxToTwd(locCurr);
      document.getElementById("stExpLocalLbl").textContent = `總花費（換算 ${locCurr}）`;
      document.getElementById("stExpLocal").textContent = `${locCurr === "JPY" ? "¥" : locCurr} ${Math.round(locTotal).toLocaleString()}`;
      document.getElementById("stPayerSplit").innerHTML = Object.entries(byPayer).map(([p, v]) =>
        `<span class="st-pill">${p}已付 NT$ ${Math.round(v).toLocaleString()}</span>`
      ).join("");
    
      renderStudioBudgetHealth();
    }

    function addStudioExpense(e) {
      e.preventDefault();
      STUDIO_STATE.expenses.unshift({
        id: "e" + Date.now(),
        date: document.getElementById("stExpDate").value,
        cat: document.getElementById("stExpCat").value,
        title: document.getElementById("stExpTitle").value.trim(),
        amount: Number(document.getElementById("stExpAmt").value) || 0,
        curr: document.getElementById("stExpCurr").value,
        payer: document.getElementById("stExpPayer").value
      });
      document.getElementById("stExpTitle").value = "";
      document.getElementById("stExpAmt").value = "";
      saveStudioState(); renderStudioExpenses();
    }
    function delStudioExpense(idx) { STUDIO_STATE.expenses.splice(idx, 1); saveStudioState(); renderStudioExpenses(); }

    function importRadarBudgetToExpenses() {
      const r = (DASH?.routes || []).find(x => x.key === STUDIO_CITY);
      if (!r) { showToast("戰情室目前無此城市最新報價"); return; }
      const pkg = calcRoutePackage(r);
      const dt = r.dep_date || STUDIO_STATE.depDate || "2027-05-16";
      STUDIO_STATE.expenses.unshift(
        { id: "rf_" + Date.now(), date: dt, cat: "交通", title: `${r.origin_name}➔${r.name} 機票落地 (${PAX}人・${r.airline})`, amount: pkg.flightTotal, curr: "TWD", payer: "公費" },
        { id: "rh_" + Date.now(), date: dt, cat: "住宿", title: `${r.name} ${STAY_TYPE === "homestay" ? "1戶全家民宿" : ROOMS + "房質感旅宿"} (${r.nights}晚)`, amount: pkg.hotelTotal, curr: "TWD", payer: "公費" }
      );
      saveStudioState(); renderStudioExpenses();
    }

    function renderStudioWishlist() {
      const allW = STUDIO_STATE?.wishlist || [];
      const cats = ["全部", "景點", "美食", "購物"];
      const areas = ["全部", ...new Set(allW.map(w => w.area).filter(Boolean))];
      document.getElementById("stWishCatChips").innerHTML = cats.map(c =>
        `<button class="st-chip ${STUDIO_WISH_FILTER.cat === c ? 'active' : ''}" data-act="wish-filter" data-key="cat" data-v="${escapeHtml(c)}">${escapeHtml(c)}</button>`
      ).join("");
      document.getElementById("stWishAreaChips").innerHTML = areas.map(a =>
        `<button class="st-chip sec ${STUDIO_WISH_FILTER.area === a ? 'active' : ''}" data-act="wish-filter" data-key="area" data-v="${escapeHtml(a)}">${escapeHtml(a)}</button>`
      ).join("");

      const filtered = allW.map((w, i) => ({ ...w, _i: i })).filter(w =>
        (STUDIO_WISH_FILTER.cat === "全部" || w.cat === STUDIO_WISH_FILTER.cat) &&
        (STUDIO_WISH_FILTER.area === "全部" || w.area === STUDIO_WISH_FILTER.area)
      );
      document.getElementById("stWishList").innerHTML = filtered.map(w => `
        <div class="st-card" style="padding:11px 13px;margin-bottom:9px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
            <span class="st-pill">${escapeHtml(w.cat)} ・ ${escapeHtml(w.area)}</span>
            <div style="display:flex;gap:4px;">
              <button class="st-m-btn add" onclick="openStudioPushWish(${w._i})">＋加入行程</button>
              <button class="st-m-btn" onclick="openStudioWishModal(${w._i})">改</button>
              <button class="st-m-btn del" onclick="delStudioWish(${w._i})">刪</button>
            </div>
          </div>
          <div style="font-size:0.89rem;font-weight:700;">${escapeHtml(w.title)}</div>
          ${w.note ? `<div style="font-size:0.75rem;color:var(--st-ink-soft);margin-top:2px;">${escapeHtml(w.note)}</div>` : ""}
        </div>
      `).join("") || `<div class="st-card" style="text-align:center;color:var(--st-muted);">此篩選條件下尚無願望項目</div>`;
    }
    function setStudioWishFilter(k, v) { STUDIO_WISH_FILTER[k] = v; renderStudioWishlist(); }
    function delStudioWish(i) { STUDIO_STATE.wishlist.splice(i, 1); saveStudioState(); renderStudioWishlist(); }
    function openStudioWishModal(idx = null) {
      const w = idx !== null ? STUDIO_STATE.wishlist[idx] : null;
      const city = CURATION?.cities?.[STUDIO_CITY];
      openStudioModal(w ? "編輯願望項目" : "新增願望項目", `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <input class="st-input" id="mStWT" placeholder="名稱" value="${escapeHtml(w?.title || "")}" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <select class="st-input" id="mStWC">${["景點","美食","購物"].map(c => `<option ${w?.cat === c ? "selected" : ""}>${c}</option>`).join("")}</select>
            <input class="st-input" id="mStWA" placeholder="地區" value="${w?.area || city?.city_zh || ""}" />
          </div>
          <input class="st-input" id="mStWN" placeholder="備註" value="${escapeHtml(w?.note || "")}" />
          <button class="st-btn-main" onclick="saveStudioWish(${idx})">儲存願望</button>
        </div>
      `);
    }
    function saveStudioWish(idx) {
      const obj = {
        id: "w" + Date.now(),
        title: document.getElementById("mStWT").value.trim() || "新願望",
        cat: document.getElementById("mStWC").value,
        area: document.getElementById("mStWA").value.trim() || "當地",
        note: document.getElementById("mStWN").value.trim()
      };
      if (idx !== null) STUDIO_STATE.wishlist[idx] = obj;
      else STUDIO_STATE.wishlist.unshift(obj);
      saveStudioState(); closeStudioModal(); renderStudioWishlist();
    }
    function openStudioPushWish(idx) {
      const w = STUDIO_STATE.wishlist[idx];
      openStudioModal(`將「${w.title}」加入哪一天？`, `
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${STUDIO_STATE.days.map((d, di) => `<button class="st-btn-main sec" onclick="pushStudioWishToDay(${idx},${di})">${d.label} (${d.md})｜${d.title}</button>`).join("")}
        </div>
      `);
    }
    function pushStudioWishToDay(wishIdx, dayIdx) {
      const w = STUDIO_STATE.wishlist[wishIdx];
      STUDIO_STATE.days[dayIdx].items.push({ type: "spot", time: "彈性", name: w.title, stay: "停留 1 小時", note: `[${w.cat}・${w.area}] ${w.note || ""}` });
      saveStudioState(); closeStudioModal();
      STUDIO_DAY = dayIdx; renderStudioItinerary(); switchStudioTab("itinerary");
    }

    function exportStudioJson() {
      const payload = { city: STUDIO_CITY, exported_at: new Date().toISOString(), data: STUDIO_STATE };
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
      a.download = `trip_${STUDIO_CITY}_backup.json`;
      a.click();
    }
    function importStudioJson(ev) {
      const file = ev.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (parsed?.data?.days) {
            STUDIO_CITY = parsed.city || STUDIO_CITY;
            STUDIO_STATE = parsed.data;
            saveStudioState();
            applyStudioTheme(STUDIO_STATE.theme || "storybook");
            renderStudioAll();
            showToast("行程備份還原成功！");
          }
        } catch (_) { showToast("備份檔格式錯誤"); }
      };
      reader.readAsText(file);
      ev.target.value = "";
    }


    // ==========================================
    // v7.2 FLAGSHIP UPGRADE: 4-PILLAR TREASURES + THEME PACE + 3-TRACK EXPORT + LINE DEEP LINK
    // ==========================================

    let STUDIO_PILLAR = "restaurants";

    function switchStudioPillar(pt) {
      STUDIO_PILLAR = pt;
      document.querySelectorAll("#stPillarTabs .st-chip").forEach(b => b.classList.toggle("active", b.dataset.spt === pt));
      renderStudioPillarBody();
    }

    function quickAddTreasureToStudio(cityKey, target, title, cat, area, note) {
      if (STUDIO_CITY !== cityKey || !STUDIO_STATE) loadStudioCity(cityKey);
      if (target === "wish") {
        STUDIO_STATE.wishlist.unshift({ id: "w" + Date.now(), title, cat, area, note });
        saveStudioState();
        if (APP_MODE === "studio") renderStudioWishlist();
        showToast(`已將「${title}」加入【${CURATION.cities[cityKey].city_zh}】願望清單！`, "ok");
      } else {
        openStudioModal(`將「${title}」加入【${CURATION.cities[cityKey].city_zh}】哪一天？`, `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${STUDIO_STATE.days.map((d, di) =>
              `<button class="st-btn-main sec" data-act="commit-day" data-day="${di}" data-title="${escapeHtml(title)}" data-note="${escapeHtml(note)}">${d.label} (${d.md})｜${d.title}</button>`
            ).join("")}
          </div>
        `);
      }
    }

    function commitQuickTreasureToDay(dayIdx, title, note) {
      STUDIO_STATE.days[dayIdx].items.push({ type: "spot", time: "彈性", name: title, stay: "停留 1–1.5 小時", note });
      saveStudioState();
      closeStudioModal();
      STUDIO_DAY = dayIdx;
      renderStudioItinerary();
      if (APP_MODE === "studio") switchStudioTab("itinerary");
      else showToast(`已加入 Day ${dayIdx + 1} 行程！可隨時切至「5分頁互動行程」查看。`);
    }


    function renderStudioPillarBody() {
      const box = document.getElementById("stPillarBody");
      if (!box) return;
      if (STUDIO_CITY === "KYUSHU_2027") {
        box.innerHTML = `<div class="st-pillar-item" style="background:var(--st-warn-soft);">
          <strong style="font-size:0.88rem;">2027 九州雙人放空泡湯 5 天 4 夜（1/5–1/9）專冊已就緒</strong>
          <div style="font-size:0.76rem;color:var(--st-ink-soft);margin:5px 0 8px;">完整含 1 月乾冷冬季疊層、航班與 3 間住宿總覽（PIN 與電子票連結本機遮罩儲存）、忌口／REX 留貨日文放大卡、緊急聯絡保單與 5 大願望分類。</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <a class="st-btn-main" style="display:inline-block;text-decoration:none;width:auto;padding:8px 14px;" href="./kyushu-2027.html">開啟獨立繪本風 5 分頁專冊 ↗</a>
            <button type="button" class="st-m-btn add" id="stPillarKyushuOfflineDlBtn" style="padding:8px 14px;font-size:0.8rem;" onclick="downloadKyushuOfflineHandbook()">離線下載手冊（單檔 HTML）⬇</button>
          </div>
        </div>`;
        return;
      }
      const city = CURATION?.cities?.[STUDIO_CITY];
      if (!city) return;
      const ck = STUDIO_CITY;

      if (STUDIO_PILLAR === "restaurants") {
        box.innerHTML = (city.table_restaurants || []).map(r => `<div class="st-pillar-item">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="font-size:0.86rem;">${escapeHtml(r.name)}</strong>
            <span class="st-pill">${r.badge}</span>
          </div>
          <div style="font-size:0.74rem;color:var(--st-accent-deep);font-weight:700;margin:3px 0;">${r.cuisine} ・ ${r.reserve}</div>
          <div style="font-size:0.76rem;color:var(--st-ink-soft);margin-bottom:6px;">必點：${r.must_order}</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <a class="st-m-btn" style="text-decoration:none;" href="${gmapUrl(r.name + ' ' + city.city_zh)}" target="_blank" rel="noopener">開地圖</a>
            <button class="st-m-btn add" data-act="qa" data-args="${escapeHtml(JSON.stringify([`${ck}`,`day`,`${r.name}`,`美食`,`${escapeHtml(city.city_zh)}`,`${r.must_order}`]))}">＋排入行程</button>
            <button class="st-m-btn" data-act="qa" data-args="${escapeHtml(JSON.stringify([`${ck}`,`wish`,`${r.name}`,`美食`,`${escapeHtml(city.city_zh)}`,`${(r.reserve + '｜' + r.must_order)}`]))}">＋存願望</button>
          </div>
        </div>`).join("");
        return;
      }
      if (STUDIO_PILLAR === "shrines") {
        box.innerHTML = (city.shrines_sanctuary || []).map(s => `<div class="st-pillar-item">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="font-size:0.86rem;">${escapeHtml(s.name)}</strong>
            <span class="st-pill">${s.wish_tag}</span>
          </div>
          <div style="font-size:0.75rem;color:var(--st-ink-soft);margin:3px 0;">${s.vibe}</div>
          <div style="font-size:0.75rem;color:var(--st-accent-deep);font-weight:700;">必收御守：${s.omamori}</div>
          <div style="font-size:0.72rem;color:var(--st-muted);margin:2px 0 6px;">建議時段：${s.best_time}</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <a class="st-m-btn" style="text-decoration:none;" href="${gmapUrl(s.name + ' ' + city.city_zh)}" target="_blank" rel="noopener">開地圖</a>
            <button class="st-m-btn add" data-act="qa" data-args="${escapeHtml(JSON.stringify([`${ck}`,`day`,`${s.name}`,`景點`,`${escapeHtml(city.city_zh)}`,`必收御守：${s.omamori}`]))}">＋排入行程</button>
          </div>
        </div>`).join("");
        return;
      }
      if (STUDIO_PILLAR === "sake") {
        box.innerHTML = (city.local_sake || []).map(j => `<div class="st-pillar-item">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong style="font-size:0.86rem;">${escapeHtml(j.name)}</strong>
            <span class="st-pill">${j.type}</span>
          </div>
          <div style="font-size:0.75rem;color:var(--st-ink-soft);margin:3px 0;">${j.flavor}</div>
          <div style="font-size:0.72rem;color:var(--st-muted);margin-bottom:6px;">購買／小酌：${escapeHtml(j.where)}</div>
          <button class="st-m-btn add" data-act="qa" data-args="${escapeHtml(JSON.stringify([`${ck}`,`wish`,`${j.name}`,`購物`,`${escapeHtml(city.city_zh)}`,`${(j.where + '｜' + j.flavor)}`]))}">＋加入採買清單</button>
        </div>`).join("");
        return;
      }
      box.innerHTML = (city.lifestyle_goods || []).map(g => `<div class="st-pillar-item">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <strong style="font-size:0.86rem;">${escapeHtml(g.name)}</strong>
          <span class="st-pill">${g.category}</span>
        </div>
        <div style="font-size:0.75rem;color:var(--st-ink-soft);margin:3px 0;">${g.why}</div>
        <div style="font-size:0.72rem;color:var(--st-muted);margin-bottom:6px;">購買點：${escapeHtml(g.where)}</div>
        <button class="st-m-btn add" data-act="qa" data-args="${escapeHtml(JSON.stringify([`${ck}`,`wish`,`${g.name}`,`購物`,`${escapeHtml(city.city_zh)}`,`${(g.where + '｜' + g.why)}`]))}">＋加入採買清單</button>
      </div>`).join("");
    }

    function renderStudioPaceBanner() {
      const el = document.getElementById("stPaceBanner");
      if (!el || !STUDIO_STATE) return;
      const city = CURATION?.cities?.[STUDIO_CITY];
      const themeId = STUDIO_STATE.theme || city?.studio?.theme || "onsen_zen";
      const spec = CURATION?.themes?.[themeId] || city?.studio?.theme_spec || { pace_badge: "專屬慢旅模式", pace_tip: "" };
      let extra = "";
      if (themeId === "onsen_zen" && city?.tiers?.L3?.[0]) {
        const l3 = city.tiers.L3[0];
        const route = (DASH?.routes || []).find(r => r.key === STUDIO_CITY);
        const sched = evaluateSpotScheduleJs(l3.rule, route?.dep_date || STUDIO_STATE.depDate, route?.ret_date || "");
        extra = `<div style="margin-top:4px;font-weight:700;color:var(--st-accent-deep);">公休防雷：秘境「${l3.name.split("（")[0]}」${sched.text}</div>`;
      }
      el.innerHTML = `<div style="font-weight:700;color:var(--st-accent-deep);margin-bottom:2px;">${spec.pace_badge}</div><div style="color:var(--st-ink-soft);">${spec.pace_tip}</div>${extra}`;
    }

    // --- 3-Track Flagship Export Center ---
    function openExportCenterModal() {
      const city = CURATION?.cities?.[STUDIO_CITY];
      openStudioModal(`旗艦行程匯出中心｜${city?.city_zh || STUDIO_CITY}`, `
        <div style="display:flex;flex-direction:column;gap:9px;">
          <button class="st-btn-main" onclick="exportPrintZinePdf()">1. 精品旅遊誌 PDF（列印／手機另存 PDF）</button>
          <button class="st-btn-main sec" onclick="exportFullTripIcs()">2. 整趟行程 .ics 打包（一次匯入手機行事曆）</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button class="st-btn-main tri" onclick="copyStudioShareText('family')">3a. LINE 家人精簡版</button>
            <button class="st-btn-main tri" onclick="copyStudioShareText('full')">3b. LINE 指揮官全版</button>
          </div>
          <button class="st-m-btn" style="padding:7px;" onclick="exportStudioJson()">備份完整編輯資料（JSON 跨裝置還原檔）</button>
        </div>
      `);
    
      const box = document.querySelector("#stModalContent > div");
      if (box) {
        if (STUDIO_CITY === "KYUSHU_2027") {
          const dlBtn = document.createElement("button");
          dlBtn.className = "st-btn-main sec";
          dlBtn.textContent = "九州 1/5–1/9 離線單檔 HTML 下載（含本機 PIN 與筆記）";
          dlBtn.onclick = () => { closeStudioModal(); downloadKyushuOfflineHandbook(); };
          box.insertBefore(dlBtn, box.firstChild);
        }
        const btn = document.createElement("button");
        btn.className = "st-btn-main";
        btn.style.background = "linear-gradient(135deg, #245953, #3B7D75)";
        btn.style.color = "#FFFFFF";
        btn.textContent = "0. 產生 LINE 一鍵同步連結（夫妻雙機免傳檔互同步）";
        btn.onclick = () => { closeStudioModal(); createStudioSyncLink(); };
        box.insertBefore(btn, box.firstChild);
      }
    }

    async function downloadKyushuOfflineHandbook() {
      if (localStorage.getItem(LOCK_STORAGE_KEY) !== PASSCODE_SHA256) {
        showToast("請先解鎖戰情室再匯出離線手冊", "warn");
        return;
      }
      try {
        let res;
        try { res = await fetch("./kyushu-2027.html", { cache: "no-cache" }); }
        catch (_) { res = await fetch("./kyushu-2027.html"); }
        if (!res || !res.ok) throw new Error("fetch failed");
        const rawHtml = await res.text();

        let state = null;
        try {
          const rawSt = localStorage.getItem("rmq_kyushu2027_handbook_v1");
          if (rawSt) {
            const parsedSt = JSON.parse(rawSt);
            if (parsedSt && Array.isArray(parsedSt.days)) {
              if (migrateKyushuDay2HakataSonicV902(parsedSt)) {
                try { localStorage.setItem("rmq_kyushu2027_handbook_v1", JSON.stringify(parsedSt)); } catch (_) {}
              }
              state = parsedSt;
            }
          }
        } catch (_) {}

        let priv = {};
        try {
          const rawPriv = localStorage.getItem("rmq_kyushu2027_private_v1");
          if (rawPriv) {
            const parsedPriv = JSON.parse(rawPriv);
            if (parsedPriv && typeof parsedPriv === "object") priv = parsedPriv;
          }
        } catch (_) {}

        const extraExpenses = [];
        try {
          const rawStudioKy = localStorage.getItem(studioStoreKey("KYUSHU_2027"));
          if (rawStudioKy) {
            const parsedKy = JSON.parse(rawStudioKy);
            const seedIds = new Set(["ke1", "ke2", "ke3", "ke4"]);
            (parsedKy?.expenses || []).forEach(e => {
              if (e && e.id && !seedIds.has(e.id)) {
                extraExpenses.push({
                  id: String(e.id),
                  date: String(e.date || "2027-01-05"),
                  cat: String(e.cat || "其他"),
                  title: String(e.title || "戰情室記帳"),
                  amount: Number(e.amount) || 0,
                  curr: e.curr === "TWD" ? "TWD" : "JPY",
                  pending: false
                });
              }
            });
          }
        } catch (_) {}

        const fxRate = (Number(DASH?.fx_rates?.JPY) > 0.05 && Number(DASH?.fx_rates?.JPY) < 1)
          ? Number(DASH.fx_rates.JPY)
          : 0.212;
        const snapshot = {
          schema: "kyushu-2027-offline-v1",
          exportedAt: new Date().toISOString(),
          preUnlocked: true,
          fxRate,
          state,
          private: priv,
          extraExpenses
        };

        const safeJson = JSON.stringify(snapshot)
          .replace(/</g, "\\u003c")
          .replace(/>/g, "\\u003e")
          .replace(/&/g, "\\u0026")
          .replace(/\u2028/g, "\\u2028")
          .replace(/\u2029/g, "\\u2029");
        const sentinelRe = /\/\*__KYUSHU_OFFLINE_SNAPSHOT_START__\*\/[\s\S]*?\/\*__KYUSHU_OFFLINE_SNAPSHOT_END__\*\//;
        if (!sentinelRe.test(rawHtml)) throw new Error("snapshot sentinel missing");

        const iconSvgUri = "data:image/svg+xml," + encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#FFFCF6" stroke="#3E3A39" stroke-width="4"/><circle cx="32" cy="36" r="14" fill="#A8D3E6" stroke="#3E3A39" stroke-width="3"/><path d="M24 22c0-4 4-4 4-8M32 20c0-4 4-4 4-8M40 22c0-4 4-4 4-8" fill="none" stroke="#3E3A39" stroke-width="3" stroke-linecap="round"/></svg>'
        );
        let finalHtml = rawHtml.replace(
          sentinelRe,
          () => `/*__KYUSHU_OFFLINE_SNAPSHOT_START__*/\n  const OFFLINE_SNAPSHOT = ${safeJson};\n  /*__KYUSHU_OFFLINE_SNAPSHOT_END__*/`
        );
        finalHtml = finalHtml.replace(/<link\b[^>]*rel=["']manifest["'][^>]*>\s*/gi, "");
        let iconReplaced = false;
        finalHtml = finalHtml.replace(/<link\b[^>]*href=["']\.\/icon-192\.png["'][^>]*>\s*/gi, () => {
          if (iconReplaced) return "";
          iconReplaced = true;
          return `<link rel="icon" type="image/svg+xml" href="${iconSvgUri}" />\n`;
        });

        const blob = new Blob([finalHtml], { type: "text/html;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "kyushu-2027-offline.html";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast("已下載九州離線單檔手冊（kyushu-2027-offline.html）", "ok");
      } catch (_) {
        showToast("匯出失敗，請確認 kyushu-2027.html 可正常讀取", "warn");
      }
    }

    function exportPrintZinePdf() {
      closeStudioModal();
      const st = STUDIO_STATE;
      const city = CURATION?.cities?.[STUDIO_CITY];
      if (!st || !city) return;
      const twdSum = (st.expenses || []).reduce((acc, e) => acc + Number(e.amount) * getStudioFxToTwd(e.curr), 0);

      const daysHtml = (st.days || []).map(d => `<div class="pz-day">
        <div style="display:flex;justify-content:space-between;font-weight:700;font-size:10.5pt;margin-bottom:4px;">
          <span>${escapeHtml(d.label)} (${d.md} ${d.wd})｜${escapeHtml(d.title)}</span>
          <span style="font-size:8.5pt;color:#555;">${d.weather}</span>
        </div>
        <div style="font-size:8.5pt;color:#555;margin-bottom:5px;">住宿：${escapeHtml(d.stay)}</div>
        ${(d.items || []).map(it => it.type === "transport"
          ? `<div style="font-size:8.5pt;color:#245953;margin:2px 0 2px 12px;">↳ [${escapeHtml(it.mode)}] ${escapeHtml(it.route)}（${escapeHtml(it.duration)}）</div>`
          : `<div style="font-size:9pt;margin:3px 0;"><strong>${escapeHtml(it.time)}</strong> ${escapeHtml(it.name)}${it.note ? ` <span style="color:#666;">— ${escapeHtml(it.note)}</span>` : ""}</div>`
        ).join("")}
      </div>`).join("");

      const restRows = (city.table_restaurants || []).map(r =>
        `<tr><td><strong>${escapeHtml(r.name)}</strong> (${escapeHtml(r.area)})</td><td>${r.cuisine}・${r.badge}</td><td>${r.reserve}</td><td>${r.must_order}</td></tr>`
      ).join("");
      const shrineRows = (city.shrines_sanctuary || []).map(s =>
        `<tr><td><strong>${escapeHtml(s.name)}</strong></td><td>${s.wish_tag}</td><td>${s.omamori}</td><td>${s.best_time}</td></tr>`
      ).join("");
      const buyRows = [
        ...(city.local_sake || []).map(j => `<tr><td>地酒</td><td><strong>${escapeHtml(j.name)}</strong></td><td>${j.flavor}</td><td>${escapeHtml(j.where)}</td></tr>`),
        ...(city.lifestyle_goods || []).map(g => `<tr><td>生活選物</td><td><strong>${escapeHtml(g.name)}</strong></td><td>${g.why}</td><td>${escapeHtml(g.where)}</td></tr>`)
      ].join("");
      const todoRows = (st.todos || []).map(t =>
        `<div style="font-size:9pt;margin:2px 0;">${t.done ? "☑" : "☐"} <strong>${escapeHtml(t.title)}</strong> (${t.date}) — ${escapeHtml(t.desc || "")}</div>`
      ).join("");

      document.getElementById("printZineSheet").innerHTML = `
        <div class="pz-cover">
          <div style="font-size:8.5pt;letter-spacing:0.16em;color:#8C6B43;font-weight:700;">TAICHUNG TRAVEL CONCIERGE v7.2 ｜ ${city.studio?.theme_label || ""}</div>
          <h1 style="margin:4px 0;font-family:'Noto Serif TC',serif;font-size:18pt;">${st.tripTitle}（${escapeHtml(city.city_zh)}・${city.prefecture}）</h1>
          <div style="font-size:9.5pt;color:#444;">${st.tripSub}</div>
          <div style="font-size:8.5pt;color:#245953;margin-top:6px;font-weight:700;">出發日：${st.depDate} ｜ 航班參考：${escapeHtml(city.studio?.flight_note || "-")} ｜ 記帳累計：NT$ ${Math.round(twdSum).toLocaleString()}</div>
        </div>
        <div class="pz-sec"><div class="pz-h">一、每日行程與交通動線</div>${daysHtml}</div>
        <div class="pz-sec"><div class="pz-h">二、Table 嚴選餐廳（無牛・無內臟）</div>
          <table class="pz-table"><thead><tr><th>餐廳</th><th>料理與指標</th><th>預約門檻</th><th>必點主菜</th></tr></thead><tbody>${restRows}</tbody></table>
        </div>
        <div class="pz-sec"><div class="pz-h">三、靜心神社與必收特色御守</div>
          <table class="pz-table"><thead><tr><th>神社／古剎</th><th>祈願主題</th><th>特色御守</th><th>最佳時段</th></tr></thead><tbody>${shrineRows}</tbody></table>
        </div>
        <div class="pz-sec"><div class="pz-h">四、在地地酒與質感生活選物採買表</div>
          <table class="pz-table"><thead><tr><th>類別</th><th>推薦品項</th><th>風味／實用亮點</th><th>購買點</th></tr></thead><tbody>${buyRows}</tbody></table>
        </div>
        <div class="pz-sec"><div class="pz-h">五、行前檢核清單</div>${todoRows}</div>
      `;
      setTimeout(() => window.print(), 120);
    }

    function exportFullTripIcs() {
      const st = STUDIO_STATE;
      if (!st) return;
      const baseYear = (st.depDate || "2027-05-16").slice(0, 4);
      const events = [];
      (st.days || []).forEach(d => {
        const [mm, dd] = (d.md || "05/16").split("/");
        const ymd = `${baseYear}${mm.padStart(2,"0")}${dd.padStart(2,"0")}`;
        (d.items || []).forEach((it, idx) => {
          if (it.type !== "spot") return;
          const m = String(it.time || "").match(/(\d{1,2}):(\d{2})/);
          if (m) {
            const hh = m[1].padStart(2,"0"), mi = m[2];
            const endH = String(Math.min(23, Number(hh) + 1)).padStart(2,"0");
            events.push([
              "BEGIN:VEVENT",
              `DTSTART:${ymd}T${hh}${mi}00`,
              `DTEND:${ymd}T${endH}${mi}00`,
              `SUMMARY:[${d.label}] ${it.name}`,
              `DESCRIPTION:${(it.note || d.stay || "").replace(/\n/g," ")}`,
              "END:VEVENT"
            ].join("\r\n"));
          } else {
            events.push([
              "BEGIN:VEVENT",
              `DTSTART;VALUE=DATE:${ymd}`,
              `DTEND;VALUE=DATE:${ymd}`,
              `SUMMARY:[${d.label}] ${it.name}`,
              `DESCRIPTION:${(it.note || "").replace(/\n/g," ")}`,
              "END:VEVENT"
            ].join("\r\n"));
          }
        });
      });
      const ics = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//TaichungTravelConcierge//v7.2//ZH",...events,"END:VCALENDAR"].join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
      a.download = `full_trip_${STUDIO_CITY}_${st.depDate || "2027"}.ics`;
      a.click();
      closeStudioModal();
    }

    async function copyStudioShareText(mode) {
      const st = STUDIO_STATE;
      const city = CURATION?.cities?.[STUDIO_CITY];
      if (!st || !city) return;
      let txt = `✈️ 【${st.tripTitle}】${escapeHtml(city.city_zh)}・${city.prefecture}\n出發日：${st.depDate}｜${escapeHtml(city.studio?.flight_note || "")}\n\n`;
      if (mode === "family") {
        txt += (st.days || []).map(d => `${escapeHtml(d.label)} (${d.md} ${d.wd})｜${escapeHtml(d.title)}\n  宿：${escapeHtml(d.stay)}`).join("\n");
        const r0 = city.table_restaurants?.[0];
        const s0 = city.shrines_sanctuary?.[0];
        if (r0) txt += `\n\n🍽 嚴選必吃：${escapeHtml(r0.name)}（${r0.must_order}）`;
        if (s0) txt += `\n⛩ 靜心祈福：${escapeHtml(s0.name)}（${s0.omamori}）`;
      } else {
        txt += (st.days || []).map(d => {
          const lines = (d.items || []).map(it => it.type === "transport"
            ? `   ↳ [${escapeHtml(it.mode)}] ${escapeHtml(it.route)} (${escapeHtml(it.duration)})`
            : `  • ${escapeHtml(it.time)} ${escapeHtml(it.name)}${it.note ? `（${escapeHtml(it.note)}）` : ""}`
          ).join("\n");
          return `${escapeHtml(d.label)} (${d.md} ${d.wd})｜${escapeHtml(d.title)}\n${lines}\n  宿：${escapeHtml(d.stay)}`;
        }).join("\n\n");
        txt += `\n\n🍽 嚴選餐廳：\n` + (city.table_restaurants || []).map(r => `• ${escapeHtml(r.name)} [${r.reserve}]：${r.must_order}`).join("\n");
        txt += `\n\n⛩ 神社與御守：\n` + (city.shrines_sanctuary || []).map(s => `• ${escapeHtml(s.name)}：${s.omamori}（${s.best_time}）`).join("\n");
        txt += `\n\n🍶 地酒與生活選物：\n` + [
          ...(city.local_sake || []).map(j => `• [地酒] ${escapeHtml(j.name)}（${escapeHtml(j.where)}）`),
          ...(city.lifestyle_goods || []).map(g => `• [選物] ${escapeHtml(g.name)}（${escapeHtml(g.where)}）`)
        ].join("\n");
      }
      try {
        await navigator.clipboard.writeText(txt);
        closeStudioModal();
        showToast(mode === "family" ? "已複製「家人精簡版」可直接貼到 LINE 群組！" : "已複製「指揮官完整版」可直接貼到 LINE 記事本！");
      } catch (_) {
        alert(txt);
      }
    }

    // Hook into renderCurationAtelier, renderStudioAll, renderStudioItinerary & URL Deep-Link


    const CUSTOM_TAXI_KEY = "rmq_custom_taxi_hotel_v72";
    const BUDGET_TARGET_KEY = "rmq_studio_budget_targets_v72";
    let CUSTOM_BUDGET_TARGETS = {};
    try { CUSTOM_BUDGET_TARGETS = JSON.parse(localStorage.getItem(BUDGET_TARGET_KEY) || "{}") || {}; } catch (_) { CUSTOM_BUDGET_TARGETS = {}; }

    // --- M2-C: Studio Expense Budget Quota & Category Breakdown ---
    function getStudioBudgetTarget() {
      const custom = Number(CUSTOM_BUDGET_TARGETS[STUDIO_CITY]);
      if (custom > 0) return custom;
      const r = (DASH?.routes || []).find(x => x.key === STUDIO_CITY);
      if (r) return calcRoutePackage(r, true).pkgTotal;
      return 60000;
    }

    function editStudioBudgetTarget() {
      const cur = getStudioBudgetTarget();
      const val = prompt("設定本趟總預算目標（台幣 NT$，留空則自動參照戰情室機酒＋當地預估）：", String(cur));
      if (val === null) return;
      const num = Number(val.trim());
      if (num > 0) CUSTOM_BUDGET_TARGETS[STUDIO_CITY] = num;
      else delete CUSTOM_BUDGET_TARGETS[STUDIO_CITY];
      try { localStorage.setItem(BUDGET_TARGET_KEY, JSON.stringify(CUSTOM_BUDGET_TARGETS)); } catch (_) {}
      renderStudioBudgetHealth();
    }

    function renderStudioBudgetHealth() {
      const st = STUDIO_STATE;
      const card = document.getElementById("stBudgetHealthCard");
      if (!st || !card) return;
      const target = Math.max(getStudioBudgetTarget(), 1);
      const cats = { "住宿": 0, "交通": 0, "餐飲": 0, "購物": 0, "門票": 0 };
      const catColors = { "住宿": "#B85C38", "交通": "#245953", "餐飲": "#D9A441", "購物": "#584266", "門票": "#5B8C85" };
      let totalTwd = 0;
      (st.expenses || []).forEach(e => {
        const twd = Number(e.amount || 0) * getStudioFxToTwd(e.curr);
        totalTwd += twd;
        const k = cats[e.cat] !== undefined ? e.cat : "購物";
        cats[k] += twd;
      });
      const pct = Math.min(100, Math.round((totalTwd / target) * 100));
      const over = totalTwd > target;
      const diff = Math.round(Math.abs(target - totalTwd));

      const fill = document.getElementById("stBudgetFill");
      if (fill) { fill.style.width = pct + "%"; fill.classList.toggle("over", over); }
      const pill = document.getElementById("stBudgetRemainPill");
      if (pill) {
        pill.textContent = over ? `超支 NT$ ${diff.toLocaleString()}` : `剩餘 NT$ ${diff.toLocaleString()}`;
        pill.style.background = over ? "#FCECE5" : "var(--st-tri-soft)";
        pill.style.color = over ? "#B85C38" : "var(--st-ink)";
      }
      document.getElementById("stBudgetUsedLbl").textContent = `已記 NT$ ${Math.round(totalTwd).toLocaleString()}（${pct}%）`;
      document.getElementById("stBudgetTargetLbl").textContent = `預算目標 NT$ ${Math.round(target).toLocaleString()}`;

      const denom = Math.max(totalTwd, 1);
      document.getElementById("stCatStack").innerHTML = Object.entries(cats)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `<div style="width:${(v / denom * 100).toFixed(1)}%;background:${catColors[k]};" title="${k}: NT$${Math.round(v).toLocaleString()}"></div>`)
        .join("");
      document.getElementById("stCatLegend").innerHTML = Object.entries(cats)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `<span><i class="dot" style="background:${catColors[k]}"></i>${k} ${Math.round(v / denom * 100)}% (${fmtShort(v)})</span>`)
        .join("") || `<span>尚無花費分類紀錄</span>`;
    }


    // Add "司機飯店卡" button right inside Studio Day Bar

    // --- M3: Auto-Focused Trip Treasure Kit (Layer 'tripkit') ---
    function injectStudioTaxiButton() {
      const bar = document.getElementById("stDayBar");
      if (bar && !bar.querySelector(".st-taxi-btn")) {
        const editBtn = bar.querySelector("button[onclick='editStudioStay()']");
        if (editBtn && editBtn.parentElement) {
          const wrap = document.createElement("span");
          wrap.style.display = "inline-flex";
          wrap.style.gap = "4px";
          const taxiBtn = document.createElement("button");
          taxiBtn.className = "st-m-btn add st-taxi-btn";
          taxiBtn.textContent = "司機地址卡";
          taxiBtn.onclick = () => openPocketToolsModal("taxi");
          editBtn.parentElement.insertBefore(wrap, editBtn);
          wrap.appendChild(taxiBtn);
          wrap.appendChild(editBtn);
        }
      }
    }


    // --- v8.0 Pre-trip Key Milestones Countdown Bar (stored in STUDIO_STATE.milestones) ---
    function offsetDateStr(baseYmd, deltaDays) {
      const base = (baseYmd && /^\d{4}-\d{2}-\d{2}$/.test(baseYmd))
        ? new Date(baseYmd + "T00:00:00")
        : new Date(Date.now() + 30 * 86400000);
      const dt = new Date(base.getTime() + deltaDays * 86400000);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    }
    function buildDefaultMilestones(depDateStr) {
      return [
        { id: "ms_concert", title: "演唱會抽選／取票確認", date: offsetDateStr(depDateStr, -60), done: false },
        { id: "ms_park", title: "樂園門票與熱門餐廳開放訂位", date: offsetDateStr(depDateStr, -45), done: false },
        { id: "ms_bag", title: "廉航加購託運行李截止檢核", date: offsetDateStr(depDateStr, -7), done: false },
        { id: "ms_esim", title: "開通 5 人份日本 eSIM／漫遊方案", date: offsetDateStr(depDateStr, -3), done: false },
        { id: "ms_vjw", title: "起飛前 72h 填妥 Visit Japan Web", date: offsetDateStr(depDateStr, -2), done: false }
      ];
    }
    function ensureStudioMilestones() {
      if (!STUDIO_STATE) return [];
      if (!Array.isArray(STUDIO_STATE.milestones)) {
        STUDIO_STATE.milestones = buildDefaultMilestones(STUDIO_STATE.depDate || "2027-05-16");
      }
      return STUDIO_STATE.milestones;
    }
    function calcMilestoneDaysLeft(ymd) {
      if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const target = new Date(ymd + "T00:00:00").getTime();
      return Math.round((target - today) / 86400000);
    }
    function renderStudioMilestones() {
      const box = document.getElementById("stMilestonesCard");
      if (!box || !STUDIO_STATE) return;
      const raw = ensureStudioMilestones();
      const enriched = raw.map((m, i) => ({ ...m, _idx: i, _days: calcMilestoneDaysLeft(m.date) }));
      enriched.sort((a, b) => {
        const ua = !a.done && a._days !== null && a._days <= 7 ? 0 : (a.done ? 2 : 1);
        const ub = !b.done && b._days !== null && b._days <= 7 ? 0 : (b.done ? 2 : 1);
        if (ua !== ub) return ua - ub;
        return (a._days ?? 9999) - (b._days ?? 9999);
      });
      const urgentCnt = enriched.filter(m => !m.done && m._days !== null && m._days <= 7).length;
      const doneCnt = enriched.filter(m => m.done).length;
      box.innerHTML = `
        <div class="st-sec-title" style="margin-bottom:4px;">
          <span>⏳ 行前關鍵節點倒數 ${urgentCnt ? `<span class="badge b-s" style="margin-left:4px;">⚠ ${urgentCnt} 項 7 天內到期</span>` : ""}</span>
          <div style="display:flex;gap:6px;align-items:center;">
            <span style="font-size:0.71rem;color:var(--st-muted);">${doneCnt}/${enriched.length}</span>
            <button type="button" class="st-m-btn add" onclick="openStudioMilestoneModal()">＋ 新增</button>
          </div>
        </div>
        <div class="ms-list">
          ${enriched.length ? enriched.map(m => {
            const urgent = !m.done && m._days !== null && m._days <= 7;
            const dTxt = m._days === null ? (m.date || "未定") : (m._days < 0 ? `已過 ${Math.abs(m._days)} 天` : (m._days === 0 ? "就是今天" : `倒數 ${m._days} 天`));
            return `<div class="ms-row ${urgent ? "ms-urgent" : ""} ${m.done ? "ms-done" : ""}">
              <input type="checkbox" ${m.done ? "checked" : ""} data-act="ms-toggle" data-idx="${m._idx}" style="width:16px;height:16px;cursor:pointer;" />
              <div style="flex:1;min-width:0;">
                <div class="ms-title" style="font-weight:700;">${escapeHtml(m.title)}</div>
                <div style="font-size:0.68rem;color:var(--muted);" class="nums">${escapeHtml(m.date || "")}</div>
              </div>
              <span class="ms-days nums" style="color:${urgent ? "var(--terra)" : "var(--teal)"};">${escapeHtml(dTxt)}</span>
              <button type="button" class="st-m-btn del" data-act="ms-del" data-idx="${m._idx}" title="刪除">✕</button>
            </div>`;
          }).join("") : `<div style="font-size:0.75rem;color:var(--muted);">尚無里程碑，點右上角新增。</div>`}
        </div>`;
    }
    function toggleStudioMilestone(idx) {
      const list = ensureStudioMilestones();
      if (!list[idx]) return;
      list[idx].done = !list[idx].done;
      saveStudioState();
      renderStudioMilestones();
    }
    function delStudioMilestone(idx) {
      const list = ensureStudioMilestones();
      list.splice(idx, 1);
      saveStudioState();
      renderStudioMilestones();
    }
    function openStudioMilestoneModal() {
      openStudioModal("新增行前關鍵倒數節點", `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <input class="st-input" id="mMsTitle" placeholder="里程碑名稱（例：搶預約人氣拉麵／加購行李）" />
          <input class="st-input" type="date" id="mMsDate" value="${offsetDateStr(STUDIO_STATE?.depDate, -7)}" />
          <button class="st-btn-main" onclick="saveStudioMilestone()">新增倒數節點</button>
        </div>`);
    }
    function saveStudioMilestone() {
      const title = (document.getElementById("mMsTitle").value || "").trim();
      const date = document.getElementById("mMsDate").value || "";
      if (!title) { showToast("請填寫里程碑名稱", "warn"); return; }
      ensureStudioMilestones().push({ id: "ms_" + Date.now().toString(36), title, date, done: false });
      saveStudioState();
      closeStudioModal();
      renderStudioMilestones();
      showToast("已新增行前倒數節點 ✓", "ok");
    }

    // --- v8.2 Field Ops: Park DPA/PP Cooldown Timer (rmq_park_timer_v82) & Concert Offline Meetup Card ---
    const PARK_TIMER_KEY = "rmq_park_timer_v82";
    let _parkTimerInterval = null;

    function loadParkTimer() {
      try {
        const obj = JSON.parse(localStorage.getItem(PARK_TIMER_KEY) || "null");
        return (obj && typeof obj === "object" && Number(obj.targetTs) > 0) ? obj : null;
      } catch (_) { return null; }
    }
    function saveParkTimer(obj) {
      try {
        if (!obj) localStorage.removeItem(PARK_TIMER_KEY);
        else localStorage.setItem(PARK_TIMER_KEY, JSON.stringify(obj));
      } catch (_) {}
    }
    function ensureParkTimerTicker() {
      if (_parkTimerInterval) return;
      _parkTimerInterval = setInterval(() => tickParkTimer(), 1000);
    }
    function startParkTimer(label, mins) {
      const m = Math.max(1, Math.min(Number(mins) || 60, 720));
      const obj = { label: String(label || "DPA"), targetTs: Date.now() + m * 60000, durationMin: m };
      saveParkTimer(obj);
      ensureParkTimerTicker();
      renderStudioFieldOps();
      tickParkTimer();
      showToast(`已啟動「${obj.label}」${m} 分鐘倒數 ✓`, "ok");
    }
    function startCustomParkTimer() {
      const val = Number(document.getElementById("parkCustomMins")?.value) || 0;
      if (val < 1 || val > 720) { showToast("請輸入 1–720 分鐘", "warn"); return; }
      startParkTimer("自訂冷卻", val);
    }
    function resetParkTimer() {
      saveParkTimer(null);
      renderStudioFieldOps();
      showToast("已重置樂園倒數計時器");
    }
    function tickParkTimer() {
      const box = document.getElementById("parkTimerDisplay");
      const badge = document.getElementById("stFieldOpsBadge");
      const timer = loadParkTimer();
      if (!timer) {
        if (badge) badge.textContent = "現場工具";
        if (box) {
          box.classList.remove("park-timer-ready");
          box.innerHTML = `<span style="font-size:0.76rem;color:var(--muted);">尚未啟動冷卻倒數</span>`;
        }
        return;
      }
      const nextDt = new Date(timer.targetTs);
      const hhmm = `${String(nextDt.getHours()).padStart(2, "0")}:${String(nextDt.getMinutes()).padStart(2, "0")}`;
      const diffMs = timer.targetTs - Date.now();
      if (diffMs <= 0) {
        if (badge) badge.textContent = "🔔 可抽下一張";
        if (box) {
          box.classList.add("park-timer-ready");
          box.innerHTML = `<div><strong style="color:#8F6012;">🔔 已達冷卻時間，可抽下一張！</strong><div style="font-size:0.7rem;color:var(--muted);">${escapeHtml(timer.label)}・原定 ${hhmm} 解鎖</div></div><button type="button" class="btn" style="padding:3px 8px;font-size:0.71rem;" data-act="park-reset">清除</button>`;
        }
        return;
      }
      const totalSec = Math.ceil(diffMs / 1000);
      const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
      const ss = String(totalSec % 60).padStart(2, "0");
      if (badge) badge.textContent = `⏱ ${mm}:${ss}`;
      if (box) {
        box.classList.remove("park-timer-ready");
        box.innerHTML = `<div><strong class="nums" style="color:var(--teal);">${escapeHtml(timer.label)}・剩餘 ${mm}:${ss}</strong><div style="font-size:0.7rem;color:var(--muted);">下次可抽時間 <strong class="nums">${hhmm}</strong></div></div><button type="button" class="btn" style="padding:3px 8px;font-size:0.71rem;" data-act="park-reset">重置</button>`;
      }
    }

    const CONCERT_CHECK_LABELS = [
      "電子票 App 登入確認",
      "行動電源（隨身登機）",
      "應援扇／手燈與備用電池",
      "物販整理券與入場門號確認"
    ];
    function ensureConcertCard() {
      if (!STUDIO_STATE) return null;
      if (!STUDIO_STATE.concertCard || typeof STUDIO_STATE.concertCard !== "object") {
        STUDIO_STATE.concertCard = {
          checks: [false, false, false, false],
          venue: "東京巨蛋 Tokyo Dome",
          landmark: "22 號門外廣場階梯下",
          backupTime: "散場後 30 分鐘",
          emergencyNote: "散場人潮擁擠易斷訊，請直接至集合地標會合"
        };
      }
      if (!Array.isArray(STUDIO_STATE.concertCard.checks)) {
        STUDIO_STATE.concertCard.checks = [false, false, false, false];
      }
      return STUDIO_STATE.concertCard;
    }
    function toggleConcertCheck(idx) {
      const cc = ensureConcertCard();
      if (!cc) return;
      cc.checks[idx] = !cc.checks[idx];
      saveStudioState();
      renderStudioFieldOps();
    }
    function updateConcertField(field, val) {
      const cc = ensureConcertCard();
      if (!cc) return;
      cc[field] = String(val || "").trim();
      saveStudioState();
    }
    function openConcertMeetupModal() {
      const cc = ensureConcertCard();
      if (!cc) return;
      const gmap = gmapUrl(`${cc.venue || ""} ${cc.landmark || ""}`);
      openStudioModal("🎤 演唱會離線集合卡（5 人大字版）", `
        <div class="concert-modal-card">
          <div style="font-size:0.78rem;color:#7C776F;font-weight:700;">場館 / VENUE</div>
          <div style="font-size:1.15rem;font-weight:800;">${escapeHtml(cc.venue || "未填寫場館")}</div>
          <div class="concert-modal-landmark">
            <div style="font-size:0.7rem;color:#8F6012;font-weight:700;margin-bottom:2px;">📍 散場指定集合地標</div>
            ${escapeHtml(cc.landmark || "未填寫地標")}
          </div>
          <div style="font-size:0.9rem;margin-bottom:6px;"><strong>⏰ 備用集合時間：</strong>${escapeHtml(cc.backupTime || "散場後 30 分鐘")}</div>
          <div style="font-size:0.84rem;color:#4A4843;margin-bottom:12px;"><strong>⚠ 緊急備註：</strong>${escapeHtml(cc.emergencyNote || "散場易斷訊，請直接前往集合點")}</div>
          <a class="st-btn-main" style="display:block;text-align:center;text-decoration:none;" href="${escapeHtml(gmap)}" target="_blank" rel="noopener">開啟 Google 地圖導航集合點</a>
        </div>
      `);
    }

    function renderStudioFieldOps() {
      const body = document.getElementById("stFieldOpsBody");
      if (!body || !STUDIO_STATE) return;
      const cc = ensureConcertCard();
      const checksHtml = CONCERT_CHECK_LABELS.map((lbl, idx) =>
        `<label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" ${cc.checks[idx] ? "checked" : ""} data-act="concert-check" data-idx="${idx}" style="width:15px;height:15px;" />
          <span>${escapeHtml(lbl)}</span>
        </label>`
      ).join("");
      body.innerHTML = `
        <div class="field-ops-sec">
          <div style="font-weight:800;font-size:0.82rem;margin-bottom:6px;">🎢 樂園 DPA / 優先入場卡（PP）冷卻倒數</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn active" style="padding:4px 9px;font-size:0.73rem;" data-act="park-start" data-label="DPA" data-mins="60">DPA 已刷（+60分）</button>
            <button type="button" class="btn" style="padding:4px 9px;font-size:0.73rem;" data-act="park-start" data-label="PP 優先卡" data-mins="120">PP 優先卡已刷（+120分）</button>
            <div style="display:flex;gap:4px;align-items:center;">
              <input class="st-input nums" type="number" id="parkCustomMins" placeholder="分鐘" min="1" max="720" style="width:68px;padding:4px 6px;font-size:0.73rem;" />
              <button type="button" class="btn" style="padding:4px 8px;font-size:0.73rem;" data-act="park-custom">啟動</button>
            </div>
          </div>
          <div class="park-timer-display" id="parkTimerDisplay"></div>
        </div>
        <div class="field-ops-sec">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="font-size:0.82rem;">🎤 演唱會應援檢核 ＆ 5 人離線集合卡</strong>
            <button type="button" class="btn active" style="padding:3px 9px;font-size:0.72rem;" data-act="concert-modal">展開全螢幕離線集合卡</button>
          </div>
          <div class="concert-checks">${checksHtml}</div>
          <div class="tf-form-grid" style="margin-bottom:0;">
            <div class="tf-field">
              <label>場館名稱</label>
              <input class="st-input" id="ccVenue" value="${escapeHtml(cc.venue)}" oninput="updateConcertField('venue', this.value)" />
            </div>
            <div class="tf-field">
              <label>備用集合時間</label>
              <input class="st-input" id="ccBackupTime" value="${escapeHtml(cc.backupTime)}" oninput="updateConcertField('backupTime', this.value)" />
            </div>
            <div class="tf-field" style="grid-column:1/-1;">
              <label>散場指定集合地標</label>
              <input class="st-input" id="ccLandmark" value="${escapeHtml(cc.landmark)}" oninput="updateConcertField('landmark', this.value)" />
            </div>
            <div class="tf-field" style="grid-column:1/-1;">
              <label>緊急備註</label>
              <input class="st-input" id="ccEmergencyNote" value="${escapeHtml(cc.emergencyNote)}" oninput="updateConcertField('emergencyNote', this.value)" />
            </div>
          </div>
        </div>`;
      ensureParkTimerTicker();
      tickParkTimer();
    }
