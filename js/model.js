/* Healthperia finance engine.
   One pure function: compute(plan) -> every figure of the plan, month by month.
   It reproduces Healthperia_2027_v4.xlsx cell for cell (tests/model.test.mjs proves it),
   so the workbook's rules live here once, readable, instead of in 21 linked sheets. */

export const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
export const MEMBER_TYPES = [
  { key: 'doctor', label: 'Bireysel doktor', price: 'doctor' },
  { key: 'hospital', label: 'Hastane', price: 'hospital' },
  { key: 'clinic', label: 'Klinik', price: 'clinic' },
  { key: 'packageOrg', label: 'Paket kurumu', price: null },
  { key: 'packageDoctor', label: 'Paket doktoru', price: 'packageDoctor' },
];

const N = 12;
const zeros = () => new Array(N).fill(0);
const sum = (a) => a.reduce((s, v) => s + v, 0);
const add = (...arrs) => zeros().map((_, m) => arrs.reduce((s, a) => s + a[m], 0));
const cum = (a) => { let s = 0; return a.map((v) => (s += v)); };
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);

/* Excel ROUND / ROUNDUP: half away from zero, on the decimal value Excel shows (15 significant digits). */
export function xround(x, d = 0) {
  const f = 10 ** d;
  const n = Number((Math.abs(x) * f).toPrecision(15));
  return (Math.sign(x) * Math.round(n)) / f;
}
export function roundup(x) {
  const n = Number(Math.abs(x).toPrecision(15));
  return Math.sign(x) * Math.ceil(n);
}
const mod = (a, b) => ((a % b) + b) % b; // Excel MOD takes the divisor's sign

export function priceOf(plan, kind) {
  return num(plan.prices[kind]);
}

/* ---------- members and revenue ---------- */
function members(plan, P) {
  const pr = plan.prices;
  const coll = plan.collection.map((c) => (c == null ? num(P.collectionRate) : num(c)));
  const out = { sources: [], coll };
  for (const s of plan.sources) {
    const nw = s.new;
    const invalid = zeros().map((_, m) => {
      const v = MEMBER_TYPES.map((t) => num(nw[t.key][m]));
      const org = num(nw.packageOrg[m]), doc = num(nw.packageDoctor[m]);
      return v.some((x) => x < 0 || !Number.isInteger(x)) || (org === 0 ? doc !== 0 : doc < 10 * org) ? 1 : 0;
    });
    const active = {};
    for (const t of MEMBER_TYPES) {
      const pkg = t.key === 'packageOrg' || t.key === 'packageDoctor';
      active[t.key] = cum(zeros().map((_, m) => (pkg && invalid[m] ? 0 : num(nw[t.key][m]))));
    }
    const paid = {};
    for (const t of MEMBER_TYPES) paid[t.key] = zeros().map((_, m) => (m === 0 ? 0 : active[t.key][m - 1]));
    const revenue = zeros().map((_, m) =>
      (paid.doctor[m] * num(pr.doctor) + paid.hospital[m] * num(pr.hospital) + paid.clinic[m] * num(pr.clinic) +
        paid.packageDoctor[m] * num(pr.packageDoctor)) * coll[m]);
    const fresh = zeros().map((_, m) => num(nw.doctor[m]) + num(nw.hospital[m]) + num(nw.clinic[m]) + num(nw.packageOrg[m]));
    out.sources.push({ id: s.id, name: s.name, commission: !!s.commission, invalid, active, paid, revenue, fresh });
  }
  const S = out.sources;
  const subs = (obj, keys) => zeros().map((_, m) => S.reduce((a, s) => a + keys.reduce((b, k) => b + s[obj][k][m], 0), 0));
  const SUBS = ['doctor', 'hospital', 'clinic', 'packageOrg'];
  out.newSubs = zeros().map((_, m) => sum(S.map((s) => s.fresh[m])));
  out.invalid = zeros().map((_, m) => sum(S.map((s) => s.invalid[m])));
  out.activeSubs = subs('active', SUBS);
  out.activePkgDoctors = subs('active', ['packageDoctor']);
  out.paidSubs = subs('paid', SUBS);
  out.paidPkgDoctors = subs('paid', ['packageDoctor']);
  out.activeDoctors = subs('active', ['doctor']);
  out.activeIndependent = subs('active', ['hospital', 'clinic']);
  out.activePkgOrgs = subs('active', ['packageOrg']);
  out.transactions = zeros().map((_, m) => out.paidSubs[m] * coll[m]);
  out.revenue = add(...S.map((s) => s.revenue));
  const value = (obj) => zeros().map((_, m) =>
    S.reduce((a, s) => a + s[obj].doctor[m] * num(pr.doctor) + s[obj].hospital[m] * num(pr.hospital) +
      s[obj].clinic[m] * num(pr.clinic) + s[obj].packageDoctor[m] * num(pr.packageDoctor), 0));
  out.mrr = value('paid');
  out.potential = value('active');
  out.arr = out.mrr.map((v) => v * 12);
  out.newNextMonth = zeros().map((_, m) => out.potential[m] - out.mrr[m]);
  out.failed = zeros().map((_, m) => out.mrr[m] - out.revenue[m]);
  return out;
}

/* ---------- card fees and commissions ---------- */
function fees(plan, P, M) {
  const pr = plan.prices, card = num(P.cardRate);
  const unit = (k) => xround(num(pr[k]) * card, 2);
  const perSource = M.sources.map((s, i) => {
    const nw = plan.sources[i].new;
    const pkgCard = [0];
    for (let m = 1; m < N; m++) {
      const org = num(nw.packageOrg[m - 1]), doc = num(nw.packageDoctor[m - 1]);
      pkgCard.push(pkgCard[m - 1] + (org > 0 && !s.invalid[m - 1] ? org * xround((doc / org) * num(pr.packageDoctor) * card, 2) : 0));
    }
    const cardPct = zeros().map((_, m) =>
      (s.paid.doctor[m] * unit('doctor') + s.paid.hospital[m] * unit('hospital') + s.paid.clinic[m] * unit('clinic') + pkgCard[m]) * M.coll[m]);
    const commission = s.commission ? s.revenue.map((v) => v * num(P.commission)) : zeros();
    return { id: s.id, name: s.name, pkgCard, cardPct, commission };
  });
  const fixed = M.transactions.map((v) => v * num(P.txFee));
  const billing = M.revenue.map((v) => v * num(P.billing));
  const conversion = M.revenue.map((v) => v * num(P.fxConv));
  const stripe = add(...perSource.map((s) => s.cardPct), fixed, billing, conversion);
  const commissions = add(...perSource.map((s) => s.commission));
  const extraPayroll = commissions.map((v) => v * num(P.commissionLoad));
  const commissionTotal = add(commissions, extraPayroll);
  const contribution = zeros().map((_, m) => M.revenue[m] - stripe[m] - commissionTotal[m]);
  return { perSource, fixed, billing, conversion, stripe, commissions, extraPayroll, commissionTotal, contribution };
}

/* ---------- expenses ---------- */
export function rentAdvance(plan) {
  return sum(plan.history.ledger.filter((r) => r.rentAdvance).map((r) => num(r.eur)));
}
function vatRate(P, v) { return v === 'de' ? num(P.deVat) : v === 'tr' ? num(P.trVat) : 0; }
function vatShare(P, v) { return v === 'de' ? num(P.deVatDeductible) : v === 'tr' ? num(P.trVatDeductible) : 0; }

function expenseItem(it, P, ctx) {
  const annualEur = it.currency === 'TRY' ? num(it.annual) / num(P.fx || 1) : num(it.annual);
  const dynamic = it.kind === 'transfer' && num(P.dynamicTransfer) === 1;
  const period = zeros().map((_, m) => {
    if (dynamic) return (ctx.trOps[m] + ctx.commissionTotal[m]) * num(P.transferRate) + num(P.recipientFee) + num(P.otherBankFees);
    if (it.months && it.months[m] != null) return num(it.months[m]);
    return annualEur / 12;
  });
  const due = it.advance ? Math.max(0, annualEur - ctx.rentAdvance) : annualEur;
  const pay = it.pay || { type: 'monthly' };
  const cash = zeros().map((_, m) => {
    if (pay.type === 'quarterly') return mod(m + 1 - num(pay.month), 3) === 0 ? annualEur / 4 : 0;
    if (pay.type === 'annual') return m + 1 === num(pay.month) ? (it.kind === 'transfer' ? sum(period) : due) : 0;
    if (it.advance) return due / 12;
    return period[m];
  });
  const rate = vatRate(P, it.vat), share = vatShare(P, it.vat);
  return {
    id: it.id, name: it.name, annualEur, period, cash,
    vatCash: cash.map((v) => v * rate),
    vatPeriod: period.map((v) => v * rate),
    vatNonDeductible: period.map((v) => v * rate * (1 - share)),
    vatDeductibleCash: cash.map((v) => v * rate * share),
  };
}

function expenses(plan, P, F) {
  const ctx = { rentAdvance: rentAdvance(plan), commissionTotal: F.commissionTotal, trOps: zeros() };
  const build = (g) => {
    const items = g.items.map((it) => expenseItem(it, P, ctx));
    const period = add(...items.map((i) => i.period), zeros());
    const vatCash = add(...items.map((i) => i.vatCash), zeros());
    const cash = add(...items.map((i) => i.cash), vatCash);
    return {
      id: g.id, name: g.name, short: g.short, items, period, cash, vatCash,
      vatPeriod: add(...items.map((i) => i.vatPeriod), zeros()),
      vatNonDeductible: add(...items.map((i) => i.vatNonDeductible), zeros()),
      vatDeductibleCash: add(...items.map((i) => i.vatDeductibleCash), zeros()),
      field: add(...items.filter((i, k) => g.items[k].field).map((i) => i.period), zeros()),
    };
  };
  // Turkish operations first: a dynamic bank transfer fee is computed from them
  const byId = {};
  for (const g of plan.groups.filter((g) => g.trOps)) byId[g.id] = build(g);
  ctx.trOps = add(...Object.values(byId).map((g) => g.cash), zeros());
  for (const g of plan.groups.filter((g) => !g.trOps)) byId[g.id] = build(g);
  const groups = plan.groups.map((g) => byId[g.id]);
  return { groups, trOps: ctx.trOps, rentAdvance: ctx.rentAdvance };
}

/* ---------- capital and past investments ---------- */
function capital(plan, P) {
  const H = plan.history, C = plan.capital;
  const tab = (t) => sum(H.ledger.filter((r) => r.tab === t).map((r) => num(r.eur)));
  const software = tab('YAZILIM'), general = tab('GENEL');
  const ledgerTotal = sum(H.ledger.map((r) => num(r.eur)));
  const extras = sum(H.extras.map((r) => num(r.eur)));
  const personalTotal = ledgerTotal + extras;
  const advance = rentAdvance(plan);
  const personalNet = personalTotal - advance;
  const bankTotal = sum(H.bank.map((r) => num(r.eur)));
  const pastInvestment = personalNet + bankTotal;
  const setupTotal = sum(H.setup.map((r) => num(r.eur)));
  const foundingBudget = pastInvestment + setupTotal;
  const carriedBank = num(C.paidIn) - bankTotal;
  const remaining = num(C.commitment) - num(C.paidIn);
  const refund = personalTotal * num(P.refundShare);
  const afterCompletion = carriedBank + remaining;
  const afterOps = afterCompletion - refund - setupTotal;
  const janCash = carriedBank + (num(C.remainingMonth) === 1 ? remaining : 0) - (num(C.refundMonth) === 1 ? refund : 0) -
    (num(C.setupMonth) === 1 ? setupTotal : 0);
  return { software, general, ledgerTotal, extras, personalTotal, rentAdvance: advance, personalNet, bankTotal, pastInvestment,
    setupTotal, foundingBudget, carriedBank, remaining, refund, afterCompletion, afterOps, janCash };
}

/* ---------- the whole plan ---------- */
export function compute(plan) {
  const P = plan.params;
  const M = members(plan, P);
  const F = fees(plan, P, M);
  const E = expenses(plan, P, F);
  const K = capital(plan, P);
  const G = E.groups;

  // profit and loss
  const opex = add(...G.map((g) => g.period));
  const reserveMonthly = zeros().map(() => num(plan.reserve.annual) / 12);
  const netBudget = add(opex, reserveMonthly);
  const knownVat = add(...G.map((g) => g.vatPeriod));
  const grossBudget = add(netBudget, knownVat);
  const nonDeductibleVat = add(...G.map((g) => g.vatNonDeductible));
  const actualExtra = plan.reserve.actual.map(num);
  const depreciation = plan.depreciation.map(num);
  const operatingCost = add(opex, nonDeductibleVat, actualExtra, depreciation);
  const pretax = zeros().map((_, m) => M.revenue[m] - operatingCost[m] - F.stripe[m] - F.commissionTotal[m]);

  // taxes: one annual provision booked in December
  const base = zeros();
  base[11] = Math.max(0, sum(pretax) - num(P.lossCarryforward) + num(P.taxBaseAdj));
  const corpTax = base.map((v) => v * num(P.corpTax));
  const solidarity = corpTax.map((v) => v * num(P.solidarity));
  const tradeTax = base.map((v) => v * num(P.tradeBase) * num(P.tradeMultiplier));
  const taxProvision = add(corpTax, solidarity, tradeTax);
  const net = zeros().map((_, m) => pretax[m] - taxProvision[m]);
  const taxPayments = plan.taxes.payments.map(num);
  const vatRefund = add(plan.taxes.deVatRefund.map(num), plan.taxes.trVatRefund.map(num));
  const vatPaid = add(...G.map((g) => g.vatCash));
  const vatDeductible = add(...G.map((g) => g.vatDeductibleCash));
  const vatRemaining = zeros().map((_, m) => sum(vatDeductible.slice(0, m + 1)) - sum(vatRefund.slice(0, m + 1)));
  const taxDue = zeros().map((_, m) => sum(taxProvision.slice(0, m + 1)) - sum(taxPayments.slice(0, m + 1)));

  // cash flow
  const C = plan.capital;
  const at = (month, v) => zeros().map((_, m) => (m + 1 === num(month) ? v : 0));
  const capitalIn = at(C.remainingMonth, K.remaining);
  const refundOut = at(C.refundMonth, K.refund);
  const setupOut = at(C.setupMonth, K.setupTotal);
  const operatingPay = add(...G.map((g) => g.cash), actualExtra);
  const financing = plan.financing.map(num);
  const netOperating = zeros().map((_, m) =>
    M.revenue[m] - (F.stripe[m] + F.commissionTotal[m] + operatingPay[m] + taxPayments[m]) + vatRefund[m]);
  const opening = zeros(), afterMoves = zeros(), closing = zeros(), beforeFinancing = zeros();
  for (let m = 0; m < N; m++) {
    opening[m] = m === 0 ? K.carriedBank : closing[m - 1];
    afterMoves[m] = opening[m] + capitalIn[m] - refundOut[m] - setupOut[m];
    closing[m] = afterMoves[m] + netOperating[m] + financing[m];
    beforeFinancing[m] = afterMoves[m] + netOperating[m] - sum(financing.slice(0, m + 1)) + financing[m];
  }
  const gapBeforeFinancing = beforeFinancing.map((v) => Math.max(0, -v));
  const gap = closing.map((v) => Math.max(0, -v));
  const reserveLeft = zeros().map((_, m) => Math.max(0, num(plan.reserve.annual) - sum(actualExtra.slice(0, m + 1))));
  const freeCash = zeros().map((_, m) => closing[m] - reserveLeft[m]);
  const gapIntraMonth = zeros().map((_, m) => Math.max(0, -afterMoves[m] - netOperating[m]));

  // break-even and payback
  const netBudgetYear = sum(netBudget);
  const card = num(P.cardRate);
  const units = plan.breakeven.units.map((u) => {
    const price = u.kind === 'package' ? num(u.qty) * num(plan.prices.packageDoctor) : num(u.qty) * num(plan.prices[u.kind]);
    const stripe = xround(price * card, 2) + num(P.txFee) + price * (num(P.billing) + num(P.fxConv));
    const comm = price * num(P.commission) * (1 + num(P.commissionLoad));
    const contrib = price - stripe - comm;
    const monthly = contrib > 0 ? roundup(netBudgetYear / 12 / contrib) : null;
    const yearly = contrib > 0 ? roundup(netBudgetYear / contrib) : null;
    return { ...u, price, stripe, commission: comm, contribution: contrib, monthly, yearly,
      yearlyRevenue: yearly == null ? null : yearly * price, organicContribution: price - stripe };
  });
  const doctorUnit = units.find((u) => u.kind === 'doctor');
  const fieldYear = sum(add(...G.map((g) => g.field)));
  const fieldDoctors = doctorUnit && doctorUnit.contribution > 0 ? roundup(fieldYear / 12 / doctorUnit.contribution) : null;
  const cumNet = cum(net), cumOperatingCash = cum(netOperating);
  const firstHit = (arr) => { const i = arr.findIndex((v) => v >= K.foundingBudget); return i < 0 ? null : i; };
  const paybackNet = firstHit(cumNet), paybackCash = firstHit(cumOperatingCash);

  // scenarios: one month at a steady state, against the average monthly budget
  const pr = plan.prices;
  const scenarios = plan.scenarios.map((s) => {
    const d = num(s.doctor), h = num(s.hospital), c = num(s.clinic), e = num(s.packages), f = num(s.perPackage);
    const revenue = d * num(pr.doctor) + h * num(pr.hospital) + c * num(pr.clinic) + e * f * num(pr.packageDoctor);
    const stripe = d * xround(num(pr.doctor) * card, 2) + h * xround(num(pr.hospital) * card, 2) + c * xround(num(pr.clinic) * card, 2) +
      e * xround(f * num(pr.packageDoctor) * card, 2) + (d + h + c + e) * num(P.txFee) + revenue * (num(P.billing) + num(P.fxConv));
    const comm = revenue * num(s.commissionShare) * num(P.commission) * (1 + num(P.commissionLoad));
    const contribution = revenue - stripe - comm;
    return { ...s, revenue, stripe, commission: comm, contribution, gap: contribution - netBudgetYear / 12 };
  });

  // checks (the workbook's "Kontrol" sheet)
  const ck = plan.checks || {};
  const planItems = plan.groups.flatMap((x) => x.items);
  const advanceAt = planItems.findIndex((i) => i.advance);
  const advanceIt = advanceAt < 0 ? null : planItems[advanceAt];
  const advanceItem = advanceAt < 0 ? null : G.flatMap((g) => g.items)[advanceAt];
  const checks = [
    { key: 'netBudget', label: 'Net bütçe', model: netBudgetYear, ref: ck.netBudget, basis: `${ck.refDate || ''} • onaylı bütçe` },
    { key: 'vat', label: 'Bilinen KDV', model: sum(knownVat), ref: ck.vat, basis: `${ck.refDate || ''} • onaylı bütçe` },
    { key: 'grossBudget', label: 'Brüt bütçe', model: sum(grossBudget), ref: ck.grossBudget, basis: `${ck.refDate || ''} • onaylı bütçe` },
    { key: 'janOpening', label: 'Ocak başlangıcı', model: K.janCash, ref: ck.janOpening, basis: `${ck.refDate || ''} • onaylı bütçe` },
    { key: 'rent', label: 'Kira nakdi ve avansı', model: (advanceItem ? sum(advanceItem.cash) : 0) + K.rentAdvance,
      ref: advanceIt ? num(advanceIt.annual) : 0, basis: 'Mutabakat' },
    { key: 'closing', label: 'Kapanış mutabakatı', model: closing[11],
      ref: K.carriedBank + sum(capitalIn) - sum(refundOut) - sum(setupOut) + sum(netOperating) + sum(financing), basis: 'Mutabakat' },
    { key: 'invalid', label: 'Geçersiz kayıt', model: sum(M.invalid), ref: 0, basis: 'Mutabakat' },
    { key: 'vatRefund', label: 'Fazla KDV iadesi', model: Math.max(0, -Math.min(...vatRemaining)), ref: 0, basis: 'Mutabakat' },
    { key: 'ledger', label: 'Kaynak dosya', model: K.software + K.general, ref: ck.ledger, basis: 'Mutabakat' },
  ].map((c) => ({ ...c, diff: c.ref == null ? null : xround(c.model - num(c.ref), 2) }));

  const year = {
    revenue: sum(M.revenue), operatingCost: sum(operatingCost), stripe: sum(F.stripe), commissionTotal: sum(F.commissionTotal),
    pretax: sum(pretax), taxProvision: sum(taxProvision), net: sum(net), netBudget: netBudgetYear, grossBudget: sum(grossBudget),
    knownVat: sum(knownVat), opex: sum(opex), contribution: sum(F.contribution),
  };
  year.margin = year.revenue === 0 ? null : year.net / year.revenue;
  const runway = year.grossBudget > 0 ? (K.janCash * 12) / year.grossBudget : 0;

  return {
    params: P, members: M, fees: F, expenses: E, capital: K,
    pnl: { opex, reserveMonthly, netBudget, knownVat, grossBudget, nonDeductibleVat, actualExtra, depreciation, operatingCost, pretax,
      taxProvision, net, margin: zeros().map((_, m) => (M.revenue[m] === 0 ? null : net[m] / M.revenue[m])) },
    tax: { pretax, base, corpTax, solidarity, tradeTax, taxProvision, taxPayments, vatPaid, vatDeductible,
      deVatRefund: plan.taxes.deVatRefund.map(num), trVatRefund: plan.taxes.trVatRefund.map(num), vatRemaining, taxDue },
    cash: { opening, capitalIn, refundOut, setupOut, afterMoves, collections: M.revenue, stripe: F.stripe, commissions: F.commissionTotal,
      operatingPay, taxPayments, vatRefund, netOperating, beforeFinancing, gapBeforeFinancing, financing, closing, gap, reserveLeft,
      freeCash, gapIntraMonth,
      peakNeed: Math.max(...gapBeforeFinancing), peakGap: Math.max(...gap), extraFinancing: sum(financing) },
    breakeven: { units, fieldDoctors, fieldYear, cumNet, cumOperatingCash, paybackNet, paybackCash, threshold: K.foundingBudget },
    scenarios, checks, year, runway,
    invalidTotal: sum(M.invalid),
  };
}

/* first month (0-based) the closing cash goes below zero, or null */
export function firstNegative(arr) {
  const i = arr.findIndex((v) => v < 0);
  return i < 0 ? null : i;
}
