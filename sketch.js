// 宣告 Three.js 場景、攝影機、渲染器與燈光變數
let scene, camera, renderer;
let hemiLight, dirLight;

// 攝影機縮放與固定方位角參數
let viewSize = 26;
const FIXED_AZIMUTH = Math.PI / 4;
let camAzimuth = FIXED_AZIMUTH;
let camElevation = Math.PI / 4;
let currentFov = 35;

// 滑鼠左鍵拖曳旋轉狀態
let isLeftDragging = false;
let prevMouseX = 0;
let prevMouseY = 0;

// 暫停狀態（按空白鍵 Space 切換）
let isGamePaused = false;
let pausedMillis = 0;
let accumulatedSimTime = 0;

// 頂部功能欄、可收合「遊戲規則」與「基本操作」面板、左上狀態與右上電子時鐘
let topMenuBar = null;
let rulesDropdownPanel = null;
let controlsDropdownPanel = null;
let activeTopTab = null;

let clockElement = null;
let statusBanner = null;
// 從清晨 05:00 開始，15 秒 = 1 遊戲小時（即 1 秒現實 = 4 遊戲分鐘）
let gameMinutes = 5 * 60;
let lastFrameMillis = 0;

// 雙世界模式（'warm' 多彩主世界 / 'blue' 藍色高中世界）
let currentWorld = 'warm';
let isAtEnclaveBoundary = false;

// 城堡內外共用同一個積分變數
const INITIAL_SCORE = 150;
const WIN_SCORE = 250;
const CASTLE_PLAY_MIN_SCORE = 100;
let dayCount = 1;
let quizScore = INITIAL_SCORE;
let wrongCount = 0;
let wrongRecords = [];
let showMistakeSummary = false;
let isRestingNight = false;
let nightRestTimer = 0;

// ==================== 多人搶地模式（固定 5 道題插旗 + 反超 + 一天頒獎台灑花） ====================
const MULTIPLAYER_SERVER_URL = window.location.origin.startsWith('http')
  ? window.location.origin
  : 'http://localhost:3000';

let mpSocket = null;
let mpMyId = '';
let mpRoomCode = '';
let mpNickname = '小王子';
let mpMyColorHex = '#ef4444';
let mpMyColorInt = 0xef4444;
let mpMyColorName = '烈焰紅';

let mpModePromptModal = null;
let mpModePromptShown = false;
let isMultiplayerTerritoryMode = false;
let mpDayStartTime = null;
let mpDayDurationMs = 24 * 15000; // 360,000 ms (15秒1小時 * 24小時 = 一天)
let mpFacilitiesState = {};
let mpStandings = [];
let mpFacilityProgress = {}; // facilityId -> { questions: [...5題], index: 0, correctCount: 0 }

// 頒獎台與灑花特效狀態
let showPodiumCelebration = false;
let podiumStandings = [];
let confettiParticles = [];

let mpCorrectCount = 0;
let mpFirstTryCorrect = 0;
let mpCurrentQuestionHadWrong = false;
let mpLastMoveSentAt = 0;
let mpRemotePlayers = new Map();
let mpRankList = [];
let mpPanelEl = null;
let mpChatLogEl = null;
let mpRoomBadgeEl = null;
let mpOnlineCountEl = null;
let mpRankBoxEl = null;

// ==================== 狀態機 ====================
let gameState = 'WORLD_3D';
let trackGroundY = 0;

let castleBannerMsg = '';
let castleBannerTimer = 0;

const princessStoryLines = [
  '公主（右上）：哇哈哈～本公主的草莓蛋糕被地牢噴火龍偷吃了一口！',
  '公主（右上）：快問快答！如果噴火龍打噴嚏會噴出什麼？答案是：超級無敵大火球啦！',
  '公主（右上）：我最喜歡最勇敢又搞怪的帥氣勇者～你敢不敢衝進去幫我教訓牠？'
];

const princeReplyLines = [
  '王子（左上）：報告公主！偷吃草莓蛋糕簡直不可原諒，比期末考還嚴重！',
  '王子（左上）：放心，我口袋裡塞滿了冷凍冰球，保證把噴火龍變成冰淇淋！',
  '王子（左上）：出發囉！等我把牠揍到乖乖交出蛋糕食譜再回來見妳！'
];

let hallPrince = { x: 140, y: 0, targetX: 0, speed: 3.2, arrived: false };
let hallPrincess = { x: 0, y: 0 };
let hallDialogueTimer = 0;
let princessLineIdx = 0;
let princeReplyIdx = 0;
let showCastleNote = false;

let noteRect = { x: 0, y: 0, w: 460, h: 234 };
let agreeBtnRect = { x: 0, y: 0, w: 154, h: 46 };
let cancelBtnRect = { x: 0, y: 0, w: 154, h: 46 };

let castlePlayer = {
  x: 130,
  y: 0,
  w: 36,
  h: 48,
  vx: 0,
  vy: 0,
  moveSpeed: 5.3,
  jumpForce: -15.0,
  gravity: 0.72,
  hp: 5,
  maxHp: 5,
  onGround: false,
  invulnTimer: 0,
  facing: 1,
  shootCooldown: 0
};

let cStage1 = {
  goalX: 2500,
  coins: [],
  fireballs: [],
  piranhas: [],
  spawnTimer: 32
};

let cStage2 = {
  goalX: 2450,
  platforms: [],
  bounceClouds: [],
  coins: [],
  hazards: [],
  safeX: 120,
  safeY: 0,
  flashTimer: 0
};

let cStage3 = {
  floorsY: [],
  greenZones: [],
  iceBalls: [],
  fireballs: [],
  boss: {
    x: 0,
    y: 0,
    w: 98,
    h: 110,
    hp: 100,
    maxHp: 100,
    vx: 3.2,
    dir: 1,
    floorIdx: 1,
    shootTimer: 68
  }
};

// ==================== 1. 多彩主世界題庫（國中六科） ====================
const juniorQuestionBank = [
  { id: 'jr_bio1', subject: '國中生物', q: '植物細胞中，負責行光合作用的主要構造是？', options: ['1. 葉綠體', '2. 粒線體', '3. 細胞壁', '4. 液胞'], ans: 1, hint: '提示：含有葉綠素、能吸收光能的構造。', explain: '葉綠體內含葉綠素，可吸收光能將水與二氧化碳合成葡萄糖與氧氣。' },
  { id: 'jr_bio2', subject: '國中生物', q: '人體血液中，主要負責運送氧氣的是哪一種血球？', options: ['1. 白血球', '2. 紅血球', '3. 血小板', '4. 淋巴球'], ans: 2, hint: '提示：內含血紅素，呈現鮮紅色。', explain: '紅血球含有血紅素，在肺部與氧氣結合並運送至全身細胞。' },
  { id: 'jr_bio3', subject: '國中生物', q: '食物網中，能自行製造養分的生物稱為？', options: ['1. 消費者', '2. 分解者', '3. 生產者', '4. 掠食者'], ans: 3, hint: '提示：綠色植物大多屬於此角色。', explain: '生產者可透過光合作用將無機物轉化為有機養分。' },
  { id: 'jr_bio4', subject: '國中生物', q: 'DNA 雙股螺旋結構中，鹼基配對原則是？', options: ['1. A配G、T配C', '2. A配T、C配G', '3. A配C、T配G', '4. 四者皆可任意配對'], ans: 2, hint: '提示：腺嘌呤配胸腺嘧啶，胞嘧啶配鳥嘌呤。', explain: 'DNA 中 A 與 T 配對、C 與 G 配對。' },
  { id: 'jr_math1', subject: '國中數學', q: '解一元一次方程式 3x - 7 = 14，x 等於多少？', options: ['1. 5', '2. 6', '3. 7', '4. 8'], ans: 3, hint: '提示：先將 -7 移項到右邊變成 21，再除以 3。', explain: '3x = 21，所以 x = 7。' },
  { id: 'jr_math2', subject: '國中數學', q: '直角三角形兩股長分別為 6 與 8，斜邊長為多少？', options: ['1. 9', '2. 10', '3. 12', '4. 14'], ans: 2, hint: '提示：畢氏定理 a² + b² = c²。', explain: '√(6² + 8²) = √(36 + 64) = √100 = 10。' },
  { id: 'jr_math3', subject: '國中數學', q: '(-2)³ 的運算結果為？', options: ['1. -8', '2. 8', '3. -6', '4. 6'], ans: 1, hint: '提示：負數的奇數次方仍為負數。', explain: '(-2) × (-2) × (-2) = -8。' },
  { id: 'jr_math4', subject: '國中數學', q: '等差數列 2, 6, 10, 14 的第 6 項是多少？', options: ['1. 18', '2. 20', '3. 22', '4. 24'], ans: 3, hint: '提示：公差 d = 4。', explain: '第 5 項為 18，第 6 項為 18 + 4 = 22。' },
  { id: 'jr_eng1', subject: '國中英文', q: 'She _____ to the amusement park yesterday.', options: ['1. go', '2. goes', '3. went', '4. going'], ans: 3, hint: '提示：句尾有 yesterday，要用過去式。', explain: 'go 的過去式為 went。' },
  { id: 'jr_eng2', subject: '國中英文', q: '下列哪一個單字的意思是「好奇的」？', options: ['1. curious', '2. afraid', '3. silent', '4. polite'], ans: 1, hint: '提示：跟冒險探索、想了解新事物有關。', explain: 'curious 意思是「好奇的」。' },
  { id: 'jr_eng3', subject: '國中英文', q: 'This book is _____ than that one.', options: ['1. interesting', '2. more interesting', '3. most interesting', '4. as interesting'], ans: 2, hint: '提示：後面有 than，且是多音節形容詞。', explain: '多音節形容詞比較級用 more + 原級。' },
  { id: 'jr_eng4', subject: '國中英文', q: '下列哪一個片語意思是「照顧、照料」？', options: ['1. give up', '2. look after', '3. turn off', '4. run away'], ans: 2, hint: '提示：跟陪伴與照顧某人或某物有關。', explain: 'look after 意為「照顧」。' },
  { id: 'jr_chi1', subject: '國中國文', q: '「明月松間照，清泉石上流」描寫的是哪一個時段氛圍？', options: ['1. 酷熱正午', '2. 清幽夜晚', '3. 狂風暴雨', '4. 嚴冬雪夜'], ans: 2, hint: '提示：關鍵字在「明月」與「清泉」。', explain: '明月照耀松林、清泉流過石上，營造寧靜清幽的夜景。' },
  { id: 'jr_chi2', subject: '國中國文', q: '下列哪一組詞語的字形全部正確？', options: ['1. 再接再勵', '2. 迫不急待', '3. 一籌莫展', '4. 默不作聲'], ans: 4, hint: '提示：前三項都有錯別字（厲、及、籌）。', explain: '「默不作聲」字形正確。' },
  { id: 'jr_chi3', subject: '國中國文', q: '「他的笑容像陽光一樣溫暖」使用了哪一種修辭？', options: ['1. 譬喻', '2. 擬人', '3. 誇飾', '4. 設問'], ans: 1, hint: '提示：有明顯的喻詞「像」。', explain: '以「陽光」比喻「笑容」，屬於譬喻法。' },
  { id: 'jr_chi4', subject: '國中國文', q: '成語「畫龍點睛」主要比喻？', options: ['1. 多此一舉', '2. 關鍵處加上重要一筆使整體生動', '3. 模仿他人作品', '4. 畫作非常昂貴'], ans: 2, hint: '提示：點出眼睛後龍彷彿活了過來。', explain: '畫龍點睛比喻在關鍵處點染，使作品或言論更精采傳神。' },
  { id: 'jr_comp1', subject: '國中作文', q: '撰寫記敘文時，安排「起、承、轉、合」的主要目的是？', options: ['1. 增加錯別字', '2. 讓文章結構有條理、情節有起伏', '3. 避免使用標點符號', '4. 縮短成一句話'], ans: 2, hint: '提示：好的文章需要清楚的脈絡與轉折。', explain: '起承轉合能幫助鋪陳背景、發展事件、產生轉折並收束情感或道理。' },
  { id: 'jr_comp2', subject: '國中作文', q: '寫作時若想避免空泛說教，最適合加入什麼內容？', options: ['1. 具體經驗與細節描寫', '2. 重複同一句口號', '3. 與題目無關的流水帳', '4. 刻意艱澀難懂的生字'], ans: 1, hint: '提示：真實的例子與畫面感最能打動讀者。', explain: '具體事例與細膩描寫能讓論點或情感更有說服力。' },
  { id: 'jr_gen1', subject: '基本常識', q: '遇到地震發生且室內有堅固桌子時，正確的避難動作是？', options: ['1. 立刻搭電梯逃生', '2. 趴下、掩護、穩住抓牢桌腳', '3. 站在窗戶旁看熱鬧', '4. 馬上打開瓦斯爐'], ans: 2, hint: '提示：保護頭部與頸部、避免掉落物砸傷。', explain: '地震時應採「趴下、掩護、穩住」，保護頭頸並穩住掩護物。' },
  { id: 'jr_gen2', subject: '基本常識', q: '地球自轉一圈大約需要多少時間？', options: ['1. 1 小時', '2. 12 小時', '3. 24 小時（約一天）', '4. 365 天'], ans: 3, hint: '提示：與晝夜交替週期有關。', explain: '地球自轉一週約 24 小時，造成晝夜交替現象。' }
];

// ==================== 2. 藍色平行世界題庫（高中進階程度） ====================
const seniorHighQuestionBank = [
  { id: 'hs_math1', subject: '高中數學', q: '已知 log₂(x - 1) = 3，則實數 x 的值為多少？', options: ['1. 7', '2. 8', '3. 9', '4. 10'], ans: 3, hint: '提示：將對數式改寫為指數式 x - 1 = 2³。', explain: '2³ = 8，故 x - 1 = 8，得 x = 9。' },
  { id: 'hs_math2', subject: '高中數學', q: '在三角函數中，若 sinθ = 3/5 且 θ 為第二象限角，則 cosθ 為何？', options: ['1. 4/5', '2. -4/5', '3. 3/4', '4. -3/4'], ans: 2, hint: '提示：第二象限的 cosθ 為負值，利用 sin²θ + cos²θ = 1。', explain: 'cos²θ = 1 - 9/25 = 16/25，第二象限取負得 -4/5。' },
  { id: 'hs_math3', subject: '高中數學', q: '從 6 位同學中選出 3 人組成活動小組，共有幾種不同的選法？', options: ['1. 18', '2. 20', '3. 60', '4. 120'], ans: 2, hint: '提示：組合數 C(6, 3) = (6×5×4) / (3×2×1)。', explain: 'C(6,3) = 20 種選法。' },
  { id: 'hs_math4', subject: '高中數學', q: '等比數列首項 a₁ = 3，公比 r = 2，則前 5 項總和 S₅ 為多少？', options: ['1. 48', '2. 63', '3. 93', '4. 96'], ans: 3, hint: '提示：等比級數公式 Sₙ = a₁(rⁿ - 1) / (r - 1)。', explain: 'S₅ = 3 × (2⁵ - 1) / (2 - 1) = 3 × 31 = 93。' },
  { id: 'hs_eng1', subject: '高中英文', q: 'Had I known about the traffic jam earlier, I _____ a different route.', options: ['1. will take', '2. would take', '3. would have taken', '4. had taken'], ans: 3, hint: '提示：與過去事實相反的假設語氣（倒裝句 Had + S + p.p.）。', explain: '與過去事實相反的條件句，主要子句用 would have + p.p.。' },
  { id: 'hs_eng2', subject: '高中英文', q: 'The research findings are _____ to our understanding of climate change.', options: ['1. indispensable', '2. edible', '3. fragile', '4. superficial'], ans: 1, hint: '提示：字義為「不可或缺的、極為重要的」。', explain: 'indispensable 意為「不可或缺的」，符合語意。' },
  { id: 'hs_eng3', subject: '高中英文', q: '_____ by the breathtaking scenery, the travelers stopped to take photos.', options: ['1. Fascinating', '2. Fascinated', '3. To fascinate', '4. Fascinate'], ans: 2, hint: '提示：分詞構句中，主詞 travelers 與 fascinate 為被動關係。', explain: '旅客「被美景吸引」，應使用過去分詞 Fascinated。' },
  { id: 'hs_eng4', subject: '高中英文', q: 'Not only _____ fluent in English, but she also speaks Japanese.', options: ['1. she is', '2. is she', '3. does she', '4. she does'], ans: 2, hint: '提示：否定副詞 Not only 置於句首時，後方主要子句需倒裝。', explain: 'be 動詞倒裝至主詞前，故選 is she。' },
  { id: 'hs_chi1', subject: '高中國文', q: '范仲淹〈岳陽樓記〉中「先天下之憂而憂，後天下之樂而樂」展現何種情懷？', options: ['1. 消極避世的隱逸思想', '2. 以天下為己任的儒家政治抱負', '3. 追求個人功名利祿', '4. 感嘆仕途不順的悲觀'], ans: 2, hint: '提示：體現士大夫「居廟堂之高則憂其民」的擔當。', explain: '此句彰顯儒家以天下蒼生為念的憂樂觀與政治理想。' },
  { id: 'hs_chi2', subject: '高中國文', q: '蘇軾〈赤壁賦〉中「蓋將自其變者而觀之，則天地曾不能以一瞬」，闡明何種哲理？', options: ['1. 宇宙萬物永恆靜止不變', '2. 從變化的角度看，天地萬物時刻都在流轉更迭', '3. 人生應及時行樂、放棄思考', '4. 只有江水會流逝，明月永不改變'], ans: 2, hint: '提示：蘇軾以水與月為喻，探討「變」與「不變」的相對性。', explain: '從變的角度觀察，萬物瞬息萬變；從不變的角度觀察，物與我皆無盡。' },
  { id: 'hs_chi3', subject: '高中國文', q: '歸有光〈項脊軒志〉透過瑣碎日常細節寄託深情，下列何者為文中懷念親人的關鍵意象？', options: ['1. 枇杷樹與象笏', '2. 黃鶴與白雲', '3. 蘭亭與曲水', '4. 桃花源與漁舟'], ans: 1, hint: '提示：庭有枇杷樹，吾妻死之年所手植也。', explain: '文中以祖母持象笏勉勵、亡妻手植枇杷樹等細節表達深切思念。' },
  { id: 'hs_chi4', subject: '高中國文', q: '下列《論語》文句中，強調「學習與思考必須並重」的是？', options: ['1. 學而不思則罔，思而不學則殆', '2. 己所不欲，勿施於人', '3. 逝者如斯夫，不舍晝夜', '4. 君子坦蕩蕩，小人長戚戚'], ans: 1, hint: '提示：只讀書不思考會迷惘，只空想不學習會疑惑危險。', explain: '「學而不思則罔，思而不學則殆」說明學與思相輔相成。' },
  { id: 'hs_bio1', subject: '高中生物', q: '真核細胞進行有氧呼吸時，產生最多 ATP 的階段發生在何處？', options: ['1. 細胞質液', '2. 粒線體內膜（電子傳遞鏈）', '3. 內質網腔', '4. 高基氏體'], ans: 2, hint: '提示：糖解作用在細胞質，而氧化磷酸化位於粒線體內膜。', explain: '粒線體內膜上的電子傳遞鏈與化學滲透可產生最多 ATP。' },
  { id: 'hs_bio2', subject: '高中生物', q: '分子生物學「中心法則（Central Dogma）」描述的遺傳訊息傳遞順序為？', options: ['1. 蛋白質 → RNA → DNA', '2. DNA → RNA → 蛋白質', '3. RNA → DNA → 脂質', '4. DNA → 蛋白質 → RNA'], ans: 2, hint: '提示：經過轉錄（Transcription）與轉譯（Translation）。', explain: '遺傳訊息由 DNA 轉錄為 RNA，再轉譯合成蛋白質。' },
  { id: 'hs_bio3', subject: '高中生物', q: '人體維持血糖恆定時，胰島 α 細胞分泌的升糖素主要作用是？', options: ['1. 促進肝糖分解為葡萄糖釋入血液', '2. 促進細胞大量吸收葡萄糖', '3. 抑制腎上腺素分泌', '4. 將葡萄糖轉化為纖維素'], ans: 1, hint: '提示：在血糖偏低時作用，使血糖濃度回升。', explain: '升糖素可促進肝臟中的肝糖分解為葡萄糖，提升血糖濃度。' },
  { id: 'hs_comp1', subject: '高中寫作', q: '高中知性題寫作要求「正反並陳、提出個人見解」時，哪一種論證結構最具說服力？', options: ['1. 只情緒化批評反方，不提任何理由', '2. 先客觀釐清爭議核心，分析利弊後提出具體折衷或解方', '3. 全文只抄寫題幹敘述', '4. 結尾突然轉換成完全無關的遊記'], ans: 2, hint: '提示：兼顧思辨深度與立場清晰。', explain: '客觀分析正反觀點並提出建設性立場，最能展現高中思辨寫作力。' },
  { id: 'hs_gen1', subject: '高中素養', q: '在資訊判讀與媒體識讀中，發現兩篇報導對同一數據有截然不同解讀時，應優先檢視什麼？', options: ['1. 標題哪一個比較聳動', '2. 原始數據來源、統計母體與圖表座標軸是否被截斷', '3. 留言區哪一邊按讚數多', '4. 文章字體顏色是否鮮豔'], ans: 2, hint: '提示：檢核原始資料與統計方法可避免誤導性推論。', explain: '查核原始數據、樣本範圍與座標比例是媒體識讀的核心步驟。' }
];

let juniorDailyUsedIds = new Set();
let juniorRecent3DaysUsedIds = [];
let seniorDailyUsedIds = new Set();
let seniorRecent3DaysUsedIds = [];
let activeQuiz = null;

// 依照設施 ID 產生固定的 5 道題目（確保同一設施固定為 5 道題）
function getFixed5QuestionsForFacility(facilityId) {
  const bank = currentWorld === 'blue' ? seniorHighQuestionBank : juniorQuestionBank;
  let hash = 0;
  for (let i = 0; i < facilityId.length; i++) {
    hash = (hash * 31 + facilityId.charCodeAt(i)) >>> 0;
  }
  const list = [];
  for (let k = 0; k < 5; k++) {
    const idx = (hash + k * 3) % bank.length;
    list.push(bank[idx]);
  }
  return list;
}

function drawNonRepeatingQuestion() {
  const isBlue = currentWorld === 'blue';
  const bank = isBlue ? seniorHighQuestionBank : juniorQuestionBank;
  const dailySet = isBlue ? seniorDailyUsedIds : juniorDailyUsedIds;
  const recent3Days = isBlue ? seniorRecent3DaysUsedIds : juniorRecent3DaysUsedIds;

  const blockedIds = new Set([...dailySet]);
  const startIdx = Math.max(0, recent3Days.length - 3);
  for (let i = startIdx; i < recent3Days.length; i++) {
    recent3Days[i].forEach((id) => blockedIds.add(id));
  }

  let candidates = bank.filter((q) => !blockedIds.has(q.id));
  if (candidates.length === 0) candidates = bank.filter((q) => !dailySet.has(q.id));
  if (candidates.length === 0) {
    dailySet.clear();
    candidates = [...bank];
  }

  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  dailySet.add(picked.id);
  return picked;
}

function isCastleInnerState() {
  return (
    gameState === 'CASTLE_HALL' ||
    gameState === 'CASTLE_STAGE1' ||
    gameState === 'CASTLE_STAGE2' ||
    gameState === 'CASTLE_STAGE3' ||
    gameState === 'CASTLE_WIN' ||
    gameState === 'CASTLE_GAMEOVER'
  );
}

function setCastleBanner(msg, frames = 150) {
  castleBannerMsg = msg;
  castleBannerTimer = frames;
}

function recalcCastleLayout() {
  trackGroundY = height - 92;

  hallPrincess.x = width * 0.62;
  hallPrincess.y = trackGroundY;
  hallPrince.targetX = hallPrincess.x - 68;
  hallPrince.y = trackGroundY;

  noteRect.w = min(460, width - 40);
  noteRect.h = 234;
  noteRect.x = (width - noteRect.w) / 2;
  noteRect.y = (height - noteRect.h) / 2 + 45;

  agreeBtnRect.w = 154;
  agreeBtnRect.h = 46;
  agreeBtnRect.x = noteRect.x + noteRect.w * 0.28 - agreeBtnRect.w / 2;
  agreeBtnRect.y = noteRect.y + noteRect.h - 68;

  cancelBtnRect.w = 154;
  cancelBtnRect.h = 46;
  cancelBtnRect.x = noteRect.x + noteRect.w * 0.72 - cancelBtnRect.w / 2;
  cancelBtnRect.y = noteRect.y + noteRect.h - 68;
}

// ==================== 城堡內流程控制 ====================
function enterCastleHall() {
  recalcCastleLayout();
  gameState = 'CASTLE_HALL';
  showCastleNote = false;
  activeQuiz = null;
  hallPrince.x = max(80, width * 0.22);
  hallPrince.y = trackGroundY;
  hallPrince.arrived = false;
  hallDialogueTimer = 0;
  princessLineIdx = 0;
  princeReplyIdx = 0;

  if (quizScore < CASTLE_PLAY_MIN_SCORE) {
    setCastleBanner(`目前積分 ${quizScore} 分（未滿 ${CASTLE_PLAY_MIN_SCORE} 分）：可進入城堡，但不得遊戲！`, 210);
  }
}

function tryStartCastleStage1() {
  if (quizScore < CASTLE_PLAY_MIN_SCORE) {
    setCastleBanner(`目前積分 ${quizScore} 分未滿 ${CASTLE_PLAY_MIN_SCORE} 分，不得遊戲！請先到外面或答題累積至少 100 分。`, 210);
    return false;
  }

  recalcCastleLayout();
  gameState = 'CASTLE_STAGE1';
  showCastleNote = false;
  castlePlayer.x = 120;
  castlePlayer.y = trackGroundY;
  castlePlayer.vx = 0;
  castlePlayer.vy = 0;
  castlePlayer.hp = 5;
  castlePlayer.maxHp = 5;
  castlePlayer.onGround = true;
  castlePlayer.invulnTimer = 0;
  castlePlayer.facing = 1;
  castlePlayer.shootCooldown = 0;

  cStage1.goalX = 2500;
  cStage1.coins = [];
  cStage1.fireballs = [];
  cStage1.piranhas = [];
  cStage1.spawnTimer = 30;

  for (let x = 280; x <= 2300; x += 140) {
    const cy = trackGroundY - 38 - ((x / 140) % 3) * 30;
    cStage1.coins.push({ x, y: cy, r: 12, taken: false });
  }

  for (let x = 520; x <= 2200; x += 420) {
    cStage1.piranhas.push({
      x,
      y: trackGroundY,
      w: 38,
      h: 46,
      phase: random(TWO_PI)
    });
  }
  return true;
}

function startCastleStage2() {
  recalcCastleLayout();
  gameState = 'CASTLE_STAGE2';
  const startY = height * 0.62;
  castlePlayer.x = 120;
  castlePlayer.y = startY;
  castlePlayer.vx = 0;
  castlePlayer.vy = 0;
  castlePlayer.hp = 5;
  castlePlayer.maxHp = 5;
  castlePlayer.onGround = false;
  castlePlayer.invulnTimer = 0;
  castlePlayer.facing = 1;
  castlePlayer.shootCooldown = 0;

  cStage2.safeX = 120;
  cStage2.safeY = startY;
  cStage2.flashTimer = 0;
  cStage2.platforms = [];
  cStage2.bounceClouds = [];
  cStage2.coins = [];
  cStage2.hazards = [];

  cStage2.platforms.push({
    x: 60,
    y: height * 0.66,
    w: 165,
    h: 22,
    moving: false,
    baseX: 60,
    rangeX: 0,
    speed: 0,
    phase: 0,
    dx: 0
  });

  const heights = [
    height * 0.66,
    height * 0.57,
    height * 0.48,
    height * 0.54,
    height * 0.43,
    height * 0.52,
    height * 0.39,
    height * 0.47,
    height * 0.36,
    height * 0.44
  ];

  let curX = 275;
  for (let i = 0; i < 14; i++) {
    const py = heights[i % heights.length] + sin(i * 1.1) * 24;
    const isMoving = i % 3 === 1;
    const pw = isMoving ? 125 : 140;

    cStage2.platforms.push({
      x: curX,
      y: py,
      w: pw,
      h: 20,
      moving: isMoving,
      baseX: curX,
      rangeX: isMoving ? 55 : 0,
      speed: isMoving ? 0.032 : 0,
      phase: i * 0.9,
      dx: 0
    });

    cStage2.coins.push({
      x: curX + pw / 2,
      y: py - 38,
      r: 12,
      taken: false
    });

    if (i % 3 === 2) {
      cStage2.bounceClouds.push({
        x: curX + pw + 45,
        y: py + 14,
        w: 70,
        h: 22,
        bounceVy: -20.5,
        squish: 0
      });
    }

    if (i % 2 === 1 && i > 1) {
      cStage2.hazards.push({
        x: curX + pw * 0.5,
        y: py,
        w: 28,
        h: 24
      });
    }

    curX += isMoving ? 195 : 165;
  }

  cStage2.goalX = curX + 90;
  cStage2.platforms.push({
    x: cStage2.goalX - 55,
    y: height * 0.46,
    w: 170,
    h: 24,
    moving: false,
    baseX: cStage2.goalX - 55,
    rangeX: 0,
    speed: 0,
    phase: 0,
    dx: 0
  });
}

function startCastleStage3() {
  gameState = 'CASTLE_STAGE3';
  setupCastleStage3Layout(true);
}

function setupCastleStage3Layout(resetAll) {
  const floor1Y = max(215, height * 0.32);
  const floor2Y = max(355, height * 0.54);
  const floor3Y = height - 85;
  cStage3.floorsY = [floor1Y, floor2Y, floor3Y];

  cStage3.greenZones = [
    { x: width * 0.24, w: 56, topY: floor1Y, botY: floor2Y },
    { x: width * 0.68, w: 56, topY: floor1Y, botY: floor2Y },
    { x: width * 0.34, w: 56, topY: floor2Y, botY: floor3Y },
    { x: width * 0.78, w: 56, topY: floor2Y, botY: floor3Y }
  ];

  if (resetAll) {
    castlePlayer.x = width * 0.34 + 28;
    castlePlayer.y = floor3Y;
    castlePlayer.vx = 0;
    castlePlayer.vy = 0;
    castlePlayer.hp = 10;
    castlePlayer.maxHp = 10;
    castlePlayer.onGround = true;
    castlePlayer.invulnTimer = 0;
    castlePlayer.facing = 1;
    castlePlayer.shootCooldown = 0;

    cStage3.iceBalls = [];
    cStage3.fireballs = [];

    cStage3.boss = {
      x: width * 0.54,
      y: floor2Y,
      w: 98,
      h: 110,
      hp: 100,
      maxHp: 100,
      vx: 3.2,
      dir: 1,
      floorIdx: 1,
      shootTimer: 68
    };
  }
}

function triggerCastleGameOver(msg) {
  gameState = 'CASTLE_GAMEOVER';
  setCastleBanner(msg, 180);
}

function damageCastlePlayer(stageNum) {
  if (castlePlayer.invulnTimer > 0) return;
  castlePlayer.hp = max(0, castlePlayer.hp - 1);
  castlePlayer.invulnTimer = 55;
  if (castlePlayer.hp <= 0) {
    triggerCastleGameOver(`第 ${stageNum} 關生命值歸零，跳出城堡大廳！`);
  }
}

function shootCastleIceBall() {
  if (gameState !== 'CASTLE_STAGE3' || castlePlayer.shootCooldown > 0) return;
  castlePlayer.shootCooldown = 12;
  cStage3.iceBalls.push({
    x: castlePlayer.x + castlePlayer.facing * 22,
    y: castlePlayer.y - castlePlayer.h * 0.55,
    r: 10,
    vx: castlePlayer.facing * 10.5
  });
}

function updateCastleStage1() {
  if (castlePlayer.invulnTimer > 0) castlePlayer.invulnTimer--;
  if (castlePlayer.shootCooldown > 0) castlePlayer.shootCooldown--;

  let dir = 0;
  if (!isTypingInInput()) {
    if (keyIsDown(LEFT_ARROW)) dir -= 1;
    if (keyIsDown(RIGHT_ARROW)) dir += 1;
  }
  if (dir !== 0) {
    castlePlayer.facing = dir;
    castlePlayer.vx = dir * castlePlayer.moveSpeed;
  } else {
    castlePlayer.vx = 0;
  }

  if (!isTypingInInput() && keyIsDown(UP_ARROW) && castlePlayer.onGround) {
    castlePlayer.vy = castlePlayer.jumpForce;
    castlePlayer.onGround = false;
  }

  castlePlayer.x = max(40, min(cStage1.goalX + 80, castlePlayer.x + castlePlayer.vx));
  castlePlayer.vy += castlePlayer.gravity;
  castlePlayer.y += castlePlayer.vy;
  if (castlePlayer.y >= trackGroundY) {
    castlePlayer.y = trackGroundY;
    castlePlayer.vy = 0;
    castlePlayer.onGround = true;
  }

  cStage1.spawnTimer--;
  if (cStage1.spawnTimer <= 0) {
    const camLeft = max(0, castlePlayer.x - width * 0.35);
    cStage1.fireballs.push({
      x: camLeft + width + 40,
      y: trackGroundY - random(24, 130),
      r: 13,
      vx: random(5.2, 7.5)
    });
    cStage1.spawnTimer = int(random(56, 94));
  }

  for (const c of cStage1.coins) {
    if (!c.taken && dist(castlePlayer.x, castlePlayer.y - castlePlayer.h / 2, c.x, c.y) < castlePlayer.w * 0.6 + c.r) {
      c.taken = true;
      quizScore += 10;
    }
  }

  for (let i = cStage1.fireballs.length - 1; i >= 0; i--) {
    const fb = cStage1.fireballs[i];
    fb.x -= fb.vx;
    if (hitRectCircle(castlePlayer.x - castlePlayer.w / 2, castlePlayer.y - castlePlayer.h, castlePlayer.w, castlePlayer.h, fb.x, fb.y, fb.r)) {
      damageCastlePlayer(1);
      cStage1.fireballs.splice(i, 1);
      if (gameState === 'CASTLE_GAMEOVER') return;
      continue;
    }
    if (fb.x < castlePlayer.x - width) cStage1.fireballs.splice(i, 1);
  }

  for (const p of cStage1.piranhas) {
    p.phase += 0.08;
    if (rectsOverlap(castlePlayer.x - castlePlayer.w / 2 + 4, castlePlayer.y - castlePlayer.h + 4, castlePlayer.w - 8, castlePlayer.h - 4, p.x - p.w / 2, p.y - p.h, p.w, p.h)) {
      damageCastlePlayer(1);
      if (gameState === 'CASTLE_GAMEOVER') return;
    }
  }

  if (abs(castlePlayer.x - cStage1.goalX) < 38 && castlePlayer.y <= trackGroundY && castlePlayer.y >= trackGroundY - 175) {
    quizScore += 30;
    startCastleStage2();
  }
}

function updateCastleStage2() {
  if (castlePlayer.invulnTimer > 0) castlePlayer.invulnTimer--;
  if (cStage2.flashTimer > 0) cStage2.flashTimer--;

  let dir = 0;
  if (!isTypingInInput()) {
    if (keyIsDown(LEFT_ARROW)) dir -= 1;
    if (keyIsDown(RIGHT_ARROW)) dir += 1;
  }
  if (dir !== 0) {
    castlePlayer.facing = dir;
    castlePlayer.vx = dir * castlePlayer.moveSpeed;
  } else {
    castlePlayer.vx = 0;
  }

  if (!isTypingInInput() && keyIsDown(UP_ARROW) && castlePlayer.onGround) {
    castlePlayer.vy = castlePlayer.jumpForce;
    castlePlayer.onGround = false;
  }

  const prevBottom = castlePlayer.y;
  castlePlayer.x = max(30, castlePlayer.x + castlePlayer.vx);
  castlePlayer.vy += castlePlayer.gravity;
  castlePlayer.y += castlePlayer.vy;
  castlePlayer.onGround = false;

  for (const plat of cStage2.platforms) {
    const prevX = plat.x;
    if (plat.moving) {
      plat.phase += plat.speed;
      plat.x = plat.baseX + sin(plat.phase) * plat.rangeX;
    }
    plat.dx = plat.x - prevX;

    const withinX = castlePlayer.x + castlePlayer.w * 0.35 >= plat.x && castlePlayer.x - castlePlayer.w * 0.35 <= plat.x + plat.w;
    if (castlePlayer.vy >= 0 && withinX && prevBottom <= plat.y + 8 && castlePlayer.y >= plat.y) {
      castlePlayer.y = plat.y;
      castlePlayer.vy = 0;
      castlePlayer.onGround = true;
      castlePlayer.x += plat.dx;
      cStage2.safeX = plat.x + plat.w * 0.5;
      cStage2.safeY = plat.y - 4;
    }
  }

  for (const cloud of cStage2.bounceClouds) {
    if (cloud.squish > 0) cloud.squish--;
    const withinX = castlePlayer.x + castlePlayer.w * 0.4 >= cloud.x && castlePlayer.x - castlePlayer.w * 0.4 <= cloud.x + cloud.w;
    if (castlePlayer.vy >= 0 && withinX && prevBottom <= cloud.y + 10 && castlePlayer.y >= cloud.y - 4) {
      castlePlayer.y = cloud.y - 2;
      castlePlayer.vy = cloud.bounceVy;
      castlePlayer.onGround = false;
      cloud.squish = 12;
      quizScore += 5;
    }
  }

  for (const c of cStage2.coins) {
    if (!c.taken && dist(castlePlayer.x, castlePlayer.y - castlePlayer.h / 2, c.x, c.y) < castlePlayer.w * 0.6 + c.r) {
      c.taken = true;
      quizScore += 10;
    }
  }

  for (const hz of cStage2.hazards) {
    if (rectsOverlap(castlePlayer.x - castlePlayer.w * 0.4, castlePlayer.y - castlePlayer.h, castlePlayer.w * 0.8, castlePlayer.h, hz.x - hz.w / 2, hz.y - hz.h, hz.w, hz.h)) {
      damageCastlePlayer(2);
      if (gameState === 'CASTLE_GAMEOVER') return;
    }
  }

  if (castlePlayer.y > height + 40) {
    castlePlayer.hp = max(0, castlePlayer.hp - 1);
    if (castlePlayer.hp <= 0) {
      triggerCastleGameOver('第二關生命值歸零，跳出城堡大廳！');
      return;
    }
    castlePlayer.x = cStage2.safeX;
    castlePlayer.y = cStage2.safeY;
    castlePlayer.vy = 0;
    castlePlayer.invulnTimer = 60;
    cStage2.flashTimer = 45;
    setCastleBanner('掉出雲端扣 1 點生命，回到安全雲台！', 110);
  }

  if (abs(castlePlayer.x - cStage2.goalX) < 38 && abs(castlePlayer.y - height * 0.46) < 160) {
    quizScore += 30;
    startCastleStage3();
  }
}

function updateCastleStage3() {
  if (castlePlayer.invulnTimer > 0) castlePlayer.invulnTimer--;
  if (castlePlayer.shootCooldown > 0) castlePlayer.shootCooldown--;

  const boss = cStage3.boss;

  let dir = 0;
  if (!isTypingInInput()) {
    if (keyIsDown(LEFT_ARROW)) dir -= 1;
    if (keyIsDown(RIGHT_ARROW)) dir += 1;
  }
  if (dir !== 0) {
    castlePlayer.facing = dir;
    castlePlayer.vx = dir * castlePlayer.moveSpeed;
  } else {
    castlePlayer.vx = 0;
  }
  castlePlayer.x = constrain(castlePlayer.x + castlePlayer.vx, 40, width - 40);

  const activeZone = cStage3.greenZones.find(
    (gz) =>
      castlePlayer.x >= gz.x &&
      castlePlayer.x <= gz.x + gz.w &&
      castlePlayer.y >= gz.topY - 8 &&
      castlePlayer.y <= gz.botY + 8
  );

  const climbSpeed = 5.2;
  if (!isTypingInInput() && activeZone && (keyIsDown(UP_ARROW) || keyIsDown(DOWN_ARROW))) {
    castlePlayer.vy = 0;
    castlePlayer.onGround = false;
    if (keyIsDown(UP_ARROW)) {
      castlePlayer.y = max(activeZone.topY, castlePlayer.y - climbSpeed);
    }
    if (keyIsDown(DOWN_ARROW)) {
      castlePlayer.y = min(activeZone.botY, castlePlayer.y + climbSpeed);
    }
  } else {
    if (!isTypingInInput() && keyIsDown(UP_ARROW) && castlePlayer.onGround) {
      castlePlayer.vy = castlePlayer.jumpForce;
      castlePlayer.onGround = false;
    }

    const prevBottom = castlePlayer.y;
    castlePlayer.vy += castlePlayer.gravity;
    castlePlayer.y += castlePlayer.vy;
    castlePlayer.onGround = false;

    for (const fy of cStage3.floorsY) {
      if (castlePlayer.vy >= 0 && prevBottom <= fy + 10 && castlePlayer.y >= fy) {
        castlePlayer.y = fy;
        castlePlayer.vy = 0;
        castlePlayer.onGround = true;
      }
    }
  }

  for (let i = cStage3.iceBalls.length - 1; i >= 0; i--) {
    const ib = cStage3.iceBalls[i];
    ib.x += ib.vx;
    if (rectsOverlap(ib.x - ib.r, ib.y - ib.r, ib.r * 2, ib.r * 2, boss.x - boss.w / 2, boss.y - boss.h, boss.w, boss.h)) {
      boss.hp = max(0, boss.hp - 1);
      quizScore += 2;
      cStage3.iceBalls.splice(i, 1);
      if (boss.hp <= 0) {
        quizScore += 100;
        gameState = 'CASTLE_WIN';
        return;
      }
      continue;
    }
    if (ib.x < -40 || ib.x > width + 40) cStage3.iceBalls.splice(i, 1);
  }

  boss.x += boss.vx * boss.dir;
  if (boss.x > width - 200) boss.dir = -1;
  if (boss.x < 200) boss.dir = 1;

  boss.shootTimer--;
  if (boss.shootTimer <= 0) {
    boss.floorIdx = (boss.floorIdx + 1) % cStage3.floorsY.length;
    boss.y = cStage3.floorsY[boss.floorIdx];

    const baseAngle = atan2(castlePlayer.y - castlePlayer.h * 0.5 - (boss.y - boss.h * 0.5), castlePlayer.x - boss.x);
    const speed = 4.8;
    cStage3.fireballs.push({
      x: boss.x,
      y: boss.y - boss.h * 0.55,
      r: 12,
      vx: cos(baseAngle) * speed,
      vy: sin(baseAngle) * speed
    });
    boss.shootTimer = 68;
  }

  for (let i = cStage3.fireballs.length - 1; i >= 0; i--) {
    const fb = cStage3.fireballs[i];
    fb.x += fb.vx;
    fb.y += fb.vy;
    if (hitRectCircle(castlePlayer.x - castlePlayer.w / 2, castlePlayer.y - castlePlayer.h, castlePlayer.w, castlePlayer.h, fb.x, fb.y, fb.r)) {
      damageCastlePlayer(3);
      cStage3.fireballs.splice(i, 1);
      if (gameState === 'CASTLE_GAMEOVER') return;
      continue;
    }
    if (fb.x < -50 || fb.x > width + 50 || fb.y < -50 || fb.y > height + 50) {
      cStage3.fireballs.splice(i, 1);
    }
  }

  if (rectsOverlap(castlePlayer.x - castlePlayer.w / 2, castlePlayer.y - castlePlayer.h, castlePlayer.w, castlePlayer.h, boss.x - boss.w / 2, boss.y - boss.h, boss.w, boss.h)) {
    damageCastlePlayer(3);
  }
}

function drawCastleGameCanvas() {
  clear();
  if (castleBannerTimer > 0) castleBannerTimer--;

  if (gameState === 'CASTLE_HALL') {
    if (!hallPrince.arrived) {
      hallPrince.x += hallPrince.speed;
      if (hallPrince.x >= hallPrince.targetX) {
        hallPrince.x = hallPrince.targetX;
        hallPrince.arrived = true;
        hallDialogueTimer = 0;
        princessLineIdx = 0;
        princeReplyIdx = 0;
      }
    } else if (!showCastleNote) {
      hallDialogueTimer++;
      if (hallDialogueTimer % 145 === 0) {
        if (princessLineIdx < princessStoryLines.length - 1) {
          princessLineIdx++;
        } else if (princeReplyIdx < princeReplyLines.length - 1) {
          princeReplyIdx++;
        } else {
          showCastleNote = true;
        }
      }
    }

    background(49, 46, 129);
    noStroke();
    fill(67, 56, 202);
    rect(0, 0, width, trackGroundY);
    fill(226, 232, 240);
    rect(0, trackGroundY, width, height - trackGroundY);
    fill(225, 29, 72);
    rect(0, trackGroundY + 6, width, 16);

    drawCastlePrince(hallPrince.x, hallPrince.y, 1, !hallPrince.arrived);
    drawCastlePrincess(hallPrincess.x, hallPrincess.y);

    const pMsg = princessStoryLines[princessLineIdx];
    textSize(17);
    textStyle(BOLD);
    const pBoxW = max(textWidth(pMsg) + 46, 420);
    const pBoxH = 62;
    const pBoxX = width - pBoxW - 22;
    const pBoxY = 122;

    fill(255, 251, 235);
    stroke(244, 63, 94);
    strokeWeight(3);
    rect(pBoxX, pBoxY, pBoxW, pBoxH, 14);
    noStroke();
    fill(190, 18, 60);
    textAlign(CENTER, CENTER);
    text(pMsg, pBoxX + pBoxW / 2, pBoxY + pBoxH / 2);

    if (hallPrince.arrived) {
      const rMsg = princeReplyLines[min(princeReplyIdx, princeReplyLines.length - 1)];
      textSize(17);
      textStyle(BOLD);
      const rBoxW = max(textWidth(rMsg) + 46, 420);
      const rBoxH = 62;
      const rBoxX = 22;
      const rBoxY = 196;

      fill(239, 246, 255);
      stroke(37, 99, 235);
      strokeWeight(3);
      rect(rBoxX, rBoxY, rBoxW, rBoxH, 14);
      noStroke();
      fill(30, 58, 138);
      textAlign(CENTER, CENTER);
      text(rMsg, rBoxX + rBoxW / 2, rBoxY + rBoxH / 2);
    }

    if (showCastleNote) {
      const canPlay = quizScore >= CASTLE_PLAY_MIN_SCORE;
      fill(254, 243, 199);
      stroke(146, 64, 14);
      strokeWeight(3);
      rect(noteRect.x, noteRect.y, noteRect.w, noteRect.h, 14);

      noStroke();
      fill(69, 26, 3);
      textAlign(CENTER, CENTER);
      textSize(21);
      textStyle(BOLD);
      text('是否進入遊戲？', noteRect.x + noteRect.w / 2, noteRect.y + 42);

      fill(canPlay ? color(22, 101, 52) : color(185, 28, 28));
      textSize(14);
      textStyle(BOLD);
      text(
        canPlay
          ? `目前積分 ${quizScore} 分（已滿 100 分）：在「同意」按【滑鼠左鍵】開始`
          : `目前積分 ${quizScore} 分（未滿 100 分）：可進城堡但不得遊戲！`,
        noteRect.x + noteRect.w / 2,
        noteRect.y + 84
      );

      drawSimpleBtn(agreeBtnRect, '同意（左鍵）', canPlay ? color(34, 197, 94) : color(148, 163, 184));
      drawSimpleBtn(cancelBtnRect, '離開大廳', color(239, 68, 68));
    }
  } else if (gameState === 'CASTLE_STAGE1') {
    background(173, 232, 244);
    const camX = max(0, castlePlayer.x - width * 0.35);
    push();
    translate(-camX, 0);

    noStroke();
    fill(34, 197, 94);
    rect(camX - 50, trackGroundY, width + 100, height - trackGroundY);
    fill(21, 128, 61);
    rect(camX - 50, trackGroundY, width + 100, 12);

    for (const c of cStage1.coins) {
      if (c.taken) continue;
      fill(250, 204, 21);
      stroke(202, 138, 4);
      strokeWeight(2);
      ellipse(c.x, c.y, c.r * 2, c.r * 2);
    }

    for (const p of cStage1.piranhas) {
      push();
      translate(p.x, p.y);
      noStroke();
      fill(22, 163, 74);
      rect(-8, -22, 16, 22);
      fill(225, 29, 72);
      ellipse(0, -32, 34, 26);
      fill(255);
      const gap = 4 + abs(sin(p.phase)) * 5;
      triangle(-10, -32 - gap, -4, -26 - gap, 2, -32 - gap);
      triangle(2, -32 + gap, 8, -26 + gap, 14, -32 + gap);
      pop();
    }

    for (const fb of cStage1.fireballs) {
      noStroke();
      fill(249, 115, 22);
      ellipse(fb.x, fb.y, fb.r * 2.2, fb.r * 2.2);
      fill(254, 240, 138);
      ellipse(fb.x + 2, fb.y, fb.r * 1.1, fb.r * 1.1);
    }

    drawCastleFlag(cStage1.goalX, trackGroundY);
    drawCastlePlayer(castlePlayer.x, castlePlayer.y, castlePlayer.facing, castlePlayer.invulnTimer > 0);
    pop();
  } else if (gameState === 'CASTLE_STAGE2') {
    for (let y = 0; y < height; y += 4) {
      const t = y / height;
      noStroke();
      fill(lerp(244, 129, t), lerp(114, 140, t), lerp(182, 248, t));
      rect(0, y, width, 4);
    }

    const camX = max(0, castlePlayer.x - width * 0.35);
    push();
    translate(-camX, 0);

    for (const plat of cStage2.platforms) {
      noStroke();
      fill(plat.moving ? color(56, 189, 248) : color(255, 241, 242));
      rect(plat.x, plat.y, plat.w, plat.h, 10);
      fill(plat.moving ? color(2, 132, 199) : color(251, 207, 232));
      rect(plat.x + 6, plat.y + plat.h - 5, plat.w - 12, 5, 4);
    }

    for (const cloud of cStage2.bounceClouds) {
      const sy = cloud.squish > 0 ? 5 : 0;
      noStroke();
      fill(254, 249, 195);
      ellipse(cloud.x + cloud.w * 0.25, cloud.y + sy, 28, 22);
      ellipse(cloud.x + cloud.w * 0.5, cloud.y - 3 + sy, 36, 26);
      ellipse(cloud.x + cloud.w * 0.75, cloud.y + sy, 28, 22);
    }

    for (const c of cStage2.coins) {
      if (c.taken) continue;
      fill(250, 204, 21);
      stroke(180, 83, 9);
      strokeWeight(2);
      ellipse(c.x, c.y, c.r * 2, c.r * 2);
    }

    for (const hz of cStage2.hazards) {
      noStroke();
      fill(225, 29, 72);
      triangle(hz.x - hz.w / 2, hz.y, hz.x, hz.y - hz.h, hz.x + hz.w / 2, hz.y);
    }

    drawCastleFlag(cStage2.goalX, height * 0.46);
    drawCastlePlayer(castlePlayer.x, castlePlayer.y, castlePlayer.facing, castlePlayer.invulnTimer > 0);
    pop();

    if (cStage2.flashTimer > 0) {
      noStroke();
      fill(255, 255, 255, map(cStage2.flashTimer, 0, 45, 0, 110));
      rect(0, 0, width, height);
    }
  } else if (gameState === 'CASTLE_STAGE3') {
    background(24, 18, 43);

    noStroke();
    for (const gz of cStage3.greenZones) {
      fill(34, 197, 94, 145);
      rect(gz.x, gz.topY, gz.w, gz.botY - gz.topY, 8);
      stroke(134, 239, 172);
      strokeWeight(2);
      for (let y = gz.topY + 14; y < gz.botY - 8; y += 20) {
        line(gz.x + 10, y, gz.x + gz.w - 10, y);
      }
      noStroke();
      fill(220, 252, 231);
      textAlign(CENTER, CENTER);
      textSize(11);
      textStyle(BOLD);
      text('↑↓', gz.x + gz.w / 2, (gz.topY + gz.botY) / 2);
    }

    for (const fy of cStage3.floorsY) {
      fill(71, 85, 105);
      rect(0, fy, width, 16);
      fill(100, 116, 139);
      for (let x = 0; x < width; x += 48) {
        rect(x + 4, fy + 3, 38, 6, 2);
      }
    }

    const boss = cStage3.boss;
    push();
    translate(boss.x, boss.y);
    noStroke();
    fill(190, 18, 60);
    rect(-boss.w / 2, -boss.h, boss.w, boss.h, 14);
    fill(250, 204, 21);
    triangle(-boss.w * 0.35, -boss.h, -boss.w * 0.5, -boss.h - 24, -boss.w * 0.15, -boss.h);
    triangle(boss.w * 0.35, -boss.h, boss.w * 0.5, -boss.h - 24, boss.w * 0.15, -boss.h);
    fill(254, 240, 138);
    ellipse(-16, -boss.h + 36, 14, 14);
    ellipse(16, -boss.h + 36, 14, 14);

    const bw = 150;
    fill(30, 41, 59);
    rect(-bw / 2, -boss.h - 42, bw, 14, 6);
    fill(244, 63, 94);
    rect(-bw / 2, -boss.h - 42, bw * (boss.hp / boss.maxHp), 14, 6);
    fill(255);
    textAlign(CENTER, CENTER);
    textSize(12);
    textStyle(BOLD);
    text(`BOSS HP：${boss.hp} / ${boss.maxHp}`, 0, -boss.h - 35);
    pop();

    for (const ib of cStage3.iceBalls) {
      noStroke();
      fill(56, 189, 248);
      ellipse(ib.x, ib.y, ib.r * 2.2, ib.r * 2.2);
      fill(224, 242, 254);
      ellipse(ib.x, ib.y, ib.r * 1.1, ib.r * 1.1);
    }

    for (const fb of cStage3.fireballs) {
      noStroke();
      fill(251, 146, 60);
      ellipse(fb.x, fb.y, fb.r * 2.2, fb.r * 2.2);
      fill(254, 249, 195);
      ellipse(fb.x, fb.y, fb.r * 1.1, fb.r * 1.1);
    }

    drawCastlePlayer(castlePlayer.x, castlePlayer.y, castlePlayer.facing, castlePlayer.invulnTimer > 0);
  } else if (gameState === 'CASTLE_WIN' || gameState === 'CASTLE_GAMEOVER') {
    background(gameState === 'CASTLE_WIN' ? color(20, 83, 45) : color(69, 10, 10));
    noStroke();
    fill(gameState === 'CASTLE_WIN' ? color(250, 204, 21) : color(254, 202, 202));
    textAlign(CENTER, CENTER);
    textSize(36);
    textStyle(BOLD);
    text(gameState === 'CASTLE_WIN' ? '通關勝利（WIN）！擊敗大 BOSS！' : '挑戰失敗（GAMEOVER）', width / 2, height * 0.36);

    fill(255);
    textSize(18);
    textStyle(NORMAL);
    text(`目前積分：${quizScore} 分（與城堡外相同）`, width / 2, height * 0.48);
    text('點擊畫面或按【Enter】回到城堡大廳｜按 M 回 3D 群島', width / 2, height * 0.58);
  }

  if (castleBannerTimer > 0 && castleBannerMsg) {
    noStroke();
    fill(15, 23, 42, 235);
    rect(width / 2 - 290, 270, 580, 40, 8);
    fill(253, 224, 71);
    textAlign(CENTER, CENTER);
    textSize(14);
    textStyle(BOLD);
    text(castleBannerMsg, width / 2, 290);
  }
}

function drawCastlePrince(x, y, facing, walking) {
  push();
  translate(x, y);
  scale(facing, 1);
  noStroke();
  fill(239, 68, 68);
  rect(-16, -38, 12, 34, 4);
  fill(37, 99, 235);
  rect(-11, -36, 22, 22, 5);
  fill(30, 41, 59);
  const swing = walking ? sin(frameCount * 0.25) * 6 : 0;
  rect(-9, -14, 7, 14 + swing, 2);
  rect(2, -14, 7, 14 - swing, 2);
  fill(255, 228, 230);
  ellipse(0, -47, 22, 20);
  fill(250, 204, 21);
  triangle(-9, -56, -6, -67, -2, -57);
  triangle(-2, -57, 0, -69, 2, -57);
  triangle(2, -57, 6, -67, 9, -56);
  rect(-9, -58, 18, 4);
  pop();
}

function drawCastlePrincess(x, y) {
  push();
  translate(x, y);
  noStroke();
  fill(244, 114, 182);
  triangle(-18, 0, 18, 0, 0, -34);
  fill(251, 207, 232);
  rect(-9, -40, 18, 14, 4);
  fill(255, 228, 230);
  ellipse(0, -49, 20, 18);
  fill(250, 204, 21);
  ellipse(0, -59, 14, 6);
  pop();
}

function drawCastlePlayer(x, y, facing, blink) {
  if (blink && frameCount % 8 < 4) return;
  drawCastlePrince(x, y, facing, abs(castlePlayer.vx) > 0.2);
}

function drawCastleFlag(gx, baseY) {
  push();
  translate(gx, baseY);
  stroke(226, 232, 240);
  strokeWeight(5);
  line(0, 0, 0, -165);
  noStroke();
  fill(250, 204, 21);
  ellipse(0, -168, 14, 14);
  fill(34, 197, 94);
  triangle(2, -160, 46, -142, 2, -124);
  pop();
}

function drawSimpleBtn(r, label, col) {
  fill(col);
  stroke(255);
  strokeWeight(1.5);
  rect(r.x, r.y, r.w, r.h, 8);
  noStroke();
  fill(255);
  textAlign(CENTER, CENTER);
  textSize(15);
  textStyle(BOLD);
  text(label, r.x + r.w / 2, r.y + r.h / 2);
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function hitRectCircle(rx, ry, rw, rh, cx, cy, cr) {
  const closestX = constrain(cx, rx, rx + rw);
  const closestY = constrain(cy, ry, ry + rh);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < cr * cr;
}

function inRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function isTypingInInput() {
  const el = document.activeElement;
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
}

// ==================== 進入房間彈窗：是否進入多人模式？（是 / 否） ====================
function showMultiplayerChoiceModal() {
  if (!mpModePromptModal) {
    mpModePromptModal = document.createElement('div');
    mpModePromptModal.style.position = 'fixed';
    mpModePromptModal.style.inset = '0';
    mpModePromptModal.style.zIndex = '2000';
    mpModePromptModal.style.display = 'flex';
    mpModePromptModal.style.alignItems = 'center';
    mpModePromptModal.style.justifyContent = 'center';
    mpModePromptModal.style.background = 'rgba(15, 23, 42, 0.72)';
    mpModePromptModal.style.backdropFilter = 'blur(4px)';
    mpModePromptModal.style.fontFamily = 'sans-serif';

    const card = document.createElement('div');
    card.style.width = '440px';
    card.style.maxWidth = '92vw';
    card.style.padding = '26px 28px';
    card.style.borderRadius = '20px';
    card.style.background = 'linear-gradient(145deg, #0f172a, #1e293b)';
    card.style.border = '2px solid #facc15';
    card.style.boxShadow = '0 18px 40px rgba(0, 0, 0, 0.45)';
    card.style.color = '#f8fafc';
    card.style.textAlign = 'center';

    card.innerHTML = `
      <div style="font-size:22px;font-weight:bold;color:#facc15;margin-bottom:10px;">是否進入多人模式？</div>
      <div id="mpModalDesc" style="font-size:14px;line-height:1.65;color:#e2e8f0;margin-bottom:18px;">
        選擇「<b>是</b>」將開啟 <b>多人答題搶地遊戲</b>：<br>
        • 每個設施固定 <b>5 道題</b>，答對最多次即插上代表色旗幟（有人反超立即換旗）<br>
        • 遊戲進行 <b>一天</b>（15 秒 = 1 小時），最多旗幟者勝出並上頒獎台灑花！
      </div>
      <div style="display:flex;gap:14px;justify-content:center;">
        <button id="mpChoiceYesBtn" style="cursor:pointer;border:none;border-radius:12px;padding:11px 32px;font-size:16px;font-weight:bold;background:#22c55e;color:#052e16;box-shadow:0 4px 12px rgba(34,197,94,0.35);">是</button>
        <button id="mpChoiceNoBtn" style="cursor:pointer;border:none;border-radius:12px;padding:11px 32px;font-size:16px;font-weight:bold;background:#64748b;color:#f8fafc;">否</button>
      </div>
    `;
    mpModePromptModal.appendChild(card);
    document.body.appendChild(mpModePromptModal);

    document.getElementById('mpChoiceYesBtn').onclick = () => {
      mpModePromptModal.style.display = 'none';
      activateMultiplayerTerritoryMode(true);
    };

    document.getElementById('mpChoiceNoBtn').onclick = () => {
      mpModePromptModal.style.display = 'none';
      isMultiplayerTerritoryMode = false;
    };
  }

  const descEl = document.getElementById('mpModalDesc');
  if (descEl) {
    descEl.innerHTML =
      `已進入房間 <b>#${mpRoomCode || '----'}</b>｜你的代表色：<span style="color:${mpMyColorHex};font-weight:bold;">● ${mpMyColorName}</span><br>` +
      `選擇「<b>是</b>」開始 <b>多人答題搶地遊戲</b>（每設施固定 5 題、答對最多插旗、反超換旗、一天後最多旗幟者上頒獎台灑花）`;
  }
  mpModePromptModal.style.display = 'flex';
}

function activateMultiplayerTerritoryMode(emitToServer = true) {
  isMultiplayerTerritoryMode = true;
  showPodiumCelebration = false;
  podiumStandings = [];
  confettiParticles = [];
  mpFacilityProgress = {};
  gameMinutes = 5 * 60; // 從清晨 05:00 開始進行一天

  if (emitToServer && mpSocket && mpSocket.connected) {
    mpSocket.emit('startMultiplayerMode');
  }
  renderMpRankBox();
}

// 觸發「一天結束 -> 冠軍上頒獎台灑花」
function triggerDayEndPodium(standings) {
  showPodiumCelebration = true;
  podiumStandings = Array.isArray(standings) && standings.length > 0
    ? standings
    : [{
        rank: 1,
        nickname: mpNickname,
        colorHex: mpMyColorHex,
        flagCount: Object.values(mpFacilitiesState).filter((f) => f && f.ownerId === mpMyId).length
      }];

  activeQuiz = null;
  confettiParticles = [];
  const palette = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#c084fc', '#fb7185', '#fb923c'];
  for (let i = 0; i < 160; i++) {
    confettiParticles.push({
      x: random(width),
      y: random(-height, 0),
      w: random(7, 13),
      h: random(5, 10),
      vy: random(2.2, 5.4),
      vx: random(-1.4, 1.4),
      angle: random(TWO_PI),
      spin: random(-0.12, 0.12),
      col: palette[i % palette.length]
    });
  }
}

function drawPodiumAndConfettiOverlay() {
  if (!showPodiumCelebration) return;

  noStroke();
  fill(15, 23, 42, 215);
  rect(0, 0, width, height);

  // 灑花特效
  for (const p of confettiParticles) {
    p.x += p.vx + sin(frameCount * 0.05 + p.y * 0.02) * 0.6;
    p.y += p.vy;
    p.angle += p.spin;
    if (p.y > height + 20) {
      p.y = -15;
      p.x = random(width);
    }
    push();
    translate(p.x, p.y);
    rotate(p.angle);
    fill(p.col);
    rect(-p.w / 2, -p.h / 2, p.w, p.h, 2);
    pop();
  }

  const winner = podiumStandings[0];
  fill(250, 204, 21);
  textAlign(CENTER, CENTER);
  textSize(34);
  textStyle(BOLD);
  text('🏆 一天搶地結算！冠軍上頒獎台灑花 🏆', width / 2, height * 0.16);

  if (winner) {
    fill(255);
    textSize(20);
    text(`總冠軍：【${winner.nickname}】共插上 ${winner.flagCount} 面代表旗幟！`, width / 2, height * 0.23);
  }

  // 繪製第 2 名（左）、第 1 名（中最高）、第 3 名（右）頒獎台
  const baseGroundY = height * 0.78;
  const podiumSlots = [
    { idx: 1, xOff: -175, w: 145, h: 125, label: '第 2 名', col: '#94a3b8' },
    { idx: 0, xOff: 0,    w: 165, h: 175, label: '第 1 名', col: '#facc15' },
    { idx: 2, xOff: 175,  w: 145, h: 95,  label: '第 3 名', col: '#d97706' }
  ];

  for (const slot of podiumSlots) {
    const px = width / 2 + slot.xOff;
    const topY = baseGroundY - slot.h;

    fill(slot.col);
    stroke(255);
    strokeWeight(2);
    rect(px - slot.w / 2, topY, slot.w, slot.h, 10, 10, 0, 0);

    noStroke();
    fill(15, 23, 42);
    textAlign(CENTER, CENTER);
    textSize(18);
    textStyle(BOLD);
    text(slot.label, px, topY + 26);

    const playerInfo = podiumStandings[slot.idx];
    if (playerInfo) {
      // 站在頒獎台上的小王子角色（披風為該玩家代表色）
      push();
      translate(px, topY);
      fill(playerInfo.colorHex || '#ef4444');
      rect(-15, -38, 30, 32, 5);
      fill(255, 228, 230);
      ellipse(0, -48, 22, 20);
      fill(250, 204, 21);
      triangle(-9, -57, 0, -70, 9, -57);
      pop();

      fill(255);
      textSize(15);
      text(playerInfo.nickname, px, topY - 84);
      fill(253, 224, 71);
      textSize(13);
      text(`🚩 ${playerInfo.flagCount} 旗`, px, topY + 54);
    }
  }

  fill(226, 232, 240);
  textSize(15);
  textStyle(NORMAL);
  text('點擊畫面或按【Enter】繼續新一輪挑戰', width / 2, height * 0.87);
}

// ==================== 多人連線 UI 與 Socket.io 整合 ====================
function initMultiplayerSystem() {
  createMultiplayerPanel();
  if (typeof io === 'undefined') {
    // 即使未啟動後端伺服器，進入房間/畫面時也跳出多人模式選項彈窗
    if (!mpModePromptShown) {
      mpModePromptShown = true;
      showMultiplayerChoiceModal();
    }
    appendMpChatLine({
      system: true,
      time: '--:--:--',
      text: '尚未偵測到 Socket.io 伺服器（請啟動 node server.js 可即時連線多人搶地）'
    });
    return;
  }

  mpSocket = io(MULTIPLAYER_SERVER_URL, {
    transports: ['websocket', 'polling']
  });

  mpSocket.on('connect', () => {
    mpMyId = mpSocket.id;
    mpSocket.emit('join', {
      nickname: mpNickname,
      characterId: currentWorld === 'blue' ? 2 : 1
    });
  });

  mpSocket.on('joinedRoom', (info) => {
    mpMyId = info.playerId || mpSocket.id;
    mpRoomCode = info.roomCode || '';
    mpNickname = info.nickname || mpNickname;
    mpMyColorHex = info.colorHex || mpMyColorHex;
    mpMyColorInt = typeof info.colorInt === 'number' ? info.colorInt : mpMyColorInt;
    mpMyColorName = info.colorName || mpMyColorName;

    mpCorrectCount = 0;
    mpFirstTryCorrect = 0;
    mpCurrentQuestionHadWrong = false;
    mpFacilitiesState = info.facilities || {};
    mpStandings = info.standings || [];
    updateFacilityFlags(mpFacilitiesState);

    if (mpRoomBadgeEl) mpRoomBadgeEl.textContent = `#${mpRoomCode}`;
    const roomInput = document.getElementById('mpRoomInput');
    if (roomInput) roomInput.value = mpRoomCode;

    if (mpChatLogEl) mpChatLogEl.innerHTML = '';
    (info.chatHistory || []).forEach((msg) => appendMpChatLine(msg));

    if (info.multiplayerActive && !info.dayEnded) {
      isMultiplayerTerritoryMode = true;
      mpDayStartTime = info.dayStartTime || Date.now();
      mpDayDurationMs = info.dayDurationMs || 24 * 15000;
    }

    // 進入房間後跳出選項：是否進入多人模式？是 / 否
    showMultiplayerChoiceModal();
    renderMpRankBox();
  });

  mpSocket.on('multiplayerStarted', (data) => {
    isMultiplayerTerritoryMode = true;
    showPodiumCelebration = false;
    mpDayStartTime = (data && data.dayStartTime) || Date.now();
    mpDayDurationMs = (data && data.dayDurationMs) || 24 * 15000;
    gameMinutes = 5 * 60;
    renderMpRankBox();
  });

  mpSocket.on('territoryUpdate', (data) => {
    if (!data) return;
    if (typeof data.multiplayerActive === 'boolean') {
      isMultiplayerTerritoryMode = data.multiplayerActive;
    }
    if (data.dayStartTime) mpDayStartTime = data.dayStartTime;
    if (data.dayDurationMs) mpDayDurationMs = data.dayDurationMs;
    if (data.facilities) {
      mpFacilitiesState = data.facilities;
      updateFacilityFlags(mpFacilitiesState);
    }
    if (Array.isArray(data.standings)) {
      mpStandings = data.standings;
    }
    renderMpRankBox();
  });

  mpSocket.on('dayEnded', (data) => {
    const standings = data && Array.isArray(data.standings) ? data.standings : mpStandings;
    triggerDayEndPodium(standings);
  });

  mpSocket.on('chat', (msg) => {
    appendMpChatLine(msg);
  });

  mpSocket.on('players', (list) => {
    if (!Array.isArray(list) || !scene) return;
    if (mpOnlineCountEl) mpOnlineCountEl.textContent = `同房線上：${list.length} 人`;

    const activeIds = new Set();
    for (const p of list) {
      if (!p || p.id === mpMyId) continue;
      activeIds.add(p.id);

      let entry = mpRemotePlayers.get(p.id);
      if (!entry) {
        entry = createRemotePlayerMesh(p);
        mpRemotePlayers.set(p.id, entry);
      }
      entry.x = Number(p.x) || 0;
      entry.z = Number(p.z) || 0;
      entry.facing = Number(p.facing) || 0;
      if (entry.labelEl && p.nickname) {
        entry.labelEl.textContent = p.nickname;
      }
    }

    for (const [id, entry] of mpRemotePlayers.entries()) {
      if (!activeIds.has(id)) {
        if (entry.group) scene.remove(entry.group);
        if (entry.labelEl && entry.labelEl.parentNode) {
          entry.labelEl.parentNode.removeChild(entry.labelEl);
        }
        mpRemotePlayers.delete(id);
      }
    }
  });

  mpSocket.on('rank', (ranks) => {
    mpRankList = Array.isArray(ranks) ? ranks : [];
    renderMpRankBox();
  });

  mpSocket.on('roundReset', () => {
    mpCorrectCount = 0;
    mpFirstTryCorrect = 0;
    mpCurrentQuestionHadWrong = false;
    mpFacilityProgress = {};
    mpFacilitiesState = {};
    showPodiumCelebration = false;
    updateFacilityFlags({});
    quizScore = INITIAL_SCORE;
    wrongCount = 0;
    wrongRecords = [];
    gameMinutes = 5 * 60;
    appendMpChatLine({
      system: true,
      time: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
      text: '老師已重置本局，排行榜、旗幟與答題進度歸零開新一局！'
    });
  });

  mpSocket.on('resetResult', (res) => {
    if (res && res.message) {
      alert(res.message);
    }
  });
}

function createRemotePlayerMesh(p) {
  const group = new THREE.Group();
  const bodyColor = typeof p.colorInt === 'number' ? p.colorInt : (p.characterId === 2 ? 0x0284c7 : 0xf43f5e);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.75, 0.34),
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45 })
  );
  body.position.y = 0.65;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xffedd5, roughness: 0.55 })
  );
  head.position.y = 1.26;
  head.castShadow = true;
  group.add(head);

  const crown = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.22, 5),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 })
  );
  crown.position.y = 1.56;
  group.add(crown);

  scene.add(group);

  const labelEl = document.createElement('div');
  labelEl.textContent = p.nickname || '室友玩家';
  labelEl.style.position = 'fixed';
  labelEl.style.zIndex = '997';
  labelEl.style.padding = '2px 8px';
  labelEl.style.borderRadius = '999px';
  labelEl.style.background = 'rgba(15, 23, 42, 0.85)';
  labelEl.style.border = `1px solid ${p.colorHex || 'rgba(250, 204, 21, 0.65)'}`;
  labelEl.style.color = p.colorHex || '#fde047';
  labelEl.style.fontFamily = 'sans-serif';
  labelEl.style.fontSize = '12px';
  labelEl.style.fontWeight = 'bold';
  labelEl.style.pointerEvents = 'none';
  labelEl.style.transform = 'translate(-50%, -100%)';
  document.body.appendChild(labelEl);

  return { group, labelEl, x: 0, z: 0, facing: 0 };
}

function updateMultiplayerSync() {
  if (!mpSocket || !mpSocket.connected) return;

  const now = millis();
  if (prince && prince.mesh && now - mpLastMoveSentAt >= 100) {
    mpLastMoveSentAt = now;
    mpSocket.emit('move', {
      x: prince.mesh.position.x,
      z: prince.mesh.position.z,
      facing: prince.mesh.rotation.y || 0
    });
  }

  if (camera && renderer) {
    for (const entry of mpRemotePlayers.values()) {
      const groundY = typeof getSurfaceHeightAt === 'function' ? getSurfaceHeightAt(entry.x, entry.z) : 0;
      entry.group.position.set(entry.x, groundY, entry.z);
      entry.group.rotation.y = entry.facing;

      if (gameState === 'WORLD_3D') {
        const topVec = new THREE.Vector3(entry.x, groundY + 1.85, entry.z);
        topVec.project(camera);
        const sx = (topVec.x * 0.5 + 0.5) * windowWidth;
        const sy = (-topVec.y * 0.5 + 0.5) * windowHeight;
        const isVisible = topVec.z < 1 && sx >= 0 && sx <= windowWidth && sy >= 0 && sy <= windowHeight;
        entry.labelEl.style.display = isVisible ? 'block' : 'none';
        if (isVisible) {
          entry.labelEl.style.left = `${sx}px`;
          entry.labelEl.style.top = `${sy}px`;
        }
      } else {
        entry.labelEl.style.display = 'none';
      }
    }
  }
}

function createMultiplayerPanel() {
  if (mpPanelEl) return;

  mpPanelEl = document.createElement('div');
  mpPanelEl.style.position = 'fixed';
  mpPanelEl.style.right = '22px';
  mpPanelEl.style.bottom = '18px';
  mpPanelEl.style.zIndex = '1002';
  mpPanelEl.style.width = '310px';
  mpPanelEl.style.maxWidth = '92vw';
  mpPanelEl.style.padding = '12px 14px';
  mpPanelEl.style.borderRadius = '14px';
  mpPanelEl.style.background = 'rgba(15, 23, 42, 0.92)';
  mpPanelEl.style.border = '1px solid rgba(173, 232, 244, 0.55)';
  mpPanelEl.style.boxShadow = '0 8px 24px rgba(0, 0, 0, 0.3)';
  mpPanelEl.style.color = '#f8fafc';
  mpPanelEl.style.fontFamily = 'sans-serif';
  mpPanelEl.style.fontSize = '12.5px';

  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'center';
  header.style.marginBottom = '8px';

  const titleSpan = document.createElement('span');
  titleSpan.innerHTML = '<b>多人房間</b> ';
  mpRoomBadgeEl = document.createElement('span');
  mpRoomBadgeEl.textContent = '#----';
  mpRoomBadgeEl.style.padding = '2px 8px';
  mpRoomBadgeEl.style.borderRadius = '999px';
  mpRoomBadgeEl.style.background = '#ade8f4';
  mpRoomBadgeEl.style.color = '#0f172a';
  mpRoomBadgeEl.style.fontWeight = 'bold';
  titleSpan.appendChild(mpRoomBadgeEl);

  mpOnlineCountEl = document.createElement('span');
  mpOnlineCountEl.textContent = '同房線上：1 人';
  mpOnlineCountEl.style.color = '#86efac';
  mpOnlineCountEl.style.fontWeight = 'bold';

  header.appendChild(titleSpan);
  header.appendChild(mpOnlineCountEl);
  mpPanelEl.appendChild(header);

  const roomRow = document.createElement('div');
  roomRow.style.display = 'flex';
  roomRow.style.gap = '5px';
  roomRow.style.marginBottom = '8px';

  const nickInput = document.createElement('input');
  nickInput.id = 'mpNickInput';
  nickInput.maxLength = 12;
  nickInput.value = mpNickname;
  nickInput.placeholder = '暱稱(12字)';
  nickInput.style.width = '76px';
  nickInput.style.padding = '4px 6px';
  nickInput.style.borderRadius = '6px';
  nickInput.style.border = '1px solid #475569';
  nickInput.style.background = '#1e293b';
  nickInput.style.color = '#f8fafc';
  nickInput.style.fontSize = '12px';

  const roomInput = document.createElement('input');
  roomInput.id = 'mpRoomInput';
  roomInput.maxLength = 4;
  roomInput.placeholder = '4位房號';
  roomInput.style.width = '58px';
  roomInput.style.padding = '4px 6px';
  roomInput.style.borderRadius = '6px';
  roomInput.style.border = '1px solid #475569';
  roomInput.style.background = '#1e293b';
  roomInput.style.color = '#fde047';
  roomInput.style.fontWeight = 'bold';
  roomInput.style.fontSize = '12px';

  const btnJoin = document.createElement('button');
  btnJoin.textContent = '進房';
  btnJoin.style.cursor = 'pointer';
  btnJoin.style.border = 'none';
  btnJoin.style.borderRadius = '6px';
  btnJoin.style.padding = '4px 8px';
  btnJoin.style.background = '#2563eb';
  btnJoin.style.color = '#fff';
  btnJoin.style.fontWeight = 'bold';
  btnJoin.style.fontSize = '12px';
  btnJoin.onclick = () => {
    if (!mpSocket) return;
    const nick = (nickInput.value || '玩家').trim().slice(0, 12) || '玩家';
    const code = roomInput.value.trim();
    if (!/^\d{4}$/.test(code)) {
      alert('請輸入 4 位數字房間號碼！');
      return;
    }
    mpNickname = nick;
    mpSocket.emit('join', {
      nickname: mpNickname,
      characterId: currentWorld === 'blue' ? 2 : 1,
      roomCode: code
    });
  };

  const btnNewRoom = document.createElement('button');
  btnNewRoom.textContent = '開新房';
  btnNewRoom.style.cursor = 'pointer';
  btnNewRoom.style.border = 'none';
  btnNewRoom.style.borderRadius = '6px';
  btnNewRoom.style.padding = '4px 8px';
  btnNewRoom.style.background = '#16a34a';
  btnNewRoom.style.color = '#fff';
  btnNewRoom.style.fontWeight = 'bold';
  btnNewRoom.style.fontSize = '12px';
  btnNewRoom.onclick = () => {
    if (!mpSocket) return;
    const nick = (nickInput.value || '玩家').trim().slice(0, 12) || '玩家';
    mpNickname = nick;
    mpSocket.emit('join', {
      nickname: mpNickname,
      characterId: currentWorld === 'blue' ? 2 : 1
    });
  };

  roomRow.appendChild(nickInput);
  roomRow.appendChild(roomInput);
  roomRow.appendChild(btnJoin);
  roomRow.appendChild(btnNewRoom);
  mpPanelEl.appendChild(roomRow);

  mpRankBoxEl = document.createElement('div');
  mpRankBoxEl.style.padding = '6px 8px';
  mpRankBoxEl.style.marginBottom = '8px';
  mpRankBoxEl.style.borderRadius = '8px';
  mpRankBoxEl.style.background = 'rgba(30, 41, 59, 0.85)';
  mpRankBoxEl.style.fontSize = '11.5px';
  mpRankBoxEl.style.lineHeight = '1.45';
  mpRankBoxEl.innerHTML = '<div style="color:#facc15;font-weight:bold;">搶地旗幟排行榜（最多旗幟獲勝）</div><div style="color:#94a3b8;">等待玩家搶地...</div>';
  mpPanelEl.appendChild(mpRankBoxEl);

  mpChatLogEl = document.createElement('div');
  mpChatLogEl.style.height = '118px';
  mpChatLogEl.style.overflowY = 'auto';
  mpChatLogEl.style.padding = '6px 8px';
  mpChatLogEl.style.marginBottom = '6px';
  mpChatLogEl.style.borderRadius = '8px';
  mpChatLogEl.style.background = 'rgba(2, 6, 23, 0.78)';
  mpChatLogEl.style.border = '1px solid #334155';
  mpChatLogEl.style.fontSize = '12px';
  mpChatLogEl.style.lineHeight = '1.5';
  mpPanelEl.appendChild(mpChatLogEl);

  const chatRow = document.createElement('div');
  chatRow.style.display = 'flex';
  chatRow.style.gap = '5px';

  const chatInput = document.createElement('input');
  chatInput.id = 'mpChatInput';
  chatInput.maxLength = 80;
  chatInput.placeholder = '輸入聊天訊息按 Enter...';
  chatInput.style.flex = '1';
  chatInput.style.padding = '5px 8px';
  chatInput.style.borderRadius = '6px';
  chatInput.style.border = '1px solid #475569';
  chatInput.style.background = '#1e293b';
  chatInput.style.color = '#f8fafc';
  chatInput.style.fontSize = '12px';
  chatInput.onkeydown = (e) => {
    if (e.key === 'Enter') {
      sendMpChat();
    }
  };

  const btnSend = document.createElement('button');
  btnSend.textContent = '送出';
  btnSend.style.cursor = 'pointer';
  btnSend.style.border = 'none';
  btnSend.style.borderRadius = '6px';
  btnSend.style.padding = '5px 9px';
  btnSend.style.background = '#0284c7';
  btnSend.style.color = '#fff';
  btnSend.style.fontWeight = 'bold';
  btnSend.style.fontSize = '12px';
  btnSend.onclick = sendMpChat;

  const btnReset = document.createElement('button');
  btnReset.textContent = '重置';
  btnReset.title = '老師輸入密碼開新一局';
  btnReset.style.cursor = 'pointer';
  btnReset.style.border = 'none';
  btnReset.style.borderRadius = '6px';
  btnReset.style.padding = '5px 7px';
  btnReset.style.background = '#475569';
  btnReset.style.color = '#fde047';
  btnReset.style.fontWeight = 'bold';
  btnReset.style.fontSize = '11.5px';
  btnReset.onclick = () => {
    if (!mpSocket) return;
    const key = prompt('請輸入老師重置密碼（TEACHER_KEY）：', '');
    if (key !== null) {
      mpSocket.emit('reset', { teacherKey: key });
    }
  };

  chatRow.appendChild(chatInput);
  chatRow.appendChild(btnSend);
  chatRow.appendChild(btnReset);
  mpPanelEl.appendChild(chatRow);

  document.body.appendChild(mpPanelEl);
}

function sendMpChat() {
  const input = document.getElementById('mpChatInput');
  if (!input || !mpSocket) return;
  const text = input.value.trim();
  if (!text) return;
  mpSocket.emit('chat', { text });
  input.value = '';
}

function appendMpChatLine(msg) {
  if (!mpChatLogEl || !msg) return;
  const line = document.createElement('div');
  if (msg.system) {
    line.style.color = '#ade8f4';
    line.textContent = `[${msg.time}] ${msg.text}`;
  } else {
    line.style.color = msg.senderId === mpMyId ? '#fde047' : '#f8fafc';
    line.textContent = `[${msg.time}] ${msg.nickname}：${msg.text}`;
  }
  mpChatLogEl.appendChild(line);
  mpChatLogEl.scrollTop = mpChatLogEl.scrollHeight;
}

function renderMpRankBox() {
  if (!mpRankBoxEl) return;
  if (isMultiplayerTerritoryMode && mpStandings.length > 0) {
    const rows = mpStandings.slice(0, 5).map((s) => {
      return `<div>#${s.rank} <span style="color:${s.colorHex};">●</span> <b>${s.nickname}</b>：<b>${s.flagCount} 旗</b>（答對 ${s.correctCount} 題）</div>`;
    });
    mpRankBoxEl.innerHTML =
      `<div style="color:#facc15;font-weight:bold;margin-bottom:2px;">🚩 多人搶地旗幟榜（你的顏色：<span style="color:${mpMyColorHex};">${mpMyColorName}</span>）</div>` +
      rows.join('');
    return;
  }

  const topRows = mpRankList.slice(0, 5).map((r) => {
    const doneTag = r.completed && typeof r.elapsedMs === 'number'
      ? `｜第${r.finishOrder}名 (${(r.elapsedMs / 1000).toFixed(1)}s)`
      : '';
    return `<div>#${r.rank} <b>${r.nickname}</b>：${r.correctCount} 題（首對 ${r.firstTryCorrect}）${doneTag}</div>`;
  });
  mpRankBoxEl.innerHTML =
    `<div style="color:#facc15;font-weight:bold;margin-bottom:2px;">房間排行榜（點擊「是」開啟搶地模式）</div>` +
    (topRows.length ? topRows.join('') : '<div style="color:#94a3b8;">等待玩家答題...</div>');
}

// ==================== 原本 3D 群島與問答系統 ====================
function setup() {
  const cnv = createCanvas(windowWidth, windowHeight);
  cnv.position(0, 0);
  cnv.style('display', 'block');
  cnv.elt.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  recalcCastleLayout();
  createHUD();

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(currentFov, windowWidth / windowHeight, 0.1, 600);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(windowWidth, windowHeight, false);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.top = '0';
  renderer.domElement.style.left = '0';
  renderer.domElement.style.zIndex = '1';
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  setupLights();
  loadWorld('warm');
  initMultiplayerSystem();
  lastFrameMillis = millis();
  pausedMillis = lastFrameMillis;
}

function loadWorld(mode) {
  currentWorld = mode;
  isAtEnclaveBoundary = false;
  while (scene.children.length > 0) {
    scene.remove(scene.children[0]);
  }
  for (const entry of mpRemotePlayers.values()) {
    if (entry.labelEl && entry.labelEl.parentNode) {
      entry.labelEl.parentNode.removeChild(entry.labelEl);
    }
  }
  mpRemotePlayers.clear();

  setupLights();
  buildSceneObjects(scene, mode);
  updateFacilityFlags(mpFacilitiesState);
  updateCameraFollowingPrince();
}

function toggleTopDropdown(tabName) {
  activeTopTab = activeTopTab === tabName ? null : tabName;
  renderTopDropdowns();
}

function createHUD() {
  topMenuBar = document.createElement('div');
  topMenuBar.style.position = 'fixed';
  topMenuBar.style.top = '12px';
  topMenuBar.style.left = '50%';
  topMenuBar.style.transform = 'translateX(-50%)';
  topMenuBar.style.zIndex = '1001';
  topMenuBar.style.display = 'flex';
  topMenuBar.style.alignItems = 'center';
  topMenuBar.style.gap = '8px';
  topMenuBar.style.padding = '6px 14px';
  topMenuBar.style.borderRadius = '999px';
  topMenuBar.style.background = 'rgba(15, 23, 42, 0.92)';
  topMenuBar.style.border = '1px solid rgba(250, 204, 21, 0.5)';
  topMenuBar.style.boxShadow = '0 6px 18px rgba(0, 0, 0, 0.25)';
  topMenuBar.style.fontFamily = 'sans-serif';

  const barTitle = document.createElement('span');
  barTitle.textContent = '功能欄';
  barTitle.style.color = '#facc15';
  barTitle.style.fontWeight = 'bold';
  barTitle.style.fontSize = '13px';
  barTitle.style.padding = '0 6px';

  const btnRules = document.createElement('button');
  btnRules.textContent = '遊戲規則';
  btnRules.style.cursor = 'pointer';
  btnRules.style.border = 'none';
  btnRules.style.borderRadius = '999px';
  btnRules.style.padding = '5px 12px';
  btnRules.style.fontSize = '12.5px';
  btnRules.style.fontWeight = 'bold';
  btnRules.style.background = '#1e293b';
  btnRules.style.color = '#f8fafc';
  btnRules.onclick = () => toggleTopDropdown('rules');

  const btnControls = document.createElement('button');
  btnControls.textContent = '基本操作';
  btnControls.style.cursor = 'pointer';
  btnControls.style.border = 'none';
  btnControls.style.borderRadius = '999px';
  btnControls.style.padding = '5px 12px';
  btnControls.style.fontSize = '12.5px';
  btnControls.style.fontWeight = 'bold';
  btnControls.style.background = '#1e293b';
  btnControls.style.color = '#f8fafc';
  btnControls.onclick = () => toggleTopDropdown('controls');

  const btnMpMode = document.createElement('button');
  btnMpMode.textContent = '多人搶地模式';
  btnMpMode.style.cursor = 'pointer';
  btnMpMode.style.border = 'none';
  btnMpMode.style.borderRadius = '999px';
  btnMpMode.style.padding = '5px 12px';
  btnMpMode.style.fontSize = '12.5px';
  btnMpMode.style.fontWeight = 'bold';
  btnMpMode.style.background = '#16a34a';
  btnMpMode.style.color = '#ffffff';
  btnMpMode.onclick = () => showMultiplayerChoiceModal();

  topMenuBar.appendChild(barTitle);
  topMenuBar.appendChild(btnRules);
  topMenuBar.appendChild(btnControls);
  topMenuBar.appendChild(btnMpMode);
  document.body.appendChild(topMenuBar);

  rulesDropdownPanel = document.createElement('div');
  rulesDropdownPanel.style.position = 'fixed';
  rulesDropdownPanel.style.top = '54px';
  rulesDropdownPanel.style.left = '50%';
  rulesDropdownPanel.style.transform = 'translateX(-50%)';
  rulesDropdownPanel.style.zIndex = '1000';
  rulesDropdownPanel.style.width = '460px';
  rulesDropdownPanel.style.maxWidth = '92vw';
  rulesDropdownPanel.style.display = 'none';
  rulesDropdownPanel.style.padding = '14px 18px';
  rulesDropdownPanel.style.borderRadius = '14px';
  rulesDropdownPanel.style.background = 'rgba(15, 23, 42, 0.95)';
  rulesDropdownPanel.style.border = '1px solid rgba(250, 204, 21, 0.55)';
  rulesDropdownPanel.style.color = '#f8fafc';
  rulesDropdownPanel.style.fontFamily = 'sans-serif';
  rulesDropdownPanel.style.fontSize = '13px';
  rulesDropdownPanel.style.lineHeight = '1.6';
  rulesDropdownPanel.style.boxShadow = '0 10px 26px rgba(0, 0, 0, 0.35)';
  document.body.appendChild(rulesDropdownPanel);

  controlsDropdownPanel = document.createElement('div');
  controlsDropdownPanel.style.position = 'fixed';
  controlsDropdownPanel.style.top = '236px';
  controlsDropdownPanel.style.left = '22px';
  controlsDropdownPanel.style.zIndex = '1000';
  controlsDropdownPanel.style.width = '450px';
  controlsDropdownPanel.style.maxWidth = '92vw';
  controlsDropdownPanel.style.display = 'none';
  controlsDropdownPanel.style.padding = '16px 20px';
  controlsDropdownPanel.style.borderRadius = '14px';
  controlsDropdownPanel.style.background = 'rgba(15, 23, 42, 0.95)';
  controlsDropdownPanel.style.border = '1px solid rgba(56, 189, 248, 0.6)';
  controlsDropdownPanel.style.color = '#f8fafc';
  controlsDropdownPanel.style.fontFamily = 'sans-serif';
  controlsDropdownPanel.style.fontSize = '15px';
  controlsDropdownPanel.style.lineHeight = '1.75';
  controlsDropdownPanel.style.boxShadow = '0 10px 26px rgba(0, 0, 0, 0.35)';
  document.body.appendChild(controlsDropdownPanel);

  clockElement = document.createElement('div');
  clockElement.style.position = 'fixed';
  clockElement.style.top = '58px';
  clockElement.style.right = '22px';
  clockElement.style.zIndex = '999';
  clockElement.style.padding = '10px 16px';
  clockElement.style.borderRadius = '14px';
  clockElement.style.background = 'rgba(255, 251, 235, 0.94)';
  clockElement.style.color = '#1e293b';
  clockElement.style.fontFamily = 'monospace, sans-serif';
  clockElement.style.fontSize = '15px';
  clockElement.style.fontWeight = 'bold';
  clockElement.style.boxShadow = '0 6px 18px rgba(0, 0, 0, 0.15)';
  clockElement.style.pointerEvents = 'none';
  document.body.appendChild(clockElement);

  statusBanner = document.createElement('div');
  statusBanner.style.position = 'fixed';
  statusBanner.style.top = '58px';
  statusBanner.style.left = '22px';
  statusBanner.style.zIndex = '999';
  statusBanner.style.maxWidth = '460px';
  statusBanner.style.padding = '12px 16px';
  statusBanner.style.borderRadius = '14px';
  statusBanner.style.background = 'rgba(15, 23, 42, 0.9)';
  statusBanner.style.color = '#f8fafc';
  statusBanner.style.fontFamily = 'sans-serif';
  statusBanner.style.fontSize = '14px';
  statusBanner.style.lineHeight = '1.5';
  statusBanner.style.boxShadow = '0 6px 18px rgba(0, 0, 0, 0.22)';
  document.body.appendChild(statusBanner);

  renderTopDropdowns();
}

function renderTopDropdowns() {
  if (!rulesDropdownPanel || !controlsDropdownPanel) return;

  rulesDropdownPanel.style.display = activeTopTab === 'rules' ? 'block' : 'none';
  controlsDropdownPanel.style.display = activeTopTab === 'controls' ? 'block' : 'none';

  rulesDropdownPanel.innerHTML =
    `<div style="font-weight:bold;color:#facc15;font-size:14px;margin-bottom:6px;">遊戲規則（再次點擊「遊戲規則」可收合）</div>` +
    `<div>• <b>多人答題搶地模式</b>：進入房間選擇「是」開始！每個設施固定 <b>5 道題</b>，答對最多次即插上代表色旗幟，有人反超即換上該玩家旗幟；遊戲進行 <b>一天</b>（15 秒 = 1 小時），最多旗幟者勝出並上頒獎台灑花！</div>` +
    `<div style="margin-top:4px;">• <b>跨島連接電梯與設施</b>：走近設施或連接電梯按 <b>E</b> 搭乘答題（答對 +10 分、答錯 -5 分）；連接兩塊土地的電梯可直接步行通過。</div>` +
    `<div style="margin-top:4px;">• <b>城堡三關闖關</b>：達 100 分後於大廳「同意」按<b>滑鼠左鍵</b>開始第一關 → 第二關雲端跳跳樂 → 第三關地牢綠色穿梭道＋打 Boss（按 <b>4</b> 發冰球）。</div>`;

  controlsDropdownPanel.innerHTML =
    `<div style="font-weight:bold;color:#38bdf8;font-size:16.5px;margin-bottom:8px;">基本操作按鍵對照（再次點擊「基本操作」可收合）</div>` +
    `<div style="margin:6px 0;padding:8px 10px;border-radius:10px;background:rgba(250,204,21,0.16);border-left:4px solid #facc15;color:#fef08a;font-weight:bold;">★ 按【E】鍵：3D 群島玩設施／連接電梯 ＆ 觸發問答（再次按 E 下車）</div>` +
    `<div>• <b>空白鍵 (Space)</b>：暫停／繼續遊戲</div>` +
    `<div>• <b>↑ / ↓ / ← / →</b>：3D 群島移動；城堡內移動與跳躍（第三關綠色穿梭道按 ↑/↓ 自由上下）</div>` +
    `<div>• <b>1 / 2 / 3 / 4</b>：3D 問答選項｜<b>4</b>：城堡第三關發射冰球攻擊 Boss</div>` +
    `<div>• <b>R</b>：進入城堡大廳｜<b>M</b>：返回 3D 群島</div>`;
}

function drawPausedOverlay() {
  noStroke();
  fill(10, 15, 32, 145);
  rect(0, 0, width, height);

  fill(250, 204, 21);
  textAlign(CENTER, CENTER);
  textSize(32);
  textStyle(BOLD);
  text('遊戲已暫停', width / 2, height / 2 - 18);

  fill(248, 250, 252);
  textSize(17);
  textStyle(NORMAL);
  text('按空白鍵繼續遊戲', width / 2, height / 2 + 20);
}

// 時間調整為 15 秒 = 1 遊戲小時（1 秒現實 = 4 遊戲分鐘）
// 並依時段調整天空顏色、太陽升起、白雲、黃昏橘紅粉紫與夜晚月亮星星
function updateClockAndLighting(dtSeconds) {
  if (isRestingNight) {
    nightRestTimer -= dtSeconds;
    if (nightRestTimer <= 0) startNextMorning();
  } else if (!showPodiumCelebration) {
    const prevMinutes = gameMinutes;
    gameMinutes = (gameMinutes + dtSeconds * 4) % 1440;

    // 單機模式下若開啟了多人搶地模式，經過一整天（回到 05:00）也自動觸發頒獎台結算
    if (isMultiplayerTerritoryMode && (!mpSocket || !mpSocket.connected)) {
      if (prevMinutes < 5 * 60 && gameMinutes >= 5 * 60) {
        const myFlags = Object.values(mpFacilitiesState).filter((f) => f && f.ownerId === (mpMyId || 'local')).length;
        triggerDayEndPodium([{
          rank: 1,
          nickname: mpNickname,
          colorHex: mpMyColorHex,
          flagCount: myFlags
        }]);
      }
    }
  }

  const hourFloat = gameMinutes / 60;
  const hour24 = Math.floor(hourFloat);
  const minute = Math.floor(gameMinutes % 60);
  const isPM = hour24 >= 12;
  const period = isPM ? 'PM' : 'AM';
  let hour12 = hour24 % 12;
  if (hour12 === 0) hour12 = 12;
  const mmStr = String(minute).padStart(2, '0');

  let phaseLabel = '上午';
  const cSky = new THREE.Color();
  let dirHex = 0xfffbeb;
  let dirIntensity = 1.05;
  let hemiIntensity = 0.85;

  if (hourFloat >= 5 && hourFloat < 8) {
    // 清晨（05:00－08:00）：天空呈現淡紫色、粉色，太陽慢慢升起
    phaseLabel = '清晨';
    const t = (hourFloat - 5) / 3; // 0 -> 1
    const cLavender = new THREE.Color(0xd8b4fe); // 淡紫色
    const cPink = new THREE.Color(0xfbcfe8);     // 粉色
    cSky.copy(cLavender).lerp(cPink, t);
    dirHex = 0xfed7aa;
    dirIntensity = lerp(0.65, 0.95, t);
    hemiIntensity = lerp(0.58, 0.8, t);
  } else if (hourFloat >= 8 && hourFloat < 11) {
    // 上午（08:00－11:00）：天空明亮，呈現清新的淺藍色
    phaseLabel = '上午';
    cSky.setHex(0xbae6fd);
    dirHex = 0xfffbeb;
    dirIntensity = 1.05;
    hemiIntensity = 0.88;
  } else if (hourFloat >= 11 && hourFloat < 15) {
    // 正午（11:00－15:00）：天空最明亮，陽光充足，藍天白雲
    phaseLabel = '正午';
    cSky.setHex(0x7dd3fc);
    dirHex = 0xffffff;
    dirIntensity = 1.25;
    hemiIntensity = 0.98;
  } else if (hourFloat >= 15 && hourFloat < 18) {
    // 黃昏（15:00－18:00）：天空逐漸轉為橘紅色、粉紫色
    phaseLabel = '黃昏';
    const t = (hourFloat - 15) / 3; // 0 -> 1
    const cOrangeRed = new THREE.Color(0xfb7185); // 橘紅偏珊瑚色
    const cSunsetOrange = new THREE.Color(0xfb923c); // 橘紅色
    const cPinkPurple = new THREE.Color(0xc084fc); // 粉紫色
    if (t < 0.5) {
      cSky.copy(cSunsetOrange).lerp(cOrangeRed, t * 2);
    } else {
      cSky.copy(cOrangeRed).lerp(cPinkPurple, (t - 0.5) * 2);
    }
    dirHex = 0xfdba74;
    dirIntensity = lerp(0.95, 0.55, t);
    hemiIntensity = lerp(0.78, 0.5, t);
  } else {
    // 夜晚（18:00－05:00）：天空轉暗，出現月亮與星星
    phaseLabel = '夜晚';
    cSky.setHex(0x0f172a);
    dirHex = 0x93c5fd;
    dirIntensity = 0.38;
    hemiIntensity = 0.4;
  }

  scene.background = cSky;
  scene.fog = new THREE.Fog(cSky.getHex(), 90, 240);

  if (dirLight) {
    dirLight.color.setHex(dirHex);
    dirLight.intensity = dirIntensity;
  }
  if (hemiLight) hemiLight.intensity = hemiIntensity;

  // 同步更新 3D 天空的太陽升降、月亮、星星與白雲
  const px = prince && prince.mesh ? prince.mesh.position.x : 0;
  const pz = prince && prince.mesh ? prince.mesh.position.z : 0;
  if (typeof updateSkyCelestials === 'function') {
    updateSkyCelestials(hourFloat, px, pz);
  }

  const worldTag = currentWorld === 'blue' ? '藍色世界（高中題庫）' : '多彩主世界（國中題庫）';
  const modeTag = isMultiplayerTerritoryMode ? '｜🚩多人搶地中' : '';
  const pauseTag = isGamePaused ? '｜【已暫停 空白鍵】' : '';
  if (clockElement) {
    clockElement.textContent = `第${dayCount}天｜${period} ${hour12}:${mmStr}｜${phaseLabel}｜${worldTag}${modeTag}${pauseTag}`;
  }

  if (statusBanner) {
    if (isCastleInnerState()) {
      let cLabel = '城堡大廳（CASTLE_HALL）';
      let hpInfo = '';
      if (gameState === 'CASTLE_STAGE1') {
        cLabel = '第一關：草地藍天';
        hpInfo = `｜HP ${castlePlayer.hp}/${castlePlayer.maxHp}`;
      } else if (gameState === 'CASTLE_STAGE2') {
        cLabel = '第二關：雲端跳跳樂';
        hpInfo = `｜HP ${castlePlayer.hp}/${castlePlayer.maxHp}`;
      } else if (gameState === 'CASTLE_STAGE3') {
        cLabel = '第三關：地牢綠色穿梭道＆打 Boss';
        hpInfo = `｜HP ${castlePlayer.hp}/${castlePlayer.maxHp}｜Boss HP ${cStage3.boss.hp}`;
      } else if (gameState === 'CASTLE_WIN') cLabel = '勝利（WIN）';
      else if (gameState === 'CASTLE_GAMEOVER') cLabel = '失敗（GAMEOVER）';

      const gateStatus = quizScore >= CASTLE_PLAY_MIN_SCORE ? '可遊戲（已滿100分）' : '未滿100分：可進城堡但不得遊戲';
      statusBanner.innerHTML =
        `<div><b>【${cLabel}】積分：${quizScore}（${gateStatus}）${hpInfo}</b></div>` +
        `<div style="margin-top:4px;font-size:12px;color:#cbd5e1;">←/→ 移動、↑ 跳躍（第三關二三層綠色穿梭道按 ↑/↓ 自由上下）、按 4 發冰球｜按 M 回 3D 群島</div>`;
    } else if (isRestingNight) {
      const secLeft = Math.max(1, Math.ceil(nightRestTimer));
      statusBanner.innerHTML =
        `<div><b>恭喜達 ${WIN_SCORE} 分！已進入夜晚休息</b></div>` +
        `<div style="margin-top:6px;color:#fde047;">休息倒數 ${secLeft} 秒後，進入第 ${dayCount + 1} 天早上（初始 ${INITIAL_SCORE} 分）</div>`;
    } else if (showMistakeSummary) {
      const listHtml = wrongRecords
        .map((w, idx) => `<div style="margin-top:4px;">${idx + 1}. [${w.subject}] ${w.q}<br><span style="color:#86efac;">解析：${w.explain}</span></div>`)
        .join('');
      statusBanner.innerHTML =
        `<div><b>累積 5 題錯誤！錯題解析卡（按 0 關閉解析）</b></div>` +
        `<div style="margin-top:6px;max-height:240px;overflow-y:auto;font-size:13px;">${listHtml}</div>`;
    } else if (activeQuiz) {
      const hintLine = activeQuiz.hintText
        ? `<div style="margin-top:6px;color:#fda4af;">${activeQuiz.hintText}</div>`
        : '';
      const facTag = activeQuiz.facilityId
        ? `（第 ${activeQuiz.qNum}/5 題｜本設施已答對 ${activeQuiz.facCorrect}/5 題）`
        : '';
      statusBanner.innerHTML =
        `<div><b>【${activeQuiz.ride}｜${activeQuiz.subject}】${facTag}</b></div>` +
        `<div style="margin-top:6px;">${activeQuiz.q}</div>` +
        `<div style="margin-top:6px;color:#fde047;">${activeQuiz.options.join('<br>')}</div>` +
        hintLine +
        `<div style="margin-top:6px;font-size:12px;color:#cbd5e1;">按 1 / 2 / 3 / 4 作答，答對 +10 分並累積搶旗題數，按 E 下車</div>`;
    } else {
      const enclaveNote = isAtEnclaveBoundary
        ? '<div style="margin-top:4px;color:#fda4af;">飛地／空隙區域禁止走動，請走橋、溜滑梯、樓梯或連接電梯！</div>'
        : '';
      const rideText = prince.ridingRide
        ? (isRidingElevator()
            ? `正在搭乘【${prince.ridingRide.name}】（按 ↑ 跳躍，按 E 下車）`
            : `正在搭乘【${prince.ridingRide.name}】（按 E 下車）`)
        : '走近設施按 E 挑戰固定 5 題搶插代表色旗幟；走過連接電梯可抵達另一塊土地';
      const colorBadge = isMultiplayerTerritoryMode
        ? `｜代表色：<span style="color:${mpMyColorHex};">●${mpMyColorName}</span>`
        : '';
      statusBanner.innerHTML =
        `<div><b>第 ${dayCount} 天｜積分：${quizScore}${colorBadge}</b></div>` +
        `<div style="margin-top:4px;">${rideText}</div>` +
        enclaveNote +
        `<div style="margin-top:4px;font-size:12px;color:#cbd5e1;">時間 15 秒 = 1 小時｜E 玩設施答題｜空白鍵暫停</div>`;
    }
  }
}

function triggerNightRestForNextDay() {
  if (isRestingNight) return;
  isRestingNight = true;
  nightRestTimer = 10.0;
  activeQuiz = null;
  gameMinutes = 20 * 60;
}

function startNextMorning() {
  juniorRecent3DaysUsedIds.push(new Set(juniorDailyUsedIds));
  if (juniorRecent3DaysUsedIds.length > 3) juniorRecent3DaysUsedIds.shift();
  juniorDailyUsedIds.clear();

  seniorRecent3DaysUsedIds.push(new Set(seniorDailyUsedIds));
  if (seniorRecent3DaysUsedIds.length > 3) seniorRecent3DaysUsedIds.shift();
  seniorDailyUsedIds.clear();

  dayCount += 1;
  quizScore = INITIAL_SCORE;
  wrongCount = 0;
  wrongRecords = [];
  showMistakeSummary = false;
  isRestingNight = false;
  nightRestTimer = 0;
  gameMinutes = 5 * 60;
}

function setupLights() {
  hemiLight = new THREE.HemisphereLight(0xffffff, 0xade8f4, 0.85);
  hemiLight.position.set(0, 60, 0);
  scene.add(hemiLight);

  dirLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
  dirLight.position.set(35, 55, 35);
  dirLight.castShadow = true;

  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;

  const d = 48;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 160;

  dirLight.shadow.radius = 3.5;
  dirLight.shadow.bias = -0.0005;

  scene.add(dirLight);
}

function draw() {
  if (!scene || !camera || !renderer) return;

  const nowMillis = millis();

  if (isGamePaused) {
    const dtPaused = Math.max(0, nowMillis - pausedMillis);
    pausedMillis = nowMillis;
    lastFrameMillis += dtPaused;

    if (isCastleInnerState()) {
      renderer.domElement.style.display = 'none';
      drawCastleGameCanvas();
    } else {
      renderer.domElement.style.display = 'block';
      clear();
      renderer.render(scene, camera);
      drawPodiumAndConfettiOverlay();
    }
    drawPausedOverlay();
    return;
  }

  pausedMillis = nowMillis;
  const dtSeconds = Math.min(0.2, (nowMillis - lastFrameMillis) / 1000);
  lastFrameMillis = nowMillis;
  accumulatedSimTime += dtSeconds * 1000;

  updateClockAndLighting(dtSeconds);
  updateMultiplayerSync();

  if (isCastleInnerState()) {
    renderer.domElement.style.display = 'none';
    if (gameState === 'CASTLE_STAGE1') updateCastleStage1();
    else if (gameState === 'CASTLE_STAGE2') updateCastleStage2();
    else if (gameState === 'CASTLE_STAGE3') updateCastleStage3();
    drawCastleGameCanvas();
  } else {
    renderer.domElement.style.display = 'block';
    clear();

    const clampedY = constrain(mouseY, 0, windowHeight);
    const targetFov = map(clampedY, 0, windowHeight, 50, 20);
    currentFov = lerp(currentFov, targetFov, 0.12);
    camera.fov = currentFov;
    camera.updateProjectionMatrix();

    if (!isTypingInInput() && !showPodiumCelebration) {
      updateSceneObjects(
        accumulatedSimTime,
        () => {
          const nextMode = currentWorld === 'warm' ? 'blue' : 'warm';
          activeQuiz = null;
          loadWorld(nextMode);
        },
        (blocked) => {
          isAtEnclaveBoundary = blocked;
        },
        () => {
          enterCastleHall();
        }
      );
    }

    updateCameraFollowingPrince();
    renderer.render(scene, camera);
    drawPodiumAndConfettiOverlay();
  }
}

function updateCameraFollowingPrince() {
  if (!prince.mesh || !camera) return;

  const radius = viewSize * 1.15;
  const px = prince.mesh.position.x;
  const py = prince.mesh.position.y + 1.2;
  const pz = prince.mesh.position.z;

  const camX = px + radius * Math.cos(camElevation) * Math.sin(camAzimuth);
  const camY = py + radius * Math.sin(camElevation);
  const camZ = pz + radius * Math.cos(camElevation) * Math.cos(camAzimuth);

  camera.position.set(camX, camY, camZ);
  camera.lookAt(px, py, pz);
}

// 載入某個設施的下一道固定題目（共 5 道題）
function loadNextFacilityQuiz(rideObj) {
  const fid = rideObj.id || rideObj.name;
  if (!mpFacilityProgress[fid]) {
    mpFacilityProgress[fid] = {
      questions: getFixed5QuestionsForFacility(fid),
      index: 0,
      correctCount: 0
    };
  }
  const prog = mpFacilityProgress[fid];
  if (prog.index >= 5) {
    activeQuiz = {
      facilityId: fid,
      ride: rideObj.name,
      subject: '完成本設施 5 題',
      q: `你已完成【${rideObj.name}】全部 5 道固定題目（共答對 ${prog.correctCount}/5 題）！按 E 下車前往其他設施搶地！`,
      options: [],
      ans: 0,
      hint: '',
      explain: '',
      hintText: '',
      solved: true,
      qNum: 5,
      facCorrect: prog.correctCount
    };
    return;
  }

  const qObj = prog.questions[prog.index];
  mpCurrentQuestionHadWrong = false;
  activeQuiz = {
    facilityId: fid,
    rideObj,
    ride: rideObj.name,
    subject: qObj.subject,
    q: qObj.q,
    options: qObj.options,
    ans: qObj.ans,
    hint: qObj.hint,
    explain: qObj.explain,
    hintText: '',
    solved: false,
    qNum: prog.index + 1,
    facCorrect: prog.correctCount
  };
}

function keyPressed() {
  if (isTypingInInput()) return;

  if (showPodiumCelebration && keyCode === ENTER) {
    showPodiumCelebration = false;
    activateMultiplayerTerritoryMode(true);
    return;
  }

  if (key === ' ') {
    isGamePaused = !isGamePaused;
    pausedMillis = millis();
    return;
  }

  if (isGamePaused || isRestingNight || showPodiumCelebration) return;

  if (showMistakeSummary && keyCode === 48) {
    showMistakeSummary = false;
    return;
  }

  if (key === '4' && gameState === 'CASTLE_STAGE3') {
    shootCastleIceBall();
    return false;
  }

  if (keyCode === ENTER) {
    if (gameState === 'CASTLE_HALL' && showCastleNote) {
      tryStartCastleStage1();
      return;
    }
    if (gameState === 'CASTLE_GAMEOVER' || gameState === 'CASTLE_WIN') {
      enterCastleHall();
      return;
    }
  }

  if (key === 'r' || key === 'R') {
    enterCastleHall();
    return;
  }

  if ((key === 'm' || key === 'M') && gameState !== 'WORLD_3D') {
    gameState = 'WORLD_3D';
    showCastleNote = false;
    activeQuiz = null;
    clear();
    return;
  }

  if (gameState === 'WORLD_3D' && isRidingElevator() && keyCode === UP_ARROW) {
    triggerElevatorJump();
  }

  if (gameState === 'WORLD_3D' && keyCode === 69) {
    const boarded = toggleRideInteraction();
    if (boarded) {
      loadNextFacilityQuiz(boarded);
      gameState = 'QUIZ';
    } else {
      activeQuiz = null;
      gameState = 'WORLD_3D';
    }
    return;
  }

  if (activeQuiz && !activeQuiz.solved && (keyCode === 49 || keyCode === 50 || keyCode === 51 || keyCode === 52)) {
    const choice = keyCode - 48;
    if (choice === activeQuiz.ans) {
      quizScore += 10;

      const fid = activeQuiz.facilityId;
      const prog = mpFacilityProgress[fid];
      if (prog) {
        prog.correctCount = Math.min(5, prog.correctCount + 1);
        prog.index += 1;
      }

      const newFacCorrect = prog ? prog.correctCount : 1;

      // 通知伺服器本設施的答對題數，若為最多或反超則立刻插上代表色旗幟
      if (mpSocket && mpSocket.connected) {
        mpSocket.emit('facilityAnswer', {
          facilityId: fid,
          facilityName: activeQuiz.ride,
          correctCount: newFacCorrect
        });
      } else {
        // 離線單機預覽時也即時插上玩家代表色旗幟
        mpFacilitiesState[fid] = {
          facilityId: fid,
          facilityName: activeQuiz.ride,
          ownerId: mpMyId || 'local',
          ownerNickname: mpNickname,
          ownerColorHex: mpMyColorHex,
          ownerColorInt: mpMyColorInt,
          ownerCorrect: newFacCorrect
        };
        updateFacilityFlags(mpFacilitiesState);
      }

      mpCorrectCount += 1;
      if (!mpCurrentQuestionHadWrong) {
        mpFirstTryCorrect += 1;
      }
      if (mpSocket && mpSocket.connected) {
        mpSocket.emit('progress', {
          correctCount: mpCorrectCount,
          firstTryCorrect: mpFirstTryCorrect
        });
      }

      // 若該設施還有下一題（共 5 題），自動切換至下一題；答完 5 題則提示按 E 下車
      if (prog && prog.index < 5 && activeQuiz.rideObj) {
        loadNextFacilityQuiz(activeQuiz.rideObj);
      } else {
        activeQuiz.solved = true;
        activeQuiz.facCorrect = newFacCorrect;
        activeQuiz.q = `答對了！＋10 分！已完成【${activeQuiz.ride}】全部 5 題（答對 ${newFacCorrect}/5 題），請按 E 下車！`;
        activeQuiz.options = [];
        activeQuiz.hintText = '';
        gameState = 'WORLD_3D';
      }

      if (!isMultiplayerTerritoryMode && quizScore >= WIN_SCORE) {
        triggerNightRestForNextDay();
      }
    } else {
      quizScore = Math.max(0, quizScore - 5);
      wrongCount += 1;
      mpCurrentQuestionHadWrong = true;
      wrongRecords.push({
        subject: activeQuiz.subject,
        q: activeQuiz.q,
        explain: activeQuiz.explain
      });
      activeQuiz.hintText = `答錯扣 5 分！${activeQuiz.hint}（請再按 1 / 2 / 3 / 4 作答一次）`;
      if (wrongCount >= 5 && wrongCount % 5 === 0) {
        showMistakeSummary = true;
      }
    }
  }
}

function mousePressed() {
  if (isGamePaused) return;

  if (showPodiumCelebration) {
    showPodiumCelebration = false;
    activateMultiplayerTerritoryMode(true);
    return false;
  }

  if (gameState === 'CASTLE_HALL' && showCastleNote) {
    if (mouseButton === LEFT && inRect(mouseX, mouseY, agreeBtnRect)) {
      tryStartCastleStage1();
      return false;
    }
    if (mouseButton === LEFT && inRect(mouseX, mouseY, cancelBtnRect)) {
      gameState = 'WORLD_3D';
      showCastleNote = false;
      clear();
      return false;
    }
    return false;
  }

  if (gameState === 'CASTLE_GAMEOVER' || gameState === 'CASTLE_WIN') {
    enterCastleHall();
    return false;
  }

  if (gameState === 'WORLD_3D' && mouseButton === LEFT) {
    isLeftDragging = true;
    prevMouseX = mouseX;
    prevMouseY = mouseY;
  }
}

function mouseDragged() {
  if (isGamePaused) return;

  if (gameState === 'WORLD_3D' && isLeftDragging) {
    const dx = mouseX - prevMouseX;
    const dy = mouseY - prevMouseY;
    camAzimuth -= dx * 0.008;
    camElevation += dy * 0.008;
    camElevation = constrain(camElevation, radians(15), radians(80));
    prevMouseX = mouseX;
    prevMouseY = mouseY;
  }
}

function mouseReleased() {
  isLeftDragging = false;
}

function mouseWheel(event) {
  if (gameState !== 'WORLD_3D' || isGamePaused) return false;
  viewSize += event.delta * 0.02;
  viewSize = constrain(viewSize, 10, 65);
  return false;
}

function windowResized() {
  recalcCastleLayout();
  resizeCanvas(windowWidth, windowHeight);
  if (gameState === 'CASTLE_STAGE3') {
    setupCastleStage3Layout(false);
  }
  if (!camera || !renderer) return;
  camera.aspect = windowWidth / windowHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(windowWidth, windowHeight, false);
}