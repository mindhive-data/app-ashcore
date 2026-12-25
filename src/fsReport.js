// Full Financial Statements report.
// buildReport() turns the generated results into statement rows and notes ONCE; the HTML/PDF,
// Word and Excel exports all render that same model, so they cannot show different figures.

const near0 = (n) => Math.abs(n || 0) < 0.5; // rounds to zero in whole RM

const MONTHS = {
  EN: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  BM: ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'],
};

const LABELS_BM = {
  SALES: 'Jualan barangan', SERVICE_REVENUE: 'Pemberian perkhidmatan',
  PURCHASE: 'Belian', FREIGHT_IN: 'Pengangkutan dan penghantaran', DIRECT_COSTS: 'Kos langsung',
  RENT: 'Sewa', UTILITIES: 'Utiliti', TELEPHONE: 'Telefon dan internet', ADVERTISING: 'Pengiklanan dan pemasaran',
  ENTERTAINMENT: 'Keraian', TRAVEL: 'Perjalanan', PROFESSIONAL_FEE: 'Yuran profesional', AUDIT_FEE: 'Yuran audit',
  DIRECTOR_FEE: 'Yuran pengarah', LICENSE_FEE: 'Lesen dan langganan', INSURANCE: 'Insurans',
  OFFICE_SUPPLIES: 'Bekalan pejabat', REPAIR_MAINTENANCE: 'Pembaikan dan penyelenggaraan', CLEANING: 'Pembersihan',
  DEPRECIATION: 'Susut nilai', BAD_DEBT: 'Hutang lapuk', BANK_CHARGES: 'Caj bank', INTEREST_EXP: 'Perbelanjaan faedah',
};
const STAFF_COSTS = ['SALARY', 'EPF', 'SOCSO', 'HRDF'];

// endDate/startDate: { y, m, d } (m = 1-12) of the current reporting period.
export function buildReport({
  res, lang = 'EN', companyType, companyName, companyRegNo, stdName, stdShort, taxInfo,
  startDate, endDate, currentYear, priorYear, structure, ppeAssets = [], ownerSalary = 0,
}) {
  const isEN = lang === 'EN';
  const T = (en, bm) => (isEN ? en : bm);
  const { is, bs, cf } = res;
  const det = is.details || {};
  const isEnterprise = companyType === 'ENTERPRISE';
  const fmtDate = ({ y, m, d }, yearShift = 0) => {
    // Keep month-ends as month-ends (29 Feb -> 28 Feb)
    const day = Math.min(d, new Date(y + yearShift, m, 0).getDate());
    return `${day} ${MONTHS[isEN ? 'EN' : 'BM'][m - 1]} ${y + yearShift}`;
  };

  const hasPY = [bs.py_totA, bs.py_totL, bs.py_totE, is.py_rev, is.py_np].some(v => !near0(v));
  const py = (v) => (hasPY ? (v || 0) : null); // null prints as "-"

  // ---- Row helpers. kind: head | sub (subtotal) | total ----
  const head = (label, indent = 0) => ({ kind: 'head', label, indent });
  const line = (label, cy, pv, note, indent = 2) => (near0(cy) && near0(pv) ? null : { label, cy: cy || 0, py: pv, note, indent });
  const sub = (label, cy, pv, indent = 1) => ({ kind: 'sub', label, cy: cy || 0, py: pv, indent });
  const total = (label, cy, pv) => ({ kind: 'total', label, cy: cy || 0, py: pv, indent: 0 });
  const gap = () => ({ kind: 'gap' });

  // ---- Notes (numbered as they are added; notes 1-3 are the fixed text notes) ----
  const notes = [];
  const addNote = (key, title, content) => { notes.push({ key, no: notes.length + 4, title, ...content }); };
  const noteNo = (key) => notes.find(n => n.key === key)?.no;
  const withTotal = (rows, amount, label = T('Total', 'Jumlah')) => {
    const shown = rows.filter(([, v]) => !near0(v)).map(([l, v]) => ({ label: l, cy: v }));
    return [...shown, { kind: 'sub', label, cy: amount || 0 }];
  };
  // Every account in a P&L section, plus anything left over, so the note always adds up to its total
  const breakdown = (items, amount, skip = []) => {
    const rows = items.filter(i => !skip.includes(i.id)).map(i => [T(i.label, LABELS_BM[i.id] || i.label), det[i.id] || 0]);
    const skipped = skip.reduce((s, id) => s + (det[id] || 0), 0);
    const rest = (amount || 0) - skipped - rows.reduce((s, [, v]) => s + v, 0);
    return { rows, skipped, other: [T('Others', 'Lain-lain'), rest] };
  };

  const receivables = (bs.tr || 0) + (bs.or || 0);
  const payables = (bs.tp || 0) + (bs.op || 0);
  const borrowings = (bs.borr || 0) + (bs.ltBorr || 0);
  const depreciation = is.dep || det.DEPRECIATION || 0;

  if (!near0(bs.ppe) || !near0(bs.ppe_cost)) {
    const fromRegister = ppeAssets.length > 0 && near0(ppeAssets.reduce((s, a) => s + a.nbv, 0) - bs.ppe);
    addNote('ppe', T('PROPERTY, PLANT AND EQUIPMENT', 'HARTANAH, LOJI DAN PERALATAN'), {
      table: {
        columns: [T('Description', 'Keterangan'), T('Cost', 'Kos'), T('Accumulated Depreciation', 'Susut Nilai Terkumpul'), T('Net Book Value', 'Nilai Buku Bersih')],
        rows: fromRegister ? ppeAssets.map(a => [a.description || '-', a.cost, a.accDep, a.nbv]) : [],
        total: [T('Total', 'Jumlah'), bs.ppe_cost || 0, bs.ppe_accDep || 0, bs.ppe || 0],
      },
      text: [`${T('Depreciation charge for the year: RM', 'Caj susut nilai bagi tahun: RM')} ${formatRM(depreciation)}`],
    });
  }
  if (!near0(bs.inv)) addNote('inventory', T('INVENTORIES', 'INVENTORI'), {
    rows: [{ label: T('Trading goods / Finished goods', 'Barang dagangan / Barang siap'), cy: bs.inv }],
    text: [T('Inventories are stated at the lower of cost and net realisable value.', 'Inventori dinyatakan pada kos atau nilai boleh realis bersih yang lebih rendah.')],
  });
  if (!near0(receivables)) addNote('receivables', T('TRADE AND OTHER RECEIVABLES', 'PENGHUTANG PERDAGANGAN DAN LAIN-LAIN'), {
    rows: withTotal([[T('Trade receivables', 'Penghutang perdagangan'), bs.tr], [T('Other receivables, deposits and prepayments', 'Penghutang lain, deposit dan bayaran terdahulu'), bs.or]], receivables),
  });
  addNote('cash', T('CASH AND BANK BALANCES', 'TUNAI DAN BAKI BANK'), {
    rows: withTotal([[T('Cash in hand', 'Tunai dalam tangan'), bs.cashInHand], [T('Cash at bank', 'Tunai di bank'), (bs.cash || 0) - (bs.cashInHand || 0)]], bs.cash),
  });
  addNote('capital', isEnterprise ? T("OWNER'S CAPITAL", 'MODAL PEMILIK') : T('SHARE CAPITAL', 'MODAL SAHAM'), {
    rows: [{ label: isEnterprise ? T('Capital contributed', 'Modal disumbangkan') : T('Issued and fully paid ordinary shares', 'Saham biasa diterbitkan dan berbayar penuh'), cy: bs.cap }],
  });
  if (!near0(payables)) addNote('payables', T('TRADE AND OTHER PAYABLES', 'PEMIUTANG PERDAGANGAN DAN LAIN-LAIN'), {
    rows: withTotal([[T('Trade payables', 'Pemiutang perdagangan'), bs.tp], [T('Other payables and accruals', 'Pemiutang lain dan akruan'), bs.op]], payables),
  });
  if (!near0(borrowings)) addNote('borrowings', T('BORROWINGS', 'PINJAMAN'), {
    rows: withTotal([[T('Short-term borrowings', 'Pinjaman jangka pendek'), bs.borr], [T('Long-term borrowings', 'Pinjaman jangka panjang'), bs.ltBorr]], borrowings),
  });
  const rev = breakdown(structure.income.revenue, is.rev);
  addNote('revenue', T('REVENUE', 'HASIL'), { rows: withTotal([...rev.rows, rev.other], is.rev, T('Total revenue', 'Jumlah hasil')) });
  if (!near0(is.cos)) {
    const cos = breakdown(structure.income.cost_of_sales, is.cos);
    addNote('cos', T('COST OF SALES', 'KOS JUALAN'), { rows: withTotal([...cos.rows, cos.other], is.cos, T('Total cost of sales', 'Jumlah kos jualan')) });
  }
  if (!near0(is.adm)) {
    const adm = breakdown(structure.income.operating_expenses, is.adm, STAFF_COSTS);
    addNote('admin', T('ADMINISTRATIVE EXPENSES', 'PERBELANJAAN PENTADBIRAN'), {
      rows: withTotal([[T('Staff costs (salaries, wages, EPF, SOCSO)', 'Kos kakitangan (gaji, upah, KWSP, PERKESO)'), adm.skipped], ...adm.rows, adm.other],
        is.adm, T('Total administrative expenses', 'Jumlah perbelanjaan pentadbiran')),
    });
  }
  if (!near0(is.fin)) {
    const fin = breakdown(structure.income.finance_costs, is.fin);
    addNote('finance', T('FINANCE COSTS', 'KOS KEWANGAN'), { rows: withTotal([...fin.rows, fin.other], is.fin) });
  }
  const tc = res.taxComputation || {};
  addNote('tax', T('TAXATION', 'CUKAI'), {
    rows: [
      { label: T('Profit/(Loss) before taxation', 'Untung/(Rugi) sebelum cukai'), cy: is.pbt },
      ...(tc.totalAddBack > 0 ? [{ label: T('Add: Non-deductible expenses', 'Tambah: Perbelanjaan tidak dibenarkan'), cy: tc.totalAddBack }] : []),
      { kind: 'sub', label: T('Adjusted profit', 'Keuntungan terlaras'), cy: tc.adjustedProfit ?? is.pbt },
      ...(tc.capitalAllowance > 0 ? [{ label: T('Less: Capital allowance', 'Tolak: Elaun modal'), cy: -tc.capitalAllowance }] : []),
      ...(tc.otherDeductions > 0 ? [{ label: T('Less: Other deductions/reliefs', 'Tolak: Potongan/pelepasan lain'), cy: -tc.otherDeductions }] : []),
      { kind: 'sub', label: T('Chargeable income', 'Pendapatan bercukai'), cy: tc.taxableIncome ?? Math.max(0, is.pbt) },
      { label: T('Tax at statutory rate', 'Cukai pada kadar berkanun'), cy: tc.grossTax ?? is.tax },
      ...(tc.zakat > 0 ? [{ label: T('Less: Zakat rebate', 'Tolak: Rebat zakat'), cy: -tc.zakat }] : []),
      { kind: 'sub', label: T('Tax expense for the year', 'Perbelanjaan cukai bagi tahun'), cy: is.tax },
    ],
    text: [T(`Malaysian income tax is calculated at the statutory tax rate of ${taxInfo} on the estimated chargeable income for the year.`,
      `Cukai pendapatan Malaysia dikira pada kadar cukai berkanun sebanyak ${taxInfo} ke atas anggaran pendapatan bercukai bagi tahun tersebut.`)],
  });
  addNote('related', T('RELATED PARTY DISCLOSURES', 'PENDEDAHAN PIHAK BERKAITAN'), {
    intro: [isEnterprise ? T('Related parties are the owner(s) and key management personnel. Compensation for the year:', 'Pihak berkaitan ialah pemilik dan kakitangan pengurusan utama. Pampasan bagi tahun:')
      : T('The Company has related party relationships with its directors and key management personnel. Key management personnel compensation:',
        'Syarikat mempunyai hubungan pihak berkaitan dengan pengarahnya dan kakitangan pengurusan utama. Pampasan kakitangan pengurusan utama:')],
    rows: [{ label: isEnterprise ? T("Owner's remuneration", 'Imbuhan pemilik') : T("Directors' remuneration", 'Imbuhan pengarah'), cy: (isEnterprise && ownerSalary) || det.DIRECTOR_FEE || 0 }],
  });
  if (!near0(det.AUDIT_FEE)) addNote('audit', T("AUDITORS' REMUNERATION", 'IMBUHAN JURUAUDIT'), {
    rows: [{ label: T('Statutory audit fees', 'Yuran audit berkanun'), cy: det.AUDIT_FEE }],
  });

  // ---- Statement of financial position ----
  const hasNCL = !near0(bs.totNCL) || !near0(bs.py_totNCL);
  const sofp = [
    head(T('ASSETS', 'ASET')),
    head(T('Non-Current Assets', 'Aset Bukan Semasa'), 1),
    line(T('Property, plant and equipment', 'Hartanah, loji dan peralatan'), bs.ppe, py(bs.py_ppe), noteNo('ppe')),
    line(T('Intangible assets', 'Aset tidak ketara'), bs.intangibles, py(bs.py_intangibles)),
    line(T('Investments', 'Pelaburan'), bs.investments, py(bs.py_investments)),
    sub('', bs.totNCA, py(bs.py_totNCA)),
    head(T('Current Assets', 'Aset Semasa'), 1),
    line(T('Inventories', 'Inventori'), bs.inv, py(bs.py_inv), noteNo('inventory')),
    line(T('Trade and other receivables', 'Penghutang perdagangan dan lain-lain'), receivables, py((bs.py_tr || 0) + (bs.py_or || 0)), noteNo('receivables')),
    line(T('Tax recoverable', 'Cukai boleh dituntut'), bs.taxPrepaid, py(0)),
    line(T('Cash and bank balances', 'Tunai dan baki bank'), bs.cash, py(bs.py_cash), noteNo('cash')),
    sub('', bs.totCA, py(bs.py_totCA)),
    total(T('TOTAL ASSETS', 'JUMLAH ASET'), bs.totA, py(bs.py_totA)),
    gap(),
    head(T('EQUITY AND LIABILITIES', 'EKUITI DAN LIABILITI')),
    head(T('Equity', 'Ekuiti'), 1),
    line(isEnterprise ? T("Owner's capital", 'Modal pemilik') : T('Share capital', 'Modal saham'), bs.cap, py(bs.py_cap), noteNo('capital')),
    line(T('Retained earnings', 'Pendapatan tertahan'), (bs.ret || 0) + (bs.cyp || 0), py(bs.py_ret)),
    line(T('Less: Drawings', 'Tolak: Pengeluaran'), -(bs.drawings || 0), py(0)),
    line(T('Reserves', 'Rizab'), 0, py(bs.py_reserves)),
    sub(T('Total Equity', 'Jumlah Ekuiti'), bs.totE, py(bs.py_totE)),
    ...(hasNCL ? [
      head(T('Non-Current Liabilities', 'Liabiliti Bukan Semasa'), 1),
      line(T('Long-term borrowings', 'Pinjaman jangka panjang'), bs.ltBorr, py(bs.py_ltLoan), noteNo('borrowings')),
      line(T('Deferred tax', 'Cukai tertunda'), bs.defTax, py(bs.py_defTax)),
      sub('', bs.totNCL, py(bs.py_totNCL)),
    ] : []),
    head(T('Current Liabilities', 'Liabiliti Semasa'), 1),
    line(T('Trade and other payables', 'Pemiutang perdagangan dan lain-lain'), payables, py((bs.py_tp || 0) + (bs.py_op || 0)), noteNo('payables')),
    line(T('Short-term borrowings', 'Pinjaman jangka pendek'), bs.borr, py(bs.py_loan), noteNo('borrowings')),
    line(T('Tax payable', 'Cukai kena bayar'), bs.taxPay, py(bs.py_taxPay), noteNo('tax')),
    line(T('GST/SST payable', 'GST/SST kena bayar'), bs.gstSst, py(0)),
    sub('', bs.totCL, py(bs.py_totCL)),
    sub(T('Total Liabilities', 'Jumlah Liabiliti'), bs.totL, py(bs.py_totL)),
    total(T('TOTAL EQUITY AND LIABILITIES', 'JUMLAH EKUITI DAN LIABILITI'), (bs.totE || 0) + (bs.totL || 0), py((bs.py_totE || 0) + (bs.py_totL || 0))),
  ].filter(Boolean);

  // ---- Statement of profit or loss ----
  const loss = is.np < 0;
  const sopl = [
    line(T('Revenue', 'Hasil'), is.rev, py(is.py_rev), noteNo('revenue'), 0),
    line(T('Cost of sales', 'Kos jualan'), -(is.cos || 0), py(-(is.py_cos || 0)), noteNo('cos'), 0),
    sub(T('Gross profit', 'Untung kasar'), is.gp, py(is.py_gp), 0),
    line(T('Other income', 'Pendapatan lain'), is.oi, py(is.py_oi), undefined, 0),
    line(T('Administrative expenses', 'Perbelanjaan pentadbiran'), -(is.adm || 0), py(-(is.py_totalAdm ?? is.py_adm ?? 0)), noteNo('admin'), 0),
    line(T('Other expenses', 'Perbelanjaan lain'), -(is.oe || 0), py(-(is.py_oe || 0)), undefined, 0),
    line(T('Finance costs', 'Kos kewangan'), -(is.fin || 0), py(-(is.py_fin || 0)), noteNo('finance'), 0),
    sub(is.pbt < 0 ? T('Loss before taxation', 'Rugi sebelum cukai') : T('Profit before taxation', 'Untung sebelum cukai'), is.pbt, py(is.py_pbt), 0),
    line(T('Taxation', 'Cukai'), -(is.tax || 0), py(-(is.py_tax || 0)), noteNo('tax'), 0),
    sub(loss ? T('Loss for the financial year', 'Rugi bagi tahun kewangan') : T('Profit for the financial year', 'Untung bagi tahun kewangan'), is.np, py(is.py_np), 0),
    { label: T('Other comprehensive income', 'Pendapatan komprehensif lain'), cy: null, py: null, indent: 0 },
    total(T('Total comprehensive income for the year', 'Jumlah pendapatan komprehensif bagi tahun'), is.np, py(is.py_np)),
  ].filter(Boolean);

  const capitalInLabel = isEnterprise ? T('Capital introduced', 'Modal dimasukkan') : T('Issue of shares', 'Terbitan saham');

  // ---- Statement of changes in equity: values are [capital, retained, drawings] ----
  const injected = cf?.capitalInjection || 0;
  const drawn = -(cf?.drawingsWithdrawals || 0);
  const closing = [bs.cap || 0, (bs.ret || 0) + (bs.cyp || 0), -(bs.drawings || 0)];
  const profitLabel = (n) => (n < 0 ? T('Loss for the financial year', 'Rugi bagi tahun kewangan') : T('Profit for the financial year', 'Untung bagi tahun kewangan'));
  const balanceAt = T('Balance at ', 'Baki pada ');
  const opening = hasPY ? [bs.py_cap || 0, bs.py_ret || 0, 0] : [closing[0] - injected, bs.ret || 0, closing[2] + drawn];
  const moves = [
    { label: capitalInLabel, values: [injected, 0, 0] },
    { label: profitLabel(is.np), values: [0, is.np || 0, 0] },
    { label: T('Drawings', 'Pengeluaran'), values: [0, 0, -drawn] },
  ];
  // Opening balances entered differently from the prior year statements show up here instead of being hidden
  moves.push({
    label: T('Other adjustments', 'Pelarasan lain'),
    values: closing.map((c, i) => c - opening[i] - moves.reduce((s, m) => s + m.values[i], 0)),
  });
  const soceRows = [
    ...(hasPY ? [
      { kind: 'sub', label: balanceAt + fmtDate(startDate, -1), values: [bs.py_cap || 0, (bs.py_ret || 0) - (is.py_np || 0), 0] },
      { label: profitLabel(is.py_np), values: [0, is.py_np || 0, 0] },
      { kind: 'sub', label: balanceAt + fmtDate(endDate, -1), values: opening },
    ] : [{ kind: 'sub', label: balanceAt + fmtDate(startDate), values: opening }]),
    ...moves.filter(m => m.values.some(v => !near0(v))),
    { kind: 'total', label: balanceAt + fmtDate(endDate), values: closing },
  ];
  const showDrawings = soceRows.some(r => !near0(r.values[2]));
  const soce = {
    columns: [isEnterprise ? T("Owner's capital", 'Modal pemilik') : T('Share capital', 'Modal saham'), T('Retained earnings', 'Pendapatan tertahan'),
      ...(showDrawings ? [T('Drawings', 'Pengeluaran')] : []), T('Total', 'Jumlah')],
    rows: soceRows.map(r => ({ ...r, values: [...(showDrawings ? r.values : r.values.slice(0, 2)), r.values.reduce((s, v) => s + v, 0)] })),
  };

  // ---- Statement of cash flows. No prior-year cash flow is held, so only prior-year closing cash is shown ----
  const wc = cf.workingCapitalChanges;
  const cfl = (label, cy, indent = 1) => line(label, cy, null, undefined, indent);
  const wcRows = [
    cfl(T('(Increase)/Decrease in inventories', '(Pertambahan)/Pengurangan dalam inventori'), wc.inventory, 2),
    cfl(T('(Increase)/Decrease in receivables', '(Pertambahan)/Pengurangan dalam penghutang'), (wc.tradeReceivables || 0) + (wc.otherReceivables || 0), 2),
    cfl(T('Increase/(Decrease) in payables', 'Pertambahan/(Pengurangan) dalam pemiutang'), (wc.tradePayables || 0) + (wc.otherPayables || 0), 2),
  ].filter(Boolean);
  const socf = [
    head(T('CASH FLOWS FROM OPERATING ACTIVITIES', 'ALIRAN TUNAI DARIPADA AKTIVITI OPERASI')),
    { label: T('Profit/(Loss) before taxation', 'Untung/(Rugi) sebelum cukai'), cy: cf.pbt || 0, py: null, indent: 1 },
    cfl(T('Depreciation', 'Susut nilai'), cf.adjustments.depreciation, 2),
    cfl(T('Finance costs', 'Kos kewangan'), cf.adjustments.interestExpense, 2),
    cfl(T('Interest income', 'Pendapatan faedah'), cf.adjustments.interestIncome, 2),
    sub(T('Operating profit before working capital changes', 'Keuntungan operasi sebelum perubahan modal kerja'), cf.pbt + cf.totalAdjustments, null),
    ...wcRows,
    ...(wcRows.length ? [sub(T('Cash generated from operations', 'Tunai dijana daripada operasi'), cf.cashFromOperations, null)] : []),
    cfl(T('Tax paid', 'Cukai dibayar'), -(cf.taxPaid || 0), 2),
    cfl(T('Finance costs paid', 'Kos kewangan dibayar'), -(cf.interestPaid || 0), 2),
    sub(T('Net cash from/(used in) operating activities', 'Tunai bersih daripada/(digunakan dalam) aktiviti operasi'), cf.netOperating, null, 0),
    gap(),
    head(T('CASH FLOWS FROM INVESTING ACTIVITIES', 'ALIRAN TUNAI DARIPADA AKTIVITI PELABURAN')),
    cfl(T('Purchase of property, plant and equipment', 'Pembelian hartanah, loji dan peralatan'), cf.ppePurchases),
    cfl(T('Proceeds from disposal of property, plant and equipment', 'Hasil daripada pelupusan hartanah, loji dan peralatan'), cf.ppeDisposals),
    cfl(T('Purchase of investments', 'Pembelian pelaburan'), cf.investmentPurchases),
    cfl(T('Proceeds from disposal of investments', 'Hasil daripada pelupusan pelaburan'), cf.investmentDisposals),
    cfl(T('Interest received', 'Faedah diterima'), cf.interestReceived),
    sub(T('Net cash from/(used in) investing activities', 'Tunai bersih daripada/(digunakan dalam) aktiviti pelaburan'), cf.netInvesting, null, 0),
    gap(),
    head(T('CASH FLOWS FROM FINANCING ACTIVITIES', 'ALIRAN TUNAI DARIPADA AKTIVITI PEMBIAYAAN')),
    cfl(T('Proceeds from borrowings', 'Penerimaan daripada pinjaman'), cf.loanProceeds),
    cfl(T('Repayment of borrowings', 'Bayaran balik pinjaman'), cf.loanRepayments),
    cfl(capitalInLabel, cf.capitalInjection),
    cfl(T('Dividends paid', 'Dividen dibayar'), cf.dividendsPaid),
    cfl(T('Drawings', 'Pengeluaran'), cf.drawingsWithdrawals),
    sub(T('Net cash from/(used in) financing activities', 'Tunai bersih daripada/(digunakan dalam) aktiviti pembiayaan'), cf.netFinancing, null, 0),
    gap(),
    sub(T('Net increase/(decrease) in cash and cash equivalents', 'Pertambahan/(Pengurangan) bersih dalam tunai dan setara tunai'), cf.netChangeInCash, null, 0),
    { label: T('Cash and cash equivalents at beginning of year', 'Tunai dan setara tunai pada awal tahun'), cy: cf.openingCash || 0, py: null, indent: 0 },
    total(T('Cash and cash equivalents at end of year', 'Tunai dan setara tunai pada akhir tahun'), cf.closingCash, py(bs.py_cash)),
  ].filter(Boolean);

  const name = companyName || 'Company Name';
  const [entity, entityBM] = {
    ENTERPRISE: ['a sole proprietorship/partnership registered and operating in Malaysia', 'sebuah milikan tunggal/perkongsian yang didaftarkan dan beroperasi di Malaysia'],
    BERHAD: ['a public limited liability company, incorporated and domiciled in Malaysia', 'sebuah syarikat awam berhad, diperbadankan dan bermastautin di Malaysia'],
  }[companyType] || ['a private limited liability company, incorporated and domiciled in Malaysia', 'sebuah syarikat sendirian berhad, diperbadankan dan bermastautin di Malaysia'];
  const biz = isEnterprise ? T('Business', 'Perniagaan') : T('Company', 'Syarikat');
  return {
    lang, isEN, currentYear, priorYear, companyName: name, companyRegNo: companyRegNo || '____________', stdName,
    endDateText: fmtDate(endDate).toUpperCase(),
    titles: {
      report: T('FINANCIAL STATEMENTS', 'PENYATA KEWANGAN'),
      asAt: T('AS AT', 'PADA'),
      forYear: T('FOR THE FINANCIAL YEAR ENDED', 'BAGI TAHUN KEWANGAN BERAKHIR'),
      contents: T('CONTENTS', 'KANDUNGAN'),
      sofp: T('STATEMENT OF FINANCIAL POSITION', 'PENYATA KEDUDUKAN KEWANGAN'),
      sopl: T('STATEMENT OF PROFIT OR LOSS AND OTHER COMPREHENSIVE INCOME', 'PENYATA UNTUNG RUGI DAN PENDAPATAN KOMPREHENSIF LAIN'),
      soce: T('STATEMENT OF CHANGES IN EQUITY', 'PENYATA PERUBAHAN EKUITI'),
      socf: T('STATEMENT OF CASH FLOWS', 'PENYATA ALIRAN TUNAI'),
      notes: T('NOTES TO THE FINANCIAL STATEMENTS', 'NOTA-NOTA KEPADA PENYATA KEWANGAN'),
      note: T('Note', 'Nota'),
      regNo: T('Registration No.', 'No. Pendaftaran'),
      incorporated: isEnterprise ? '' : T('Incorporated in Malaysia', 'Diperbadankan di Malaysia'),
      integral: T('The accompanying notes form an integral part of these financial statements.', 'Nota-nota yang disertakan merupakan sebahagian daripada penyata kewangan ini.'),
    },
    sofp, sopl, soce, socf, notes,
    // Notes 1-3: [title, [[heading | null, text], ...]]
    textNotes: [
      [T('GENERAL INFORMATION', 'MAKLUMAT AM'), [
        [null, T(`${name} is ${entity}.`, `${name} adalah ${entityBM}.`)],
        [null, T(`The registered office of the ${biz} is located in Malaysia.`, `Pejabat berdaftar ${biz} terletak di Malaysia.`)],
        [null, T(`The principal activities of the ${biz} are general trading and provision of services.`, `Aktiviti utama ${biz} adalah perdagangan am dan penyediaan perkhidmatan.`)],
        [null, (isEnterprise ? T('The financial statements were authorised for issue by the owner(s) on ', 'Penyata kewangan ini telah diluluskan untuk diterbitkan oleh pemilik pada ')
          : T('The financial statements were authorised for issue by the Board of Directors on ', 'Penyata kewangan ini telah diluluskan untuk diterbitkan oleh Lembaga Pengarah pada '))
          + (() => { const d = new Date(); return fmtDate({ y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }); })() + '.'],
      ]],
      [T('BASIS OF PREPARATION', 'ASAS PENYEDIAAN'), [
        [T('Statement of compliance', 'Penyata pematuhan'), T(`The financial statements of the ${biz} have been prepared in accordance with ${stdName} ("${stdShort}")${isEnterprise ? '' : ' and the requirements of the Companies Act 2016 in Malaysia'}.`,
          `Penyata kewangan ${biz} telah disediakan mengikut ${stdName} ("${stdShort}")${isEnterprise ? '' : ' dan keperluan Akta Syarikat 2016 di Malaysia'}.`)],
        [T('Basis of measurement', 'Asas pengukuran'), T('The financial statements have been prepared on the historical cost basis.', 'Penyata kewangan telah disediakan berdasarkan kos sejarah.')],
        [T('Functional and presentation currency', 'Mata wang fungsian dan pembentangan'), T('The financial statements are presented in Ringgit Malaysia ("RM"), which is the functional currency.', 'Penyata kewangan ini dibentangkan dalam Ringgit Malaysia ("RM"), iaitu mata wang fungsian.')],
      ]],
      [T('SIGNIFICANT ACCOUNTING POLICIES', 'DASAR PERAKAUNAN PENTING'), [
        [T('Property, plant and equipment', 'Hartanah, loji dan peralatan'), T('Property, plant and equipment are measured at cost less accumulated depreciation and any accumulated impairment losses. Depreciation is calculated using the straight-line method over the estimated useful lives of the assets.', 'Hartanah, loji dan peralatan diukur pada kos ditolak susut nilai terkumpul dan kerugian rosot nilai terkumpul. Susut nilai dikira menggunakan kaedah garis lurus sepanjang anggaran hayat berguna aset.')
          + depreciationRates(ppeAssets, T)],
        [T('Inventories', 'Inventori'), T('Inventories are measured at the lower of cost and net realisable value. Cost is determined using the first-in, first-out (FIFO) method.', 'Inventori diukur pada kos atau nilai boleh realis bersih yang lebih rendah. Kos ditentukan menggunakan kaedah masuk-dahulu-keluar-dahulu (FIFO).')],
        [T('Financial instruments', 'Instrumen kewangan'), T('Financial assets and liabilities are recognised on becoming a party to the contractual provisions. Trade receivables and payables are initially measured at the transaction price and subsequently at amortised cost.', 'Aset dan liabiliti kewangan diiktiraf apabila menjadi pihak kepada peruntukan kontrak. Penghutang dan pemiutang perdagangan diukur pada mulanya pada harga transaksi dan seterusnya pada kos terlunas.')],
        [T('Revenue recognition', 'Pengiktirafan hasil'), T('Revenue is measured at the fair value of the consideration received or receivable. Revenue from sale of goods is recognised when the significant risks and rewards of ownership have been transferred to the buyer. Revenue from services is recognised when the services are rendered.', 'Hasil diukur pada nilai saksama balasan yang diterima atau akan diterima. Hasil daripada jualan barangan diiktiraf apabila risiko dan ganjaran pemilikan yang ketara telah dipindahkan kepada pembeli. Hasil daripada perkhidmatan diiktiraf apabila perkhidmatan diberikan.')],
      ]],
    ],
  };
}

function depreciationRates(assets, T) {
  const rates = new Map(assets.map(a => [a.category, a.rate]));
  if (!rates.size) return '';
  return T(' Annual rates: ', ' Kadar tahunan: ')
    + [...rates].map(([cat, rate]) => `${cat} ${rate > 0 ? rate + '%' : T('not depreciated', 'tidak disusutnilaikan')}`).join('; ') + '.';
}

// Whole RM; negatives in brackets; zero or missing as "-"
export function formatRM(n) {
  const r = Math.round(n || 0);
  if (!r) return '-';
  const s = Math.abs(r).toLocaleString('en-MY');
  return r < 0 ? `(${s})` : s;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `
@page { size: A4; margin: 2cm; }
@page WordSection1 { size: 595.3pt 841.9pt; margin: 2cm; }
div.WordSection1 { page: WordSection1; }
body { font-family: "Times New Roman", Times, serif; font-size: 11pt; line-height: 1.4; color: #000; }
h1, h2 { text-align: center; text-transform: uppercase; margin: 0 0 5pt 0; font-size: 13pt; }
.sub-head { text-align: center; margin: 0 0 14pt 0; }
.co { text-align: right; font-size: 9pt; color: #666; margin: 0 0 8pt 0; }
table { width: 100%; border-collapse: collapse; margin: 8pt 0; }
td, th { padding: 3pt 6pt; vertical-align: top; text-align: left; font-size: 10pt; }
.r { text-align: right; white-space: nowrap; }
.c { text-align: center; }
tr { page-break-inside: avoid; }
.nt { font-weight: bold; margin: 14pt 0 5pt 0; page-break-after: avoid; }
.p { font-size: 10pt; text-align: justify; margin: 5pt 0; }
.integral { font-size: 9pt; font-style: italic; margin-top: 16pt; }
@media screen { body { max-width: 210mm; margin: 0 auto; padding: 20px; } .page { margin-bottom: 40px; } }
`;

// forWord adds Word's namespaces; Word ignores CSS page breaks on <div>, so breaks are explicit <br>s
export function renderReportHtml(report, { forWord = false } = {}) {
  const r = report, t = r.titles;
  // Cell styles are written inline, and tables carry width attributes, because Word ignores much of the stylesheet
  const TABLE = '<table width="100%" cellspacing="0" cellpadding="0">';
  const bold = (kind) => (kind ? 'font-weight:bold;' : '');
  const LINES = { sub: 'border-top:1px solid #000;', total: 'border-top:1px solid #000;border-bottom:3px double #000;' };
  const labelCell = (text, kind, indent = 0) => `<td style="${bold(kind)}padding-left:${6 + indent * 12}pt">${kind ? `<b>${esc(text)}</b>` : esc(text)}</td>`;
  const amountCell = (v, kind, width) => `<td class="r" align="right"${width ? ` width="${width}"` : ''} style="${bold(kind)}${LINES[kind] || ''}">${kind ? `<b>${formatRM(v)}</b>` : formatRM(v)}</td>`;
  const headCell = (text, width, align = 'right') => `<th class="${align === 'right' ? 'r' : 'c'}" align="${align}" width="${width}">${text}</th>`;
  const years = headCell(`${r.currentYear}<br>RM`, '18%') + headCell(`${r.priorYear}<br>RM`, '18%');

  const statement = (rows, withNotes) => `${TABLE}<thead><tr><th width="${withNotes ? '56%' : '64%'}"></th>${withNotes ? headCell(t.note, '8%', 'center') : ''}${years}</tr></thead><tbody>\n`
    + rows.map(x => {
      if (x.kind === 'gap') return `<tr><td colspan="${withNotes ? 4 : 3}">&nbsp;</td></tr>`;
      const amounts = x.kind === 'head' ? '<td></td><td></td>' : amountCell(x.cy, x.kind) + amountCell(x.py, x.kind);
      return `<tr>${labelCell(x.label, x.kind, x.indent)}${withNotes ? `<td class="c" align="center">${x.note ?? ''}</td>` : ''}${amounts}</tr>\n`;
    }).join('') + '</tbody></table>';

  const page = (title, when, body) => `<p class="co">${esc(r.companyName.toUpperCase())} (${esc(r.companyRegNo)})</p><h2>${title}</h2><p class="sub-head">${when} ${r.endDateText}</p>${body}<p class="integral">${t.integral}</p>`;

  const soce = `${TABLE}<thead><tr><th></th>${r.soce.columns.map(c => headCell(`${esc(c)}<br>RM`, '16%')).join('')}</tr></thead><tbody>\n`
    + r.soce.rows.map(x => `<tr>${labelCell(x.label, x.kind)}${x.values.map(v => amountCell(v, x.kind)).join('')}</tr>\n`).join('') + '</tbody></table>';

  const p = (text) => `<p class="p">${esc(text)}</p>`;
  const textNotes = r.textNotes.map(([title, paras], i) => `<p class="nt">${i + 1}. ${title}</p>`
    + paras.map(([h, text], j) => (h ? `<p class="p"><b>${i + 1}.${j + 1} ${esc(h)}</b></p>` : '') + p(text)).join('')).join('');
  const notes = r.notes.map(n => `<p class="nt">${n.no}. ${esc(n.title)}</p>${(n.intro || []).map(p).join('')}`
    + (n.table ? `${TABLE}<thead><tr>${n.table.columns.map((c, i) => (i ? headCell(`${esc(c)}<br>RM`, '19%') : `<th>${esc(c)}</th>`)).join('')}</tr></thead><tbody>\n`
      + n.table.rows.map(row => `<tr>${row.map((v, i) => (i ? amountCell(v) : labelCell(v))).join('')}</tr>\n`).join('')
      + `<tr>${n.table.total.map((v, i) => (i ? amountCell(v, 'total') : labelCell(v, 'total'))).join('')}</tr></tbody></table>\n` : '')
    + (n.rows ? `${TABLE}<tbody>${n.rows.map(x => `<tr>${labelCell(x.label, x.kind)}${amountCell(x.cy, x.kind, '22%')}</tr>\n`).join('')}</tbody></table>\n` : '')
    + (n.text || []).map(p).join('')).join('');

  const toc = [[t.sofp, 3], [t.sopl, 4], [t.soce, 5], [t.socf, 6], [t.notes, 7]];
  const pages = [
    `<p style="margin-top:150pt">&nbsp;</p><h1 style="font-size:20pt">${esc(r.companyName)}</h1><p class="sub-head">(${t.regNo}: ${esc(r.companyRegNo)})${t.incorporated ? `<br>(${t.incorporated})` : ''}</p>`
      + `<h1 style="font-size:17pt;margin-top:80pt">${t.report}</h1><p class="sub-head">${t.forYear}<br><b>${r.endDateText}</b></p><p class="sub-head" style="margin-top:60pt"><i>${esc(r.stdName)}</i></p>`,
    `<h1>${esc(r.companyName)}</h1><h2>${t.contents}</h2>${TABLE}${toc.map(([title, no]) => `<tr><td>${title}</td><td class="r" align="right" width="10%">${no}</td></tr>`).join('')}</table>`,
    page(t.sofp, t.asAt, statement(r.sofp, true)),
    page(t.sopl, t.forYear, statement(r.sopl, true)),
    page(t.soce, t.forYear, soce),
    page(t.socf, t.forYear, statement(r.socf, false)),
    `<p class="co">${esc(r.companyName.toUpperCase())} (${esc(r.companyRegNo)})</p><h2>${t.notes}</h2>${textNotes}${notes}`,
  ];
  const pageBreak = '<br clear="all" style="page-break-before:always">';
  const ns = forWord ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"' : '';
  const doc = `<!DOCTYPE html>\n<html lang="${r.isEN ? 'en' : 'ms'}"${ns}>\n<head>\n<meta charset="UTF-8">\n${forWord ? '<meta http-equiv="Content-Type" content="text/html; charset=utf-8">\n<meta name="ProgId" content="Word.Document">\n' : ''}<title>${esc(r.companyName)} - ${t.report} ${r.currentYear}</title>\n<style>${CSS}</style>\n</head>\n`
    + `<body>\n<div class="WordSection1">${forWord
      ? pages.join(pageBreak)
      : pages.map((x, i) => `<div class="page"${i ? ' style="page-break-before:always"' : ''}>${x}</div>`).join('')}</div>\n</body>\n</html>`;
  if (!forWord) return doc;
  // Zero-margin paragraphs keep each statement on its own page (word processors add space inside cells).
  // Some word processors only recognise a .doc as HTML when it is plain ASCII.
  return doc.replace(/(<(t[dh])[^>]*>)(.*?)<\/\2>/g, '$1<p class="MsoNormal" style="margin:0cm;margin-bottom:.0001pt">$3</p></$2>').replace(/[^\x20-\x7e\n]/gu, c => `&#${c.codePointAt(0)};`);
}

// Excel: [{ name, rows, widths }] with real numbers so users can sum them
export function reportToSheets(report) {
  const r = report, t = r.titles;
  const num = (n) => (n === null || n === undefined ? '-' : Math.round(n * 100) / 100 || 0);
  const label = (x) => '  '.repeat(x.indent || 0) + x.label;
  const top = (title, when) => [[r.companyName.toUpperCase()], [title], [`${when} ${r.endDateText}`], []];
  const statement = (title, when, rows, withNotes) => [
    ...top(title, when),
    withNotes ? ['', t.note, r.currentYear, r.priorYear] : ['', r.currentYear, r.priorYear],
    withNotes ? ['', '', 'RM', 'RM'] : ['', 'RM', 'RM'], [],
    ...rows.map(x => {
      if (x.kind === 'gap') return [];
      if (x.kind === 'head') return [label(x)];
      return withNotes ? [label(x), x.note ?? '', num(x.cy), num(x.py)] : [label(x), num(x.cy), num(x.py)];
    }), [], [t.integral],
  ];
  const noteRows = [
    ...r.textNotes.flatMap(([title, paras], i) => [[`${i + 1}. ${title}`], ...paras.map(([h, text]) => [h ? `${h}: ${text}` : text]), []]),
    ...r.notes.flatMap(n => [
      [`${n.no}. ${n.title}`], ...(n.intro || []).map(x => [x]),
      ...(n.table ? [n.table.columns, ['', 'RM', 'RM', 'RM'], ...[...n.table.rows, n.table.total].map(row => row.map((v, i) => (i ? num(v) : v)))] : []),
      ...(n.rows || []).map(x => [x.label, num(x.cy)]), ...(n.text || []).map(x => [x]), [],
    ]),
  ];
  const name = (en, bm) => (r.isEN ? en : bm);
  return [
    { name: name('Balance Sheet', 'Kunci Kira-kira'), widths: [48, 8, 15, 15], rows: statement(t.sofp, t.asAt, r.sofp, true) },
    { name: name('Income Statement', 'Penyata Pendapatan'), widths: [48, 8, 15, 15], rows: statement(t.sopl, t.forYear, r.sopl, true) },
    { name: name('Changes in Equity', 'Perubahan Ekuiti'), widths: [42, 18, 18, 18, 18], rows: [...top(t.soce, t.forYear), ['', ...r.soce.columns], ['', ...r.soce.columns.map(() => 'RM')], [], ...r.soce.rows.map(x => [x.label, ...x.values.map(num)]), [], [t.integral]] },
    { name: name('Cash Flow', 'Aliran Tunai'), widths: [60, 15, 15], rows: statement(t.socf, t.forYear, r.socf, false) },
    { name: name('Notes', 'Nota'), widths: [60, 15, 22, 15], rows: [...top(t.notes, t.forYear), ...noteRows] },
  ];
}
