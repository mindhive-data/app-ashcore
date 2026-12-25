// Run with: npm test
// Checks that every section of the Full FS report adds up to the subtotal printed under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, renderReportHtml, reportToSheets, formatRM } from './fsReport.js';

const item = (id) => ({ id, label: id });
const structure = { income: {
  revenue: [item('SALES'), item('SERVICE_REVENUE')], cost_of_sales: [item('PURCHASE'), item('FREIGHT_IN'), item('DIRECT_COSTS')],
  operating_expenses: ['SALARY', 'EPF', 'RENT', 'ADVERTISING', 'AUDIT_FEE', 'DEPRECIATION'].map(item), finance_costs: [item('BANK_CHARGES'), item('INTEREST_EXP')],
} };

// Builds a balanced set of results from a few inputs; cash is the balancing figure
function results({ py = true, sales = 262000, extra = {} } = {}) {
  const details = { SALES: sales, SERVICE_REVENUE: 95000, PURCHASE: 90000, FREIGHT_IN: 8500, DIRECT_COSTS: 20000, SALARY: 70000, EPF: 3850,
    RENT: 5500, ADVERTISING: 3000, AUDIT_FEE: 6000, DEPRECIATION: 18850, BANK_CHARGES: 500, INTEREST_EXP: 3600 };
  const is = { details, rev: sales + 95000, cos: 118500, adm: 107200, dep: 18850, oi: 1500, oe: 2500, fin: 4100, tax: 12998 };
  is.gp = is.rev - is.cos; is.pbt = is.gp - is.adm + is.oi - is.oe - is.fin; is.np = is.pbt - is.tax;
  const bs = { ppe_cost: 120000, ppe_accDep: 46850, ppe: 73150, intangibles: 0, investments: 0, inv: 35000, tr: 45000, or: 12000, taxPrepaid: 0,
    cap: 150000, ret: 90000, drawings: 10000, borr: 135000, ltBorr: 0, defTax: 0, tp: 25000, op: 9000, taxPay: 2998, gstSst: 0, ...extra, cyp: is.np };
  bs.totNCA = bs.ppe + bs.intangibles + bs.investments;
  bs.totNCL = bs.ltBorr + bs.defTax; bs.totCL = bs.borr + bs.tp + bs.op + bs.taxPay + bs.gstSst; bs.totL = bs.totNCL + bs.totCL;
  bs.totE = bs.cap + bs.ret + bs.cyp - bs.drawings;
  bs.cash = bs.totE + bs.totL - bs.totNCA - bs.inv - bs.tr - bs.or - bs.taxPrepaid;
  bs.totCA = bs.cash + bs.inv + bs.tr + bs.or + bs.taxPrepaid; bs.totA = bs.totNCA + bs.totCA;
  if (py) {
    Object.assign(is, { py_rev: 480000, py_cos: 205000, py_gp: 275000, py_oi: 2000, py_adm: 198800, py_oe: 0, py_fin: 6500, py_pbt: 71700, py_tax: 28250, py_np: 43450 });
    Object.assign(bs, { py_ppe: 92000, py_totNCA: 92000, py_inv: 35000, py_tr: 45000, py_or: 12000, py_cash: 100000, py_totCA: 192000, py_totA: 284000,
      py_cap: 100000, py_ret: 90000, py_reserves: 0, py_totE: 190000, py_ltLoan: 20000, py_defTax: 0, py_totNCL: 20000,
      py_loan: 30000, py_tp: 25000, py_op: 9000, py_taxPay: 10000, py_totCL: 74000, py_totL: 94000 });
  }
  const adjustments = { depreciation: 18850, interestExpense: 4100, interestIncome: -1500 };
  const workingCapitalChanges = { inventory: -5000, tradeReceivables: 2000, otherReceivables: 0, tradePayables: 1000, otherPayables: 0 };
  const cf = { pbt: is.pbt, adjustments, totalAdjustments: 21450, workingCapitalChanges, cashFromOperations: is.pbt + 21450 - 2000, taxPaid: 20000, interestPaid: 4100,
    ppePurchases: -7000, ppeDisposals: 0, investmentPurchases: 0, investmentDisposals: 0, interestReceived: 1500, netInvesting: -5500,
    loanProceeds: 100000, loanRepayments: -15000, capitalInjection: 50000, dividendsPaid: 0, drawingsWithdrawals: -10000, netFinancing: 125000, openingCash: 100000 };
  cf.netOperating = cf.cashFromOperations - 24100; cf.netChangeInCash = cf.netOperating + 119500; cf.closingCash = 100000 + cf.netChangeInCash;
  return { is, bs, cf };
}
const report = (res, opts = {}) => buildReport({ res, structure, companyType: 'SDN_BHD', companyName: 'A & B Sdn Bhd', stdName: 'MPERS', stdShort: 'MPERS', taxInfo: '24%',
  startDate: { y: 2024, m: 1, d: 1 }, endDate: { y: 2024, m: 12, d: 31 }, currentYear: 2024, priorYear: 2023, ...opts });

const close = (a, b, what) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a} should equal ${b}`);
const sum = (rows, col) => rows.filter(r => !r.kind).reduce((s, r) => s + (r[col] || 0), 0);
const between = (rows, from, to) => rows.slice(rows.findIndex(r => r.label === from) + 1, rows.findIndex(r => r.label === to));
const find = (rows, label) => rows.find(r => r.label === label);

function checkAddsUp(r) {
  for (const col of ['cy', 'py']) {
    const a = r.sofp;
    close(sum(between(a, 'ASSETS', 'TOTAL ASSETS'), col), find(a, 'TOTAL ASSETS')[col] || 0, `total assets ${col}`);
    close(sum(between(a, 'Equity', 'Total Equity'), col), find(a, 'Total Equity')[col] || 0, `equity ${col}`);
    close(sum(between(a, 'Total Equity', 'Total Liabilities'), col), find(a, 'Total Liabilities')[col] || 0, `liabilities ${col}`);
    close(find(a, 'TOTAL EQUITY AND LIABILITIES')[col] || 0, find(a, 'TOTAL ASSETS')[col] || 0, `balances ${col}`);
    const taxAt = r.sopl.findIndex(x => /before taxation/.test(x.label));
    close(sum(r.sopl.slice(0, taxAt), col), r.sopl[taxAt][col] || 0, `profit before tax ${col}`);
    close(sum(r.sopl, col), r.sopl.at(-1)[col] || 0, `total comprehensive income ${col}`);
  }
  // Cash flow: all lines, opening cash included, lead to closing cash
  close(sum(r.socf, 'cy'), r.socf.at(-1).cy, 'closing cash');
  // Changes in equity: columns add up from each opening balance, and close to the balance sheet
  const running = r.soce.columns.map(() => 0);
  r.soce.rows.forEach((row, i) => row.values.forEach((v, c) => {
    if (row.kind && i) close(running[c], v, `${row.label} column ${c}`);
    running[c] = row.kind ? v : running[c] + v;
  }));
  close(running.at(-1), find(r.sofp, 'Total Equity').cy, 'equity statement vs balance sheet');
  // Notes: every total adds up, and every note number used on a statement exists
  for (const n of r.notes.filter(x => x.rows && x.key !== 'tax' && x.rows.at(-1).kind === 'sub')) close(sum(n.rows, 'cy'), n.rows.at(-1).cy, `note ${n.title}`);
  for (const row of [...r.sofp, ...r.sopl].filter(x => x.note)) assert.ok(r.notes.some(n => n.no === row.note), `note ${row.note} exists`);
}

const cases = {
  'normal year': [results()],
  'loss year': [results({ sales: 20000 })],
  'no prior year': [results({ py: false })],
  'long-term loan, SST, refundable tax, intangibles': [results({ extra: { ltBorr: 80000, defTax: 3000, gstSst: 1200, taxPrepaid: 4000, taxPay: 0, intangibles: 7000, investments: 5000 } })],
  'no loans, stock or payables': [results({ extra: { borr: 0, inv: 0, tp: 0, op: 0 } })],
  'accumulated losses brought forward': [results({ py: false, extra: { ret: -60000 } })],
};
for (const [name, [res]] of Object.entries(cases)) {
  test(`report adds up: ${name}`, () => checkAddsUp(report(res)));
  test(`renders in all formats and languages: ${name}`, () => {
    for (const lang of ['EN', 'BM']) for (const type of ['SDN_BHD', 'ENTERPRISE']) {
      const r = report(res, { lang, companyType: type });
      for (const out of [renderReportHtml(r), renderReportHtml(r, { forWord: true }), JSON.stringify(reportToSheets(r))]) assert.doesNotMatch(out, /undefined|NaN|Infinity/);
    }
  });
}

test('statement notes point to the right note', () => {
  const r = report(results());
  const title = (rows, label) => r.notes.find(n => n.no === find(rows, label).note).title;
  assert.equal(title(r.sofp, 'Property, plant and equipment'), 'PROPERTY, PLANT AND EQUIPMENT');
  assert.equal(title(r.sofp, 'Short-term borrowings'), 'BORROWINGS');
  assert.equal(title(r.sopl, 'Revenue'), 'REVENUE');
  assert.equal(title(r.sopl, 'Taxation'), 'TAXATION');
});

test('payments are shown as outflows', () => {
  const r = report(results());
  assert.equal(formatRM(find(r.socf, 'Tax paid').cy), '(20,000)');
  assert.equal(formatRM(find(r.socf, 'Finance costs paid').cy), '(4,100)');
});

test('non-December year end uses the right dates', () => {
  const r = report(results(), { startDate: { y: 2023, m: 3, d: 1 }, endDate: { y: 2024, m: 2, d: 29 } });
  assert.deepEqual(r.soce.rows.filter(x => x.kind).map(x => x.label), ['Balance at 1 March 2022', 'Balance at 28 February 2023', 'Balance at 29 February 2024']);
});

test('names are escaped in HTML', () => assert.match(renderReportHtml(report(results())), /A &amp; B Sdn Bhd/));

test('Word file is plain ASCII so word processors recognise it', () => {
  const out = renderReportHtml(report(results(), { taxInfo: '15% (≤RM150k)', companyName: 'Kedai — 茶' }), { forWord: true });
  assert.match(out, /^[\x20-\x7e\n]*$/);
  assert.match(out, /&#8804;RM150k/);
});
