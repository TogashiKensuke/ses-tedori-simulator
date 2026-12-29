/**
 * 画面の処理（src/js/app.js）が、ブラウザが復元した入力値に、結果と詳細設定の開閉を合わせるかのテスト。
 * app.js が使う分だけをまねた DOM で動かす。復元の時期はブラウザごとに違い、app.js の実行より後（Chromium）を restore()、前（Firefox と WebKit）を openPage の引数で再現する。
 * 実行：npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcFreelance, calcReformComparison } from '../src/js/calc.js';
import { formatMan, formatYen, toMonthly } from '../src/js/format.js';
import { EXPENSE_MODES, kokuhoFieldName, parseInputs } from '../src/js/inputs.js';
import { defaultFieldValues } from '../test-helpers/default-field-values.js';

/** 欄から form に伝わってきたイベント */
function eventFrom(type, target) {
  return Object.defineProperty(new Event(type), 'target', { value: target });
}

class FakeElement extends EventTarget {
  constructor(props = {}) {
    super();
    Object.assign(this, { textContent: '', hidden: false, dataset: {}, attributes: {}, children: [] }, props);
  }
  setAttribute(name, value) {
    this.attributes[name] = value;
  }
  removeAttribute(name) {
    delete this.attributes[name];
  }
  append(...children) {
    this.children.push(...children);
  }
  replaceChildren(...children) {
    this.children = children;
  }
}

/** 初期値の画面をまねた DOM を globalThis に置く */
function installFakeDom() {
  const elements = Object.fromEntries(
    Object.entries(defaultFieldValues()).map(([name, value]) => [name, new FakeElement({ name, value })]),
  );
  const errorEls = Object.fromEntries(
    Object.keys(elements).map((name) => [name, new FakeElement({ dataset: { errorFor: name }, hidden: true })]),
  );
  const form = new FakeElement({ elements, querySelectorAll: () => Object.values(errorEls) });
  const takeHomeEl = new FakeElement({ dataset: { out: 'freelance.takeHome' } });
  const kokuhoDetails = new FakeElement({ open: false });
  const byId = { inputs: form, 'kokuho-override': kokuhoDetails };

  globalThis.window = Object.assign(new EventTarget(), {
    scrollX: 0,
    scrollY: 0,
    scrollCalls: [],
    scrollTo(x, y) {
      this.scrollCalls.push([x, y]);
    },
  });
  globalThis.document = Object.assign(new EventTarget(), {
    readyState: 'interactive',
    activeElement: null,
    getElementById: (id) => (byId[id] ??= new FakeElement()),
    querySelectorAll: () => [takeHomeEl],
    createElement: () => new FakeElement(),
  });
  return { byId, elements, errorEls, form, kokuhoDetails, takeHomeEl };
}

let openCount = 0;

/**
 * 初期値の画面で app.js を動かす。返すオブジェクトの関数で、復元・入力・描画・読み込みの終わりを起こす。
 * restoredEarly は、app.js の実行より前に復元されていた値（Firefox と WebKit の動き）。
 */
async function openPage(restoredEarly = {}) {
  const dom = installFakeDom();
  const { elements, form } = dom;
  /** ブラウザの復元と同じく、イベントを出さずに値だけを変える */
  const restore = (values) => {
    for (const [name, value] of Object.entries(values)) elements[name].value = value;
  };
  restore(restoredEarly);
  let frames = [];
  globalThis.requestAnimationFrame = (callback) => frames.push(callback);
  await import(`../src/js/app.js?open=${(openCount += 1)}`); // 毎回、読み込み直しから始める

  return {
    ...dom,
    restore,
    /** 欄にフォーカスを置いて打つ */
    type(name, value) {
      document.activeElement = elements[name];
      elements[name].value = value;
      form.dispatchEvent(eventFrom('input', elements[name]));
    },
    /** 経費の入力方法を選ぶ。ブラウザは input と change を続けて出す */
    chooseExpenseMode(value) {
      elements.expenseMode.value = value;
      form.dispatchEvent(eventFrom('input', elements.expenseMode));
      form.dispatchEvent(eventFrom('change', elements.expenseMode));
    },
    drawFrame() {
      const callbacks = frames;
      frames = [];
      for (const callback of callbacks) callback();
    },
    /** ほかのページから、丸ごと残っていたこのページへ戻る（bfcache） */
    returnFromBfcache() {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    },
    finishLoading() {
      document.readyState = 'complete';
      window.dispatchEvent(new Event('pageshow'));
    },
    waitingFrames: () => frames.length,
    expectedTakeHome: () => formatYen(calcFreelance(parseInputs((name) => elements[name].value).input).takeHome),
  };
}

const KOKUHO_RATE = kokuhoFieldName('iryo', 'rate');

const RESTORED = {
  monthlyPrice: '100',
  expenseMode: 'yen',
  expenseValue: '2000000',
  [KOKUHO_RATE]: '5',
};

/** 初期値の結果が出ている画面で RESTORED を復元し、happen の後に結果と経費の欄が合っていることを確かめる */
async function assertFollowsRestore(happen) {
  const page = await openPage();
  const initial = page.takeHomeEl.textContent;
  assert.equal(initial, page.expectedTakeHome());

  page.restore(RESTORED);
  happen(page);
  assert.notEqual(page.takeHomeEl.textContent, initial);
  assert.equal(page.takeHomeEl.textContent, page.expectedTakeHome());
  assert.equal(page.byId['expense-unit'].textContent, EXPENSE_MODES.yen.unit);
  assert.equal(page.elements.expenseValue.value, RESTORED.expenseValue, '復元された経費を換算し直さない');
}

test('読み込みの途中で復元された値に、次の描画で結果と経費の単位を合わせる', () =>
  assertFollowsRestore((page) => page.drawFrame()));

test('読み込みの最後に復元された値に、pageshow で結果と経費の単位を合わせる', () =>
  assertFollowsRestore((page) => page.finishLoading()));

test('復元の直後に、確かめるより先に別の欄へ入力されても、結果と経費の単位を合わせる', () =>
  assertFollowsRestore((page) => page.type('salary', '600')));

test('最初の描画より後に復元されても、読み込みが終わる前に結果を合わせる', async () => {
  const page = await openPage();
  page.drawFrame();
  page.restore(RESTORED);
  page.drawFrame();
  assert.equal(page.takeHomeEl.textContent, page.expectedTakeHome());
});

test('復元された値が範囲の外なら、結果を隠し、間違いの文を比較の所と欄の下に出す', async () => {
  const page = await openPage();
  page.restore({ age: '70' });
  page.finishLoading();
  assert.equal(page.byId.results.hidden, true);
  assert.equal(page.byId['input-error'].hidden, false);
  assert.match(page.byId['input-error'].textContent, /^年齢は /);
  assert.equal(page.takeHomeEl.textContent, '—');
  assert.equal(page.errorEls.age.hidden, false);
  assert.equal(page.elements.age.attributes['aria-invalid'], 'true');
});

test('復元が無ければ結果を書き直さず、読み込みが終われば描画ごとの確認もやめる', async () => {
  const page = await openPage();
  page.takeHomeEl.textContent = '書き直していない';
  page.drawFrame();
  page.finishLoading();
  page.drawFrame();
  assert.equal(page.takeHomeEl.textContent, '書き直していない');
  assert.equal(page.waitingFrames(), 0);
});

test('読み込みの途中で打っている欄には、範囲の外でも、描画ごとの確認で間違いの文を出さない', async () => {
  const page = await openPage();
  page.type('age', '7');
  page.drawFrame();
  page.finishLoading();
  assert.equal(page.errorEls.age.hidden, true);
});

test('読み込みの途中で経費の入力方法を切り替えても、描画ごとの確認で換算後の値が変わらない', async () => {
  const page = await openPage();
  page.chooseExpenseMode('yen');
  page.drawFrame();
  page.finishLoading();
  assert.equal(page.elements.expenseValue.value, '840000'); // 70万円 × 12か月 × 10%
  assert.equal(page.byId['expense-unit'].textContent, EXPENSE_MODES.yen.unit);
});

test('app.js の実行より前に国保の料率が復元されていれば、詳細設定を開く', async () => {
  const page = await openPage({ [KOKUHO_RATE]: '5' });
  assert.equal(page.kokuhoDetails.open, true);
});

test('app.js の実行より後に国保の料率が復元されたら、範囲の外の値や空欄でも、詳細設定を開く', async () => {
  for (const value of ['5', '500', '']) {
    const page = await openPage();
    page.restore({ [KOKUHO_RATE]: value });
    page.drawFrame();
    assert.equal(page.kokuhoDetails.open, true, `値「${value}」`);
  }
});

test('国保の料率が復元された直後に、確かめるより先に別の欄へ入力されても、詳細設定を開く', async () => {
  const page = await openPage();
  page.restore({ [KOKUHO_RATE]: '5' });
  page.type('salary', '600');
  assert.equal(page.kokuhoDetails.open, true);
});

test('国保の料率が初期値のままなら、初めて開いたときも、ほかの欄が復元されたときも、詳細設定を開かない', async () => {
  const page = await openPage();
  assert.equal(page.kokuhoDetails.open, false);
  page.restore({ salary: '600' });
  page.finishLoading();
  assert.equal(page.kokuhoDetails.open, false);
});

test('丸ごと残っていたページへ戻ったとき、国保の料率が初期値と違えば詳細設定を開き、初期値のままなら閉じる', async () => {
  const page = await openPage();
  page.finishLoading();
  page.type(KOKUHO_RATE, '5');
  page.kokuhoDetails.open = false;
  window.scrollY = 1200;
  page.returnFromBfcache();
  assert.equal(page.kokuhoDetails.open, true);
  // 同じ位置への指定だけでは Firefox で効かないため、1px 動かしてから戻す
  assert.deepEqual(window.scrollCalls, [[0, 1199], [0, 1200]]);

  page.returnFromBfcache();
  assert.equal(window.scrollCalls.length, 2, '開閉が変わらなければ、位置を指定し直さない');

  page.byId['kokuho-reset'].dispatchEvent(new Event('click'));
  page.returnFromBfcache();
  assert.equal(page.kokuhoDetails.open, false);
});

test('利用者が閉じた詳細設定は、ほかの欄へ入力しても、読み込みが終わっても開かない', async () => {
  const page = await openPage();
  page.restore({ [KOKUHO_RATE]: '5' });
  page.drawFrame();
  page.kokuhoDetails.open = false;
  page.type('salary', '600');
  page.chooseExpenseMode('yen');
  page.drawFrame();
  page.finishLoading();
  assert.equal(page.kokuhoDetails.open, false);
});

test('国保の料率が初期値のままでも、利用者が開いた詳細設定は、使っている途中に閉じない', async () => {
  const page = await openPage();
  page.kokuhoDetails.open = true;
  page.type('salary', '600');
  page.drawFrame();
  page.finishLoading();
  assert.equal(page.kokuhoDetails.open, true);
});

test('改正前後の比較表の行は、縦に積んでも金額との対応が分かるよう、どの欄にも見出しと役割が付いている', async () => {
  const page = await openPage();
  const rows = page.byId['reform-rows'].children;
  const expected = calcReformComparison({ age: Number(page.elements.age.value) });
  assert.equal(rows.length, expected.length);
  rows.forEach((row, i) => {
    assert.equal(row.attributes.role, 'row');
    assert.deepEqual(
      row.children.map((cell) => [cell.attributes.role, cell.dataset.label]),
      [['rowheader', '年収'], ['cell', '改正前'], ['cell', '改正後'], ['cell', '差（年額／月額）']],
    );
    const { salary, preTakeHome, postTakeHome, diff, diffMonthly } = expected[i];
    assert.ok(diff > 0 && diffMonthly > 0, '今の表では、どの年収でも手取りが増える');
    assert.deepEqual(
      row.children.map((cell) => cell.textContent),
      [
        formatMan(salary),
        `${formatYen(preTakeHome)}／${formatYen(toMonthly(preTakeHome))}`,
        `${formatYen(postTakeHome)}／${formatYen(toMonthly(postTakeHome))}`,
        `＋${formatYen(diff)}／＋${formatYen(diffMonthly)}`,
      ],
    );
    assert.deepEqual(row.children.map((cell) => cell.className === 'reform-table__diff'), [false, false, false, true]);
  });
});
