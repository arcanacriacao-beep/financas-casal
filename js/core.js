// Regras financeiras puras (sem DOM). Todos os valores em centavos inteiros.
// Datas como texto 'AAAA-MM-DD' e meses como 'AAAA-MM', fuso America/Sao_Paulo.

export const PESSOAS_RESP = {
  casal: 'Casal',
  mesada_jessie: 'Jéssie (mesada)',
  mesada_sonia: 'Sônia (mesada)',
  arcana: 'Arcana (reembolsável)',
  terceiro: 'Terceiro (reembolsável)',
};
export const REEMBOLSAVEL = new Set(['arcana', 'terceiro']);

// ---------- dinheiro ----------
export function toCents(v) {
  if (typeof v === 'number') return Math.round(v * 100);
  if (v == null) return 0;
  let s = String(v).trim().replace(/R\$\s?/i, '').replace(/\s/g, '');
  if (!s) return 0;
  let neg = false;
  if (s.startsWith('(') && s.endsWith(')')) { neg = true; s = s.slice(1, -1); }
  if (s.startsWith('-')) { neg = !neg; s = s.slice(1); }
  if (s.startsWith('+')) s = s.slice(1);
  const lastComma = s.lastIndexOf(','), lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
  else if (lastDot > lastComma && lastComma >= 0) s = s.replace(/,/g, '');
  else if (lastComma < 0 && lastDot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Math.round(parseFloat(s) * 100);
  if (!isFinite(n)) return 0;
  return neg ? -n : n;
}
export function fmt(c, { sign = false } = {}) {
  const v = (c || 0) / 100;
  const s = v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return sign && c > 0 ? '+' + s : s;
}

// ---------- datas ----------
export function todaySP(now = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return p; // AAAA-MM-DD
}
export const ym = (d) => d.slice(0, 7);
export function ymd(y, m, d) { return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
export function lastDay(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
export function addMonths(month, n) {
  let [y, m] = month.split('-').map(Number);
  m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; }
  return `${y}-${String(m).padStart(2, '0')}`;
}
export function monthsBetween(a, b) { // inclusive list
  const out = []; let m = a; while (m <= b) { out.push(m); m = addMonths(m, 1); } return out;
}
export function addDays(date, n) {
  const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
export function diffDays(a, b) { return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 86400000); }
export function br(date) { if (!date) return ''; const [y, m, d] = date.split('-'); return `${d}/${m}/${y}`; }
export function parseBrDate(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (m) { let y = m[3].length === 2 ? '20' + m[3] : m[3]; return ymd(+y, +m[2], +m[1]); }
  m = s.match(/^(\d{4})(\d{2})(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`; // OFX
  return null;
}
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export function monthName(month, short = false) {
  const [y, m] = month.split('-').map(Number); const n = MESES[m - 1];
  return short ? `${n.slice(0, 3)}/${String(y).slice(2)}` : `${n} de ${y}`;
}

// Feriados nacionais (bancos fechados), incluindo Carnaval, Sexta-feira Santa e Corpus Christi.
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymd(y, month, day);
}
const holidayCache = {};
export function holidays(y) {
  if (holidayCache[y]) return holidayCache[y];
  const e = easter(y);
  const set = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map((x) => `${y}-${x}`));
  [-48, -47, -2, 60].forEach((n) => set.add(addDays(e, n)));
  return (holidayCache[y] = set);
}
export function isBusinessDay(date) {
  const wd = new Date(date + 'T12:00:00Z').getUTCDay();
  return wd !== 0 && wd !== 6 && !holidays(+date.slice(0, 4)).has(date);
}
export function nthBusinessDay(month, n) {
  const [y, m] = month.split('-').map(Number); let count = 0;
  for (let d = 1; d <= lastDay(y, m); d++) { const dt = ymd(y, m, d); if (isBusinessDay(dt)) { count++; if (count === n) return dt; } }
  return ymd(y, m, lastDay(y, m));
}
// dia: número (1-31), 'du5' (5º dia útil) ou 'ultimo'
export function dayInMonth(month, day) {
  const [y, m] = month.split('-').map(Number);
  if (typeof day === 'string' && day.startsWith('du')) return nthBusinessDay(month, parseInt(day.slice(2), 10) || 5);
  if (day === 'ultimo') return ymd(y, m, lastDay(y, m));
  return ymd(y, m, Math.min(Number(day) || 1, lastDay(y, m)));
}
export function dayLabel(day) {
  if (typeof day === 'string' && day.startsWith('du')) return `${day.slice(2)}º dia útil`;
  if (day === 'ultimo') return 'último dia';
  return `dia ${day}`;
}

// ---------- cartões ----------
// Mês da fatura (mês do vencimento) de uma compra no cartão.
export function invoiceMonthFor(card, date) {
  const [y, m, d] = date.split('-').map(Number); const month = ym(date);
  if (!card.closeDay) return d < (card.dueDay || 1) ? month : addMonths(month, 1); // terceiro: paga no dia combinado
  const close = Math.min(card.closeDay, lastDay(y, m));
  const closeMonth = d < close ? month : addMonths(month, 1);
  return card.dueDay > card.closeDay ? closeMonth : addMonths(closeMonth, 1);
}
export function invoiceCloseDate(card, month) {
  if (!card.closeDay) return null;
  const closeMonth = card.dueDay > card.closeDay ? month : addMonths(month, -1);
  return dayInMonth(closeMonth, card.closeDay);
}
export const invoiceDueDate = (card, month) => dayInMonth(month, card.dueDay || 10);

// ---------- orçamento ----------
export function limitFor(cat, month) {
  if (!cat || !cat.limits || !cat.limits.length) return null;
  let v = null;
  for (const l of [...cat.limits].sort((a, b) => a.from.localeCompare(b.from))) {
    if (l.from <= month && (!l.to || month <= l.to)) v = l.v;
    else if (l.from <= month && l.to && month > l.to) v = null;
  }
  return v;
}

// Parcelas de um plano: [{n, month, amount}]
export function planInstallments(plan) {
  const out = [];
  for (let i = 0; i < plan.count; i++) {
    out.push({ n: (plan.startNumber || 1) + i, month: addMonths(plan.firstMonth, i), amount: plan.parcel });
  }
  // última parcela pode ter ajuste de centavos
  if (plan.total && out.length) {
    const sum = plan.parcel * plan.count; out[out.length - 1].amount += plan.total - sum;
  }
  return out;
}
export function planRemaining(plan, afterMonth) {
  return planInstallments(plan).filter((p) => p.month > afterMonth).reduce((s, p) => s + p.amount, 0);
}

// Ocorrências de recorrências num mês
export function recurrenceActive(r, month) {
  if (r.disabled) return false;
  if (!r.start) return false; // mês a definir
  if (month < r.start) return false;
  if (r.end && month > r.end) return false;
  const every = r.every || 1;
  const [ys, ms] = r.start.split('-').map(Number), [y, m] = month.split('-').map(Number);
  return ((y - ys) * 12 + (m - ms)) % every === 0;
}

// ---------- motor ----------
// db: { accounts, cards, categories, txs, plans, invoices, recurrences, receivables, goals }
export class Engine {
  constructor(db, today = todaySP()) {
    this.db = db; this.today = today;
    this.cardById = Object.fromEntries(db.cards.map((c) => [c.id, c]));
    this.catById = Object.fromEntries(db.categories.map((c) => [c.id, c]));
    this.accById = Object.fromEntries(db.accounts.map((a) => [a.id, a]));
    this.txs = db.txs.filter((t) => !t.deleted && t.status !== 'cancelado');
    this.recLinks = new Map(); // `${recId}|${month}` -> tx
    for (const t of this.txs) if (t.recurrenceId && t.recMonth) this.recLinks.set(`${t.recurrenceId}|${t.recMonth}`, t);
  }

  txInvoiceMonth(t) {
    if (!t.cardId) return null;
    return t.invoiceMonth || invoiceMonthFor(this.cardById[t.cardId] || { closeDay: 1, dueDay: 10 }, t.date);
  }
  // sinal de consumo: despesa +, estorno -
  consumoSign(t) { return t.type === 'despesa' ? 1 : t.type === 'estorno' ? -1 : 0; }

  // Linhas de consumo (por split) num mês de consumo.
  consumoLines(month, { includeReimbursable = false } = {}) {
    const lines = [];
    for (const t of this.txs) {
      const s = this.consumoSign(t); if (!s || t.status === 'previsto') continue;
      if (ym(t.date) !== month) continue;
      for (const sp of splitsOf(t)) {
        if (!includeReimbursable && REEMBOLSAVEL.has(sp.resp)) continue;
        lines.push({ tx: t, cat: sp.cat, resp: sp.resp, amount: s * sp.amount, date: t.date });
      }
    }
    // parcelas de planos: consumo no mês da fatura
    for (const p of this.db.plans) {
      if (p.deleted) continue;
      for (const i of planInstallments(p)) if (i.month === month) {
        if (!includeReimbursable && REEMBOLSAVEL.has(p.resp)) continue;
        lines.push({ plan: p, cat: p.cat || 'parcelas', resp: p.resp || 'casal', amount: i.amount, date: month + '-01', n: i.n });
      }
    }
    return lines;
  }

  // Ocorrências previstas de recorrências num mês, com status.
  recurrenceItems(month) {
    const out = [];
    for (const r of this.db.recurrences) {
      if (r.deleted || !recurrenceActive(r, month)) continue;
      const linked = this.recLinks.get(`${r.id}|${month}`);
      let amount = r.amount;
      if (r.fillBudget && r.kind === 'despesa') { // ex.: mesada = limite − o que já caiu na categoria
        const lim = limitFor(this.catById[r.cat], month) || 0;
        const used = this.consumoLines(month).filter((l) => l.cat === r.cat && !(l.tx && l.tx.recurrenceId === r.id)).reduce((s, l) => s + l.amount, 0);
        const otherPending = this.db.recurrences.filter((o) => o.id !== r.id && !o.deleted && !o.fillBudget && o.cat === r.cat && o.kind === 'despesa' && recurrenceActive(o, month) && !this.recLinks.has(`${o.id}|${month}`)).reduce((s, o) => s + o.amount, 0);
        amount = Math.max(0, lim - used - otherPending);
      }
      const date = dayInMonth(month, r.day);
      out.push({ rec: r, month, date, amount, linked, pending: !linked });
    }
    return out;
  }

  // ----- orçamento por categoria -----
  budget(month) {
    const lines = this.consumoLines(month);
    const recs = this.recurrenceItems(month).filter((i) => i.pending && i.rec.kind === 'despesa');
    const rows = {};
    for (const c of this.db.categories) {
      if (c.deleted) continue;
      rows[c.id] = { cat: c, limit: c.id === 'parcelas' ? null : limitFor(c, month), spent: 0, reserved: 0 };
    }
    for (const l of lines) { (rows[l.cat] ||= { cat: { id: l.cat, name: l.cat, group: 'Outros' }, limit: null, spent: 0, reserved: 0 }).spent += l.amount; }
    for (const i of recs) {
      if (!rows[i.rec.cat]) continue;
      // conta fixa no cartão: quando a fatura dela é paga, já conta como paga
      const card = i.rec.cardId && this.cardById[i.rec.cardId];
      const paid = card && this.invoice(card.id, invoiceMonthFor(card, i.date)).status === 'paga';
      if (paid) { rows[i.rec.cat].spent += i.amount; rows[i.rec.cat].viaCard = true; } else rows[i.rec.cat].reserved += i.amount;
    }
    const parcelas = rows.parcelas; if (parcelas) parcelas.limit = parcelas.spent;
    for (const r of Object.values(rows)) {
      r.available = r.limit == null ? null : r.limit - r.spent - r.reserved;
      r.pct = r.limit ? Math.round(((r.spent + r.reserved) / r.limit) * 100) : (r.spent > 0 && r.limit === 0 ? 999 : 0);
      r.spentPct = r.limit ? Math.round((r.spent / r.limit) * 100) : 0;
    }
    return rows;
  }
  weekly(available, month) {
    const [y, m] = month.split('-').map(Number);
    const end = ymd(y, m, lastDay(y, m));
    const start = this.today > month + '-01' ? this.today : month + '-01';
    const days = Math.max(1, diffDays(start, end) + 1);
    return { days, perWeek: Math.round(available / Math.max(1, days / 7)), perDay: Math.round(available / days) };
  }

  // ----- faturas -----
  invoiceComputed(cardId, month) {
    let total = 0; const items = [];
    for (const t of this.txs) {
      if (t.cardId !== cardId) continue; const s = this.consumoSign(t); if (!s) continue;
      if (this.txInvoiceMonth(t) !== month) continue;
      total += s * t.amount; items.push({ kind: 'tx', tx: t, amount: s * t.amount });
    }
    for (const p of this.db.plans) {
      if (p.deleted || p.cardId !== cardId) continue;
      for (const i of planInstallments(p)) if (i.month === month) { total += i.amount; items.push({ kind: 'parcela', plan: p, n: i.n, amount: i.amount }); }
    }
    // recorrências no cartão ainda não lançadas (estimadas)
    const card = this.cardById[cardId];
    for (const m of [addMonths(month, -1), month]) {
      for (const it of this.recurrenceItems(m)) {
        if (it.rec.cardId !== cardId || !it.pending || it.rec.kind !== 'despesa') continue;
        if (invoiceMonthFor(card, it.date) !== month) continue;
        total += it.amount; items.push({ kind: 'recorrencia', rec: it.rec, amount: it.amount, estimate: true });
      }
    }
    return { total, items };
  }
  invoice(cardId, month) {
    const card = this.cardById[cardId];
    const rec = this.db.invoices.find((i) => i.cardId === cardId && i.month === month && !i.deleted) || null;
    const comp = this.invoiceComputed(cardId, month);
    const amount = rec && rec.confirmedTotal != null ? rec.confirmedTotal : comp.total;
    const paid = (rec?.payments || []).reduce((s, p) => s + p.amount, 0);
    const due = invoiceDueDate(card, month);
    const close = invoiceCloseDate(card, month);
    let status = 'aberta';
    if (close && this.today >= close) status = 'fechada';
    if (paid > 0 && paid < amount) status = 'parcial';
    if (amount > 0 && paid >= amount) status = 'paga';
    if (status !== 'paga' && this.today > due && amount - paid > 0) status = 'vencida';
    if (amount === 0 && paid === 0) status = 'vazia';
    return { card, month, rec, computed: comp.total, items: comp.items, confirmed: rec?.confirmedTotal ?? null, amount, paid, open: Math.max(0, amount - paid), due, close, status };
  }
  cardUsed(cardId) { // limite utilizado: faturas não pagas a partir de hoje + parcelas futuras
    const card = this.cardById[cardId]; const cur = invoiceMonthFor(card, this.today);
    let used = 0;
    const startM = addMonths(cur, -2);
    for (let i = 0; i < 24; i++) { const m = addMonths(startM, i); used += this.invoice(cardId, m).open; }
    return used;
  }

  // ----- receber -----
  receivables() {
    return this.db.receivables.filter((r) => !r.deleted).map((r) => {
      const received = (r.received || []).reduce((s, x) => s + x.amount, 0);
      const remaining = r.cancelled ? 0 : Math.max(0, r.amount - received);
      let status = r.cancelled ? 'cancelado' : remaining === 0 ? 'recebido' : received > 0 ? 'parcial' : 'pendente';
      if ((status === 'pendente' || status === 'parcial') && r.expected && r.expected < this.today) status = 'atrasado';
      return { ...r, receivedTotal: received, remaining, status };
    });
  }

  // ----- caixa -----
  // Eventos de caixa: {date, amount(+/-), accountId, label, kind, actual}
  cashEvents(from, to, { scenario = false } = {}) {
    const ev = [];
    const inRange = (d) => d >= from && d <= to;
    for (const t of this.txs) {
      if (t.cardId) continue;
      const d = t.cashDate || t.date; if (!inRange(d)) continue;
      const actual = t.status !== 'previsto';
      if (t.type === 'transferencia') {
        if (t.accountId) ev.push({ date: d, amount: -t.amount, accountId: t.accountId, label: t.desc || 'Transferência', kind: 'transf', actual, tx: t });
        if (t.toAccountId) ev.push({ date: d, amount: t.amount, accountId: t.toAccountId, label: t.desc || 'Transferência', kind: 'transf', actual, tx: t });
        continue;
      }
      const sign = ['receita', 'estorno', 'reembolso'].includes(t.type) ? 1 : -1;
      ev.push({ date: d, amount: sign * t.amount, accountId: t.accountId || 'caixa', label: t.desc, kind: t.type, actual, tx: t });
    }
    // faturas
    for (const c of this.db.cards) {
      if (c.deleted) continue;
      for (const m of monthsBetween(addMonths(ym(from), -1), addMonths(ym(to), 1))) {
        const inv = this.invoice(c.id, m);
        for (const p of inv.rec?.payments || []) if (inRange(p.date)) ev.push({ date: p.date, amount: -p.amount, accountId: p.accountId || c.payAccount || 'caixa', label: `Fatura ${c.name}`, kind: 'fatura', actual: true, invoice: inv });
        if (inv.open > 0 && inRange(inv.due < this.today ? this.today : inv.due)) ev.push({ date: inv.due < this.today ? this.today : inv.due, amount: -inv.open, accountId: c.payAccount || 'caixa', label: `Fatura ${c.name}${inv.confirmed == null ? ' (prevista)' : ''}`, kind: 'fatura', actual: false, invoice: inv, overdue: inv.due < this.today });
      }
    }
    // recorrências pendentes fora do cartão
    for (const m of monthsBetween(ym(from), ym(to))) {
      for (const it of this.recurrenceItems(m)) {
        if (!it.pending || it.rec.cardId || it.amount === 0) continue;
        if (it.rec.scenario && !scenario) continue;
        const d = it.date < this.today ? this.today : it.date; if (!inRange(d)) continue;
        ev.push({ date: d, amount: (it.rec.kind === 'receita' ? 1 : -1) * it.amount, accountId: it.rec.accountId || 'caixa', label: it.rec.desc, kind: it.rec.kind === 'receita' ? 'receita' : 'conta', actual: false, recItem: it, overdue: it.date < this.today, scenario: !!it.rec.scenario });
      }
    }
    // recebíveis
    for (const r of this.receivables()) {
      for (const x of r.received || []) if (inRange(x.date)) ev.push({ date: x.date, amount: x.amount, accountId: x.accountId || 'caixa', label: `Reembolso ${r.debtor}`, kind: 'reembolso', actual: true, receivable: r });
      if (r.remaining > 0 && r.expected) {
        const d = r.expected < this.today ? this.today : r.expected;
        if (inRange(d)) ev.push({ date: d, amount: r.remaining, accountId: r.accountId || 'caixa', label: `A receber: ${r.debtor}`, kind: 'a_receber', actual: false, receivable: r, overdue: r.expected < this.today });
      }
    }
    ev.sort((a, b) => a.date.localeCompare(b.date) || (b.amount > 0) - (a.amount > 0));
    return ev;
  }
  consumoAccounts() { return this.db.accounts.filter((a) => !a.deleted && a.type !== 'reserva').map((a) => a.id); }
  accountBalance(accId, upTo = this.today) {
    const a = this.accById[accId]; if (!a) return 0;
    const start = a.openingDate || '2000-01-01';
    let bal = a.opening || 0;
    for (const e of this.cashEvents(start, upTo)) if (e.actual && e.accountId === accId) bal += e.amount;
    return bal;
  }
  // Orçamento variável (sem conta fixa ligada) que ainda deve virar saída de caixa no mês.
  variableRemaining(month) {
    const recCats = new Set(this.db.recurrences.filter((r) => !r.deleted && recurrenceActive(r, month)).map((r) => r.cat));
    return Object.values(this.budget(month)).filter((r) => r.limit > 0 && r.available > 0 && !recCats.has(r.cat.id) && r.cat.id !== 'parcelas');
  }
  variableEvents(from, to) {
    const ev = [];
    for (const m of monthsBetween(ym(from), ym(to))) {
      const [y, mo] = m.split('-').map(Number);
      const start = [from, this.today, m + '-01'].sort().pop(), end = ymd(y, mo, lastDay(y, mo));
      if (start > end) continue;
      const total = this.variableRemaining(m).reduce((s, r) => s + r.available, 0); if (!total) continue;
      const dates = []; for (let d = start; d <= end && d <= to; d = addDays(d, 7)) dates.push(d);
      const weeksInMonth = Math.max(1, Math.ceil((diffDays(start, end) + 1) / 7));
      const part = Math.round(total / weeksInMonth);
      dates.forEach((d) => ev.push({ date: d, amount: -part, accountId: 'caixa', label: 'Gastos do dia a dia (mercado, gasolina…)', kind: 'variavel', actual: false }));
    }
    return ev;
  }
  // Projeção dia a dia das contas de consumo
  projection(from, to, { scenario = false, includeReceivables = true, includeVariable = true } = {}) {
    const accs = new Set(this.consumoAccounts());
    let bal = [...accs].reduce((s, id) => s + this.accountBalance(id, addDays(from, -1)), 0);
    const opening = bal; let min = bal, minDate = from;
    const rows = [];
    const events = this.cashEvents(from, to, { scenario });
    if (includeVariable) { events.push(...this.variableEvents(from, to)); events.sort((a, b) => a.date.localeCompare(b.date) || (b.amount > 0) - (a.amount > 0)); }
    for (const e of events) {
      if (!accs.has(e.accountId)) continue;
      if (!e.actual && e.date < this.today) continue;
      if (e.kind === 'a_receber' && !includeReceivables) continue;
      bal += e.amount; rows.push({ ...e, balance: bal });
      if (bal < min) { min = bal; minDate = e.date; }
    }
    return { opening, rows, end: bal, min, minDate, capitalNeeded: Math.max(0, -min) };
  }
  nextIncome() {
    const to = addDays(this.today, 62);
    const e = this.cashEvents(this.today, to).find((x) => x.kind === 'receita' && !x.actual && !x.scenario && x.amount > 0 && x.date >= this.today);
    return e || null;
  }
  // Ciclo até o dia 10: saldo hoje + entradas previstas − tudo que vence até o dia 10 do mês da próxima entrada.
  freeBalance(cutDay = 10) {
    const accs = this.consumoAccounts();
    const bank = accs.reduce((s, id) => s + this.accountBalance(id), 0);
    const next = this.nextIncome();
    let until = next ? next.date : addDays(this.today, 30);
    const cut = dayInMonth(ym(until), cutDay); if (cut > until) until = cut;
    const ev = this.cashEvents(this.today, until).filter((e) => !e.actual && !e.scenario && accs.includes(e.accountId));
    const due = ev.filter((e) => e.amount < 0);
    const dues = -due.reduce((s, e) => s + e.amount, 0);
    const incomes = ev.filter((e) => e.amount > 0 && e.kind !== 'a_receber').reduce((s, e) => s + e.amount, 0);
    const rcv = ev.filter((e) => e.kind === 'a_receber').reduce((s, e) => s + e.amount, 0);
    const dueBefore = next ? -due.filter((e) => e.date < next.date).reduce((s, e) => s + e.amount, 0) : dues;
    let cardLater = 0;
    for (const c of this.db.cards) {
      if (c.deleted) continue;
      for (let i = 0; i < 3; i++) {
        const inv = this.invoice(c.id, addMonths(ym(this.today), i));
        if (inv.due > until) cardLater += inv.items.filter((x) => x.kind === 'tx' && x.tx.date <= this.today).reduce((s, x) => s + x.amount, 0);
      }
    }
    const [uy, um] = until.split('-').map(Number); const monthEnd = ymd(uy, um, lastDay(uy, um));
    const later = until < monthEnd ? this.cashEvents(addDays(until, 1), monthEnd).filter((e) => !e.actual && !e.scenario && e.amount < 0 && accs.includes(e.accountId)) : [];
    const laterDue = -later.reduce((s, e) => s + e.amount, 0);
    return { bank, next, until, due, dues, incomes, rcv, free: bank + incomes + rcv - dues, freeNow: bank - dueBefore, committed: dues, cardLater, later, laterDue, monthEnd };
  }

  // ----- plano do ano: reservas projetadas no fim de cada mês -----
  reserveProjection(months, planMonths) {
    const res = this.db.accounts.filter((a) => !a.deleted && a.type === 'reserva');
    const cur = ym(this.today);
    const out = {};
    const bal = Object.fromEntries(res.map((a) => [a.id, this.accountBalance(a.id)]));
    for (const m of months) {
      const pm = planMonths.find((x) => x.month === m);
      out[m] = {};
      for (const a of res) {
        const [y, mo] = m.split('-').map(Number); const end = ymd(y, mo, lastDay(y, mo));
        if (m < cur) { out[m][a.id] = this.accountBalance(a.id, end); continue; }
        const planned = (pm?.aportes || []).filter((x) => x.accountId === a.id).reduce((s, x) => s + x.amount, 0);
        let done = 0;
        if (m === cur) for (const t of this.txs) if (t.type === 'transferencia' && ym(t.date) === m && t.status !== 'previsto') { if (t.toAccountId === a.id) done += t.amount; if (t.accountId === a.id) done -= t.amount; }
        const pendingOut = this.recurrenceItems(m).filter((it) => it.pending && it.rec.accountId === a.id && it.rec.kind === 'despesa').reduce((s, it) => s + it.amount, 0);
        bal[a.id] += Math.max(0, planned - Math.max(0, done)) - pendingOut;
        out[m][a.id] = bal[a.id];
      }
    }
    return out;
  }

  // ----- reservas e metas -----
  reserveBalance(accId) { return this.accountBalance(accId); }
  goalProgress(g) {
    if (g.kind === 'categoria') {
      const months = monthsBetween(ym(g.start), ym(g.deadline));
      const spent = months.flatMap((m) => this.consumoLines(m)).filter((l) => l.cat === g.cat && l.date >= g.start && l.date <= g.deadline).reduce((s, l) => s + l.amount, 0);
      return { current: g.target - spent, target: g.target, spent, pct: g.target ? Math.round((spent / g.target) * 100) : 0, label: 'restante' };
    }
    const bal = g.accountId ? this.reserveBalance(g.accountId) : 0;
    let eligible = 0;
    if (g.eligibleCats?.length) {
      const start = g.start || '2026-12-18';
      for (const t of this.txs) {
        if (t.date < start || !this.consumoSign(t)) continue;
        for (const sp of splitsOf(t)) if (g.eligibleCats.includes(sp.cat) && !REEMBOLSAVEL.has(sp.resp)) eligible += this.consumoSign(t) * sp.amount;
      }
    }
    const current = bal + eligible;
    const target = g.target || 0;
    const missing = Math.max(0, target - current);
    let perMonth = null;
    if (g.deadline && missing > 0) { const n = Math.max(1, monthsBetween(addMonths(ym(this.today), 1), ym(g.deadline)).length); perMonth = Math.ceil(missing / n); }
    return { balance: bal, eligible, current, target, missing, perMonth, pct: target ? Math.min(100, Math.round((current / target) * 100)) : 0 };
  }

  // ----- projeção anual (competência média) -----
  annual(months, { scenario = false } = {}) {
    return months.map((m) => {
      let renda = 0, base = 0, parcelas = 0, impostos = 0;
      for (const it of this.recurrenceItems(m)) {
        if (it.rec.kind === 'receita' && (!it.rec.scenario || scenario)) renda += it.linked ? it.linked.amount : it.amount;
        if (it.rec.kind === 'despesa' && it.rec.tax) impostos += it.linked ? it.linked.amount : it.amount;
      }
      for (const c of this.db.categories) if (!c.deleted && c.base) base += limitFor(c, m) || 0;
      for (const p of this.db.plans) if (!p.deleted) for (const i of planInstallments(p)) if (i.month === m) parcelas += i.amount;
      return { month: m, renda, base, parcelas, impostos, margem: renda - base - parcelas - impostos };
    });
  }
}

export function splitsOf(t) {
  if (t.splits && t.splits.length) return t.splits;
  return [{ cat: t.cat || 'outros', resp: t.resp || 'casal', amount: t.amount }];
}
export function splitsValid(t) {
  return splitsOf(t).reduce((s, x) => s + x.amount, 0) === t.amount;
}

// ---------- importação ----------
export function normMerchant(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/parcela\s*\d+\s*\/\s*\d+/g, '').replace(/\b\d+\s*\/\s*\d+\b/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

function splitCsvLine(line, delim) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === delim) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out.map((x) => x.trim());
}
// Retorna [{date, desc, amount(cents, + = entrada/estorno, - = saída/compra conforme convenção), fitid?, parcel?}]
export function parseStatement(text, { cardMode = false } = {}) {
  text = text.replace(/^\uFEFF/, '');
  if (/<OFX>|<STMTTRN>/i.test(text)) {
    const rows = [];
    for (const blk of text.split(/<STMTTRN>/i).slice(1)) {
      const get = (tag) => { const m = blk.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i')); return m ? m[1].trim() : ''; };
      const date = parseBrDate(get('DTPOSTED')); const amt = toCents(get('TRNAMT').replace(',', '.'));
      const desc = get('MEMO') || get('NAME');
      if (date) rows.push({ date, desc, amount: amt, fitid: get('FITID') });
    }
    return finalizeRows(rows, cardMode, true);
  }
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  let hi = lines.findIndex((l) => /data|date/i.test(l)); if (hi < 0) hi = 0;
  const head = lines[hi]; const delim = (head.match(/;/g) || []).length > (head.match(/,/g) || []).length ? ';' : (head.includes('\t') ? '\t' : ',');
  const cols = splitCsvLine(head, delim).map((c) => c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const find = (...names) => cols.findIndex((c) => names.some((n) => c === n || c.includes(n)));
  const iDate = find('data lancamento', 'data', 'date');
  let iDesc = find('descricao', 'title', 'historico', 'lancamento', 'estabelecimento', 'description', 'memo');
  if (iDesc === iDate) iDesc = cols.findIndex((c, i) => i !== iDate && /descricao|title|historico|lancamento|estabelecimento/.test(c));
  const iVal = find('valor', 'amount', 'value');
  const iId = find('identificador', 'id');
  const rows = [];
  for (const l of lines.slice(hi + 1)) {
    const c = splitCsvLine(l, delim); const date = parseBrDate(c[iDate]); if (!date) continue;
    rows.push({ date, desc: c[iDesc] || '', amount: toCents(c[iVal]), fitid: iId >= 0 && iId !== iDate ? c[iId] : '' });
  }
  return finalizeRows(rows, cardMode, false);
}
function finalizeRows(rows, cardMode, ofx) {
  // Convenção de saída: amount > 0 = gasto (cartão) / saída; sinal tratado na tela.
  // Fatura de cartão em CSV (Nubank) usa positivo para compra; OFX e extratos usam negativo para saída.
  return rows.map((r) => {
    const pm = r.desc.match(/(?:parcela\s*)?(\d{1,2})\s*\/\s*(\d{1,2})/i);
    const outflow = cardMode && !ofx ? r.amount > 0 : r.amount < 0;
    return { ...r, value: Math.abs(r.amount), outflow, parcel: pm ? { n: +pm[1], of: +pm[2] } : null };
  });
}
export function importId(target, r, occurrence = 0) {
  if (r.fitid) return `${target}:fit:${r.fitid}`;
  return `${target}:${r.date}:${r.value}:${hashStr(normMerchant(r.desc))}:${occurrence}`;
}
