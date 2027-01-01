/**
 * 税率・料率・控除額の定数。計算の基準となる年・年度は下の *_YEAR 定数と YEAR_BASIS_NOTES を参照。
 *
 * 年度更新で替える値はこのファイルに集めてある。画面の文や SPEC.md も直すので、時期・公表元・手順は ANNUAL_UPDATE.md に従う。
 * 各値の根拠は SPEC.md 4. 節と、画面下部の出典リンク（SOURCES）を参照。
 *
 * 料率はすべて「%」で書く（例：4.96 は 4.96%）。小数第 RATE_DECIMALS 位まで使える（精度の扱いは calc.js の applyRate）。
 * 画面の文言のうち、年齢・控除額・自治体名・年度の前提（YEAR_BASIS_NOTES）はテンプレートがここを参照する。
 * 免責文のうち年度に依存しない部分（SPEC 9. 節）はテンプレートに直接書いている。
 */

/**
 * 計算の基準となる年・年度。年度更新時はここと、各定数の値・YEAR_BASIS_NOTES の本文を書き換える。
 * 公表された値から順に替えるので、更新の時期が違うものは分けてある。
 * 住民税は同じ年の所得にかかる翌年度分として扱う（SPEC 3.）。
 */
const INCOME_TAX_YEAR = '令和9年分';
const RESIDENT_TAX_YEAR = '令和10年度分';
/** 会社員の社会保険料（SHAHO_RATES）と国民年金保険料（KOKUNEN_MONTHLY） */
const SHAHO_YEAR = '令和8年度';
const KOKUHO_YEAR = '令和8年度';

/** 免責文のうち、計算の基準となる年・年度を述べる文（SPEC 9. 節）。画面上部の要約とページ下部の免責文で共有する */
export const TAX_BASIS_SENTENCE =
  `このシミュレーションは、所得税は${INCOME_TAX_YEAR}、住民税は${RESIDENT_TAX_YEAR}の税制に基づく概算です` +
  `（会社員の社会保険料と国民年金保険料は${SHAHO_YEAR}、国民健康保険料は${KOKUHO_YEAR}の公表値を用いています）。`;

/** 住民税と、国民健康保険料の初期値に使っている自治体 */
export const MUNICIPALITY_LABEL = '横浜市';
/** 協会けんぽの健康保険料率の都道府県 */
export const PREFECTURE_LABEL = '神奈川県';
export const KOKUHO_RATES_LABEL = `${MUNICIPALITY_LABEL}・${KOKUHO_YEAR}`;

export const MONTHS_PER_YEAR = 12;

/** 料率（%）の小数の桁数。計算（calc.js）と国保料率の入力欄の検証（inputs.js）で共有する */
export const RATE_DECIMALS = 3;

/**
 * 計算に使う控除の表（令和8年度税制改正後）。年度更新ではここを差し替える。
 * 出典：国税庁タックスアンサー「基礎控除」「給与所得控除」、板橋区「住民税税制改正（令和9年度）」
 * - kyuyoKojo（給与所得控除）：所得税（令和9年分）と、同じ年の所得にかかる住民税（令和10年度分）で共通。
 *   給与収入 220万円以下は最低保障額 74万円（令和8・9年分／令和9・10年度分の特例込み）。220万円超は改正なし
 * - kisoKojoShotokuzei（所得税の基礎控除）：本則 62万円に、合計所得 489万円以下は 42万円、
 *   489万円超 655万円以下は 5万円を加算（令和8・9年分）。2,350万円超は改正なし
 *   （住民税の基礎控除は改正なし。KISO_KOJO_JUMINZEI）
 */
export const DEDUCTION_TABLES = {
  /** 給与収入が upTo 以下の区分を当てる */
  kyuyoKojo: [
    { upTo: 2_200_000, rate: 0, add: 740_000 },
    { upTo: 3_600_000, rate: 30, add: 80_000 },
    { upTo: 6_600_000, rate: 20, add: 440_000 },
    { upTo: 8_500_000, rate: 10, add: 1_100_000 },
    { upTo: Infinity, rate: 0, add: 1_950_000 },
  ],
  /** 合計所得金額が upTo 以下の区分を当てる */
  kisoKojoShotokuzei: [
    { upTo: 4_890_000, amount: 1_040_000 },
    { upTo: 6_550_000, amount: 670_000 },
    { upTo: 23_500_000, amount: 620_000 },
    { upTo: 24_000_000, amount: 480_000 },
    { upTo: 24_500_000, amount: 320_000 },
    { upTo: 25_000_000, amount: 160_000 },
    { upTo: Infinity, amount: 0 },
  ],
};

/**
 * 改正前（令和7年分）の控除の表。令和8年度税制改正の前後比較（REFORM_COMPARISON）にだけ使い、本体の計算には使わない。
 * 形は DEDUCTION_TABLES と同じ。SPEC 4.1・4.2 の注記と SPEC 7. 節の旧期待値の表（test/calc.test.js が参照する）。
 */
export const PRE_REFORM_DEDUCTIONS = {
  kyuyoKojo: [
    { upTo: 1_900_000, rate: 0, add: 650_000 },
    { upTo: 3_600_000, rate: 30, add: 80_000 },
    { upTo: 6_600_000, rate: 20, add: 440_000 },
    { upTo: 8_500_000, rate: 10, add: 1_100_000 },
    { upTo: Infinity, rate: 0, add: 1_950_000 },
  ],
  kisoKojoShotokuzei: [
    { upTo: 1_320_000, amount: 950_000 },
    { upTo: 3_360_000, amount: 880_000 },
    { upTo: 4_890_000, amount: 680_000 },
    { upTo: 6_550_000, amount: 630_000 },
    { upTo: 23_500_000, amount: 580_000 },
    { upTo: 24_000_000, amount: 480_000 },
    { upTo: 24_500_000, amount: 320_000 },
    { upTo: 25_000_000, amount: 160_000 },
    { upTo: Infinity, amount: 0 },
  ],
};

/** 改正前後の手取り差分表の年収レンジ（円）と、制度の確認日。比較表は2028年1月に外す（ANNUAL_UPDATE.md の「1月に見る項目」） */
export const REFORM_COMPARISON = {
  salaryMin: 3_000_000,
  salaryMax: 10_000_000,
  salaryStep: 1_000_000,
  confirmedOn: '2027年1月1日',
};

/**
 * 計算の年・年度の前提として画面に出す文（DEDUCTION_TABLES・料率と一緒に更新する）。
 * *_YEAR の部分は定数に合わせて変わる。直接書いた年号・改正の名前・確認日は、年度更新のときに手で直す。
 * 住民税・国保は本来前年の所得にかかるが、SPEC 3. のとおり同じ年の所得で計算する。
 */
export const YEAR_BASIS_NOTES = [
  `所得税は${INCOME_TAX_YEAR}（1〜12月）として、令和8年度税制改正後の基礎控除・給与所得控除で計算します。令和9年分から防衛特別所得税（1%）が始まりますが、復興特別所得税が2.1%から1.1%に下がるため、合わせた税率は2.1%のまま変わりません。`,
  `住民税は本来前年の所得にかかりますが、本ツールは同じ年の所得（${INCOME_TAX_YEAR}）で計算します。給与所得控除（改正後）と県民税の税率・均等割は、公表されている${RESIDENT_TAX_YEAR}の値です。市民税の税率・均等割と森林環境税は、令和8年度分からの変更が公表されていないため、同じ値を使っています（2027年1月1日確認）。`,
  `会社員の社会保険料と国民年金保険料は${SHAHO_YEAR}の値で計算します。令和8年4月分から始まる子ども・子育て支援金も12か月分で計算しています。`,
  `国民健康保険料も本来は前年の所得にかかりますが、公表されている${KOKUHO_YEAR}の料率で計算します。`,
];

/** 4.2 住民税の基礎控除（2,400万円超の逓減は扱わず固定） */
export const KISO_KOJO_JUMINZEI = 430_000;

/**
 * 4.3 会社員の社会保険料（本人負担率、%）。画面の内訳の行もこの順・このラベルで出す。
 * kaigoOnly: true の項目は KAIGO_AGE の年齢のみ。
 */
export const SHAHO_RATES = [
  { key: 'kenpo', label: '健康保険', rate: 4.96, kaigoOnly: false }, // 協会けんぽ・神奈川県 9.92% の 1/2
  { key: 'kaigo', label: '介護保険', rate: 0.81, kaigoOnly: true }, // 1.62% の 1/2
  { key: 'kosodate', label: '子ども・子育て支援金', rate: 0.115, kaigoOnly: false }, // 0.23% の 1/2
  { key: 'kosei', label: '厚生年金', rate: 9.15, kaigoOnly: false }, // 18.3% の 1/2
  { key: 'koyo', label: '雇用保険', rate: 0.5, kaigoOnly: false }, // 一般の事業、5/1,000
];

/**
 * 賞与なしの場合、この年収を超えると実際の厚生年金保険料は標準報酬月額の上限（65万円）で頭打ちになり、
 * 本ツールの「年収×料率」より少なくなる（計算には反映せず、画面に注記を出す目安。65万円×12か月）。
 */
export const SHAHO_CAP_NOTICE_SALARY = 7_800_000;

/** 介護保険（会社員の介護保険料・国保の介護分）の対象年齢。min 以上 max 以下 */
export const KAIGO_AGE = { min: 40, max: 64 };

/** 4.4 所得税の速算表。課税所得が upTo 以下の区分を当てる */
export const SHOTOKUZEI_TABLE = [
  { upTo: 1_949_000, rate: 5, deduction: 0 },
  { upTo: 3_299_000, rate: 10, deduction: 97_500 },
  { upTo: 6_949_000, rate: 20, deduction: 427_500 },
  { upTo: 8_999_000, rate: 23, deduction: 636_000 },
  { upTo: 17_999_000, rate: 33, deduction: 1_536_000 },
  { upTo: 39_999_000, rate: 40, deduction: 2_796_000 },
  { upTo: Infinity, rate: 45, deduction: 4_796_000 },
];

/** 所得税の付加税（%）。復興特別所得税 1.1% ＋ 防衛特別所得税 1%（令和8年分までは復興特別所得税だけで 2.1%） */
export const FUKAZEI_RATE = 2.1; // 替えるときは YEAR_BASIS_NOTES の税率の説明も直す

/** 4.5 住民税（横浜市・令和10年度分） */
export const JUMINZEI = {
  shotokuwariRate: 10.018, // 市民税 8% ＋ 県民税 2.018%（水源環境保全税の超過課税を含む）
  kintowari: 5_200, // 市民税 3,900円 ＋ 県民税 1,300円
  shinrinKankyozei: 1_000, // 森林環境税（国税、住民税と併せて徴収）
};

/** 4.6 青色申告特別控除（複式簿記で記帳し、期限内に e-Tax で申告することが前提） */
export const AOIRO_KOJO = 650_000;
/** 電子帳簿などの要件も満たす場合の青色申告特別控除。計算には使わず、画面の注記にだけ出す */
export const AOIRO_KOJO_MAX = 750_000;

/** 4.7 国民年金保険料の月額（令和8年度） */
export const KOKUNEN_MONTHLY = 17_920;

/** 国民年金の加入義務がある年齢。min 以上 max 以下 */
export const KOKUNEN_AGE = { min: 20, max: 59 };

/** 4.8 国民健康保険の賦課標準から差し引く基礎控除（横浜市） */
export const KOKUHO_KISO_KOJO = 430_000;

/**
 * 4.8 国民健康保険料（横浜市・令和8年度、被保険者1人）。
 * 画面の「国保料率の上書き」の初期値もここから取る。
 * kaigoOnly: true の区分は KAIGO_AGE の年齢のみ。
 */
export const KOKUHO_DEFAULT = [
  { key: 'iryo', label: '医療分', rate: 8.33, perCapita: 40_870, cap: 670_000, kaigoOnly: false },
  { key: 'shien', label: '支援分', rate: 2.62, perCapita: 13_380, cap: 260_000, kaigoOnly: false },
  { key: 'kodomo', label: '子ども分', rate: 0.34, perCapita: 1_770, cap: 30_000, kaigoOnly: false },
  { key: 'kaigo', label: '介護分', rate: 2.84, perCapita: 16_200, cap: 170_000, kaigoOnly: true },
];

/** 4.9 個人事業税（神奈川県） */
export const KOJIN_JIGYOZEI = {
  jigyonushiKojo: 2_900_000,
  rate: 5,
};

/** 4. 分岐点の探索範囲と刻み（円） */
export const BREAKEVEN_SEARCH = {
  min: 100_000,
  max: 3_000_000,
  step: 1_000,
};

/** 9. 出典リンク。key は ANNUAL_UPDATE.md（年度更新の一覧）から `SOURCES:key` の形で参照する */
export const SOURCES = [
  {
    key: 'kisoKojo',
    label: '国税庁タックスアンサー「基礎控除」（所得税の基礎控除）',
    url: 'https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1199.htm',
  },
  {
    key: 'kyuyoKojo',
    label: '国税庁タックスアンサー「給与所得控除」（所得税の給与所得控除）',
    url: 'https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1410.htm',
  },
  {
    key: 'shotokuzei',
    label: '国税庁タックスアンサー「所得税の税率」（所得税の税率）',
    url: 'https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/2260.htm',
  },
  {
    key: 'fukazei',
    label: '国税庁「防衛特別所得税及び復興特別所得税の源泉徴収のあらまし」（令和9年からの付加税の税率）',
    url: 'https://www.nta.go.jp/publication/pamph/pdf/0026005-024_02.pdf',
  },
  {
    key: 'aoiroKojo',
    label: '国税庁「青色申告特別控除の適用判定フローチャート」（令和9年分からの青色申告特別控除の額と条件）',
    url: 'https://www.nta.go.jp/taxes/shiraberu/shinkoku/kojin_jigyo/0026011-122.pdf',
  },
  {
    key: 'juminzeiKaisei',
    label: '板橋区「住民税税制改正（令和9年度）」（住民税の給与所得控除。令和9・10年度分は全国共通の改正）',
    url: 'https://www.city.itabashi.tokyo.jp/tetsuduki/zei/shiryo/1066813.html',
  },
  {
    key: 'juminzeiTokurei',
    label: '熊本市「令和8年度税制改正概要」（住民税の給与所得控除の令和9・10年度分の特例）',
    url: 'https://www.city.kumamoto.jp/kiji00373630/index.html',
  },
  {
    key: 'kokunen',
    label: '日本年金機構「国民年金の保険料はいくらですか。」（国民年金保険料）',
    url: 'https://www.nenkin.go.jp/section/faq/kokunen/seido/hokenryo/seidosetsumei/20150331.html',
  },
  {
    key: 'kenpo',
    label: '協会けんぽ「令和8年度の協会けんぽの保険料率は3月分（4月納付分）から改定されます」（健康保険・介護保険・子ども・子育て支援金の料率）',
    url: 'https://www.kyoukaikenpo.or.jp/about/business/insurance_rate/rate_prefectures/r08/index.html',
  },
  {
    key: 'koyo',
    label: '厚生労働省「令和８（2026）年度 雇用保険料率のご案内」（雇用保険料率）',
    url: 'https://jsite.mhlw.go.jp/akita-roudoukyoku/content/contents/002599678.pdf',
  },
  {
    key: 'kenminzei',
    label: '神奈川県「水源環境を保全・再生するための個人県民税の超過課税」（住民税のうち県民税の税率・均等割）',
    url: 'https://www.pref.kanagawa.jp/zei/kenzei/a001/b001/002.html',
  },
  {
    key: 'juminzei',
    label: '横浜市「特別徴収税額通知書裏面の計算方法等について（令和８年度分）」（住民税のうち市民税の税率・均等割と森林環境税）',
    url: 'https://www.city.yokohama.lg.jp/kurashi/koseki-zei-hoken/zeikin/y-shizei/kojin-shiminzei-kenminzei/tokubetsuchoshu-keisan/zeituuR8.html',
  },
  // URL の「r7」は横浜市側のページ名のまま（令和8年度の料率が掲載されている。SPEC 4.8 で確認済み）
  {
    key: 'kokuho',
    label: '横浜市「令和8年度保険料率」（国民健康保険料）',
    url: 'https://www.city.yokohama.lg.jp/kurashi/koseki-zei-hoken/kokuho/hokenryo/r7hokennryouritu.html',
  },
];
