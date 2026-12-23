// v7.4 js/atlas_journal.js — Japan SVG Atlas, 1.5L Sake Bag, Interest Pins, Travelogues & IndexedDB Photos
    // ==========================================
    // v7.2 電商計畫票渲染 ＋ 11 趟家族足跡遊記典藏館 ＋ IndexedDB 內建壓縮相簿
    // ==========================================
    const JOURNAL_STORAGE_KEY = "rmq_travelogues_v61";
    const JOURNAL_IDB_NAME = "rmq_travelogues_db_v62";
    const JOURNAL_IDB_STORE = "kv";
    const MAX_PHOTOS_PER_TRIP = 12;
    const FALLBACK_TRAVELOGUES = [{"id":"trip_2026_10_kkj","title":"北九州・小倉・別府 6 日秋季慢旅","dates":"2026-10-18 ~ 2026-10-23","days":6,"nights":5,"pax":5,"party_type":"全家5人行","theme":"heritage_craft","city_zh":"北九州・小倉・別府","route_keys":["TPE_KKJ","TPE_OIT","TPE_FUK"],"region":"jp","flight_note":"中華航空 CI7380 / CI7381（台中清泉崗 RMQ 直飛北九州 KKJ）","album_url":"","thumbs":[],"summary":"台中清泉崗直飛北九州的秋季慢旅！全程不頻繁拉行李，以小倉與別府為雙核心，串聯音速號特急、鐵輪地獄蒸、御宿野乃天然溫泉、門司港懷舊區、和布刈神社與旦過市場，兼顧神社交錯靜心與 Bic Camera／AEON 採買。","budget":{"est_flight":0,"act_flight":0,"est_hotel":0,"act_hotel":0,"est_local":0,"act_local":0},"stays":[{"name":"Hotel Reference Kokura Station Front（小倉站前 Reference 飯店）","verdict":"revisit","note":"10/18–10/20 連住 2 晚，小倉站前交通位置極佳，搭新幹線與音速號省時省力"},{"name":"御宿野乃別府（Onyado Nono Beppu）","verdict":"revisit","note":"10/20–10/22 連住 2 晚（參考房價 ¥40,500），全館榻榻米、天然溫泉大浴場配免費夜鳴拉麵超療癒"},{"name":"Comfort Hotel Kokura（小倉康福飯店）","verdict":"revisit","note":"10/22–10/23 最後 1 晚（參考房價 ¥14,900），近小倉站與空港直達巴士站，返程搭 17:25 巴士從容無壓力"}],"memories":[{"cat":"餐桌","name":"小倉魚町元祖鐵板燒烏龍＆炭烤地雞","tag":"revisit","note":"抵達北九州首晚必吃小倉名物，香氣十足且符合不吃牛／內臟偏好"},{"cat":"餐桌","name":"別府 とよ常（Toyotsune）特大蝦天丼＆鐵輪地獄蒸海鮮","tag":"revisit","note":"別府雙重味蕾記憶：自蒸地熱海鮮原味清甜，とよ常天丼份量霸氣酥脆"},{"cat":"餐桌","name":"門司港燒咖哩＆博多 Daiton 非牛雞肉午間套餐","tag":"revisit","note":"避開牛肉的安心美味選擇，配天神藍瓶咖啡玻璃屋步調剛剛好"},{"cat":"景點","name":"警固神社・大濠公園・別府海地獄・八幡朝見神社・和布刈神社","tag":"revisit","note":"串聯海峽景觀、溫泉地熱與靜謐神社的經典北九州動線"},{"cat":"採買選物","name":"小倉 Bic Camera 預約廚具・別府 TOKIWA 在地調味料・AEON Mall 八幡東","tag":"revisit","note":"先預約家電廚具再到店取貨超省時，TOKIWA 買大分在地調味伴手禮很齊全"},{"cat":"景點","name":"下關唐戶市場＆舊松本家住宅百年洋館預約午宴","tag":"next","note":"下次再飛北九州 KKJ 時優先排入跨海峽壽司與百年國寶洋館導覽"}],"daily_logs":[{"day":"Day 1 (10/18)","title":"台中華航 CI7380 直飛北九州・小倉燒烏龍夜色","note":"台中清泉崗出發直飛 KKJ ➔ 利木津巴士抵小倉入住 Hotel Reference ➔ 魚町品嚐小倉元祖燒烏龍與炭烤地雞。"},{"day":"Day 2 (10/19)","title":"新幹線往博多天神・警固神社與藍瓶玻璃屋","note":"搭新幹線赴博多 ➔ Daiton 享用非牛雞肉午間套餐 ➔ 參拜警固神社、造訪天神 Blue Bottle 玻璃屋 ➔ 大濠公園悠閒散策。"},{"day":"Day 3 (10/20)","title":"音速號特急往別府・地獄蒸海鮮與御宿野乃名湯","note":"搭 Sonic 音速號赴別府 ➔ 鐵輪地獄蒸工房體驗地熱料理 ➔ 遊海地獄 ➔ 入住御宿野乃別府泡天然溫泉配免費夜鳴拉麵。"},{"day":"Day 4 (10/21)","title":"別府慢早晨・とよ常特大蝦天丼與八幡朝見神社","note":"悠閒泡晨湯後午餐吃 とよ常大蝦天丼 ➔ 參拜八幡朝見神社 ➔ 逛 TOKIWA 百貨採買大分在地調味料。"},{"day":"Day 5 (10/22)","title":"返小倉領 Bic Camera 廚具・門司港懷舊與和布刈神社","note":"搭音速號返小倉入住 Comfort Hotel ➔ Bic Camera 領取預約廚具 ➔ 赴門司港吃燒咖哩並參拜關門海峽和布刈神社。"},{"day":"Day 6 (10/23)","title":"旦過市場早市・AEON 八幡東採買與 CI7381 返台中","note":"上午逛旦過市場品嚐小吃 ➔ AEON Mall 八幡東最後補貨 ➔ 17:25 直達巴士往北九州機場搭華航 CI7381 直飛回台中。"}],"photos":[]},{"id":"trip_2026_09_ngo","title":"名古屋・犬山 5 日雙人慢旅","dates":"2026-09-07 ~ 2026-09-11","days":5,"nights":4,"pax":2,"party_type":"雙人慢旅","theme":"heritage_craft","city_zh":"名古屋・犬山","route_keys":["NGO"],"region":"jp","flight_note":"台灣虎航 IT778 / IT779（台中 RMQ 往返名古屋 NGO）","album_url":"","thumbs":[],"summary":"台中虎航直飛中部最輕鬆的一趟雙人小旅行，從榮町精品街與丸善文具，一路住進犬山英迪格感受木曾川晨霧與白帝之湯，最後在中部機場收編山崎煙燻威士忌滿載回台。","budget":{"est_flight":18500,"act_flight":17800,"est_hotel":18000,"act_hotel":19600,"est_local":15000,"act_local":16200},"stays":[{"name":"犬山英迪格酒店（Hotel Indigo Inuyama Urakuen Garden）","verdict":"revisit","note":"木曾川與國寶犬山城視野極佳，白帝之湯溫泉質感滿分"},{"name":"西鐵 Hotel Croom 名古屋","verdict":"revisit","note":"位置方便且附頂樓大浴場，逛完榮町直接泡湯解疲勞"},{"name":"Hotel MYSTAYS 名古屋榮","verdict":"next","note":"首晚過渡經濟實惠，下次可全程集中大浴場或設計房型"}],"memories":[{"cat":"餐桌","name":"鰻と釜めし 九","tag":"revisit","note":"炭烤鰻魚飯與釜飯清爽無負擔，太太超喜歡"},{"cat":"餐桌","name":"新八食堂 / HARBS Lachic / Blue Bottle 中日大廈 / 客美多","tag":"revisit","note":"榮町步行圈的完美正餐與午茶動線"},{"cat":"採買選物","name":"丸善文具名古屋本店（OHTO CR01 / CR02 鋼珠筆與筆芯）","tag":"revisit","note":"樓層完整好試寫，下次去中部固定補筆芯"},{"cat":"採買選物","name":"中部國際機場免稅・山崎煙燻風味 第4批次（Smoky Batch）","tag":"revisit","note":"提早入關巡櫃撿到寶，假日搭伊比利豬小酌絕配"},{"cat":"景點","name":"犬山城下町・大須商店街・Hermès 名古屋榮店","tag":"revisit","note":"步調比東京大阪舒服許多，適合雙人慢逛"},{"cat":"景點","name":"覺王山「揚輝莊・聽松閣」＆有松絞染老街","tag":"next","note":"這趟時間留給犬山與榮町，下次直飛名古屋優先補完"}],"daily_logs":[{"day":"Day 1","title":"台中虎航 IT778 飛名古屋・榮町暖身","note":"抵達入住 MYSTAYS 名古屋榮，逛榮町與品嚐晚餐。"},{"day":"Day 2","title":"犬山城下町・入住犬山英迪格溫泉","note":"移動至犬山漫步城下町，入住英迪格享受白帝之湯露天風呂。"},{"day":"Day 3","title":"返榮町・丸善文具與精品巡禮","note":"退房回名古屋入住西鐵 Croom，逛 Hermès 榮店、丸善買 OHTO 筆具與 HARBS 午茶。"},{"day":"Day 4","title":"大須商店街・Blue Bottle 與鰻魚釜飯","note":"中日大廈藍瓶咖啡、大須散步與大啖鰻と釜めし 九。"},{"day":"Day 5","title":"中部機場免稅尋寶・虎航 IT779 回台中","note":"機場免稅入手山崎 Smoky Batch 第4批次，直飛返抵台中。"}],"photos":[]},{"id":"trip_2026_08_koj","title":"鹿兒島・指宿 8 日全家五口療癒之旅","dates":"2026-08-20 ~ 2026-08-27","days":8,"nights":7,"pax":5,"party_type":"全家5人行","theme":"onsen_zen","city_zh":"鹿兒島・指宿・霧島","route_keys":["KMJ","TPE_KMI","TPE_KKJ","TPE_OIT"],"region":"jp","flight_note":"鹿兒島機場進出（爸爸、媽媽、高二哥哥、國三姐姐、小六弟弟｜CUTE 2DAY PASS・City View Bus・指宿 1 Day Pass）","album_url":"","thumbs":[],"photos":[],"photo_total_hint":0,"summary":"全家五口（爸媽＋高二哥哥＋國三姐姐＋小六弟弟）8 天 7 夜的鹿兒島與指宿療癒之旅！連住 STAYTUS 買 Aeon 食材自煮兩晚溫馨壽喜燒，串聯櫻島湯之平展望所、水族館、仙巖園、平川動物園、霧島神宮九面土鈴、指宿池田湖・長崎鼻・唐船峽流水素麵，再加上 JINS 配鏡、Workman Plus、Nishimuta、AEON MALL 與機場模擬機，返台以竹北青花驕麻辣鍋畫下圓滿句點。","budget":{"est_flight":52000,"act_flight":50500,"est_hotel":32000,"act_hotel":30800,"est_local":36000,"act_local":34500},"stays":[{"name":"STAYTUS（斯泰圖斯酒店・主力連住基地）","verdict":"revisit","note":"8/20–22、8/23–27 全家五口主力落腳處，空間自在且能自己買 Aeon 新鮮食材料理壽喜燒晚餐，超有家的溫度"},{"name":"Quintessa Hotel 鹿児島天文館（昆特薩酒店）","verdict":"revisit","note":"8/22 入住並提供前後寄放行李，出門就是天文館商圈、Sukiya、山形屋、Loft 與小金太拉麵，生活機能滿分"}],"memories":[{"cat":"餐桌","name":"とんかつ 黒田 炸豬排・珍満食堂・ラーメン小金太・直球カルビ・幸拉麵・月よみ鶏そば","tag":"revisit","note":"從抵達鹿兒島第一餐吃到機場雞白湯拉麵，每餐都對味；返台後直奔竹北「青花驕」麻辣鍋圓滿收尾"},{"cat":"餐桌","name":"唐船峽流水素麵＆STAYTUS 自煮 Aeon 壽喜燒（連吃兩晚）","tag":"revisit","note":"盛夏吃冰涼流水素麵超消暑；連兩晚逛 Aeon 買菜回 STAYTUS 親手煮壽喜燒，是最溫馨的家族回憶"},{"cat":"景點","name":"櫻島湯之平展望所・鹿兒島水族館・仙巖園・平川動物園・池田湖＆長崎鼻","tag":"revisit","note":"活用 CUTE 2DAY PASS、City View Bus 與指宿 1 Day Pass，完全免自駕就順暢玩遍海陸火山與動物園"},{"cat":"景點","name":"霧島神宮祈福（御守＆九面土鈴）＆鹿兒島國內線展望台模擬機","tag":"revisit","note":"搭 JR 普通車至國分站轉巴士參拜霧島神宮收經典九面土鈴；返程帶高二哥哥與小六弟弟操作機場模擬機超開心"},{"cat":"採買選物","name":"JINS 配鏡・Workman Plus（卸本町＆指宿）・Nishimuta N’sCITY・AEON MALL・業務超市・唐吉訶德・福砂屋","tag":"revisit","note":"首日幫哥哥姐姐配好 JINS 眼鏡，後續橫掃鹿兒島與指宿 Workman Plus、Nishimuta 與超市，機場必收福砂屋長崎蛋糕"},{"cat":"交通","name":"指宿鐵道精準銜接（14:33 指宿➔14:42 田口田・16:43 二月田返鹿兒島中央）","tag":"revisit","note":"神級時刻表銜接！下午順利連逛麥當勞、Workman Plus² 指宿店與 UNIQLO 指宿店，從容搭車回市區"}],"daily_logs":[{"day":"Day 1 (08/20 四)","title":"啟程與鹿兒島市區初探・黒田炸豬排＆JINS 配鏡","note":"抵達鹿兒島機場進市區 ➔ 午餐享用 とんかつ 黒田 炸豬排 ➔ 下午高二哥哥與國三姐姐於 JINS 配鏡 ➔ 傍晚逛 Aeon 買新鮮食材，回 STAYTUS 親手料理溫馨壽喜燒晚餐。"},{"day":"Day 2 (08/21 五)","title":"CUTE 2DAY PASS・櫻島火山絕景＆水族館探索","note":"啟用 CUTE 2DAY PASS 搭渡輪赴櫻島 ➔ 湯之平展望所眺望壯闊火山 ➔ 午餐 珍満食堂（味の里 珍満）➔ 下午陪小六弟弟逛鹿兒島水族館 ➔ 晚上續逛 Aeon 採購，回 STAYTUS 享第二晚壽喜燒。"},{"day":"Day 3 (08/22 六)","title":"仙巖園歷史巡禮・山形屋特產展＆小金太拉麵","note":"早晨寄放行李於 Quintessa Hotel 鹿兒島天文館 ➔ すき家（Sukiya）早午餐 ➔ 搭 City View Bus 遊仙巖園 ➔ 回天文館逛山形屋 6F 鹿兒島特產展（漢堡與拉麵）＆ Loft ➔ 晚餐人氣名店 ラーメン小金太。"},{"day":"Day 4 (08/23 日)","title":"平川動物園・Workman Plus 與 Nishimuta 大採買","note":"續寄行李搭車遊平川動物園 ➔ 回程於松崎站下車逛 Workman Plus 鹿兒島卸本町店 ➔ 步行至 ニシムタ（Nishimuta）N’sCITY 谷山店深度大採買 ➔ 谷山電停站返天文館領行李，入住 STAYTUS。"},{"day":"Day 5 (08/24 一)","title":"AEON MALL KAGOSHIMA BAY 專屬購物日","note":"全家自鹿兒島中央站出發前往永旺購物中心鹿兒島店（AEON MALL KAGOSHIMA BAY）盡情血拚，悠閒挑選服飾、生活雜貨並享用商場美食，傍晚返回飯店休息。"},{"day":"Day 6 (08/25 二)","title":"霧島神宮九面土鈴祈福・直球カルビ＆業務超市","note":"搭 JR 普通車至國分站轉巴士參拜霧島神宮，採買御守與代表性九面土鈴 ➔ 返回鹿兒島中央站享用 直球カルビ 中央駅西口店 燒肉晚餐 ➔ 飯後逛業務超市 あけぼの 中央駅前店 ➔ 宿 STAYTUS。"},{"day":"Day 7 (08/26 三)","title":"指宿鐵道 1 Day Pass・唐船峽流水素麵＆指宿採買接力","note":"買 1 Day Pass 搭 JR 赴指宿遊池田湖與長崎鼻 ➔ 中午唐船峽吃消暑流水素麵 ➔ 14:33 指宿站發車➔14:42 抵田口田，連逛麥當勞、Workman Plus² 指宿店、UNIQLO 指宿店 ➔ 16:43 二月田返鹿兒島中央 ➔ 晚餐幸拉麵＋壓軸 Aeon 超市＆唐吉訶德。"},{"day":"Day 8 (08/27 四)","title":"國內線展望台模擬機・月よみ鶏そば・福砂屋＆竹北青花驕收尾","note":"09:00 搭專車巴士赴機場完成報到托運 ➔ 帶高二哥哥與小六弟弟至國內線展望台體驗飛行模擬機 ➔ 午餐 月よみ鶏そば 雞白湯拉麵＋採買福砂屋長崎蛋糕 ➔ 搭機返國後於竹北享用 青花驕 麻辣鍋圓滿收尾。"}]},{"id":"trip_2026_06_ktn","title":"台中➔墾丁・無行李快閃公路旅行","dates":"2026-06-19","days":1,"nights":0,"pax":2,"party_type":"雙人慢旅","theme":"tropical_resort","city_zh":"屏東・墾丁南灣","route_keys":[],"region":"tw","flight_note":"台中出發無行李說走就走自駕一日快閃（南灣海灘）","album_url":"","thumbs":[],"photos":[],"summary":"徹底貫徹「說走就走」精神的一趟公路快閃！不帶行李直接從台中一路南下墾丁南灣海灘看海吹風，享受最純粹無拘束的夏日海岸線。","budget":{"est_flight":0,"act_flight":0,"est_hotel":0,"act_hotel":0,"est_local":0,"act_local":0},"stays":[],"memories":[{"cat":"景點","name":"墾丁南灣海灘・無行李公路快閃","tag":"revisit","note":"想看海就直接出發的爽快感，偶爾來趟零包袱自駕超紓壓"}],"daily_logs":[{"day":"Day 1 (06/19)","title":"台中出發南下墾丁・南灣海灘看海快閃","note":"輕裝無行李自駕直奔南灣海灘吹海風放空，當日輕鬆返程。"}]},{"id":"trip_2026_03_toya","title":"北海道・洞爺湖乃の風 溫泉慢旅","dates":"2026-03-30 ~ 2026-03-31","days":2,"nights":1,"pax":2,"party_type":"溫泉度假","theme":"onsen_zen","city_zh":"北海道・洞爺湖","route_keys":["CTS","TPE_CTS","TPE_HKD"],"region":"jp","flight_note":"北海道湖景溫泉渡假（預約札幌站北口往返雙人直達接駁巴士）","album_url":"","thumbs":[],"summary":"春末雪融之際入住洞爺湖畔首選溫泉飯店「乃の風リゾート」，頂樓無邊際天空露天風呂直面羊蹄山與洞爺湖景，接駁巴士直達省去拉車辛勞。","budget":{"est_flight":26000,"act_flight":25200,"est_hotel":12000,"act_hotel":12800,"est_local":8000,"act_local":7600},"stays":[{"name":"The Lake View Toya Nonokaze Resort（乃の風リゾート）","verdict":"revisit","note":"全室面湖＋頂樓天空露天風呂視野無敵，已預約札幌站北口往返雙人接駁巴士"}],"memories":[{"cat":"住宿","name":"乃の風頂樓無邊際天空露天風呂","tag":"revisit","note":"清晨泡湯看羊蹄山倒映洞爺湖，療癒指數破表"},{"cat":"交通","name":"飯店預約制接駁巴士","tag":"revisit","note":"從札幌輕鬆直達洞爺湖畔，省去冬季自駕壓力"},{"cat":"餐桌","name":"北海道海產與現煎帆立貝（避開牛肉與內臟料理）","tag":"revisit","note":"北海道海鮮與乳製品極鮮甜，選擇多完全不受飲食限制影響"},{"cat":"景點","name":"夏季煙火船／函館順遊線","tag":"next","note":"下次趁暑假或楓葉季再訪北海道，把洞爺湖接函館或富良野排進 6 日行程"}],"daily_logs":[{"day":"Day 1","title":"搭預約接駁巴士抵洞爺湖・入住乃の風","note":"辦理入住後直接上頂樓天空露天風呂看湖景，晚餐享用北海道鮮味料理。"},{"day":"Day 2","title":"清晨湖景晨湯・搭接駁車返程","note":"早起再泡一次晨湯看湖面晨光，從容退房搭接駁車離開。"}],"photos":[]}];
    let TRAVELOGUES = [];
    let ACTIVE_JOURNAL_ID = null;
    let JOURNAL_MEM_FILTER = "ALL";
    let MATCHED_JOURNAL_ID = null;
    let PHOTO_UPLOAD_TRIP_ID = null;
    const INLINE_PHOTO_CAP = 12;
    const PHOTO_PAGE_STEP = 18;
    let JOURNAL_PHOTO_LIMIT = 18;
    let JOURNAL_PHOTO_DAY = "ALL";
    let LIGHTBOX_STATE = { tripId: null, idx: -1 };

    function openJournalIdb() {
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) { reject(new Error("no-idb")); return; }
        const req = indexedDB.open(JOURNAL_IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(JOURNAL_IDB_STORE)) db.createObjectStore(JOURNAL_IDB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }

    async function idbLoadTravelogues() {
      try {
        const db = await openJournalIdb();
        return await new Promise((resolve) => {
          const tx = db.transaction(JOURNAL_IDB_STORE, "readonly");
          const req = tx.objectStore(JOURNAL_IDB_STORE).get("trips");
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : null);
          req.onerror = () => resolve(null);
        });
      } catch (_) {
        return null;
      }
    }

    async function idbSaveTravelogues(trips) {
      try {
        const db = await openJournalIdb();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(JOURNAL_IDB_STORE, "readwrite");
          tx.objectStore(JOURNAL_IDB_STORE).put(trips, "trips");
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        return true;
      } catch (_) {
        return false;
      }
    }

    function normalizeTripPhotos(t) {
      const copy = { ...t };
      if (!Array.isArray(copy.photos)) copy.photos = [];
      if (Array.isArray(copy.thumbs) && copy.thumbs.length && !copy.photos.length) {
        copy.photos = copy.thumbs.filter(Boolean).map((u, i) => ({
          id: `ph_leg_${i}`, src: u, caption: "", kb: 0
        }));
      }
      copy.thumbs = copy.thumbs || [];
      return copy;
    }

    const JOURNAL_REMOTE_VER_KEY = "rmq_travelogues_remote_ver_v72";
    async function initTravelogues(remoteList, remoteUpdatedAt = "") {
      let localList = await idbLoadTravelogues();
      if (!localList) {
        try { localList = JSON.parse(localStorage.getItem(JOURNAL_STORAGE_KEY) || "null"); } catch (_) { localList = null; }
      }
      const hasRemote = Array.isArray(remoteList) && remoteList.length > 0;
      const prevRemoteVer = localStorage.getItem(JOURNAL_REMOTE_VER_KEY) || "";
      const remoteIsNewer = hasRemote && !!remoteUpdatedAt && remoteUpdatedAt !== prevRemoteVer;
      const base = (hasRemote ? remoteList : FALLBACK_TRAVELOGUES).map(normalizeTripPhotos);

      if (Array.isArray(localList) && localList.length) {
        const map = new Map();
        base.forEach(t => map.set(t.id, t));
        localList.map(normalizeTripPhotos).forEach(lt => {
          const bt = map.get(lt.id);
          if (bt) {
            let mergedPhotos;
            if (lt._photosCleared) {
              // User explicitly cleared all photos on this device — never resurrect old photos
              mergedPhotos = [];
            } else if (remoteIsNewer) {
              // Remote travelogues.json updated on GitHub: purge stale external ./photos/ paths, keep inline data:image/ uploads + remote truth
              const localInline = (lt.photos || []).filter(p => String(p.src || "").startsWith("data:image/"));
              const remotePhotos = bt.photos || [];
              mergedPhotos = [...remotePhotos, ...localInline];
            } else {
              mergedPhotos = (lt.photos && lt.photos.length) ? lt.photos : (bt.photos || []);
            }
            const mergedAlbum = remoteIsNewer && !bt.album_url && String(lt.album_url || "").startsWith("./photos")
              ? ""
              : (lt.album_url || bt.album_url || "");
            const mergedHint = remoteIsNewer ? (bt.photo_total_hint || 0) : (lt._photosCleared ? 0 : (lt.photo_total_hint ?? bt.photo_total_hint ?? 0));
            if (lt._userEdited) {
              map.set(lt.id, { ...bt, ...lt, photos: mergedPhotos, album_url: mergedAlbum, photo_total_hint: mergedHint });
            } else {
              map.set(lt.id, { ...lt, ...bt, photos: mergedPhotos, album_url: mergedAlbum, photo_total_hint: mergedHint });
            }
          } else {
            map.set(lt.id, lt);
          }
        });
        TRAVELOGUES = [...map.values()];
      } else {
        TRAVELOGUES = JSON.parse(JSON.stringify(base));
      }
      if (hasRemote && remoteUpdatedAt) {
        try { localStorage.setItem(JOURNAL_REMOTE_VER_KEY, remoteUpdatedAt); } catch (_) {}
      }
      TRAVELOGUES.sort((a, b) => String(b.dates || "").localeCompare(String(a.dates || "")));
      if (!ACTIVE_JOURNAL_ID && TRAVELOGUES.length) ACTIVE_JOURNAL_ID = TRAVELOGUES[0].id;
      await idbSaveTravelogues(TRAVELOGUES);
    }

    function saveTraveloguesLocal() {
      idbSaveTravelogues(TRAVELOGUES);
      // Lightweight mirror to localStorage only if small enough (< 2.5 MB)
      try {
        const s = JSON.stringify(TRAVELOGUES);
        if (s.length < 2500000) localStorage.setItem(JOURNAL_STORAGE_KEY, s);
      } catch (_) {}
      updateJournalStorageMeter();
    }

    function updateJournalStorageMeter() {
      const el = document.getElementById("jnStorageMeter");
      if (!el) return;
      let cnt = 0, totalKb = 0;
      TRAVELOGUES.forEach(t => {
        (t.photos || []).forEach(p => {
          cnt += 1;
          totalKb += Number(p.kb) || (String(p.src || "").startsWith("data:") ? Math.round(p.src.length * 0.75 / 1024) : 0);
        });
      });
      const sizeStr = totalKb >= 1024 ? `${(totalKb / 1024).toFixed(2)} MB` : `${totalKb} KB`;
      el.textContent = cnt ? `內建相片 ${cnt} 張・約 ${sizeStr}` : "內建相片 0 張（免外掛圖床）";
    }

    function compressImageFileToWebP(file, maxDim = 1080, quality = 0.76) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("讀取相片失敗"));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error("圖片格式不支援"));
          img.onload = () => {
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (w > maxDim || h > maxDim) {
              if (w >= h) { h = Math.round(h * maxDim / w); w = maxDim; }
              else { w = Math.round(w * maxDim / h); h = maxDim; }
            }
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(w, 1);
            canvas.height = Math.max(h, 1);
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            let dataUrl = canvas.toDataURL("image/webp", quality);
            if (!dataUrl.startsWith("data:image/webp")) {
              dataUrl = canvas.toDataURL("image/jpeg", 0.78);
            }
            // Second pass if still > 160 KB
            if (dataUrl.length * 0.75 > 160 * 1024) {
              const mime = dataUrl.startsWith("data:image/webp") ? "image/webp" : "image/jpeg";
              dataUrl = canvas.toDataURL(mime, 0.58);
            }
            const kb = Math.max(1, Math.round(dataUrl.length * 0.75 / 1024));
            resolve({
              id: "ph_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
              src: dataUrl,
              caption: (file.name || "").replace(/\.[^.]+$/, "").slice(0, 26),
              kb
            });
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

    function triggerJournalPhotoUpload(tripId) {
      PHOTO_UPLOAD_TRIP_ID = tripId;
      const inp = document.getElementById("jnPhotoUploadInput");
      if (inp) inp.click();
    }

    async function handleJournalPhotoFiles(ev) {
      const files = [...(ev.target.files || [])];
      ev.target.value = "";
      if (!files.length || !PHOTO_UPLOAD_TRIP_ID) return;
      const t = TRAVELOGUES.find(x => x.id === PHOTO_UPLOAD_TRIP_ID);
      if (!t) return;
      t.photos = t.photos || [];
      const inlineCnt = t.photos.filter(p => String(p.src || "").startsWith("data:")).length;
      const remain = INLINE_PHOTO_CAP - inlineCnt;
      if (remain <= 0) {
        showToast(`單篇直接內嵌 JSON 建議上限 ${INLINE_PHOTO_CAP} 張（避免單檔過肥）。若本趟有上百張相片（如 380 張），請用 pack_trip_photos.py 批次轉 WebP 放進專案 ./photos/ 資料夾，即可無上限快速瀏覽！`);
        return;
      }
      const statusEl = document.getElementById("jnPhotoStatus");
      if (statusEl) statusEl.textContent = `正在壓縮並內建 ${Math.min(files.length, remain)} 張相片...`;

      let added = 0, kbSum = 0;
      for (const f of files.slice(0, remain)) {
        try {
          const ph = await compressImageFileToWebP(f);
          t.photos.push(ph);
          added += 1;
          kbSum += ph.kb;
        } catch (_) {}
      }
      saveTraveloguesLocal();
      renderJournalReader();
      const s2 = document.getElementById("jnPhotoStatus");
      if (s2 && added) {
        s2.textContent = `✓ 已自動壓縮並內建 ${added} 張相片（平均 ${Math.round(kbSum / added)} KB/張・無須外部圖床；點上方「匯出同步檔」可推送至 GitHub 跨裝置同步）`;
      }
    }

    function openPhotoLightbox(tripId, idx) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      const ph = t?.photos?.[idx];
      if (!ph) return;
      LIGHTBOX_STATE = { tripId, idx };
      const total = t.photos.length;
      const dayTag = ph.day ? `・${ph.day}` : "";
      document.getElementById("jnLightboxCounter").textContent = `${idx + 1} / ${total}${dayTag}`;
      document.getElementById("jnLightboxImg").src = ph.src;
      document.getElementById("jnLightboxCaption").value = ph.caption || "";
      document.getElementById("jnLightboxBg").style.display = "flex";
    }

    function stepLightboxPhoto(delta) {
      const t = TRAVELOGUES.find(x => x.id === LIGHTBOX_STATE.tripId);
      if (!t || !t.photos || !t.photos.length) return;
      const next = (LIGHTBOX_STATE.idx + delta + t.photos.length) % t.photos.length;
      openPhotoLightbox(t.id, next);
    }

    document.addEventListener("keydown", (ev) => {
      const bg = document.getElementById("jnLightboxBg");
      if (!bg || bg.style.display !== "flex") return;
      if (document.activeElement && document.activeElement.id === "jnLightboxCaption") return;
      if (ev.key === "ArrowLeft") { ev.preventDefault(); stepLightboxPhoto(-1); }
      else if (ev.key === "ArrowRight") { ev.preventDefault(); stepLightboxPhoto(1); }
    });

    function closePhotoLightbox() {
      document.getElementById("jnLightboxBg").style.display = "none";
    }

    function saveLightboxCaption() {
      const t = TRAVELOGUES.find(x => x.id === LIGHTBOX_STATE.tripId);
      const ph = t?.photos?.[LIGHTBOX_STATE.idx];
      if (!ph) return;
      ph.caption = document.getElementById("jnLightboxCaption").value.trim();
      saveTraveloguesLocal();
      renderJournalReader();
      closePhotoLightbox();
    }

    function moveLightboxPhoto(dir) {
      const t = TRAVELOGUES.find(x => x.id === LIGHTBOX_STATE.tripId);
      if (!t || !t.photos) return;
      const i = LIGHTBOX_STATE.idx, j = i + dir;
      if (j < 0 || j >= t.photos.length) return;
      [t.photos[i], t.photos[j]] = [t.photos[j], t.photos[i]];
      LIGHTBOX_STATE.idx = j;
      saveTraveloguesLocal();
      renderJournalReader();
      openPhotoLightbox(t.id, j);
    }

    function deleteLightboxPhoto() {
      const t = TRAVELOGUES.find(x => x.id === LIGHTBOX_STATE.tripId);
      if (!t || !t.photos) return;
      t.photos.splice(LIGHTBOX_STATE.idx, 1);
      t._userEdited = true;
      t._editTs = Date.now();
      t._photosCleared = t.photos.length === 0;
      if (t._photosCleared) t.photo_total_hint = 0;
      saveTraveloguesLocal();
      closePhotoLightbox();
      renderJournalReader();
    }


    function renderJournalCalibration() {
      const bar = document.getElementById("jnCalibBar");
      if (!bar) return;
      const jpTrips = TRAVELOGUES.filter(t => (t.region || "jp") === "jp");
      const ovTrips = TRAVELOGUES.filter(t => t.region === "overseas");
      const twTrips = TRAVELOGUES.filter(t => t.region === "tw");
      const valid = jpTrips.filter(t => t.budget && (t.budget.act_hotel > 0 || t.budget.act_local > 0));
      const revisitCnt = TRAVELOGUES.reduce((s, t) => s + (t.memories || []).filter(m => m.tag === "revisit").length, 0);
      const nextCnt = TRAVELOGUES.reduce((s, t) => s + (t.memories || []).filter(m => m.tag === "next").length, 0);
      let avgHotelNight = 0, avgLocalPaxDay = 0;
      if (valid.length) {
        const hValid = valid.filter(t => t.budget.act_hotel > 0);
        const hNights = hValid.reduce((s, t) => s + Math.max(t.nights || 1, 1), 0);
        const hSum = hValid.reduce((s, t) => s + Number(t.budget.act_hotel || 0), 0);
        if (hNights) avgHotelNight = Math.round(hSum / hNights);
        const lValid = valid.filter(t => t.budget.act_local > 0);
        const pDays = lValid.reduce((s, t) => s + Math.max((t.pax || 2) * (t.days || 5), 1), 0);
        const lSum = lValid.reduce((s, t) => s + Number(t.budget.act_local || 0), 0);
        if (pDays) avgLocalPaxDay = Math.round(lSum / pDays);
      }
      bar.innerHTML = `
        <div><div class="kpi-eyebrow">ARCHIVE・典藏旅程總覽</div><strong class="nums" style="font-size:1.02rem;">${TRAVELOGUES.length} 趟（日本 ${jpTrips.length}・海外 ${ovTrips.length}・國內 ${twTrips.length}）</strong></div>
        <div><div class="kpi-eyebrow">JAPAN HOTEL・海外實付每晚均價</div><strong class="nums" style="font-size:1.02rem;color:var(--teal);">${avgHotelNight ? fmt(avgHotelNight) : "-"}</strong> <span style="color:var(--muted);font-size:0.7rem;">(基準 $3-5K)</span></div>
        <div><div class="kpi-eyebrow">JAPAN LOCAL・海外當地均/人/日</div><strong class="nums" style="font-size:1.02rem;color:var(--sand);">${avgLocalPaxDay ? fmt(avgLocalPaxDay) : "-"}</strong> <span style="color:var(--muted);font-size:0.7rem;">(日本估 $1,500)</span></div>
        <div><div class="kpi-eyebrow">MEMORY BANK・回訪／待補完</div><strong class="nums" style="font-size:1.02rem;">★ ${revisitCnt} ・ ◎ ${nextCnt}</strong></div>
      `;
      updateJournalStorageMeter();
    }

    function selectJournalTrip(id) {
      ACTIVE_JOURNAL_ID = id;
      JOURNAL_MEM_FILTER = "ALL";
      JOURNAL_PHOTO_LIMIT = PHOTO_PAGE_STEP;
      JOURNAL_PHOTO_DAY = "ALL";
      renderJournalAll();
      if (window.innerWidth <= 960) {
        const reader = document.getElementById("jnReader");
        if (reader) {
          requestAnimationFrame(() => {
            reader.scrollIntoView({ behavior: "smooth", block: "start" });
          });
        }
      }
    }

    function scrollJournalToList() {
      const topBar = document.querySelector("#journalShell .jn-topbar") || document.getElementById("journalShell");
      if (topBar) {
        requestAnimationFrame(() => {
          topBar.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
    }

    function setJournalPhotoDay(dayVal) {
      JOURNAL_PHOTO_DAY = dayVal;
      JOURNAL_PHOTO_LIMIT = PHOTO_PAGE_STEP;
      renderJournalReader();
    }

    function loadMoreJournalPhotos(allFlag) {
      const t = TRAVELOGUES.find(x => x.id === ACTIVE_JOURNAL_ID);
      if (!t) return;
      JOURNAL_PHOTO_LIMIT = allFlag ? (t.photos || []).length : (JOURNAL_PHOTO_LIMIT + 36);
      renderJournalReader();
    }

    function setJournalMemFilter(tag) {
      JOURNAL_MEM_FILTER = tag;
      renderJournalReader();
    }

    function renderJournalAll() {
      renderJournalCalibration();
      const fReg = document.getElementById("jnFilterRegion")?.value || "ALL";
      const fParty = document.getElementById("jnFilterParty")?.value || "ALL";
      const list = TRAVELOGUES.filter(t =>
        (fReg === "ALL" || (t.region || "jp") === fReg) &&
        (fParty === "ALL" || String(t.party_type || "").includes(fParty))
      );
      const listEl = document.getElementById("jnTripList");
      if (!list.length) {
        listEl.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);">此篩選條件下無遊記紀錄</div>`;
        document.getElementById("jnReader").innerHTML = "";
        return;
      }
      if (!list.some(t => t.id === ACTIVE_JOURNAL_ID)) ACTIVE_JOURNAL_ID = list[0].id;
      listEl.innerHTML = list.map(t => {
        const b = t.budget || {};
        const actTot = (b.act_flight || 0) + (b.act_hotel || 0) + (b.act_local || 0);
        const revN = (t.memories || []).filter(m => m.tag === "revisit").length;
        const phN = (t.photos || []).length;
        const regLbl = t.region === "tw" ? "台灣" : (t.region === "overseas" ? "海外" : "日本");
        const regCls = t.region === "tw" ? "b-b" : (t.region === "overseas" ? "b-grad" : "b-a");
        return `<div class="jn-trip-card th-${t.theme || 'onsen_zen'} ${t.id === ACTIVE_JOURNAL_ID ? 'active' : ''}" onclick="selectJournalTrip('${escapeHtml(t.id)}')">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <div style="display:flex;gap:4px;align-items:center;">
              <span class="badge ${regCls}">${regLbl}</span>
              <span class="badge b-window">${t.party_type || (t.pax + "人行")}</span>
            </div>
            <span class="nums" style="font-size:0.73rem;color:var(--muted);">${t.dates}</span>
          </div>
          <div class="serif" style="font-size:1.0rem;font-weight:700;margin:5px 0 3px;">${escapeHtml(t.title)}${/待補城市/.test(t.title || "") ? ' <span class="badge-pending" title="尚未補上實際城市，待補後再更新">待補城市</span>' : ""}</div>
          <div style="font-size:0.74rem;color:var(--ink-soft);">${t.flight_note || t.city_zh}</div>
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:6px;padding-top:6px;border-top:1px dashed var(--border);font-size:0.73rem;">
            <span class="nums" style="color:var(--teal);font-weight:700;">實花 ${actTot ? fmt(actTot) : "可補登"}</span>
            <span style="color:var(--muted);">${phN ? `相片 ${phN} ・ ` : ""}★ ${revN} ・ ${t.days}天</span>
          </div>
        </div>`;
      }).join("");
      renderJournalReader();
    }

    function renderJournalReader() {
      const el = document.getElementById("jnReader");
      const t = TRAVELOGUES.find(x => x.id === ACTIVE_JOURNAL_ID);
      if (!el || !t) return;
      const b = t.budget || {};
      const estTot = (b.est_flight || 0) + (b.est_hotel || 0) + (b.est_local || 0);
      const actTot = (b.act_flight || 0) + (b.act_hotel || 0) + (b.act_local || 0);
      const diffTot = actTot - estTot;
      const diffTxt = estTot ? `${diffTot <= 0 ? "省 " + fmtShort(Math.abs(diffTot)) : "超 " + fmtShort(diffTot)}` : "-";

      const mems = (t.memories || []).filter(m => JOURNAL_MEM_FILTER === "ALL" || m.tag === JOURNAL_MEM_FILTER);
      const tagMap = { revisit: ["★ 必回訪", "tag-revisit"], avoid: ["✕ 踩雷避開", "tag-avoid"], next: ["◎ 下次補完", "tag-next"] };

      const photos = t.photos || [];
      const photoDays = [...new Set(photos.map(p => p.day).filter(Boolean))];
      const indexedPhotos = photos.map((ph, pi) => ({ ph, pi })).filter(x => JOURNAL_PHOTO_DAY === "ALL" || x.ph.day === JOURNAL_PHOTO_DAY);
      const visiblePhotos = indexedPhotos.slice(0, JOURNAL_PHOTO_LIMIT);
      const hasMorePhotos = indexedPhotos.length > visiblePhotos.length;
      const countLabel = photos.length
        ? `${photos.length} 張相片`
        : (t.photo_total_hint ? `待匯入約 ${t.photo_total_hint} 張` : `0 / ${INLINE_PHOTO_CAP} 精選`);
      const dayChipsHtml = photoDays.length > 1
        ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:9px;">
            <button class="btn ${JOURNAL_PHOTO_DAY === 'ALL' ? 'active' : ''}" style="padding:2px 8px;font-size:0.7rem;" onclick="setJournalPhotoDay('ALL')">全部 (${photos.length})</button>
            ${photoDays.map(d => `<button class="btn ${JOURNAL_PHOTO_DAY === d ? 'active' : ''}" style="padding:2px 8px;font-size:0.7rem;" onclick="setJournalPhotoDay('${d}')">${d}</button>`).join("")}
          </div>`
        : "";
      const photoGalleryHtml = `
        <div class="jn-photo-sec">
          <div class="jn-photo-head">
            <div>
              <strong style="font-size:0.83rem;">旅途相簿（支援精選內建 ＋ ./photos/ 大量匯入）</strong>
              <span class="badge b-window nums" style="margin-left:5px;">${countLabel}</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn active" style="padding:3px 10px;font-size:0.73rem;" onclick="triggerJournalPhotoUpload('${t.id}')">＋ 挑選精選照 (WebP)</button>
              <button class="btn" style="padding:3px 9px;font-size:0.73rem;" onclick="editJournalAlbum('${t.id}')">相簿連結／./photos/</button>
            </div>
          </div>
          ${dayChipsHtml}
          ${visiblePhotos.length ? `
            <div class="jn-photo-grid">
              ${visiblePhotos.map(({ ph, pi }) => `
                <div class="jn-photo-card" onclick="openPhotoLightbox('${t.id}', ${pi})">
                  <img src="${escapeHtml(ph.src)}" alt="${escapeHtml(ph.caption || t.title)}" loading="lazy" />
                  ${ph.day ? `<span class="jn-photo-kb nums" style="left:5px;right:auto;background:rgba(36,89,83,0.86);">${ph.day}</span>` : ""}
                  ${ph.kb ? `<span class="jn-photo-kb nums">${ph.kb}KB</span>` : ""}
                  <div class="jn-photo-cap">${escapeHtml(ph.caption || `照片 #${pi + 1}`)}</div>
                </div>
              `).join("")}
            </div>
            ${hasMorePhotos ? `
              <div style="display:flex;justify-content:center;gap:8px;margin-top:10px;flex-wrap:wrap;">
                <button class="btn active" style="font-size:0.74rem;" onclick="loadMoreJournalPhotos(false)">載入更多（目前已顯示 ${visiblePhotos.length} / ${indexedPhotos.length} 張）</button>
                <button class="btn" style="font-size:0.74rem;" onclick="loadMoreJournalPhotos(true)">一次展開全部 ${indexedPhotos.length} 張</button>
              </div>
            ` : ""}
          ` : `
            <div class="jn-photo-empty" onclick="triggerJournalPhotoUpload('${t.id}')">
              ${t.photo_total_hint
                ? `本趟共有 ${t.photo_total_hint} 張照片！可點擊先挑 8–12 張精選照直接內建，或於電腦跑 pack_trip_photos.py 一次將 380 張全轉輕量 WebP 放進 ./photos/${t.id}/ 無上限瀏覽。`
                : "點擊直接從手機或電腦挑選相片（自動縮圖轉輕量 WebP 約 40–80 KB/張，內建存於 IndexedDB 並可隨 travelogues.json 同步）"}
            </div>
          `}
          <div class="jn-photo-status" id="jnPhotoStatus"></div>
        </div>
      `;

      el.innerHTML = `
        <div class="jn-reader-head">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
            <div>
              <div style="font-size:0.7rem;letter-spacing:0.16em;color:#D2B892;font-weight:700;">TRAVELOGUE ・ ${t.dates} ・ ${t.pax} 人 ${t.days} 天</div>
              <h2 class="serif" style="margin:4px 0 4px;font-size:1.34rem;">${escapeHtml(t.title)}</h2>
              <div style="font-size:0.8rem;color:#D8D2C7;">${escapeHtml(t.flight_note || "")}</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn jn-back-list-btn" onclick="scrollJournalToList()">← 返回列表</button>
              <button class="btn" onclick="editJournalMeta('${t.id}')">✎ 編輯基本資料</button>
              ${t.album_url ? `<a class="btn" style="text-decoration:none;" href="${t.album_url}" target="_blank" rel="noopener">Google 相簿 ↗</a>` : ""}
              <button class="btn" onclick="printJournalPdf('${t.id}')">列印遊記 PDF</button>
            </div>
          </div>
        </div>
        <div class="jn-reader-body">
          <p style="margin:0 0 10px;font-size:0.86rem;color:var(--ink-soft);">${escapeHtml(t.summary || "")}</p>
          ${photoGalleryHtml}

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap;">
            <span style="font-size:0.8rem;font-weight:700;color:var(--ink);">行前預估 vs 實際花費對照（${actTot ? `人均實花 ${fmt(Math.round(actTot / Math.max(t.pax || 1, 1)))}` : "實花尚未填寫，可點右側補登"}）</span>
            <button class="btn" style="padding:2px 9px;font-size:0.71rem;" onclick="editJournalBudget('${t.id}')">✎ 編輯實花金額</button>
          </div>
          <table class="jn-budget-table nums">
            <thead><tr><th>項目</th><th>行前預估</th><th>實際花費</th><th>差異</th></tr></thead>
            <tbody>
              <tr><td>機票／交通總額</td><td>${fmt(b.est_flight)}</td><td><strong>${fmt(b.act_flight)}</strong></td><td>${b.est_flight ? fmtShort((b.act_flight || 0) - b.est_flight) : "-"}</td></tr>
              <tr><td>住宿總額 (${t.nights || 1}晚)</td><td>${fmt(b.est_hotel)}</td><td><strong>${fmt(b.act_hotel)}</strong></td><td>${b.est_hotel ? fmtShort((b.act_hotel || 0) - b.est_hotel) : "-"}</td></tr>
              <tr><td>當地租車餐飲雜支</td><td>${fmt(b.est_local)}</td><td><strong>${fmt(b.act_local)}</strong></td><td>${b.est_local ? fmtShort((b.act_local || 0) - b.est_local) : "-"}</td></tr>
              <tr style="background:var(--bg-subtle);font-weight:700;"><td>整趟總計</td><td>${fmt(estTot)}</td><td style="color:var(--teal);">${fmt(actTot)}</td><td>${diffTxt}</td></tr>
            </tbody>
          </table>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:14px 0 6px;flex-wrap:wrap;">
            <strong style="font-size:0.84rem;">旅宿實住評價</strong>
            <button class="btn" style="padding:3px 9px;font-size:0.72rem;" onclick="openAddStayModal('${t.id}')">＋ 新增實住飯店</button>
          </div>
          ${(t.stays || []).length ? `
            <div class="jn-mem-grid">${t.stays.map(s => {
              const [lbl, cls] = tagMap[s.verdict] || tagMap.revisit;
              return `<div class="jn-mem-card"><div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:3px;"><strong>${escapeHtml(s.name)}</strong><span class="badge ${cls}">${lbl}</span></div><div style="color:var(--ink-soft);font-size:0.74rem;">${escapeHtml(s.note || "")}</div></div>`;
            }).join("")}</div>
          ` : '<div style="font-size:0.75rem;color:var(--muted);">尚無實住飯店筆記，可點右上角「＋ 新增實住飯店」補登</div>'}

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:16px 0 6px;flex-wrap:wrap;">
            <strong style="font-size:0.84rem;">回訪記憶庫（反哺下次找票與行程）</strong>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              ${[["ALL","全部"],["revisit","★ 必回訪"],["avoid","✕ 踩雷避開"],["next","◎ 下次補完"]].map(([k, lb]) =>
                `<button class="btn ${JOURNAL_MEM_FILTER === k ? 'active' : ''}" style="padding:3px 9px;font-size:0.72rem;" onclick="setJournalMemFilter('${k}')">${lb}</button>`
              ).join("")}
              <button class="btn" style="padding:3px 9px;font-size:0.72rem;" onclick="openAddMemoryModal('${t.id}')">＋ 新增記憶</button>
            </div>
          </div>
          <div class="jn-mem-grid">${mems.map(m => {
            const [lbl, cls] = tagMap[m.tag] || tagMap.revisit;
            return `<div class="jn-mem-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;margin-bottom:3px;">
                <span class="badge b-window">${escapeHtml(m.cat || "紀錄")}</span>
                <span class="badge ${cls}">${lbl}</span>
              </div>
              <div style="font-weight:700;margin-bottom:2px;">${escapeHtml(m.name)}</div>
              <div style="color:var(--ink-soft);font-size:0.74rem;">${escapeHtml(m.note || "")}</div>
            </div>`;
          }).join("") || '<div style="font-size:0.76rem;color:var(--muted);">此篩選下尚無記憶項目</div>'}</div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:16px 0 8px;flex-wrap:wrap;">
            <strong style="font-size:0.84rem;">每日足跡摘要</strong>
            <button class="btn" style="padding:3px 9px;font-size:0.72rem;" onclick="openAddDailyLogModal('${t.id}')">＋ 新增每日足跡</button>
          </div>
          <div class="day-list">${(t.daily_logs || []).map(d => `
            <div class="day-row">
              <div class="day-badge nums">${d.day}</div>
              <div><div class="day-title">${escapeHtml(d.title)}</div><div class="day-plan">${escapeHtml(d.note || "")}</div></div>
            </div>
          `).join("")}</div>
        </div>
      `;
    }

    function editJournalMeta(tripId) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      if (!t) return;
      openStudioModal(`編輯遊記基本資料｜${t.title.slice(0, 14)}`, `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <input class="st-input" id="mEMTitle" placeholder="旅程標題" value="${escapeHtml(t.title)}" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <input class="st-input" id="mEMDates" placeholder="日期（YYYY-MM-DD ~ YYYY-MM-DD）" value="${escapeHtml(t.dates)}" />
            <input class="st-input" id="mEMCity" placeholder="城市／地區" value="${escapeHtml(t.city_zh)}" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
            <select class="st-input" id="mEMReg">
              <option value="jp" ${(t.region || "jp") === "jp" ? "selected" : ""}>日本自由行</option>
              <option value="overseas" ${t.region === "overseas" ? "selected" : ""}>關島／海外</option>
              <option value="tw" ${t.region === "tw" ? "selected" : ""}>台灣國內行</option>
            </select>
            <input class="st-input nums" type="number" id="mEMPax" placeholder="人數" value="${Number(t.pax) || 2}" />
            <input class="st-input nums" type="number" id="mEMDays" placeholder="天數" value="${Number(t.days) || 5}" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <input class="st-input" id="mEMParty" placeholder="同行型態（例：全家5人行）" value="${escapeHtml(t.party_type)}" />
            <input class="st-input" id="mEMKeys" placeholder="連動航線碼（例：NRT, TPE_FUK）" value="${escapeHtml((t.route_keys || []).join(", "))}" />
          </div>
          <input class="st-input" id="mEMFlight" placeholder="航班／交通備註" value="${escapeHtml(t.flight_note)}" />
          <textarea class="st-input" id="mEMSum" rows="3" placeholder="旅程總結">${escapeHtml(t.summary)}</textarea>
          <button class="st-btn-main" data-act="jn-save-meta" data-id="${escapeHtml(tripId)}">儲存基本資料</button>
          <button class="st-m-btn del" style="padding:7px;" data-act="jn-del-trip" data-id="${escapeHtml(tripId)}">刪除此篇遊記</button>
        </div>
      `);
    }

    function saveJournalMeta(tripId) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      if (!t) return;
      const days = Math.max(Number(document.getElementById("mEMDays").value) || 1, 1);
      t.title = document.getElementById("mEMTitle").value.trim() || t.title;
      t.dates = document.getElementById("mEMDates").value.trim() || t.dates;
      t.city_zh = document.getElementById("mEMCity").value.trim() || t.city_zh;
      t.region = document.getElementById("mEMReg").value || "jp";
      t.pax = Math.max(Number(document.getElementById("mEMPax").value) || 1, 1);
      t.days = days;
      t.nights = Math.max(days - 1, 0);
      t.party_type = document.getElementById("mEMParty").value.trim() || t.party_type;
      t.route_keys = (document.getElementById("mEMKeys").value || "").toUpperCase().split(/[,\s]+/).filter(Boolean);
      t.flight_note = document.getElementById("mEMFlight").value.trim();
      t.summary = document.getElementById("mEMSum").value.trim();
      t._userEdited = true;
      TRAVELOGUES.sort((a, b) => String(b.dates || "").localeCompare(String(a.dates || "")));
      saveTraveloguesLocal();
      closeStudioModal();
      renderJournalAll();
      renderInspectorFootprintRef();
    }

    function deleteJournalTrip(tripId) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      if (!t) return;
      if (!confirm(`確定要從遊記典藏館移除「${t.title}」嗎？`)) return;
      TRAVELOGUES = TRAVELOGUES.filter(x => x.id !== tripId);
      ACTIVE_JOURNAL_ID = TRAVELOGUES[0]?.id || null;
      saveTraveloguesLocal();
      closeStudioModal();
      renderJournalAll();
      renderInspectorFootprintRef();
    }

    function openAddStayModal(tripId) {
      openStudioModal("新增實住飯店／民宿評價", `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <input class="st-input" id="mStHName" placeholder="飯店或民宿名稱" />
          <select class="st-input" id="mStHVer"><option value="revisit">★ 必回訪</option><option value="next">◎ 下次試試</option><option value="avoid">✕ 踩雷避開</option></select>
          <input class="st-input" id="mStHNote" placeholder="實住心得、房價或地點評價" />
          <button class="st-btn-main" onclick="saveNewStay('${tripId}')">加入實住紀錄</button>
        </div>
      `);
    }

    function saveNewStay(tripId) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      const name = document.getElementById("mStHName").value.trim();
      if (!t || !name) return;
      t._userEdited = true;
      (t.stays = t.stays || []).unshift({
        name,
        verdict: document.getElementById("mStHVer").value,
        note: document.getElementById("mStHNote").value.trim()
      });
      saveTraveloguesLocal();
      closeStudioModal();
      renderJournalReader();
    }

    function openAddDailyLogModal(tripId) {
      openStudioModal("新增每日足跡摘要", `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <input class="st-input" id="mDLDay" placeholder="天數標籤（例：Day 2 或 04/17）" />
          <input class="st-input" id="mDLTitle" placeholder="當日主題標題" />
          <textarea class="st-input" id="mDLNote" rows="3" placeholder="走訪景點、餐廳與回憶筆記"></textarea>
          <button class="st-btn-main" onclick="saveNewDailyLog('${tripId}')">加入每日足跡</button>
        </div>
      `);
    }

    function saveNewDailyLog(tripId) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      const title = document.getElementById("mDLTitle").value.trim();
      if (!t || !title) return;
      t._userEdited = true;
      (t.daily_logs = t.daily_logs || []).push({
        day: document.getElementById("mDLDay").value.trim() || `Day ${(t.daily_logs || []).length + 1}`,
        title,
        note: document.getElementById("mDLNote").value.trim()
      });
      saveTraveloguesLocal();
      closeStudioModal();
      renderJournalReader();
    }

    function editJournalBudget(tripId) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      if (!t) return;
      const b = t.budget || {};
      openStudioModal(`編輯實花帳單｜${escapeHtml(t.title)}`, `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label style="font-size:0.72rem;">機票預估<input class="st-input nums" type="number" id="mBEstF" value="${b.est_flight || 0}" /></label>
            <label style="font-size:0.72rem;">機票實花<input class="st-input nums" type="number" id="mBActF" value="${b.act_flight || 0}" /></label>
            <label style="font-size:0.72rem;">住宿預估<input class="st-input nums" type="number" id="mBEstH" value="${b.est_hotel || 0}" /></label>
            <label style="font-size:0.72rem;">住宿實花<input class="st-input nums" type="number" id="mBActH" value="${b.act_hotel || 0}" /></label>
            <label style="font-size:0.72rem;">當地預估<input class="st-input nums" type="number" id="mBEstL" value="${b.est_local || 0}" /></label>
            <label style="font-size:0.72rem;">當地實花<input class="st-input nums" type="number" id="mBActL" value="${b.act_local || 0}" /></label>
          </div>
          <button class="st-btn-main" onclick="saveJournalBudget('${tripId}')">儲存實花紀錄</button>
        </div>
      `);
    }

    function saveJournalBudget(tripId) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      if (!t) return;
      t._userEdited = true;
      t.budget = {
        est_flight: Number(document.getElementById("mBEstF").value) || 0,
        act_flight: Number(document.getElementById("mBActF").value) || 0,
        est_hotel: Number(document.getElementById("mBEstH").value) || 0,
        act_hotel: Number(document.getElementById("mBActH").value) || 0,
        est_local: Number(document.getElementById("mBEstL").value) || 0,
        act_local: Number(document.getElementById("mBActL").value) || 0
      };
      saveTraveloguesLocal();
      closeStudioModal();
      renderJournalAll();
      renderInspectorFootprintRef();
    }

    function editJournalAlbum(tripId) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      if (!t) return;
      openStudioModal("外部相簿連結 ／ 專案 ./photos/ 路徑", `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <input class="st-input" id="mJnAlb" placeholder="選填：Google Photos 完整相簿連結" value="${t.album_url || ""}" />
          <input class="st-input" id="mJnRelPath" placeholder="選填：新增專案相片路徑（例：./photos/2026_10_kkj/01.webp）" />
          <input class="st-input" id="mJnRelCap" placeholder="選填：這張相片的簡短註解" />
          <div style="font-size:0.71rem;color:var(--muted);">提示：日常新增相片直接點「＋從裝置選相片」最省事，會自動轉成輕量 WebP 內建儲存。</div>
          <button class="st-btn-main" onclick="saveJournalAlbum('${tripId}')">儲存設定</button>
        </div>
      `);
    }

    function saveJournalAlbum(tripId) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      if (!t) return;
      t.album_url = document.getElementById("mJnAlb").value.trim();
      const rel = document.getElementById("mJnRelPath").value.trim();
      if (rel) {
        t.photos = t.photos || [];
        t.photos.push({
          id: "ph_rel_" + Date.now(),
          src: rel,
          caption: document.getElementById("mJnRelCap").value.trim() || rel.split("/").pop(),
          kb: 0
        });
      }
      saveTraveloguesLocal();
      closeStudioModal();
      renderJournalReader();
    }

    function openAddMemoryModal(tripId) {
      openStudioModal("新增回訪記憶標籤", `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <select class="st-input" id="mMemCat"><option>餐桌</option><option>住宿</option><option>採買選物</option><option>景點</option><option>交通</option></select>
            <select class="st-input" id="mMemTag"><option value="revisit">★ 必回訪</option><option value="next">◎ 下次補完</option><option value="avoid">✕ 踩雷避開</option></select>
          </div>
          <input class="st-input" id="mMemName" placeholder="地點／餐廳／伴手名稱" />
          <input class="st-input" id="mMemNote" placeholder="實測心得或避雷提醒" />
          <button class="st-btn-main" onclick="saveNewMemory('${tripId}')">加入記憶庫</button>
        </div>
      `);
    }

    function saveNewMemory(tripId) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      const name = document.getElementById("mMemName").value.trim();
      if (!t || !name) return;
      t._userEdited = true;
      (t.memories = t.memories || []).unshift({
        cat: document.getElementById("mMemCat").value,
        tag: document.getElementById("mMemTag").value,
        name,
        note: document.getElementById("mMemNote").value.trim()
      });
      saveTraveloguesLocal();
      closeStudioModal();
      renderJournalAll();
      renderInspectorFootprintRef();
    }

    function openAddJournalModal() {
      openStudioModal("新增一趟家族遊記", `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <input class="st-input" id="mNJTitle" placeholder="標題（例：2027 東京迪士尼 6 日母女圓夢行）" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <input class="st-input" id="mNJDates" placeholder="日期（例：2027-05-16 ~ 2027-05-21）" />
            <input class="st-input" id="mNJCity" placeholder="城市（例：東京）" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
            <select class="st-input" id="mNJReg"><option value="jp">日本自由行</option><option value="overseas">關島／海外長程</option><option value="tw">台灣國內行</option></select>
            <input class="st-input" type="number" id="mNJPax" placeholder="人數" value="2" />
            <input class="st-input" type="number" id="mNJDays" placeholder="天數" value="5" />
          </div>
          <input class="st-input" id="mNJKeys" placeholder="連動航線碼（選填，如 NRT, NGO）" value="NRT" />
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
            <input class="st-input" type="number" id="mNJFl" placeholder="實花機票$" value="0" />
            <input class="st-input" type="number" id="mNJHo" placeholder="實花住宿$" value="0" />
            <input class="st-input" type="number" id="mNJLo" placeholder="實花當地$" value="0" />
          </div>
          <input class="st-input" id="mNJSum" placeholder="一句話旅程總結" />
          <button class="st-btn-main" onclick="saveNewJournal()">建立遊記</button>
        </div>
      `);
    }

    function saveNewJournal() {
      const title = document.getElementById("mNJTitle").value.trim();
      if (!title) return;
      const days = Math.max(Number(document.getElementById("mNJDays").value) || 5, 1);
      const pax = Math.max(Number(document.getElementById("mNJPax").value) || 2, 1);
      const reg = document.getElementById("mNJReg").value || "jp";
      const keys = (document.getElementById("mNJKeys").value || "").toUpperCase().split(/[,\s]+/).filter(Boolean);
      const trip = {
        id: "trip_" + Date.now(),
        title,
        dates: document.getElementById("mNJDates").value.trim() || new Date().toISOString().slice(0, 10),
        days, nights: Math.max(days - 1, 1), pax,
        party_type: reg === "tw" ? "國內家族行" : (pax >= 4 ? `全家${pax}人行` : "雙人慢旅"),
        theme: reg === "tw" ? "storybook" : "onsen_zen",
        city_zh: document.getElementById("mNJCity").value.trim() || title.slice(0, 4),
        route_keys: reg === "tw" ? [] : keys,
        region: reg,
        flight_note: "",
        album_url: "",
        thumbs: [],
        photos: [],
        summary: document.getElementById("mNJSum").value.trim(),
        budget: {
          est_flight: 0, act_flight: Number(document.getElementById("mNJFl").value) || 0,
          est_hotel: 0, act_hotel: Number(document.getElementById("mNJHo").value) || 0,
          est_local: 0, act_local: Number(document.getElementById("mNJLo").value) || 0
        },
        stays: [], memories: [], daily_logs: []
      };
      TRAVELOGUES.unshift(trip);
      ACTIVE_JOURNAL_ID = trip.id;
      saveTraveloguesLocal();
      closeStudioModal();
      renderJournalAll();
    }

    function archiveStudioToJournal() {
      if (!STUDIO_STATE) return;
      const city = CURATION?.cities?.[STUDIO_CITY];
      const st = STUDIO_STATE;
      const days = st.days || [];
      let actFlight = 0, actHotel = 0, actLocal = 0;
      (st.expenses || []).forEach(e => {
        const twd = Math.round(Number(e.amount || 0) * getStudioFxToTwd(e.curr));
        if (e.cat === "住宿") actHotel += twd;
        else if (e.cat === "交通" && /機票|航空|虎航|星宇|華航|長榮|星悅|越捷|flight/i.test(e.title || "")) actFlight += twd;
        else actLocal += twd;
      });
      const rMatch = (DASH?.routes || []).find(x => x.key === STUDIO_CITY);
      const rPkg = rMatch ? calcRoutePackage(rMatch, true) : null;
      const estFlight = rPkg ? Math.round(rPkg.flightTotal) : 0;
      const estHotel = rPkg ? Math.round(rPkg.hotelTotal) : 0;
      const estLocal = rPkg ? Math.round(rPkg.local.total) : 0;
      const staysSeen = [...new Set(days.map(d => d.stay).filter(s => s && !s.includes("溫暖的家")))];
      const trip = {
        id: "trip_arc_" + Date.now(),
        title: `${st.tripTitle || city?.city_zh}（結案遊記）`,
        dates: `${st.depDate || "2027-05-16"}（共 ${days.length} 天）`,
        days: days.length || 5,
        nights: Math.max((days.length || 5) - 1, 1),
        pax: PAX || 2,
        party_type: (PAX || 2) >= 4 ? `全家${PAX}人行` : "雙人慢旅",
        theme: st.theme || "onsen_zen",
        city_zh: city?.city_zh || STUDIO_CITY,
        route_keys: [STUDIO_CITY],
        region: rMatch?.region === "sea" ? "overseas" : "jp",
        flight_note: city?.studio?.flight_note || "",
        album_url: "",
        thumbs: [],
        photos: [],
        summary: st.tripSub || "由 5 分頁互動行程手冊一鍵封存轉入，已自動回填行前預估 vs 實際花費，可繼續上傳精選相片與補充實住評價。",
        budget: { est_flight: estFlight, act_flight: actFlight, est_hotel: estHotel, act_hotel: actHotel, est_local: estLocal, act_local: actLocal },
        stays: staysSeen.map(s => ({ name: s, verdict: "revisit", note: "由行程手冊自動帶入" })),
        memories: (st.wishlist || []).slice(0, 6).map(w => ({ cat: w.cat || "景點", name: w.title, tag: "revisit", note: w.note || "" })),
        daily_logs: days.map(d => ({
          day: d.label,
          title: d.title,
          note: (d.items || []).filter(i => i.type === "spot").map(i => i.name).join(" ➔ ")
        }))
      };
      TRAVELOGUES.unshift(trip);
      ACTIVE_JOURNAL_ID = trip.id;
      saveTraveloguesLocal();
      switchAppMode("journal");
      showToast("已將本次行程與記帳一鍵封存為新遊記！可立即上傳旅途相片並點「匯出同步檔」保存至倉庫。");
    }

    function exportTraveloguesJson() {
      const payload = { schema_version: 6.4, updated_at: new Date().toISOString().slice(0, 10), trips: TRAVELOGUES };
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
      a.download = "travelogues.json";
      a.click();
    }

    function importTraveloguesJson(ev) {
      const file = ev.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          const arr = Array.isArray(parsed) ? parsed : parsed?.trips;
          if (Array.isArray(arr) && arr.length) {
            TRAVELOGUES = arr.map(normalizeTripPhotos);
            ACTIVE_JOURNAL_ID = TRAVELOGUES[0].id;
            saveTraveloguesLocal();
            renderJournalAll();
            showToast(`已成功匯入 ${TRAVELOGUES.length} 篇家族遊記（含內建相片）！`);
          }
        } catch (_) { showToast("travelogues.json 格式錯誤"); }
      };
      reader.readAsText(file);
      ev.target.value = "";
    }

    function printJournalPdf(tripId) {
      const t = TRAVELOGUES.find(x => x.id === tripId);
      if (!t) return;
      const b = t.budget || {};
      const actTot = (b.act_flight || 0) + (b.act_hotel || 0) + (b.act_local || 0);
      const photosHtml = (t.photos || []).length
        ? `<div class="pz-sec"><div class="pz-h">精選旅途相片</div><div class="pz-photo-grid">${t.photos.slice(0, 6).map(p => `<div><img src="${p.src}" /><div style="font-size:7.5pt;color:#555;margin-top:2px;">${escapeHtml(p.caption || "")}</div></div>`).join("")}</div></div>`
        : "";
      const memRows = (t.memories || []).map(m =>
        `<tr><td>${escapeHtml(m.cat)}</td><td><strong>${escapeHtml(m.name)}</strong></td><td>${m.tag === "revisit" ? "★ 必回訪" : (m.tag === "avoid" ? "✕ 避開" : "◎ 下次補完")}</td><td>${escapeHtml(m.note || "")}</td></tr>`
      ).join("");
      const dayRows = (t.daily_logs || []).map(d =>
        `<div class="pz-day"><strong>${d.day}｜${escapeHtml(d.title)}</strong><div style="font-size:9pt;margin-top:3px;color:#444;">${escapeHtml(d.note || "")}</div></div>`
      ).join("");
      document.getElementById("printZineSheet").innerHTML = `
        <div class="pz-cover">
          <div style="font-size:8.5pt;letter-spacing:0.16em;color:#8C6B43;font-weight:700;">FAMILY TRAVELOGUE ARCHIVE v7.2</div>
          <h1 style="margin:4px 0;font-family:'Noto Serif TC',serif;font-size:18pt;">${escapeHtml(t.title)}</h1>
          <div style="font-size:9.5pt;color:#444;">${t.dates} ・ ${t.pax} 人 ${t.days} 天 ・ ${escapeHtml(t.flight_note || "")}</div>
          <div style="font-size:9pt;color:#245953;margin-top:6px;font-weight:700;">總實花：${actTot ? fmt(actTot) : "未填"}（機 ${fmt(b.act_flight)}｜宿 ${fmt(b.act_hotel)}｜當地 ${fmt(b.act_local)}）</div>
        </div>
        ${photosHtml}
        <div class="pz-sec"><div class="pz-h">一、旅程總覽與每日足跡</div><p style="font-size:9.5pt;">${escapeHtml(t.summary || "")}</p>${dayRows}</div>
        <div class="pz-sec"><div class="pz-h">二、回訪記憶庫（必回訪・踩雷避開・下次補完）</div>
          <table class="pz-table"><thead><tr><th>類別</th><th>名稱</th><th>標籤</th><th>心得筆記</th></tr></thead><tbody>${memRows}</tbody></table>
        </div>
      `;
      setTimeout(() => window.print(), 120);
    }


    const V7_BAG_KEY = "rmq_v7_sake_bag";

    let ATLAS_LAYER = "sake"; // sake | flight | footprint
    let SAKE_REGION = "kyushu";
    let SAKE_FLAVOR = "ALL";
    let SAKE_BAG = [];
    try { SAKE_BAG = JSON.parse(localStorage.getItem(V7_BAG_KEY) || "[]") || []; } catch (_) { SAKE_BAG = []; }

    let SAKE_ATLAS_REGIONS = [
      { id: "kyushu", label: "九州・沖繩", sub: "熊本・大分・福岡・佐賀・鹿兒島・沖繩", routes: ["KMJ", "TPE_KKJ", "TPE_OIT", "TPE_FUK", "TPE_HSG", "TPE_KMI", "OKA", "TPE_ISG"], fpKeys: ["鹿兒島", "指宿", "九州", "福岡", "熊本", "北九州", "小倉", "別府", "由布院", "沖繩", "那霸"] },
      { id: "chugoku", label: "中國地區", sub: "山口・廣島・島根・岡山・鳥取", routes: ["TPE_OKJ", "TPE_YGJ"], fpKeys: ["岡山", "境港", "倉敷", "山口", "廣島"] },
      { id: "shikoku", label: "四國地區", sub: "香川・高知・愛媛・德島", routes: ["TAK", "TPE_KCZ"], fpKeys: ["高松", "松山", "四國", "小豆島", "德島", "香川"] },
      { id: "kansai", label: "關西地區", sub: "三重・京都・奈良・兵庫・大阪", routes: ["TPE_KIX"], fpKeys: ["京都", "大阪", "神戶", "奈良", "京阪神", "甲子園"] },
      { id: "chubu", label: "中部・北陸", sub: "石川・長野・愛知・富山・福井・新潟", routes: ["NGO", "TPE_KMQ", "TPE_KIJ"], fpKeys: ["名古屋", "犬山", "金澤", "小松", "石川", "北陸"] },
      { id: "kanto", label: "關東地區", sub: "埼玉・千葉・群馬・東京・栃木・茨城", routes: ["NRT", "TPE_NRT", "TPE_HND", "TPE_IBR"], fpKeys: ["東京", "神樂坂", "橫濱", "舞濱", "銀座", "澀谷"] },
      { id: "tohoku", label: "東北地區", sub: "山形・秋田・宮城・福島・青森・岩手", routes: ["TPE_SDJ", "TPE_AXT", "TPE_HNA", "TPE_FKS"], fpKeys: ["青森", "奧入瀨", "東北", "仙台", "秋田", "山形"] },
      { id: "hokkaido", label: "北海道", sub: "旭川・札幌・函館・帶廣・洞爺湖", routes: ["CTS", "TPE_CTS", "TPE_HKD", "TPE_AKJ"], fpKeys: ["北海道", "洞爺湖", "函館", "旭川", "札幌", "富良野", "道東"] }
    ];

    let SAKE_ATLAS_ITEMS = [];

    // --- 1. Upgrade 4-Stage switchAppMode (radar / atlas / studio / journal) ---

    // --- 3. Interactive 1-Map 3-Layer Japan Atlas ---
    function setAtlasLayer(layer) {

      document.getElementById("alLayerTripkit")?.classList.toggle("active", layer === "tripkit");
      const tkPane = document.getElementById("saLayerTripkitPane");
      if (tkPane) tkPane.style.display = layer === "tripkit" ? "block" : "none";
    
      document.getElementById("alLayerInterest")?.classList.toggle("active", layer === "interest");
      const intPane = document.getElementById("saLayerInterestPane");
      if (intPane) intPane.style.display = layer === "interest" ? "block" : "none";
    
      ATLAS_LAYER = layer;
      document.getElementById("alLayerSake")?.classList.toggle("active", layer === "sake");
      document.getElementById("alLayerFlight")?.classList.toggle("active", layer === "flight");
      document.getElementById("alLayerFootprint")?.classList.toggle("active", layer === "footprint");
      document.getElementById("saLayerSakePane").style.display = layer === "sake" ? "block" : "none";
      document.getElementById("saLayerFlightPane").style.display = layer === "flight" ? "block" : "none";
      document.getElementById("saLayerFootprintPane").style.display = layer === "footprint" ? "block" : "none";
      renderSakeAtlas();
    }

    function selectSakeRegion(regId) {

      ATLAS_USER_PICKED_REG = true;
    
      if (ATLAS_LAYER === "interest" && INTEREST_TRACK === "NATIONWIDE") setInterestTrackFilter("ALL");
    
      SAKE_REGION = regId;
      if (SAKE_FLAVOR === "NATIONWIDE") setSakeFlavorFilter("ALL");
      renderSakeAtlas();
    }

    function setSakeFlavorFilter(bucket) {
      SAKE_FLAVOR = bucket;
      document.querySelectorAll("#saLayerSakePane .sa-toolbar .btn").forEach(b => {
        b.classList.toggle("active", b.dataset.sf === bucket);
      });
      renderSakeAtlasCards();
    }

    function getRegionFlights(regObj) {
      const rKeys = new Set(regObj.routes || []);
      const live = (DASH?.routes || []).filter(r => rKeys.has(r.key));
      const clr = (typeof getAllClearanceDeals === "function" ? getAllClearanceDeals() : []).filter(d => {
        const code = d.dest || "";
        return (regObj.routes || []).some(rk => rk.endsWith(code) && code.length === 3);
      });
      return { live, clr };
    }

    function getRegionFootprints(regObj) {
      const list = (typeof TRAVELOGUES !== "undefined" && TRAVELOGUES.length) ? TRAVELOGUES : FALLBACK_TRAVELOGUES;
      const kws = regObj.fpKeys || [];
      return list.filter(t => {
        if (t.region !== "jp") return false;
        const hay = `${t.title || ""} ${t.city_zh || ""} ${t.summary || ""}`;
        return kws.some(kw => hay.includes(kw));
      });
    }

    function renderSakeAtlas() {
      const regObj = SAKE_ATLAS_REGIONS.find(r => r.id === SAKE_REGION) || SAKE_ATLAS_REGIONS[0];
      const lbl = document.getElementById("saActiveRegionLabel");
      if (lbl) lbl.textContent = regObj.label;

      const mapTitle = document.getElementById("saMapTitle");
      const mapLegend = document.getElementById("saMapLegend");
      const topBadge = document.getElementById("alTopMetricBadge");

      // Update SVG zones based on active layer
      let visitedRegionCount = 0;
      const jpTripsTotal = ((typeof TRAVELOGUES !== "undefined" && TRAVELOGUES.length) ? TRAVELOGUES : FALLBACK_TRAVELOGUES).filter(t => t.region === "jp").length;

      SAKE_ATLAS_REGIONS.forEach(r => {
        const z = document.getElementById("mz-" + r.id);
        if (!z) return;
        z.classList.remove("active", "layer-s", "layer-a", "layer-visited", "layer-unvisited");
        if (r.id === SAKE_REGION) z.classList.add("active");

        if (ATLAS_LAYER === "flight") {
          const { live, clr } = getRegionFlights(r);
          if (live.some(x => x.grade === "S") || clr.length) z.classList.add("layer-s");
          else if (live.some(x => x.grade === "A")) z.classList.add("layer-a");
        } else if (ATLAS_LAYER === "footprint") {
          const fps = getRegionFootprints(r);
          if (fps.length) { z.classList.add("layer-visited"); visitedRegionCount += 1; }
          else z.classList.add("layer-unvisited");
        }
      });

      if (ATLAS_LAYER === "sake") {
        if (mapTitle) mapTitle.textContent = "日本 8 大產區・全國清酒風土圖";
        if (mapLegend) mapLegend.textContent = "點擊任一產區切換酒單；可篩選常溫托運或加入 1.5L 免稅行李酒單。";
        if (topBadge) topBadge.textContent = `✦ 全國 ${SAKE_ATLAS_ITEMS.length} 款精選・含 TOP 10`;
      } else if (ATLAS_LAYER === "flight") {
        if (mapTitle) mapTitle.textContent = "日本 8 大產區・當日機票熱度圖";
        if (mapLegend) mapLegend.textContent = "鎏金區塊＝今日有 S 級甜價或清倉團票；松石綠＝A 級達標。";
        if (topBadge) topBadge.textContent = `✈ 即時連動 ${DASH?.routes?.length || 0} 條航線`;
      } else {
        if (mapTitle) mapTitle.textContent = "日本 8 大產區・家族制霸成就圖";
        if (mapLegend) mapLegend.textContent = "焙茶金＝家族已踏足產區；淺灰＝待解鎖下一塊拼圖。";
        if (topBadge) topBadge.textContent = `📍 已制霸 ${visitedRegionCount} / 8 區・日本 ${jpTripsTotal} 趟`;
      }

      // Render 8 region selector buttons with layer-aware sub-metrics
      const grid = document.getElementById("saRegionGrid");
      if (grid) {
        grid.innerHTML = SAKE_ATLAS_REGIONS.map(r => {
          let kicker = "";
          if (ATLAS_LAYER === "sake") {
            const cnt = SAKE_ATLAS_ITEMS.filter(x => x.reg === r.id).length;
            const hasTop = SAKE_ATLAS_ITEMS.some(x => x.reg === r.id && x.rankTag.includes("SAKETIME"));
            kicker = `${cnt} 款精選${hasTop ? " · ✦含榜單" : ""}`;
          } else if (ATLAS_LAYER === "flight") {
            const { live, clr } = getRegionFlights(r);
            const minP = live.length ? Math.min(...live.map(x => x.real_cost)) : null;
            kicker = minP ? `落地 ${fmtShort(minP)}起${clr.length ? ` · 清倉${clr.length}` : ""}` : (clr.length ? `清倉 ${clr.length} 筆` : "無直飛報價");
          } else {
            const fps = getRegionFootprints(r);
            kicker = fps.length ? `★ 已訪 ${fps.length} 趟` : "待解鎖拼圖";
          }
          return `<button class="sa-reg-btn ${r.id === SAKE_REGION ? 'active' : ''}" onclick="selectSakeRegion('${r.id}')">
            <span class="sa-reg-k">${kicker}</span>
            <span class="sa-reg-n">${r.label}</span>
            <span class="sa-reg-c">${r.sub}</span>
          </button>`;
        }).join("");
      }

      if (ATLAS_LAYER === "sake") {
        renderDutyFreeBar();
        renderSakeAtlasCards();
      } else if (ATLAS_LAYER === "flight") {
        renderAtlasFlightPane(regObj);
      } else {
        renderAtlasFootprintPane(regObj, visitedRegionCount, jpTripsTotal);
      }
    
      renderInterestMapOverlay();
      renderTripkitMapOverlay();
    }

    function findBestRouteForSake(routeKeys) {
      if (!DASH?.routes?.length || !routeKeys?.length) return null;
      const hits = DASH.routes.filter(r => routeKeys.includes(r.key));
      if (!hits.length) return null;
      return hits.sort((a, b) => a.real_cost - b.real_cost)[0];
    }

    function renderSakeAtlasCards() {
      const box = document.getElementById("saCardsGrid");
      if (!box) return;
      const q = (document.getElementById("saSearch")?.value || "").trim().toLowerCase();
      const crossRegion = !!q || SAKE_FLAVOR === "NATIONWIDE" || SAKE_FLAVOR === "TOP10";
      const rows = SAKE_ATLAS_ITEMS.filter(item => {
        if (!crossRegion && item.reg !== SAKE_REGION) return false;
        if (SAKE_FLAVOR === "TOP10" && !item.rankTag.includes("SAKETIME")) return false;
        if (SAKE_FLAVOR === "AMBIENT" && item.surv !== "ambient") return false;
        if (["AROMATIC", "UMAMI", "SHOCHU"].includes(SAKE_FLAVOR) && item.bucket !== SAKE_FLAVOR) return false;
        if (q && !`${item.pref}${item.brand}${item.brewery}${item.style}${item.flavor}${item.rankTag}${item.pairing}`.toLowerCase().includes(q)) return false;
        return true;
      });

      const fxJpy = DASH?.fx_rates?.JPY || 0.212;
      box.innerHTML = rows.length ? rows.map(item => {
        const isTop = item.rankTag.includes("SAKETIME");
        const survCls = item.surv === "ambient" ? "surv-ambient" : (item.surv === "local" ? "surv-local" : "surv-chill");
        const bestR = findBestRouteForSake(item.routeKeys);
        const twdEst = Math.round((item.jpy || 2500) * fxJpy);
        const inBagQty = SAKE_BAG.filter(b => b.id === item.id).reduce((s, b) => s + b.qty, 0);

        return `<article class="sa-card ${isTop ? 'is-top10' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
            <div>
              <span class="badge b-window">${item.pref}</span>
              <strong class="serif" style="font-size:1rem;margin-left:4px;">${item.brand}</strong>
            </div>
            <span class="badge ${isTop ? 'b-s' : 'b-a'}">${item.rankTag}</span>
          </div>
          <div class="sa-meta-line"><span>${item.brewery}</span><span class="nums">參考 ¥${(item.jpy || 2500).toLocaleString()} (≈$${twdEst})</span></div>
          <div style="font-size:0.74rem;color:var(--ink-soft);font-weight:600;">${item.style}</div>
          <div><span class="badge ${survCls}">${item.survText}</span></div>
          <div style="font-size:0.79rem;color:var(--ink-soft);">風味：${item.flavor}</div>
          <div class="sa-pairing">無牛搭餐：${item.pairing}</div>
          ${bestR ? `<div class="sa-flight-link">
            <span>✈ 最近航點：<strong>${bestR.origin_name}➔${bestR.name}</strong> <span class="nums">${fmtShort(bestR.real_cost)}</span></span>
            <button class="btn" style="padding:2px 7px;font-size:0.68rem;" onclick="switchAppMode('radar');jumpToCommanderRoute('${bestR.key}')">看機票</button>
          </div>` : ""}
          <div class="sa-storage">${item.storage}</div>
          <div class="sa-card-actions">
            <button class="btn ${inBagQty ? 'active' : ''}" style="flex:1;padding:5px 8px;font-size:0.74rem;" onclick="addSakeToBag('${item.id}')">${inBagQty ? `已入酒單 ×${inBagQty}（再＋1）` : '＋ 行李酒單 (720ml)'}</button>
            <a class="btn" style="padding:5px 9px;font-size:0.74rem;text-decoration:none;" href="${gmapUrl(item.brewery + ' ' + item.pref + ' 日本酒')}" target="_blank" rel="noopener">找酒專</a>
          </div>
        </article>`;
      }).join("") : `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--muted);">目前篩選條件下無符合酒款，可點「全國 42 款總覽」或清空搜尋。</div>`;
    }

    // --- 4. 1.5L Duty-Free Baggage Calculator ---
    function saveSakeBag() {
      try { localStorage.setItem(V7_BAG_KEY, JSON.stringify(SAKE_BAG)); } catch (_) {}
    }

    function addSakeToBag(sakeId) {
      const found = SAKE_BAG.find(x => x.id === sakeId);
      if (found) found.qty += 1;
      else SAKE_BAG.push({ id: sakeId, qty: 1, ml: 720 });
      saveSakeBag();
      renderDutyFreeBar();
      renderSakeAtlasCards();
    }

    function removeSakeFromBag(sakeId) {
      const idx = SAKE_BAG.findIndex(x => x.id === sakeId);
      if (idx >= 0) {
        if (SAKE_BAG[idx].qty > 1) SAKE_BAG[idx].qty -= 1;
        else SAKE_BAG.splice(idx, 1);
      }
      saveSakeBag();
      renderDutyFreeBar();
      renderSakeAtlasCards();
    }

    function clearSakeBag() {
      SAKE_BAG = [];
      saveSakeBag();
      renderDutyFreeBar();
      renderSakeAtlasCards();
    }

    function renderDutyFreeBar() {
      const adults = Number(document.getElementById("dfAdultsSel")?.value) || 2;
      const limitMl = adults * 1500;
      const fxJpy = DASH?.fx_rates?.JPY || 0.212;
      let totalMl = 0, totalBottles = 0, totalJpy = 0;

      const chipsHtml = SAKE_BAG.map(b => {
        const it = SAKE_ATLAS_ITEMS.find(x => x.id === b.id);
        if (!it) return "";
        const ml = b.qty * (b.ml || 720);
        totalMl += ml;
        totalBottles += b.qty;
        totalJpy += b.qty * (it.jpy || 2500);
        return `<span class="df-chip">${it.pref}・${it.brand} ×${b.qty} (${ml}mL) <button onclick="removeSakeFromBag('${b.id}')" title="減 1 瓶">−</button></span>`;
      }).join("");

      const pct = Math.min(100, Math.round((totalMl / limitMl) * 100));
      const over = totalMl > limitMl;
      const bar = document.getElementById("saDutyFreeBar");
      if (bar) bar.classList.toggle("over-limit", over);

      const fill = document.getElementById("dfMeterFill");
      if (fill) fill.style.width = pct + "%";

      const badge = document.getElementById("dfStatusBadge");
      if (badge) {
        badge.className = "badge nums " + (over ? "b-hotel-hi" : "b-a");
        badge.textContent = `${totalMl.toLocaleString()} / ${limitMl.toLocaleString()} mL（${totalBottles}瓶）`;
      }

      const hint = document.getElementById("dfHintText");
      if (hint) {
        if (!totalBottles) hint.textContent = "尚未挑選酒款，點下方酒卡「＋ 行李酒單 (720ml)」即可自動累加免稅額度與台幣估價。";
        else if (over) hint.textContent = `⚠ 已超額 ${(totalMl - limitMl).toLocaleString()} mL！入境台灣超額酒類須走紅線主動申報課稅。`;
        else hint.textContent = `✓ 在免稅安全範圍內，尚餘 ${(limitMl - totalMl).toLocaleString()} mL（還可再帶 ${Math.floor((limitMl - totalMl) / 720)} 瓶 720ml）。`;
      }

      const estEl = document.getElementById("dfCostEst");
      if (estEl) estEl.textContent = `參考 ¥${totalJpy.toLocaleString()}（≈ NT$ ${Math.round(totalJpy * fxJpy).toLocaleString()}）`;

      const listEl = document.getElementById("dfBagList");
      if (listEl) listEl.innerHTML = chipsHtml;
      if (typeof renderBaggageConsole === "function") renderBaggageConsole();
    }

    async function copySakeBagList() {
      if (!SAKE_BAG.length) { showToast("行李酒單目前為空，請先點酒卡加入！"); return; }
      const adults = Number(document.getElementById("dfAdultsSel")?.value) || 2;
      const fxJpy = DASH?.fx_rates?.JPY || 0.212;
      let totalMl = 0, totalJpy = 0;
      const lines = SAKE_BAG.map(b => {
        const it = SAKE_ATLAS_ITEMS.find(x => x.id === b.id);
        if (!it) return "";
        totalMl += b.qty * 720;
        totalJpy += b.qty * (it.jpy || 2500);
        return `• [${it.pref}] ${it.brand}（${it.style}）×${b.qty}｜${it.survText}｜${it.storage}`;
      }).filter(Boolean);
      const txt = `🍶 【日本尋酒採買清單｜${adults}位大人免稅額 ${adults * 1.5}L】\n累計：${totalMl} mL｜參考 ¥${totalJpy.toLocaleString()} (≈ NT$ ${Math.round(totalJpy * fxJpy).toLocaleString()})\n\n${lines.join("\n")}`;
      try {
        await navigator.clipboard.writeText(txt);
        showToast("已複製尋酒採買清單，可直接貼進 LINE 群組或備忘錄！");
      } catch (_) {
        alert(txt);
      }
    }

    function renderAtlasFlightPane(regObj) {
      const titleEl = document.getElementById("saFlightTitle");
      if (titleEl) titleEl.textContent = `${escapeHtml(regObj.label)}・今日直飛與清倉熱度`;
      const box = document.getElementById("saFlightCards");
      if (!box) return;
      const { live, clr } = getRegionFlights(regObj);

      const cards = [
        ...live.map(r => {
          const pkg = calcRoutePackage(r);
          return `<article class="sa-card ${r.grade === 'S' ? 'is-top10' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong class="serif" style="font-size:1.05rem;">${r.origin_name} ➔ ${escapeHtml(r.name)}</strong>
              <span class="badge b-${r.grade.toLowerCase()}">${r.grade === 'S' ? '✦ S 臻選' : r.grade + '級'} ${r.score}</span>
            </div>
            <div class="sa-meta-line nums"><span>${r.dep_date.slice(5)}~${r.ret_date.slice(5)} (${r.trip_days}天)</span><span>${escapeHtml(r.airline)}</span></div>
            <div style="font-size:1.15rem;font-weight:800;color:${r.grade === 'S' ? 'var(--gold-accent)' : 'var(--teal)'};" class="nums">落地 ${fmt(r.real_cost)}/人</div>
            <div style="font-size:0.75rem;color:var(--ink-soft);" class="nums">${PAX}人 ${stayUnitLabel()} 機＋酒全包：<strong>${fmt(pkg.pkgTotal)}</strong></div>
            <div class="sa-pairing">${r.advice || r.climate?.tip || ""}</div>
            <div class="sa-card-actions">
              <button class="btn active" style="flex:1;" onclick="switchAppMode('radar');jumpToCommanderRoute('${r.key}')">展開戰情詳情 ➔</button>
              ${CURATION?.cities?.[r.key] ? `<button class="btn" onclick="openCityInStudio('${r.key}')">5分頁手冊</button>` : ""}
            </div>
          </article>`;
        }),
        ...clr.map(d => `<article class="sa-card is-top10">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong class="serif">${d.origin_name} ➔ ${d.dest_name}</strong>
            <span class="badge b-s">清倉票${d.seats != null ? ` 剩${d.seats}席` : ""}</span>
          </div>
          <div class="sa-meta-line nums"><span>${d.dep_date}~${d.ret_date} (${d.trip_days}天)</span><span>${escapeHtml(d.airline)}</span></div>
          <div style="font-size:1.1rem;font-weight:800;color:var(--terra);" class="nums">台中落地 ${fmt(d.real_cost)}/人（票面 ${fmtShort(d.price)}）</div>
          <div class="sa-card-actions">
            <button class="btn active" style="flex:1;" onclick="inspectClearanceDeal('${d.id}')">剖析防雷＆分享</button>
          </div>
        </article>`)
      ];

      box.innerHTML = cards.length ? cards.join("") : `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--muted);">「${escapeHtml(regObj.label)}」本日暫無監控直飛報價，可點其他亮燈產區或回戰情室貼上清倉貼文！</div>`;
    }

    function renderAtlasFootprintPane(regObj, visitedRegionCount, jpTripsTotal) {
      const pct = Math.round((visitedRegionCount / 8) * 100);
      document.getElementById("fpProgressBadge").textContent = `${visitedRegionCount} / 8 區制霸（${pct}%）`;
      document.getElementById("fpMeterFill").style.width = pct + "%";
      document.getElementById("fpSummaryText").textContent = `家族累計日本自由行 ${jpTripsTotal} 趟！目前檢視「${escapeHtml(regObj.label)}」歷史足跡：`;

      const box = document.getElementById("saFootprintCards");
      if (!box) return;
      const fps = getRegionFootprints(regObj);
      box.innerHTML = fps.length ? fps.map(t => `<article class="sa-card is-top10">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span class="badge b-a">${escapeHtml(t.party_type || "家族行")}</span>
          <span class="nums" style="font-size:0.72rem;color:var(--muted);">${t.dates}</span>
        </div>
        <strong class="serif" style="font-size:1rem;">${escapeHtml(t.title)}</strong>
        <div style="font-size:0.76rem;color:var(--ink-soft);">${(t.summary || "").slice(0, 92)}...</div>
        <div class="sa-card-actions">
          <button class="btn active" style="flex:1;" onclick="openSpecificJournalTrip('${t.id}')">打開完整遊記＆相簿 ➔</button>
        </div>
      </article>`).join("") : `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--muted);">「${escapeHtml(regObj.label)}」尚未解鎖！這正是下一趟家族拼圖的好去處，切換「圖層 B」馬上看看有沒有甜價機票。</div>`;
    }

    function openSpecificJournalTrip(tripId) {
      ACTIVE_JOURNAL_ID = tripId;
      switchAppMode("journal");
      setTimeout(() => selectJournalTrip(tripId), 80);
    }


    // ==========================================
    // v7.2 全家雙軌興趣圖釘（精品退稅／日職球場賽季／文具扭蛋尋寶）＋ PWA 離線安裝引擎
    // ==========================================
    let INTEREST_TRACK = "ALL"; // ALL | NATIONWIDE | luxury | npb | treasure

    const REGION_PIN_COORDS = {
      hokkaido: [278, 36], tohoku: [262, 110], kanto: [258, 174],
      chubu: [202, 174], kansai: [154, 198], chugoku: [106, 196],
      shikoku: [115, 240], kyushu: [49, 238]
    };

    let INTEREST_PINS = [];

    function setInterestTrackFilter(track) {
      INTEREST_TRACK = track;
      document.querySelectorAll("#saInterestToolbar .btn").forEach(b => {
        b.classList.toggle("active", b.dataset.if === track);
      });
      renderAtlasInterestCards();
    }

    function getNpbSeasonStatus() {
      const m = new Date().getMonth() + 1;
      if (m === 2) return { title: "⚾ NPB 2 月春訓熱身期（宮崎／沖繩基地）", desc: "福岡軟銀鷹 2 月於宮崎生目之杜春訓，沖繩亦有多隊熱身賽；3 月下旬正式開季！", badge: "春訓期間", cls: "b-b" };
      if (m === 3) return { title: "⚾ NPB 3 月官辦熱身賽 ➔ 例行賽開幕！", desc: "3 月下旬一軍與二軍同步開打，九州軟銀、東京巨蛋與北海道 Es Con Field 開始進入看球黃金窗。", badge: "即將開季", cls: "b-s" };
      if (m >= 4 && m <= 10) return { title: `⚾ NPB 球季正熱（${m} 月例行賽／季後賽）`, desc: "現在就是 3–10 月日職黃金賽季！出發前可直接查軟銀鷹 Taka Ticket 預售或各巨蛋場次。", badge: "賽季熱戰中", cls: "b-s" };
      return { title: `⚾ NPB 休賽季（${m} 月・建議超前鎖定明年 3–10 月賽程）`, desc: "目前為休賽季（11–1 月），但北海道 Es Con Field 園區、甲子園歷史館與球團商店仍全年開放參觀。", badge: "休賽季規劃", cls: "b-a" };
    }

    function pushInterestPinToWishlist(pinId, forcedCity) {
      const p = INTEREST_PINS.find(x => x.id === pinId);
      if (!p) return;
      const targetKey = forcedCity || (CURATION?.cities?.[p.cityKey] ? p.cityKey : null);
      if (!targetKey) { openCityHandbookPicker("pin", pinId, `「${p.title}」所屬航點 ${p.cityKey}（${p.pref}）尚無專屬城市手冊`); return; }
      const catMap = { luxury: "購物", npb: "景點", treasure: "購物", oshi: "購物" };
      const tag = (p.cityKey !== targetKey) ? `［${p.pref}］` : "";
      quickAddTreasureToStudio(targetKey, "wish", p.title, catMap[p.track] || "景點", p.pref, `${tag}${p.badge}｜${p.tip}`);
    }

    // Explicit city-handbook picker: used whenever a pin/region has no dedicated handbook (never silently falls back to Tokyo)
    function openCityHandbookPicker(kind, payload, reason) {
      const cities = Object.entries(CURATION?.cities || {});
      openStudioModal("選擇要存入哪一座城市手冊", `
        <div style="font-size:0.78rem;color:var(--ink-soft);margin-bottom:8px;line-height:1.55;">${escapeHtml(reason || "")}。請明確選擇要存入哪一座城市手冊：</div>
        <div style="display:flex;flex-direction:column;gap:7px;">
          ${cities.map(([k, c]) => `<button class="st-btn-main sec" data-act="city-pick" data-kind="${escapeHtml(kind)}" data-payload="${escapeHtml(payload)}" data-city="${escapeHtml(k)}">${escapeHtml(c.city_zh || k)}（${escapeHtml(k)}）</button>`).join("")}
        </div>`);
    }

    function resolveRegionCity(regId) {
      if (SELECTED_KEY && CITY_TO_ATLAS_REG[SELECTED_KEY] === regId && CURATION?.cities?.[SELECTED_KEY]) return SELECTED_KEY;
      return Object.keys(CURATION?.cities || {}).find(k => CITY_TO_ATLAS_REG[k] === regId) || null;
    }

    function renderAtlasInterestCards() {
      const st = getNpbSeasonStatus();
      const tEl = document.getElementById("npbSeasonTitle");
      const dEl = document.getElementById("npbSeasonDesc");
      const bEl = document.getElementById("npbSeasonBadge");
      if (tEl) tEl.textContent = st.title;
      if (dEl) dEl.textContent = st.desc;
      if (bEl) { bEl.textContent = st.badge; bEl.className = "badge " + st.cls; }

      const box = document.getElementById("saInterestCards");
      if (!box) return;
      const q = (document.getElementById("saIntSearch")?.value || "").trim().toLowerCase();
      const crossRegion = !!q || INTEREST_TRACK === "NATIONWIDE";

      const rows = INTEREST_PINS.filter(p => {
        if (!crossRegion && p.reg !== SAKE_REGION) return false;
        if (["luxury", "npb", "treasure", "oshi"].includes(INTEREST_TRACK) && p.track !== INTEREST_TRACK) return false;
        if (q && !`${p.pref}${p.title}${p.badge}${p.desc}${p.tip}${p.season}`.toLowerCase().includes(q)) return false;
        return true;
      });

      const trackMeta = {
        luxury: { label: "精品退稅", cls: "b-tr-luxury", cardCls: "is-luxury" },
        npb: { label: "日職球場", cls: "b-tr-npb", cardCls: "is-npb" },
        treasure: { label: "文具扭蛋", cls: "b-tr-treasure", cardCls: "is-treasure" },
        oshi: { label: "⭐ 追星應援", cls: "b-tr-oshi", cardCls: "is-oshi" }
      };

      box.innerHTML = rows.length ? rows.map(p => {
        const tm = trackMeta[p.track] || trackMeta.treasure;
        const bestR = findBestRouteForSake(p.routeKeys);
        return `<article class="sa-card ${tm.cardCls}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;flex-wrap:wrap;">
            <div>
              <span class="badge ${tm.cls}">${tm.label}</span>
              <span class="badge b-window" style="margin-left:3px;">${p.pref}</span>
            </div>
            <span class="badge b-b">${p.badge}</span>
          </div>
          <strong class="serif" style="font-size:0.98rem;margin-top:2px;">${p.title}</strong>
          <div style="font-size:0.78rem;color:var(--ink-soft);">${p.desc}</div>
          <div class="int-tip-box"><strong>實戰動線：</strong>${p.tip}</div>
          ${bestR ? `<div class="sa-flight-link">
            <span>✈ 最近航點：<strong>${bestR.origin_name}➔${bestR.name}</strong> <span class="nums">${fmtShort(bestR.real_cost)}</span></span>
            <button class="btn" style="padding:2px 7px;font-size:0.68rem;" onclick="switchAppMode('radar');jumpToCommanderRoute('${bestR.key}')">看機票</button>
          </div>` : ""}
          <div class="sa-card-actions" style="margin-top:auto;">
            <a class="btn" style="flex:1;text-align:center;text-decoration:none;padding:5px 8px;font-size:0.74rem;" href="${gmapUrl(p.query)}" target="_blank" rel="noopener">Google 地圖</a>
            <button class="btn active" style="flex:1;padding:5px 8px;font-size:0.74rem;" onclick="pushInterestPinToWishlist('${p.id}')">＋ 收進願望清單</button>
          </div>
        </article>`;
      }).join("") : `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--muted);">此區目前無對應類別圖釘，可點「全國 24 釘總覽」或切換其他產區。</div>`;
    }

    // Hook Layer D into setAtlasLayer & renderSakeAtlas

    let ATLAS_DATA_LOADED = false;
    let ATLAS_USER_PICKED_REG = false;

    const CITY_TO_ATLAS_REG = {
      NRT: "kanto", TPE_NRT: "kanto", TPE_HND: "kanto", TPE_IBR: "kanto",
      NGO: "chubu", TPE_KMQ: "chubu", TPE_KIJ: "chubu",
      TAK: "shikoku", TPE_KCZ: "shikoku",
      KMJ: "kyushu", TPE_KKJ: "kyushu", TPE_OIT: "kyushu", TPE_FUK: "kyushu", TPE_HSG: "kyushu", TPE_KMI: "kyushu", OKA: "kyushu", TPE_ISG: "kyushu",
      TPE_KIX: "kansai",
      TPE_OKJ: "chugoku", TPE_YGJ: "chugoku",
      TPE_SDJ: "tohoku", TPE_AXT: "tohoku", TPE_HNA: "tohoku", TPE_FKS: "tohoku",
      CTS: "hokkaido", TPE_CTS: "hokkaido", TPE_HKD: "hokkaido", TPE_AKJ: "hokkaido"
    };


    // --- M3: Load Modular atlas_data.json (cached offline by sw.js) ---
    async function loadAtlasDataModule() {
      if (ATLAS_DATA_LOADED) return;
      try {
        const res = await fetch("./atlas_data.json?t=" + Date.now());
        if (res.ok) {
          const ad = await res.json();
          if (Array.isArray(ad.regions) && ad.regions.length) SAKE_ATLAS_REGIONS = ad.regions;
          if (Array.isArray(ad.sakes) && ad.sakes.length) SAKE_ATLAS_ITEMS = ad.sakes;
          if (Array.isArray(ad.interest_pins) && ad.interest_pins.length) INTEREST_PINS = ad.interest_pins;
          if (Array.isArray(ad.taxi_hotels) && ad.taxi_hotels.length) TAXI_HOTEL_DIRECTORY = ad.taxi_hotels;
          ATLAS_DATA_LOADED = true;
          renderSakeAtlas();
          populateTaxiHotelSelect();
        }
      } catch (_) {}
    }


    function renderInterestMapOverlay() {
      const overlay = document.getElementById("saMapPinOverlay");
      if (overlay) overlay.innerHTML = "";
      SAKE_ATLAS_REGIONS.forEach(r => {
        const z = document.getElementById("mz-" + r.id);
        if (z) z.classList.remove("layer-int-hot", "layer-int-std");
      });

      if (ATLAS_LAYER !== "interest") return;

      const mapTitle = document.getElementById("saMapTitle");
      const mapLegend = document.getElementById("saMapLegend");
      const topBadge = document.getElementById("alTopMetricBadge");
      if (mapTitle) mapTitle.textContent = "日本 8 大產區・全家雙軌興趣圖釘";
      if (mapLegend) mapLegend.textContent = "紫色區塊＝同時集結精品退稅、日職球場與文具扭蛋熱點；點選區塊檢視實戰動線。";
      if (topBadge) topBadge.textContent = `✦ 全國 ${INTEREST_PINS.length} 處全家興趣圖釘`;

      let pinSvg = "";
      SAKE_ATLAS_REGIONS.forEach(r => {
        const cnt = INTEREST_PINS.filter(p => p.reg === r.id).length;
        const z = document.getElementById("mz-" + r.id);
        if (z) z.classList.add(cnt >= 3 ? "layer-int-hot" : "layer-int-std");
        const pt = REGION_PIN_COORDS[r.id];
        if (pt && cnt > 0) {
          pinSvg += `<g transform="translate(${pt[0]},${pt[1]})"><circle r="8.5" fill="#B47B1E" stroke="#FFFCF6" stroke-width="1.8"/><text y="3" text-anchor="middle" font-size="8.5" font-weight="800" fill="#FFFFFF">${cnt}</text></g>`;
        }
      });
      if (overlay) overlay.innerHTML = pinSvg;

      const grid = document.getElementById("saRegionGrid");
      if (grid) {
        grid.innerHTML = SAKE_ATLAS_REGIONS.map(r => {
          const items = INTEREST_PINS.filter(p => p.reg === r.id);
          const hasLux = items.some(x => x.track === "luxury");
          const hasNpb = items.some(x => x.track === "npb");
          const hasTr = items.some(x => x.track === "treasure");
          const hasOshi = items.some(x => x.track === "oshi");
          const tagStr = [hasLux ? "精品" : "", hasNpb ? "球場" : "", hasTr ? "尋寶" : "", hasOshi ? "追星" : ""].filter(Boolean).join("・");
          return `<button class="sa-reg-btn ${r.id === SAKE_REGION ? 'active' : ''}" onclick="selectSakeRegion('${r.id}')">
            <span class="sa-reg-k">${items.length} 釘 · ${tagStr}</span>
            <span class="sa-reg-n">${r.label}</span>
            <span class="sa-reg-c">${r.sub}</span>
          </button>`;
        }).join("");
      }

      renderAtlasInterestCards();
    }

    function renderTripkitMapOverlay() {
      if (ATLAS_LAYER !== "tripkit") return;
      const regObj = SAKE_ATLAS_REGIONS.find(r => r.id === SAKE_REGION) || SAKE_ATLAS_REGIONS[0];
      const mapTitle = document.getElementById("saMapTitle");
      const mapLegend = document.getElementById("saMapLegend");
      const topBadge = document.getElementById("alTopMetricBadge");
      if (mapTitle) mapTitle.textContent = "日本 8 大產區・本趟尋寶自動對焦";
      if (mapLegend) mapLegend.textContent = "已自動對焦您目前選中的航點產區；點任一區塊即可切換該區全套尋寶總覽。";
      if (topBadge) topBadge.textContent = `🎯 尋寶焦點：${regObj.label}`;
      renderAtlasTripkitPane(regObj);
    }


    function openActiveRegionStudio(forcedCity) {
      const targetCity = forcedCity || resolveRegionCity(SAKE_REGION);
      if (!targetCity) { openCityHandbookPicker("region-open", SAKE_REGION, "此產區目前沒有專屬城市手冊"); return; }
      openCityInStudio(targetCity);
    }

    function pushAllTripKitToWishlist(forcedCity) {
      const targetCity = forcedCity || resolveRegionCity(SAKE_REGION);
      if (!targetCity) { openCityHandbookPicker("tripkit-batch", SAKE_REGION, "此產區目前沒有專屬城市手冊"); return; }
      if (!STUDIO_STATE || STUDIO_CITY !== targetCity) loadStudioCity(targetCity);
      const regSakes = SAKE_ATLAS_ITEMS.filter(x => x.reg === SAKE_REGION).slice(0, 3);
      const regPins = INTEREST_PINS.filter(x => x.reg === SAKE_REGION);
      const existing = new Set((STUDIO_STATE.wishlist || []).map(w => w.title));
      let added = 0;
      regSakes.forEach(s => {
        const t = `${s.brand}（${s.pref}清酒）`;
        if (!existing.has(t)) {
          STUDIO_STATE.wishlist.unshift({ id: "wtk_" + Date.now() + "_" + added, title: t, cat: "購物", area: s.pref, note: `${s.survText}｜${s.storage}` });
          existing.add(t); added++;
        }
      });
      regPins.forEach(p => {
        if (!existing.has(p.title)) {
          const cat = p.track === "npb" ? "景點" : "購物";
          STUDIO_STATE.wishlist.unshift({ id: "wtk_" + Date.now() + "_" + added, title: p.title, cat, area: p.pref, note: `${p.badge}｜${p.tip}` });
          existing.add(p.title); added++;
        }
      });
      saveStudioState();
      const cityZh = CURATION?.cities?.[targetCity]?.city_zh || targetCity;
      showToast(added ? `已將本區 ${added} 項尋寶亮點（地酒＋精品＋球場＋文具扭蛋）匯入【${cityZh}】願望清單 ✓` : `本區尋寶亮點皆已存在於【${cityZh}】願望清單中！`);
    }

    function renderAtlasTripkitPane(regObj) {
      const body = document.getElementById("saTripkitBody");
      if (!body || !regObj) return;
      const activeCityName = (SELECTED_KEY && CITY_TO_ATLAS_REG[SELECTED_KEY] === regObj.id && CURATION?.cities?.[SELECTED_KEY])
        ? CURATION.cities[SELECTED_KEY].city_zh
        : regObj.label;

      document.getElementById("tkHeaderTitle").textContent = `🎯 ${activeCityName}（${regObj.label}）本趟尋寶總覽`;
      document.getElementById("tkHeaderSub").textContent = `自動彙整「${regObj.label}」必收地酒、精品退稅動線、NPB 球場賽況與文具扭蛋尋寶點。`;

      const topSakes = SAKE_ATLAS_ITEMS.filter(x => x.reg === regObj.id).slice(0, 4);
      const pins = INTEREST_PINS.filter(x => x.reg === regObj.id);
      const npbSt = getNpbSeasonStatus();
      const fxJpy = DASH?.fx_rates?.JPY || 0.212;

      const sakeHtml = topSakes.length ? topSakes.map(item => {
        const isTop = item.rankTag.includes("SAKETIME");
        const survCls = item.surv === "ambient" ? "surv-ambient" : (item.surv === "local" ? "surv-local" : "surv-chill");
        const inBagQty = SAKE_BAG.filter(b => b.id === item.id).reduce((s, b) => s + b.qty, 0);
        return `<article class="sa-card ${isTop ? 'is-top10' : ''}">
          <div style="display:flex;justify-content:space-between;gap:6px;">
            <strong class="serif">${item.brand}</strong>
            <span class="badge ${isTop ? 'b-s' : 'b-a'}">${item.rankTag}</span>
          </div>
          <div style="font-size:0.73rem;color:var(--muted);">${item.pref}・參考 ¥${(item.jpy || 2500).toLocaleString()} (≈$${Math.round((item.jpy || 2500) * fxJpy)})</div>
          <div><span class="badge ${survCls}">${item.survText}</span></div>
          <div style="font-size:0.76rem;color:var(--ink-soft);">${item.flavor}</div>
          <div class="sa-card-actions" style="margin-top:auto;">
            <button class="btn ${inBagQty ? 'active' : ''}" style="flex:1;padding:4px 8px;font-size:0.72rem;" onclick="addSakeToBag('${item.id}');renderAtlasTripkitPane(SAKE_ATLAS_REGIONS.find(r=>r.id===SAKE_REGION))">${inBagQty ? `酒單 ×${inBagQty}（＋1）` : '＋ 酒單 (720ml)'}</button>
            <a class="btn" style="padding:4px 8px;font-size:0.72rem;text-decoration:none;" href="${gmapUrl(item.brewery + ' ' + item.pref + ' 日本酒')}" target="_blank" rel="noopener">酒專</a>
          </div>
        </article>`;
      }).join("") : `<div class="card">載入清酒資料中...</div>`;

      const trackMeta = {
        luxury: { label: "精品退稅", cls: "b-tr-luxury", cardCls: "is-luxury" },
        npb: { label: "日職球場", cls: "b-tr-npb", cardCls: "is-npb" },
        treasure: { label: "文具扭蛋", cls: "b-tr-treasure", cardCls: "is-treasure" },
        oshi: { label: "⭐ 追星應援", cls: "b-tr-oshi", cardCls: "is-oshi" }
      };
      const pinHtml = pins.length ? pins.map(p => {
        const tm = trackMeta[p.track] || trackMeta.treasure;
        return `<article class="sa-card ${tm.cardCls}">
          <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;">
            <span class="badge ${tm.cls}">${tm.label}</span>
            <span class="badge b-b">${p.badge}</span>
          </div>
          <strong class="serif" style="font-size:0.95rem;">${p.title}</strong>
          <div style="font-size:0.76rem;color:var(--ink-soft);">${p.tip}</div>
          <div class="sa-card-actions" style="margin-top:auto;">
            <a class="btn" style="flex:1;text-align:center;text-decoration:none;padding:4px 8px;font-size:0.72rem;" href="${gmapUrl(p.query)}" target="_blank" rel="noopener">地圖</a>
            <button class="btn active" style="flex:1;padding:4px 8px;font-size:0.72rem;" onclick="pushInterestPinToWishlist('${p.id}')">＋ 願望</button>
          </div>
        </article>`;
      }).join("") : `<div class="card">載入興趣圖釘中...</div>`;

      body.innerHTML = `
        <div class="tk-section-h">
          <span>🍶 本區必買代表地酒（Top ${topSakes.length}）</span>
          <button class="btn" style="padding:2px 8px;font-size:0.7rem;" onclick="setAtlasLayer('sake')">看全區酒單＆1.5L精算 ➔</button>
        </div>
        <div class="sa-cards">${sakeHtml}</div>
        <div class="tk-section-h" style="margin-top:16px;">
          <span>✦ 精品退稅・⚾ 球場（${npbSt.badge}）・文具扭蛋（共 ${pins.length} 處）</span>
          <button class="btn" style="padding:2px 8px;font-size:0.7rem;" onclick="setAtlasLayer('interest')">進圖層 D 篩選 ➔</button>
        </div>
        <div class="sa-cards">${pinHtml}</div>
        ${renderTripkitTrendsHtml(regObj)}
      `;
    }

