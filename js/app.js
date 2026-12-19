import * as S from './store.js';
import {
  Engine, todaySP, ym, addMonths, monthName, monthsBetween, fmt, br, addDays, limitFor, invoiceMonthFor, planInstallments,
  splitsOf, PESSOAS_RESP, REEMBOLSAVEL, normMerchant, parseStatement, importId, dayLabel, diffDays, planRemaining, toCents,
} from './core.js';
import { CONFIG } from './config.js';
import { catLook, STEP_ICON, STEP_COLOR, cardColor, cardInk, money0, donut, chipIcon, NAV_ICON } from './look.js';
import { esc, money, dt, bar, bar2, field, readForm, openModal, closeModal, confirmBox, toast, download, centsToInput } from './ui.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const st = { tab: 'inicio', sub: null, month: ym(todaySP()), plan: 'plano', scenario: false, edit: null, prefill: null, filters: {}, babyFilter: 'faltando', importRows: null };
let E = null;
const eng = () => (E ||= new Engine({
  accounts: S.all('account'), cards: S.all('card'), categories: S.all('category'), txs: S.all('tx'), plans: S.all('plan'),
  invoices: S.all('invoice'), recurrences: S.all('recurrence'), receivables: S.all('receivable'), goals: S.all('goal'),
}, todaySP()));
const settings = () => S.get('settings') || { alertPct: [80, 100], notifications: true, babyBudget: [] };
const today = () => todaySP();
S.onChange(() => { E = null; if (!$('#modal').hidden && st.keepModal) return; render(); });

// ---------- helpers de dados ----------
const cats = () => S.all('category').sort((a, b) => (a.group || '').localeCompare(b.group || '') || a.name.localeCompare(b.name));
function catOptions(withEmpty = false) {
  const groups = {};
  for (const c of cats()) (groups[c.group || 'Outros'] ||= []).push([c.id, c.name]);
  const out = Object.entries(groups).map(([group, items]) => ({ group, items }));
  return withEmpty ? [['', '—'], ...out] : out;
}
function payOptions() {
  return [
    { group: 'Pix / débito / dinheiro', items: S.all('account').map((a) => ['acc:' + a.id, a.name]) },
    { group: 'Cartão de crédito', items: S.all('card').map((c) => ['card:' + c.id, c.name]) },
  ];
}
const accName = (id) => S.get(id)?.name || id || '—';
const respOptions = () => Object.entries(PESSOAS_RESP);
const me = () => {
  const u = S.currentUser(); const ppl = settings().people || {};
  if (!u) return '';
  return /jeh|jess/i.test(u.email) ? ppl.jessie || 'Jéssie' : /sonia/i.test(u.email) ? ppl.sonia || 'Sônia' : u.email.split('@')[0];
};
const who = (email) => (!email || email === 'local' ? '' : /jeh|jess/i.test(email) ? 'Jéssie' : /sonia/i.test(email) ? 'Sônia' : email.split('@')[0]);

function monthNav(key = 'month') {
  return `<div class="monthnav"><button class="icon" data-act="month" data-d="-1" aria-label="Mês anterior">‹</button><strong>${esc(monthName(st[key]))}</strong><button class="icon" data-act="month" data-d="1" aria-label="Próximo mês">›</button></div>`;
}
const badge = (txt, tone = '') => `<span class="badge ${tone}">${esc(txt)}</span>`;
const empty = (txt) => `<p class="empty">${esc(txt)}</p>`;

// ---------- navegação ----------
const TABS = [['inicio', 'Início'], ['orcamento', 'Categorias'], ['lancar', 'Lançar'], ['plano', 'Plano'], ['cartoes', 'Cartões']];
function nav() {
  return `<nav class="tabs">${TABS.map(([id, l]) => `<button class="${st.tab === id ? 'on' : ''} ${id === 'lancar' ? 'fab' : ''}" data-act="tab" data-tab="${id}" aria-label="${l}"><span class="ic">${NAV_ICON[id]}</span><span>${l}</span></button>`).join('')}</nav>`;
}
function header(title, back = false) {
  const s = S.syncState();
  const dot = !s.remote ? `<span class="sync warn" title="Dados só neste aparelho">só neste aparelho</span>` : s.pending ? `<span class="sync warn">enviando…</span>` : `<span class="sync ok" title="Sincronizado"></span>`;
  const pv = CONFIG.preview ? '<p class="preview">Prévia para conferir as telas. O que você lançar aqui pode se perder.</p>' : '';
  return pv + `<header class="top">${back ? `<button class="icon" data-act="back" aria-label="Voltar">‹</button>` : ''}<h1>${esc(title)}</h1>${dot}${!back ? `<button class="icon gear ${st.tab === 'mais' ? 'on' : ''}" data-act="tab" data-tab="mais" aria-label="Mais opções">${NAV_ICON.gear}</button>` : ''}</header>`;
}
function monthPills(key = 'month', months = null) {
  const cur = st[key]; const list = months || [-2, -1, 0, 1, 2, 3].map((k) => addMonths(ym(today()), k));
  return `<div class="pills" data-scroll>${list.map((m) => `<button class="pill ${m === cur ? 'on' : ''} ${m === ym(today()) ? 'now' : ''}" data-act="set-month" data-key="${key}" data-m="${m}">${esc(monthName(m, true))}</button>`).join('')}</div>`;
}

export function render() {
  if (S.isEmpty() && st.tab !== 'mais') { app.innerHTML = header('Bem-vindas') + viewSetup() + nav(); return; }
  let html = '';
  try {
    switch (st.tab) {
      case 'inicio': html = viewInicio(); break;
      case 'lancar': html = viewLancar(); break;
      case 'orcamento': html = viewOrcamento(); break;
      case 'plano': html = viewPlano(); break;
      case 'cartoes': html = viewCartoesTab(); break;
      case 'mais': html = viewMais(); break;
    }
  } catch (e) { console.error(e); html = header('Erro') + `<section class="card"><p>Algo deu errado ao montar esta tela.</p><pre class="small">${esc(e.stack || e.message)}</pre></section>`; }
  app.innerHTML = html + nav();
  afterRender();
  const on = app.querySelector('.pills .pill.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
}

// ---------- configuração inicial ----------
function viewSetup() {
  const recs = st.seedPreview;
  if (!recs) return `<section class="card">
    <h2>Primeiro uso</h2>
    <p>Escolha o arquivo <b>dados-iniciais.json</b> (o planejamento 2027 e a lista do enxoval). Ele fica com vocês e não vai para o GitHub. Antes de gravar, o app mostra o que vai entrar.</p>
    <form data-form="seed-file"><div class="field"><input type="file" name="file" accept=".json,application/json"></div><button class="btn primary block">Ver o que vai entrar</button></form>
    <p class="small">Prefere começar do zero? <button class="link" data-act="seed-empty">Criar só a estrutura básica</button></p>
  </section>`;
  const count = (k) => recs.filter((r) => r.rt === k).length;
  const sum = (k, f) => recs.filter((r) => r.rt === k).reduce((s, r) => s + (f(r) || 0), 0);
  const lim = recs.filter((r) => r.rt === 'category' && r.base).reduce((s, c) => s + (limitFor(c, '2027-02') || 0), 0);
  return `<section class="card">
    <h2>Conferir antes de gravar</h2>
    <p>Nada disso é gasto realizado: são cadastros, orçamentos e previsões, e tudo pode ser editado depois.</p>
    <ul class="checklist">
      <li>${count('account')} contas e reservas: ${esc(recs.filter((r) => r.rt === 'account').map((a) => `${a.name} ${fmt(a.opening || 0)}`).join(', '))}</li>
      <li>${count('card')} cartões: ${esc(recs.filter((r) => r.rt === 'card').map((c) => `${c.name} (${c.closeDay ? `fecha ${c.closeDay}, ` : ''}vence ${c.dueDay})`).join(', '))}</li>
      <li>${count('category')} categorias, orçamento-base de ${money(lim)} por mês</li>
      <li>${count('recurrence')} contas fixas e rendas previstas</li>
      <li>${count('plan')} parcelamentos (total ${money(sum('plan', (p) => p.total))})</li>
      <li>${count('invoice')} faturas com total conferido</li>
      <li>${count('receivable')} valores a receber (${money(sum('receivable', (r) => r.amount))})</li>
      <li>${count('goal')} metas</li>
      <li>${count('baby')} itens do enxoval</li>
    </ul>
    <button class="btn primary block" data-act="seed">Gravar e começar</button>
    <button class="btn ghost block" data-act="seed-cancel">Escolher outro arquivo</button>
  </section>`;
}
const BASIC_CATS = [['mercado', 'Mercado', 'Alimentação'], ['lanches', 'Lanches e delivery', 'Alimentação'], ['moradia', 'Moradia', 'Moradia'], ['transporte', 'Transporte', 'Transporte'], ['saude', 'Saúde', 'Saúde'], ['bebe', 'Bebê', 'Bebê'], ['enxoval', 'Enxoval', 'Bebê'], ['fraldas', 'Fraldas', 'Bebê'], ['pet', 'Pet', 'Pet'], ['assinaturas', 'Assinaturas', 'Assinaturas'], ['parcelas', 'Parcelamentos de cartão', 'Dívidas'], ['juros', 'Juros e tarifas', 'Dívidas'], ['mesada_jessie', 'Mesada Jéssie', 'Mesadas'], ['mesada_sonia', 'Mesada Sônia', 'Mesadas'], ['cabelo', 'Cabelo', 'Pessoal'], ['lazer', 'Lazer e viagens', 'Lazer'], ['presentes', 'Presentes', 'Outros'], ['outros', 'Outros / não classificado', 'Outros']];
async function doSeed(full = true) {
  const today0 = today();
  const rows = full ? st.seedPreview.map((r) => ({ ...r })) : [
    { rt: 'account', id: 'caixa', name: 'Caixa do casal', type: 'caixa', opening: 0, openingDate: today0 },
    ...BASIC_CATS.map(([id, name, group]) => ({ rt: 'category', id, name, group, limits: [] })),
    { rt: 'settings', id: 'settings', alertPct: [80, 100], notifications: true, babyBudget: [], people: { jessie: 'Jéssie', sonia: 'Sônia' } },
  ];
  S.putMany(rows); st.seedPreview = null; toast('Pronto!'); st.tab = 'inicio'; render();
}
async function readSeedFile(form) {
  const file = form.elements.file.files[0]; if (!file) return toast('Escolha o arquivo');
  try {
    const j = JSON.parse(await file.text()); const recs = Array.isArray(j) ? j : j.records;
    if (!Array.isArray(recs) || !recs.every((r) => r && r.id && r.rt)) throw new Error();
    st.seedPreview = recs; render();
  } catch { toast('Este arquivo não é o dados-iniciais.json'); }
}

// ---------- INÍCIO ----------
const QUICK = ['mercado', 'lanches', 'gasolina', 'pet', 'farmacia', 'fraldas', 'enxoval', 'cabelo', 'lazer', 'outros'];
function quickAdd() {
  const cs = QUICK.map((id) => eng().catById[id]).filter(Boolean);
  const q = st.q || { cat: '', pay: 'acc:caixa' };
  const pays = [['acc:caixa', 'Pix', '#2a9d8f', '#fff'], ...S.all('card').filter((c) => c.owner !== 'terceiro').map((c) => ['card:' + c.id, c.name.replace('BB ', ''), cardColor(c), cardInk(c)])];
  return `<form class="card quick" data-form="quick" autocomplete="off">
    <input class="qamount" name="amount" inputmode="decimal" placeholder="R$ 0,00" aria-label="Valor">
    <div class="qcats" data-scroll>${cs.map((c) => { const l = catLook(c); return `<button type="button" class="qcat ${q.cat === c.id ? 'on' : ''}" data-act="q-cat" data-cat="${esc(c.id)}" style="--c:${l.color}"><span>${l.icon}</span><small>${esc(shortName(c.name))}</small></button>`; }).join('')}</div>
    <div class="qpay">${pays.map(([v, l, bg, ink]) => `<button type="button" class="qp ${q.pay === v ? 'on' : ''}" data-act="q-pay" data-v="${v}" style="--c:${bg};--i:${ink}">${esc(l)}</button>`).join('')}</div>
    <input type="hidden" name="cat" value="${esc(q.cat)}"><input type="hidden" name="pay" value="${esc(q.pay)}">
    <div class="qrow"><button type="button" class="link" data-act="tab" data-tab="lancar">mais opções</button><button class="btn primary">Lançar</button></div>
  </form>`;
}
const shortName = (n) => (/^Mesada /.test(n) ? n.split(' ')[1] : n.split(/[ ,]/)[0]).slice(0, 10);
function viewInicio() {
  const e = eng(), t = today(), m = ym(t);
  const fb = e.freeBalance();
  const budget = e.budget(m);
  const recCats = new Set(S.all('recurrence').filter((r) => recurrenceActiveSafe(r, m)).map((r) => r.cat));
  const variable = Object.values(budget).filter((r) => r.limit > 0 && !recCats.has(r.cat.id) && !r.cat.id.startsWith('mesada')).sort((a, b) => b.limit - a.limit);
  const nxt = e.cashEvents(t, addDays(t, 14)).filter((x) => !x.actual && x.amount < 0 && !x.scenario).slice(0, 5);
  const proj = e.projection(t, addDays(t, 45));
  const endMonth = e.projection(t, m + '-31').end;
  const alerts = [];
  const set = settings();
  if (set.notifications !== false) {
    for (const r of Object.values(budget)) if (r.limit > 0 && r.spent > r.limit) alerts.push(['over', '⚠️', `${r.cat.name} passou do limite`]);
    for (const x of nxt) if (x.overdue) alerts.push(['over', '⏰', `${x.label} venceu`]);
    if (proj.min < 0) alerts.push(['over', '📉', `Falta ${money0(proj.capitalNeeded)} em ${br(proj.minDate).slice(0, 5)}`]);
    for (const r of e.receivables()) if (r.status === 'atrasado') { alerts.push(['warn', '↩️', `Reembolso atrasado: ${r.debtor}`]); break; }
  }
  const tot = fb.incomes + fb.rcv + fb.bank, out = fb.dues;
  const inPct = tot + out ? Math.round((tot / Math.max(tot, out)) * 100) : 0, outPct = tot + out ? Math.round((out / Math.max(tot, out)) * 100) : 0;
  const cardsHtml = S.all('card').map((c) => {
    const inv = e.invoice(c.id, invoiceMonthFor(c, t));
    const open = [0, 1].map((k) => e.invoice(c.id, addMonths(ym(t), k))).find((i) => i.open > 0 && i.due >= t) || inv;
    return `<button class="ccard" data-act="open-card" data-id="${esc(c.id)}" style="--c:${cardColor(c)};--i:${cardInk(c)}"><small>${esc(c.name)}</small><b>${money(open.open || open.amount)}</b><small>vence ${esc(br(open.due).slice(0, 5))}</small></button>`;
  }).join('');
  const mr = monthResult();
  return header(me() ? `Oi, ${me()}` : 'Início') + quickAdd() + `
  <section class="card hero tone-${mr.result < 0 ? 'neg' : 'ok'}" data-act="month-result">
    <small>Resultado até ${esc(br(mr.end).slice(0, 5))}</small>
    <div class="big">${mr.result < 0 ? '−' : ''}${money0(Math.abs(mr.result))}</div>
    <div class="io"><div><small>⬆ Entra</small><b>${money0(mr.in)}</b></div><div><small>⬇ Sai</small><b>${money0(mr.out)}</b></div></div>
  </section>
  ${alerts.filter((x) => x[2].indexOf('Falta') !== 0).length ? `<div class="alertpills">${alerts.filter((x) => x[2].indexOf('Falta') !== 0).slice(0, 3).map(([k, ic, a]) => `<span class="apill ${k}">${ic} ${esc(a)}</span>`).join('')}</div>` : ''}
  <section class="card">
    <div class="h2row"><h2>Quanto ainda posso gastar</h2><button class="link" data-act="tab" data-tab="orcamento">todas</button></div>
    <div class="tiles">${variable.slice(0, 8).map(tile).join('')}</div>
  </section>
  <section class="card"><div class="h2row"><h2>Cartões</h2><button class="link" data-act="tab" data-tab="cartoes">ver</button></div><div class="ccards" data-scroll>${cardsHtml}</div></section>
  <section class="card"><div class="h2row"><h2>Próximos dias</h2><button class="link" data-act="due-list">tudo</button></div>
    ${nxt.length ? `<ul class="agenda">${nxt.map(agendaRow).join('')}</ul>` : empty('Nada vencendo.')}</section>`;
}
function cardMark(r, m, paid) {
  const rec = S.all('recurrence').find((x) => x.cat === r.cat.id && x.cardId && recurrenceActiveSafe(x, m));
  if (!rec) return paid ? `<i class="ok">✓</i>` : `<i data-act="rec-pay" data-cat="${esc(r.cat.id)}" data-m="${m}" role="button" aria-label="Marcar como pago"></i>`;
  const c = S.get(rec.cardId); const it = eng().recurrenceItems(m).find((i) => i.rec.id === rec.id);
  const im = invoiceMonthFor(c, it?.date || m + '-10');
  return `<i class="card ${paid ? 'ok' : ''}" style="--c:${cardColor(c)}" data-act="open-card" data-id="${esc(c.id)}" data-m="${im}" role="button" aria-label="Paga junto com a fatura ${esc(c.name)}">${paid ? '✓' : '💳'}</i>`;
}
// Contas fixas do mês, uma linha por conta (inclui as que saem da mesada, como a TAG).
function fixedBills(m) {
  const e = eng();
  return e.recurrenceItems(m).filter((i) => i.rec.kind === 'despesa' && !i.rec.fillBudget && !i.rec.scenario && i.amount > 0).sort((a, b) => a.date.localeCompare(b.date) || a.rec.desc.localeCompare(b.rec.desc));
}
function fixedSections(m) {
  const bills = fixedBills(m); const noCard = bills.filter((i) => !i.rec.cardId);
  const byCard = {}; for (const i of bills.filter((x) => x.rec.cardId)) (byCard[i.rec.cardId] ||= []).push(i);
  const sum = (l) => l.reduce((s, i) => s + i.amount, 0);
  let html = `<section class="card"><div class="h2row"><h2>⚡ Contas fixas sem cartão</h2><b>${money(sum(noCard))}</b></div><small class="muted">Pix e boleto: marque cada uma quando pagar.</small><ul class="fixed">${noCard.map(fixedRow).join('')}</ul></section>`;
  for (const [cid, list] of Object.entries(byCard)) {
    const c = S.get(cid); if (!c) continue; const im = invoiceMonthFor(c, list[0].date); const inv = eng().invoice(c.id, im);
    html += `<section class="card cardgroup" style="--c:${cardColor(c)};--i:${cardInk(c)}"><button class="cghead" data-act="open-card" data-id="${esc(c.id)}" data-m="${im}"><span>💳 ${esc(c.name)}</span><small>fatura vence ${esc(br(inv.due).slice(0, 5))} · ${esc(inv.status)}</small></button><small class="muted">Ficam pagas quando a fatura for paga.</small><ul class="fixed">${list.map(fixedRow).join('')}</ul><div class="kv"><span class="muted">Contas fixas neste cartão</span><b>${money(sum(list))}</b></div></section>`;
  }
  return html;
}
function fixedRow(i) {
  const r = i.rec, c = eng().catById[r.cat]; const l = catLook(c); const card = r.cardId && S.get(r.cardId);
  let mark;
  if (card) {
    const im = invoiceMonthFor(card, i.date); const paid = i.linked || eng().invoice(card.id, im).status === 'paga';
    mark = `<i class="card ${paid ? 'ok' : ''}" style="--c:${cardColor(card)}" data-act="open-card" data-id="${esc(card.id)}" data-m="${im}" role="button" aria-label="Paga junto com a fatura ${esc(card.name)}">${paid ? '✓' : '💳'}</i>`;
  } else mark = i.linked ? `<i class="ok">✓</i>` : `<i data-act="rec-pay" data-rec="${esc(r.id)}" data-m="${i.month}" role="button" aria-label="Marcar como pago"></i>`;
  return `<li data-act="cat-detail" data-cat="${esc(r.cat)}">${chipIcon(l.icon, l.color, 32)}<span>${esc(r.desc)}<small class="muted"> · dia ${esc(i.date.slice(8))}</small></span><b>${money(i.amount)}</b>${mark}</li>`;
}
// Resultado do mês financeiro: de hoje até o fim do mês em que caem as contas pagas pela próxima renda (no mínimo até o dia 10).
function monthResult() {
  const e = eng(), t = today(); const fb = e.freeBalance();
  const end = addDays(addMonths(ym(fb.until), 1) + '-01', -1);
  const p = e.projection(t, end);
  const ins = p.rows.filter((r) => r.amount > 0), outs = p.rows.filter((r) => r.amount < 0);
  const inn = p.opening + ins.reduce((s, r) => s + r.amount, 0), out = -outs.reduce((s, r) => s + r.amount, 0);
  return { end, in: inn, out, result: inn - out, ins, outs, opening: p.opening };
}
function tile(r) {
  const l = catLook(r.cat); const used = r.spent + r.reserved; const pct = r.limit ? Math.round((used / r.limit) * 100) : 0;
  const mes = r.cat.id.startsWith('mesada'); const val = mes ? r.reserved : r.available == null ? r.spent : r.available;
  return `<button class="tile" data-act="cat-detail" data-cat="${esc(r.cat.id)}">${donut(mes ? Math.round((r.spent / (r.limit || 1)) * 100) : pct, l.color, l.icon, 58)}<small>${esc(shortName(r.cat.name))}</small><b class="${!mes && r.available < 0 ? 'neg' : ''}">${money0(val)}</b></button>`;
}
function agendaRow(x) {
  const act = x.recItem ? `data-act="rec-confirm" data-rec="${esc(x.recItem.rec.id)}" data-m="${x.recItem.month}"` : x.invoice ? `data-act="open-card" data-id="${esc(x.invoice.card.id)}" data-m="${x.invoice.month}"` : x.receivable ? `data-act="receive" data-id="${esc(x.receivable.id)}"` : x.tx ? `data-act="edit-tx" data-id="${esc(x.tx.id)}"` : '';
  const d = x.recItem?.date || x.date;
  const look = x.invoice ? { icon: '💳', color: cardColor(x.invoice.card) } : x.receivable ? { icon: '↩️', color: '#5560c8' } : x.recItem ? catLook(eng().catById[x.recItem.rec.cat]) : x.kind === 'variavel' ? { icon: '🛒', color: '#e8833a' } : { icon: x.amount > 0 ? '💰' : '•', color: '#8a8f94' };
  return `<li ${act} class="${x.overdue ? 'late' : ''}"><span class="date"><b>${esc(d.slice(8))}</b><small>${esc(monthName(ym(d), true).slice(0, 3))}</small></span>${chipIcon(look.icon, look.color, 34)}<span class="nm">${esc(x.label)}</span><b class="${x.amount > 0 ? 'pos' : ''}">${money(Math.abs(x.amount))}</b></li>`;
}
function recurrenceActiveSafe(r, m) { return r.start && r.start <= m && (!r.end || m <= r.end); }
function evRow(x) {
  const act = x.recItem ? `data-act="rec-confirm" data-rec="${esc(x.recItem.rec.id)}" data-m="${x.recItem.month}"` : x.invoice ? `data-act="invoice" data-card="${esc(x.invoice.card.id)}" data-m="${x.invoice.month}"` : x.receivable ? `data-act="receive" data-id="${esc(x.receivable.id)}"` : x.tx ? `data-act="edit-tx" data-id="${esc(x.tx.id)}"` : '';
  const tag = x.overdue ? badge('vencido', 'over') : x.recItem?.rec.dayEstimate ? badge('dia estimado') : x.scenario ? badge('cenário') : '';
  return `<li ${act}><div><b>${esc(x.label)}</b> ${tag}<br><small class="muted">${dt(x.recItem?.date || x.date)} · ${esc(accName(x.accountId))}</small></div><b class="${x.amount < 0 ? '' : 'pos'}">${money(x.amount, { sign: true })}</b></li>`;
}
function goalRow(g) {
  const p = eng().goalProgress(g);
  if (g.kind === 'categoria') return `<div class="brow"><div class="kv"><span>${esc(g.name)}</span><b>${money(p.current)} restantes</b></div>${bar(p.pct)}<small class="muted">Gasto ${money(p.spent)} de ${money(g.target)} até ${dt(g.deadline)}</small></div>`;
  return `<div class="brow"><div class="kv"><span>${esc(g.name)}</span><b>${p.pct}%</b></div>${bar(p.pct, 'goal')}<small class="muted">${money(p.current)} de ${money(p.target)}${p.missing ? ` · faltam ${money(p.missing)}` : ''}${p.perMonth ? ` (${money(p.perMonth)}/mês até ${dt(g.deadline)})` : ''}</small></div>`;
}

// ---------- LANÇAR ----------
function viewLancar() {
  const edit = st.edit ? S.get(st.edit) : null;
  const pf = edit || st.prefill || {};
  const type = st.ltype || pf.type || 'despesa';
  st.ltype = type;
  const types = [['despesa', '⬇️', 'Gasto'], ['receita', '⬆️', 'Entrada'], ['transferencia', '🔁', 'Mover'], ['estorno', '↩️', 'Estorno'], ['reembolso', '💸', 'Reembolso']];
  const pay = pf.cardId ? 'card:' + pf.cardId : 'acc:' + (pf.accountId || 'caixa');
  const splits = st.splits || (pf.splits && pf.splits.length > 1 ? pf.splits : null);
  const merchants = [...new Set(S.all('tx').map((t) => t.desc).filter(Boolean))].slice(-300);
  const m = ym(pf.date || today());
  const recOpts = S.all('recurrence').filter((r) => (type === 'receita' ? r.kind === 'receita' : r.kind === 'despesa') && recurrenceActiveSafe(r, m));
  let body = '';
  if (type === 'reembolso') {
    const rcs = eng().receivables().filter((r) => r.remaining > 0);
    body = `
      ${field({ name: 'receivable', label: 'De qual valor a receber?', type: 'select', value: pf.receivable || '', options: [['', 'Novo (não estava cadastrado)'], ...rcs.map((r) => [r.id, `${r.debtor} — ${r.desc || ''} (${fmt(r.remaining)})`])] })}
      ${field({ name: 'debtor', label: 'Quem pagou (se for novo)', value: '' })}
      ${field({ name: 'accountId', label: 'Entrou em', type: 'select', value: 'caixa', options: S.all('account').filter((a) => a.type !== 'reserva').map((a) => [a.id, a.name]) })}`;
  } else if (type === 'transferencia') {
    body = `
      ${field({ name: 'accountId', label: 'De', type: 'select', value: pf.accountId || 'caixa', options: S.all('account').map((a) => [a.id, a.name]) })}
      ${field({ name: 'toAccountId', label: 'Para', type: 'select', value: pf.toAccountId || 'sofisa_emerg', options: S.all('account').map((a) => [a.id, a.name]) })}
      <p class="small muted">Transferência entre contas de vocês não é gasto nem renda.</p>`;
  } else {
    body = `
      ${type !== 'receita' && !splits ? catPicker(pf.cat || pf.splits?.[0]?.cat || '') : ''}
      ${type === 'receita' ? field({ name: 'pay', label: 'Entrou em', type: 'select', value: pay, options: [{ group: 'Contas', items: S.all('account').map((a) => ['acc:' + a.id, a.name]) }] }) : payPicker(pay)}
      ${type !== 'receita' && !splits ? `<div class="field"><label>Responsável</label><div class="chips">${respOptions().map(([v, l]) => `<label class="chip"><input type="radio" name="resp" value="${v}" ${(pf.resp || splitsOf(pf)[0]?.resp || 'casal') === v ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div></div>
      <div class="field debtor" ${REEMBOLSAVEL.has(pf.resp) ? '' : 'hidden'}>${field({ name: 'debtor', label: 'Quem vai reembolsar', value: pf.debtor || '' })}</div>` : ''}
      ${type === 'despesa' && !edit ? `<div class="field parc" ${pay.startsWith('card:') ? '' : 'hidden'}>${field({ name: 'parcelas', label: 'Parcelas', type: 'number', value: pf.parcelas || 1, attrs: 'min="1" max="48"' })}<div id="parc-impact" class="small"></div></div>` : ''}
      ${splits ? splitEditor(splits, pf.amount) : type !== 'receita' ? `<button type="button" class="link" data-act="split-start">Dividir entre categorias ou responsáveis</button>` : ''}
      ${recOpts.length ? field({ name: 'recurrenceId', label: type === 'receita' ? 'É a entrada prevista de…' : 'É a conta prevista de…', type: 'select', value: pf.recurrenceId || '', options: [['', 'Não'], ...recOpts.map((r) => [r.id, r.desc])], hint: 'Liga ao previsto e tira ele da lista de pendentes.' }) : ''}`;
  }
  return header(edit ? 'Editar lançamento' : 'Lançar', !!edit) + `
  <form class="card" data-form="tx" autocomplete="off">
    <div class="ltypes">${types.map(([v, i, l]) => `<button type="button" class="${type === v ? 'on' : ''}" data-act="ltype" data-v="${v}" ${edit && v === 'reembolso' ? 'disabled' : ''}><span>${i}</span><small>${l}</small></button>`).join('')}</div>
    <input class="qamount" name="amount" inputmode="decimal" placeholder="R$ 0,00" aria-label="Valor" required value="${esc(centsToInput(pf.amount))}">
    ${type !== 'reembolso' ? field({ name: 'desc', label: type === 'despesa' ? 'Onde / o quê' : 'Descrição', value: pf.desc || '', attrs: 'list="merchants"' }) : ''}
    <datalist id="merchants">${merchants.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
    ${body}
    ${field({ name: 'date', label: type === 'despesa' || type === 'estorno' ? 'Data da compra' : 'Data', type: 'date', value: pf.date || today(), required: true })}
    <details ${pf.notes || pf.invoiceMonth || pf.status === 'previsto' ? 'open' : ''}><summary>Mais opções</summary>
      ${field({ name: 'notes', label: 'Observação', type: 'textarea', value: pf.notes || '' })}
      ${type !== 'reembolso' && type !== 'transferencia' ? field({ name: 'invoiceMonth', label: 'Mudar a fatura (cartão)', type: 'month', value: pf.invoiceMonth || '', hint: 'Só se o banco jogou a compra para outra fatura.' }) : ''}
      ${field({ name: 'previsto', label: 'Ainda não aconteceu (previsto)', type: 'checkbox', value: pf.status === 'previsto' })}
    </details>
    <input type="hidden" name="recMonth" value="${esc(pf.recMonth || '')}">
    <button class="btn primary block" type="submit">${edit ? 'Salvar alterações' : 'Salvar'}</button>
    ${edit ? `<button type="button" class="btn ghost block danger-text" data-act="del-tx" data-id="${esc(edit.id)}">Excluir lançamento</button>
      <p class="small muted">Criado por ${esc(who(edit.createdBy) || '—')} · alterado por ${esc(who(edit.updatedBy) || '—')} em ${esc(new Date(edit.updatedAt).toLocaleString('pt-BR'))}</p>` : ''}
  </form>`;
}
function catPicker(value) {
  const all = cats().filter((c) => c.id !== 'parcelas');
  const top = QUICK.map((id) => all.find((c) => c.id === id)).filter(Boolean);
  if (value && !top.some((c) => c.id === value)) { const v = all.find((c) => c.id === value); if (v) top.unshift(v); }
  const btn = (c) => { const l = catLook(c); return `<button type="button" class="qcat ${c.id === value ? 'on' : ''}" data-act="pick-cat" data-cat="${esc(c.id)}" style="--c:${l.color}"><span>${l.icon}</span><small>${esc(shortName(c.name))}</small></button>`; };
  const groups = {}; for (const c of all) if (!top.includes(c)) (groups[c.group || 'Outros'] ||= []).push(c);
  return `<div class="field"><label>Categoria</label><div class="qgrid">${top.map(btn).join('')}</div>
    <details class="morecats"><summary>outras categorias</summary>${Object.entries(groups).map(([g, list]) => `<small class="muted">${esc(g)}</small><div class="qgrid">${list.map(btn).join('')}</div>`).join('')}</details>
    <input type="hidden" name="cat" value="${esc(value)}"></div>`;
}
function payPicker(value) {
  const pays = [...S.all('account').filter((a) => a.type !== 'reserva').map((a) => ['acc:' + a.id, a.id === 'caixa' ? 'Pix / débito' : a.name, '#2a9d8f', '#fff']), ...S.all('card').map((c) => ['card:' + c.id, c.name.replace('BB ', '').replace(' (terceiro)', ''), cardColor(c), cardInk(c)])];
  return `<div class="field"><label>Como pagou</label><div class="qpay wrap">${pays.map(([v, l, bg, ink]) => `<button type="button" class="qp ${value === v ? 'on' : ''}" data-act="pick-pay" data-v="${v}" style="--c:${bg};--i:${ink}">${esc(l)}</button>`).join('')}</div><input type="hidden" name="pay" value="${esc(value)}"></div>`;
}
function splitEditor(splits, total) {
  const sum = splits.reduce((s, x) => s + (x.amount || 0), 0);
  return `<div class="splits"><label>Divisão</label>${splits.map((sp, i) => `<div class="split">
      <select name="sp_cat_${i}">${catOptions().map((g) => `<optgroup label="${esc(g.group)}">${g.items.map(([v, l]) => `<option value="${esc(v)}" ${v === sp.cat ? 'selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>`).join('')}</select>
      <select name="sp_resp_${i}">${respOptions().map(([v, l]) => `<option value="${v}" ${v === sp.resp ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <input name="sp_amt_${i}" inputmode="decimal" placeholder="0,00" value="${esc(centsToInput(sp.amount))}">
      <button type="button" class="icon" data-act="split-del" data-i="${i}" aria-label="Remover">×</button></div>`).join('')}
    <div class="row-btns"><button type="button" class="link" data-act="split-add">+ parte</button><span class="small ${total != null && sum !== total ? 'neg' : 'muted'}" id="split-sum">Soma ${money(sum)}${total != null ? ` de ${money(total)}` : ''}</span></div>
    <button type="button" class="link" data-act="split-cancel">Não dividir</button></div>`;
}
function readSplits(form) {
  const out = []; let i = 0;
  while (form.elements['sp_cat_' + i]) {
    out.push({ cat: form.elements['sp_cat_' + i].value, resp: form.elements['sp_resp_' + i].value, amount: toCents(form.elements['sp_amt_' + i].value) });
    i++;
  }
  return out;
}
function suggestCat(desc) {
  const n = normMerchant(desc); if (!n) return null;
  const recent = S.all('tx').filter((t) => normMerchant(t.desc) === n).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
  if (recent) return splitsOf(recent)[0].cat;
  const r = S.all('recurrence').find((r) => r.match && n.includes(r.match));
  return r?.cat || null;
}
function saveTx(form) {
  const f = readForm(form); const type = st.ltype; const edit = st.edit ? S.get(st.edit) : null;
  if (!f.amount || f.amount <= 0) return toast('Informe o valor');
  if (type === 'reembolso') {
    let rc = f.receivable ? S.get(f.receivable) : null;
    if (!rc) rc = { rt: 'receivable', id: S.uid('rc'), debtor: f.debtor || 'Não informado', desc: f.desc || '', amount: f.amount, expected: f.date, received: [] };
    rc = { ...rc, received: [...(rc.received || []), { date: f.date, amount: f.amount, accountId: f.accountId }] };
    S.put(rc); toast('Reembolso registrado'); resetLaunch(); return;
  }
  const [pk, pid] = (f.pay || 'acc:caixa').split(':');
  const base = {
    ...(edit || {}), rt: 'tx', id: edit?.id || S.uid('t'), type, amount: f.amount, desc: (f.desc || '').trim(), date: f.date,
    accountId: type === 'transferencia' ? f.accountId : pk === 'acc' ? pid : null, cardId: type === 'transferencia' ? null : pk === 'card' ? pid : null,
    toAccountId: type === 'transferencia' ? f.toAccountId : null, notes: f.notes || '', invoiceMonth: f.invoiceMonth || null,
    status: f.previsto ? 'previsto' : 'confirmado', origin: edit?.origin || 'manual',
  };
  if (type === 'transferencia' && base.accountId === base.toAccountId) return toast('Escolha contas diferentes');
  if (type === 'despesa' || type === 'estorno') {
    if (st.splits) {
      const sp = readSplits(form); const sum = sp.reduce((s, x) => s + x.amount, 0);
      if (sum !== f.amount) return toast(`A divisão soma ${fmt(sum)}, mas o valor é ${fmt(f.amount)}`);
      base.splits = sp; delete base.cat; delete base.resp;
    } else {
      if (!f.cat) return toast('Escolha a categoria');
      base.splits = null; base.cat = f.cat; base.resp = f.resp || 'casal';
    }
  } else { base.splits = null; base.cat = null; base.resp = 'casal'; }
  if (f.recurrenceId) { base.recurrenceId = f.recurrenceId; base.recMonth = f.recMonth || ym(f.date); } else { delete base.recurrenceId; delete base.recMonth; }
  base.debtor = f.debtor || base.debtor || '';
  const n = parseInt(f.parcelas || '1', 10);
  if (!edit && type === 'despesa' && base.cardId && n > 1) {
    const card = S.get(base.cardId); const first = invoiceMonthFor(card, base.date);
    const parcel = Math.floor(f.amount / n);
    const plan = { rt: 'plan', id: S.uid('p'), desc: base.desc || 'Compra parcelada', cardId: base.cardId, parcel, count: n, total: f.amount, firstMonth: base.invoiceMonth || first, purchaseDate: base.date, cat: base.cat || 'parcelas', resp: base.resp || 'casal', origin: 'manual', notes: base.notes };
    S.put(plan);
    if (REEMBOLSAVEL.has(plan.resp)) S.put({ rt: 'receivable', id: S.uid('rc'), debtor: base.debtor || PESSOAS_RESP[plan.resp], desc: `${plan.desc} (${n}×)`, amount: f.amount, expected: addMonths(ym(base.date), 1) + '-10', received: [], sourcePlan: plan.id });
    toast(`Parcelado em ${n}× de ${fmt(parcel)}`); resetLaunch(); return;
  }
  const saved = S.put(base);
  syncReceivables(saved);
  toast(edit ? 'Alterado' : 'Lançado'); resetLaunch(!!edit);
}
// Cria/atualiza o "a receber" das partes reembolsáveis de um lançamento.
function syncReceivables(t) {
  const parts = t.type === 'despesa' ? splitsOf(t).filter((s) => REEMBOLSAVEL.has(s.resp)) : [];
  const existing = S.all('receivable').filter((r) => r.sourceTx === t.id);
  const amount = parts.reduce((s, p) => s + p.amount, 0);
  if (amount > 0) {
    const r = existing[0] || { rt: 'receivable', id: S.uid('rc'), received: [], sourceTx: t.id };
    S.put({ ...r, debtor: t.debtor || PESSOAS_RESP[parts[0].resp].split(' ')[0], desc: t.desc, amount, expected: r.expected || addMonths(ym(t.date), 1) + '-10' });
  } else existing.forEach((r) => !(r.received || []).length && S.remove(r.id));
}
function resetLaunch(back = false) {
  st.edit = null; st.prefill = null; st.splits = null; st.ltype = null;
  if (back && st.returnTo) { st.tab = st.returnTo; st.returnTo = null; }
  render();
}
function startEdit(id) { const t = S.get(id); if (!t) return; st.returnTo = st.tab; st.edit = id; st.ltype = t.type; st.splits = t.splits && t.splits.length > 1 ? t.splits : null; st.tab = 'lancar'; closeModal(); render(); window.scrollTo(0, 0); }

// ---------- CATEGORIAS (ORÇAMENTO) ----------
function viewOrcamento() {
  const e = eng(), m = st.month, b = e.budget(m);
  const recCats = new Set(S.all('recurrence').filter((r) => recurrenceActiveSafe(r, m)).map((r) => r.cat));
  const rows = Object.values(b).filter((r) => (r.limit != null || r.spent || r.reserved) && r.cat.id !== 'parcelas');
  const variable = rows.filter((r) => !recCats.has(r.cat.id) && !r.cat.id.startsWith('mesada'));
  const fixed = rows.filter((r) => recCats.has(r.cat.id) && !r.cat.id.startsWith('mesada'));
  const mesadas = rows.filter((r) => r.cat.id.startsWith('mesada'));
  const tot = rows.reduce((a, r) => ({ limit: a.limit + (r.limit || 0), used: a.used + r.spent + r.reserved, spent: a.spent + r.spent }), { limit: 0, used: 0, spent: 0 });
  const pct = tot.limit ? Math.round((tot.spent / tot.limit) * 100) : 0;
  const groups = {}; for (const r of variable) (groups[r.cat.group] ||= []).push(r);
  const parc = b.parcelas?.spent || 0;
  return header('Categorias') + monthPills() + `
  <section class="card sumcard">${donut(pct, '#2f5d50', `<b>${pct}%</b>`, 92)}<div><small>Gasto no mês</small><div class="mid">${money0(tot.spent)}</div><small class="muted">de ${money0(tot.limit)} · sobra ${money0(tot.limit - tot.used)}</small>${parc ? `<small class="muted">+ ${money0(parc)} de parcelas antigas</small>` : ''}</div></section>
  <section class="card"><h2>Dia a dia</h2><div class="tiles">${variable.sort((a, b) => (b.limit || 0) - (a.limit || 0)).map(tile).join('')}</div></section>
  ${fixedSections(m)}
  <section class="card"><h2>Mesadas</h2><div class="tiles">${mesadas.map(tile).join('')}</div><small class="muted">O valor mostrado é o que falta transferir.</small></section>
  <button class="btn ghost block" data-act="new-cat">+ Nova categoria</button>`;
}
function catDetail(id) {
  const e = eng(), m = st.tab === 'inicio' ? ym(today()) : st.month, c = e.catById[id];
  const lines = e.consumoLines(m).filter((l) => l.cat === id);
  const recs = e.recurrenceItems(m).filter((i) => i.rec.cat === id);
  const lim = limitFor(c, m);
  openModal(`<h2>${esc(c?.name || id)}</h2><p class="muted">${esc(monthName(m))}</p>
    <ul class="list">${lines.map((l) => l.tx ? `<li data-act="edit-tx" data-id="${esc(l.tx.id)}"><div><b>${esc(l.tx.desc || '—')}</b><br><small class="muted">${dt(l.date)} · ${esc(l.tx.cardId ? S.get(l.tx.cardId)?.name : accName(l.tx.accountId))} · ${esc(PESSOAS_RESP[l.resp])}${who(l.tx.createdBy) ? ' · ' + esc(who(l.tx.createdBy)) : ''}</small></div><b>${money(l.amount)}</b></li>` : `<li><div><b>${esc(l.plan.desc)}</b> <small class="muted">parcela ${l.n}/${l.plan.count + (l.plan.startNumber || 1) - 1}</small></div><b>${money(l.amount)}</b></li>`).join('') || '<li class="muted">Nenhum gasto ainda.</li>'}</ul>
    ${recs.length ? `<h3>Previstos</h3><ul class="list">${recs.map((i) => `<li ${i.pending ? `data-act="rec-confirm" data-rec="${esc(i.rec.id)}" data-m="${m}"` : ''}><div><b>${esc(i.rec.desc)}</b><br><small class="muted">📅 vence ${esc(br(i.date).slice(0, 5))} · ${i.pending ? 'toque para confirmar' : 'lançado'}</small> <button class="link" data-act="edit-rec" data-id="${esc(i.rec.id)}">mudar dia</button></div><b>${money(i.amount)}</b></li>`).join('')}</ul>` : ''}
    ${id !== 'parcelas' ? `<form data-form="cat-limit" data-cat="${esc(id)}" class="noautofocus">
      <h3>Mudar limite</h3>
      ${field({ name: 'limit', label: 'Novo limite mensal', type: 'money', value: lim })}
      ${field({ name: 'from', label: 'A partir de', type: 'month', value: m })}
      ${field({ name: 'only', label: 'Só neste mês', type: 'checkbox', value: false })}
      <button class="btn primary block">Salvar limite</button></form>
      <button class="btn ghost block" data-act="edit-cat" data-cat="${esc(id)}">Renomear / mudar grupo</button>` : ''}
    <button class="btn ghost block" data-act="launch-cat" data-cat="${esc(id)}">+ Lançar nesta categoria</button>`);
}
function saveCatLimit(form) {
  const f = readForm(form); const c = S.get(form.dataset.cat); if (!c) return;
  let limits = (c.limits || []).filter((l) => !(l.from === f.from && (f.only ? l.to === f.from : !l.to)));
  if (f.only) {
    const prev = limitFor(c, f.from);
    limits = limits.filter((l) => !(l.from === f.from));
    limits.push({ from: f.from, to: f.from, v: f.limit || 0 });
    void prev;
  } else {
    limits = limits.filter((l) => l.from < f.from || l.to);
    limits.push({ from: f.from, v: f.limit || 0 });
  }
  S.put({ ...c, limits }); closeModal(); toast('Limite salvo');
}

// ---------- FLUXO / CARTÕES (lista) / A RECEBER / ANO ----------
function viewFluxo() {
  const e = eng(), m = st.month, t = today();
  const from = m + '-01', to = addDays(addMonths(m, 1) + '-01', -1);
  const p = e.projection(from, to, { scenario: st.scenario, includeReceivables: st.withRc !== false, includeVariable: st.withVar !== false });
  const undated = e.receivables().filter((r) => r.remaining > 0 && !r.expected);
  const undatedSum = undated.reduce((s, r) => s + r.remaining, 0);
  const inc = p.rows.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0), out = p.rows.filter((r) => r.amount < 0).reduce((s, r) => s + r.amount, 0);
  return monthNav() + `
  <section class="card">
    <div class="kv"><span>Saldo no início</span><b>${money(p.opening)}</b></div>
    <div class="kv"><span>Entradas</span><b class="pos">${money(inc)}</b></div>
    <div class="kv"><span>Saídas</span><b>${money(out)}</b></div>
    <div class="kv"><span>Saldo no fim (sobra para a Sônia)</span><b class="${p.end < 0 ? 'neg' : ''}">${money(p.end)}</b></div>
    <div class="kv ${p.min < 0 ? 'neg' : 'muted'}"><span>Menor saldo: ${dt(p.minDate)}</span><b>${money(p.min)}</b></div>
    ${p.capitalNeeded ? `<p class="alert over">Para não ficar no negativo, precisa de ${money(p.capitalNeeded)} antes de ${dt(p.minDate)} (capital de transição).</p>` : ''}
    <label class="check"><input type="checkbox" data-act="toggle-scenario" ${st.scenario ? 'checked' : ''}> Incluir cenários não confirmados (retirada de R$ 3.000)</label>
    <label class="check"><input type="checkbox" data-act="toggle-var" ${st.withVar !== false ? 'checked' : ''}> Contar o orçamento do dia a dia que ainda falta gastar</label>
    <label class="check"><input type="checkbox" data-act="toggle-rc" ${st.withRc !== false ? 'checked' : ''}> Contar reembolsos com data prevista</label>
    ${undatedSum ? `<p class="small muted">${money(undatedSum)} a receber sem data não entram na conta. <button class="link" data-act="plan" data-v="receber">Ver</button></p>` : ''}
  </section>
  <section class="card"><h2>Dia a dia</h2>
    ${p.rows.length ? `<ul class="list flow">${p.rows.map((x) => evRow(x).replace('</li>', `<small class="bal ${x.balance < 0 ? 'neg' : ''}">${money(x.balance)}</small></li>`).replace('<li ', `<li class="${x.actual ? 'done' : 'plan'}" `)).join('')}</ul>` : empty('Nada previsto neste mês.')}
    <p class="small muted">Itens claros são previstos. Toque para confirmar quando acontecer. ${m < ym(t) ? '' : 'Previstos atrasados aparecem em hoje.'}</p>
  </section>`;
}
function invoiceModal(cardId, month) {
  const i = eng().invoice(cardId, month);
  openModal(`<h2>Fatura ${esc(i.card.name)} · ${esc(monthName(month, true))}</h2>
    <p class="muted">${i.close ? `Fecha ${dt(i.close)} · ` : ''}vence ${dt(i.due)} · ${esc(i.status)}</p>
    <div class="kv"><span>Somado pelo app</span><b>${money(i.computed)}</b></div>
    ${i.confirmed != null ? `<div class="kv"><span>Total conferido</span><b>${money(i.confirmed)}</b></div>${i.confirmed !== i.computed ? `<small class="muted">Diferença de ${money(i.confirmed - i.computed)}: compras feitas antes do app ou ainda não lançadas.</small>` : ''}` : ''}
    <div class="kv"><span>Pago</span><b>${money(i.paid)}</b></div>
    <div class="kv"><span>Em aberto</span><b>${money(i.open)}</b></div>
    ${(() => { const fx = i.items.filter((x) => x.kind === 'recorrencia' || x.tx?.recurrenceId); return fx.length ? `<p class="small muted">💳 Pagando a fatura, ficam pagas também: ${esc(fx.map((x) => x.rec?.desc || x.tx.desc).join(', '))}.</p>` : ''; })()}
    <form data-form="inv-pay" data-card="${esc(cardId)}" data-m="${month}" class="noautofocus">
      <h3>Registrar pagamento</h3>
      ${field({ name: 'amount', label: 'Valor pago', type: 'money', value: i.open })}
      ${field({ name: 'date', label: 'Data', type: 'date', value: today() })}
      ${field({ name: 'accountId', label: 'Pago com', type: 'select', value: i.card.payAccount || 'caixa', options: S.all('account').map((a) => [a.id, a.name]) })}
      <button class="btn primary block">Registrar pagamento</button>
      <small class="muted">Pagar a fatura tira dinheiro da conta, mas não conta como gasto de novo.</small>
    </form>
    <form data-form="inv-total" data-card="${esc(cardId)}" data-m="${month}" class="noautofocus">
      <h3>Total que o banco mostra</h3>
      ${field({ name: 'total', label: 'Total da fatura (deixe vazio para usar a soma do app)', type: 'money', value: i.confirmed })}
      <button class="btn ghost block">Salvar total</button>
    </form>
    ${(i.rec?.payments || []).length ? `<h3>Pagamentos</h3><ul class="list">${i.rec.payments.map((p, k) => `<li><div>${dt(p.date)} · ${esc(accName(p.accountId))}</div><b>${money(p.amount)}</b><button class="icon" data-act="inv-unpay" data-card="${esc(cardId)}" data-m="${month}" data-k="${k}" aria-label="Desfazer">×</button></li>`).join('')}</ul>` : ''}
    <h3>Itens</h3><ul class="list">${i.items.map((x) => x.kind === 'tx' ? `<li data-act="edit-tx" data-id="${esc(x.tx.id)}"><div><b>${esc(x.tx.desc || '—')}</b><br><small class="muted">${dt(x.tx.date)} · ${esc(PESSOAS_RESP[splitsOf(x.tx)[0].resp])}</small></div><b>${money(x.amount)}</b></li>` : x.kind === 'parcela' ? `<li><div><b>${esc(x.plan.desc)}</b> <small class="muted">parcela ${x.n}</small></div><b>${money(x.amount)}</b></li>` : `<li class="plan"><div><b>${esc(x.rec.desc)}</b> ${badge('previsto')}</div><b>${money(x.amount)}</b></li>`).join('') || '<li class="muted">Sem itens lançados.</li>'}</ul>
    ${i.rec?.notes ? `<p class="small muted">${esc(i.rec.notes)}</p>` : ''}`);
}
function invRecord(cardId, month) {
  return S.all('invoice').find((x) => x.cardId === cardId && x.month === month) || { rt: 'invoice', id: `inv_${cardId}_${month}`, cardId, month, confirmedTotal: null, payments: [] };
}
function viewReceber() {
  const list = eng().receivables().sort((a, b) => (a.status === 'recebido') - (b.status === 'recebido') || (a.expected || '9').localeCompare(b.expected || '9'));
  const open = list.filter((r) => r.remaining > 0).reduce((s, r) => s + r.remaining, 0);
  return `<section class="card"><div class="kv"><span>Total a receber</span><b>${money(open)}</b></div><small class="muted">Reembolso não é renda e não paga compra de hoje enquanto não entrar.</small></section>
  <section class="card"><ul class="list">${list.map((r) => `<li data-act="receive" data-id="${esc(r.id)}"><div><b>${esc(r.debtor)}</b> ${badge(r.status, r.status === 'atrasado' ? 'over' : r.status === 'recebido' ? 'ok' : '')}<br><small class="muted">${esc(r.desc || '')}${r.expected ? ` · previsto ${dt(r.expected)}` : ' · sem data'}${r.receivedTotal ? ` · recebido ${fmt(r.receivedTotal)}` : ''}</small></div><b>${money(r.status === 'recebido' ? r.amount : r.remaining)}</b></li>`).join('') || '<li class="muted">Nada a receber.</li>'}</ul></section>
  <button class="btn ghost block" data-act="new-rc">+ Novo valor a receber</button>`;
}
function receiveModal(id) {
  const r = eng().receivables().find((x) => x.id === id); if (!r) return;
  openModal(`<h2>${esc(r.debtor)}</h2><p class="muted">${esc(r.desc || '')}</p>
    <div class="kv"><span>Valor</span><b>${money(r.amount)}</b></div><div class="kv"><span>Recebido</span><b>${money(r.receivedTotal)}</b></div><div class="kv"><span>Falta</span><b>${money(r.remaining)}</b></div>
    ${r.remaining > 0 ? `<form data-form="rc-receive" data-id="${esc(id)}" class="noautofocus"><h3>Registrar recebimento</h3>
      ${field({ name: 'amount', label: 'Valor recebido', type: 'money', value: r.remaining })}
      ${field({ name: 'date', label: 'Data', type: 'date', value: today() })}
      ${field({ name: 'accountId', label: 'Entrou em', type: 'select', value: r.accountId || 'caixa', options: S.all('account').map((a) => [a.id, a.name]) })}
      <button class="btn primary block">Registrar</button></form>` : ''}
    <form data-form="rc-edit" data-id="${esc(id)}" class="noautofocus"><h3>Dados</h3>
      ${field({ name: 'debtor', label: 'Quem deve', value: r.debtor })}
      ${field({ name: 'desc', label: 'Descrição', value: r.desc })}
      ${field({ name: 'amount', label: 'Valor total', type: 'money', value: r.amount })}
      ${field({ name: 'expected', label: 'Data prevista', type: 'date', value: r.expected || '' })}
      <button class="btn ghost block">Salvar</button></form>
    ${(r.received || []).length ? `<h3>Recebimentos</h3><ul class="list">${r.received.map((x, k) => `<li><div>${dt(x.date)} · ${esc(accName(x.accountId))}</div><b>${money(x.amount)}</b><button class="icon" data-act="rc-unreceive" data-id="${esc(id)}" data-k="${k}" aria-label="Desfazer">×</button></li>`).join('')}</ul>` : ''}
    ${!r.cancelled && r.remaining > 0 ? `<button class="btn ghost block danger-text" data-act="rc-cancel" data-id="${esc(id)}">Não vai ser reembolsado (vira gasto do casal)</button>` : ''}`);
}
async function cancelReceivable(id) {
  const r = S.get(id); if (!r) return;
  if (!(await confirmBox('Este valor deixa de ser reembolsável e passa a contar como gasto do casal. Continuar?', 'Sim, virar gasto do casal'))) return;
  S.put({ ...r, cancelled: true, cancelledAt: today(), notes: `${r.notes || ''} Cancelado em ${br(today())}.`.trim() });
  if (r.sourceTx) {
    const t = S.get(r.sourceTx);
    if (t) S.put({ ...t, splits: splitsOf(t).map((s) => (REEMBOLSAVEL.has(s.resp) ? { ...s, resp: 'casal', was: s.resp } : s)), cat: undefined, resp: undefined, notes: `${t.notes || ''} Reembolso cancelado em ${br(today())}.`.trim() });
  }
  if (r.sourcePlan) { const p = S.get(r.sourcePlan); if (p) S.put({ ...p, resp: 'casal', notes: `${p.notes || ''} Reembolso cancelado em ${br(today())}.`.trim() }); }
  closeModal(); toast('Reclassificado como gasto do casal');
}
function viewAnual() {
  const y = st.year || '2027';
  const rows = eng().annual(monthsBetween(`${y}-01`, `${y}-12`), { scenario: st.scenario });
  const sum = rows.reduce((a, r) => ({ renda: a.renda + r.renda, base: a.base + r.base, parcelas: a.parcelas + r.parcelas, impostos: a.impostos + r.impostos, margem: a.margem + r.margem }), { renda: 0, base: 0, parcelas: 0, impostos: 0, margem: 0 });
  const k = (c) => esc((c / 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 }));
  return `<section class="card"><div class="h2row"><h2>Projeção ${esc(y)}</h2><span><button class="icon" data-act="year" data-d="-1">‹</button><button class="icon" data-act="year" data-d="1">›</button></span></div>
    <div class="tablewrap"><table class="t"><thead><tr><th>Mês</th><th>Renda</th><th>Base</th><th>Parc.</th><th>Imp.</th><th>Margem</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td>${esc(monthName(r.month, true))}</td><td>${k(r.renda)}</td><td>${k(r.base)}</td><td>${k(r.parcelas)}</td><td>${k(r.impostos)}</td><td class="${r.margem < 0 ? 'neg' : 'pos'}">${k(r.margem)}</td></tr>`).join('')}
    <tr class="sum"><td>Total</td><td>${k(sum.renda)}</td><td>${k(sum.base)}</td><td>${k(sum.parcelas)}</td><td>${k(sum.impostos)}</td><td>${k(sum.margem)}</td></tr></tbody></table></div>
    <label class="check"><input type="checkbox" data-act="toggle-scenario" ${st.scenario ? 'checked' : ''}> Incluir cenários (retirada de R$ 3.000)</label>
    <p class="small muted">Margem teórica pelo mês de recebimento: renda − orçamento-base − parcelas − impostos. Não é saldo em conta e não é promessa de poupança. As diárias da Sônia entram no mês seguinte ao trabalho (fev a ago) e não há renda extra depois disso. Janeiro é o mês de transição: veja o fluxo de caixa. Para mudar uma linha, edite a categoria, a conta fixa ou o parcelamento.</p></section>`;
}

// ---------- PLANO DO ANO ----------
function viewPlano() {
  const e = eng(), t = today(), cur = ym(t);
  const pms = S.all('planmonth').sort((x, y) => x.month.localeCompare(y.month));
  if (!pms.length) return header('Plano') + `<section class="card">${empty('Nenhum plano mensal ainda.')}<button class="btn ghost block" data-act="pm-new">+ Criar plano</button></section>`;
  const months = pms.map((p) => p.month);
  if (!months.includes(st.pmonth)) st.pmonth = months.includes(cur) ? cur : months[0];
  const m = st.pmonth, pm = pms.find((p) => p.month === m);
  const proj = e.reserveProjection(months, pms);
  const a = e.annual([m])[0];
  const aportes = (pm.aportes || []).filter((x) => x.amount);
  const apTotal = aportes.reduce((s, x) => s + x.amount, 0);
  const sobra = m === cur ? e.projection(today(), addDays(addMonths(m, 1) + '-01', -1)).end : a.margem;
  const done = pm.steps.filter((s) => s.done).length;
  const pct = pm.steps.length ? Math.round((done / pm.steps.length) * 100) : 0;
  const goals = S.all('goal').filter((g) => g.kind === 'reserva' && g.accountId && g.target);
  const res = S.all('account').filter((x) => x.type === 'reserva');
  let retirada = '';
  if (pm.steps.some((s) => s.icon === 'saque')) {
    const fl = e.projection(m + '-01', addDays(addMonths(m, 1) + '-01', -1), { scenario: false });
    const ret = S.all('tx').filter((x) => x.recurrenceId === 'r_retirada' && x.status !== 'previsto').reduce((s, x) => s + x.amount, 0);
    const sug = Math.min(300000, Math.ceil(fl.capitalNeeded / 10000) * 10000);
    retirada = `<section class="card bigaction" style="--c:#4a7bd0">${chipIcon('🏦', '#4a7bd0', 48)}<div><small>Retirar da Arcana</small><div class="mid">${ret ? money0(ret) : money0(sug)}</div><small class="muted">${ret ? 'registrado ✓' : `só o necessário · teto R$ 3.000`}</small></div>${!ret ? `<button class="btn small primary" data-act="retirada-go" data-v="${sug}">Registrar</button>` : ''}</section>`;
  }
  return header('Plano') + monthPills('pmonth', months) + `
  <section class="card planhero">${donut(pct, '#3e9a5e', `<b>${done}/${pm.steps.length}</b>`, 78)}<div><h2>${esc(monthName(m))}</h2><small class="muted">${pct === 100 ? 'Mês concluído 🎉' : 'Marque o que já fez'}</small></div><button class="link" data-act="pm-edit" data-id="${esc(pm.id)}">editar</button></section>
  <div class="stats">
    <div class="stat" style="--c:#2a9d8f"><small>Entra</small><b>${money0(a.renda)}</b></div>
    <div class="stat" style="--c:${sobra < 0 ? '#d0533f' : '#3e9a5e'}"><small>${m === cur ? 'Fim do mês' : 'Sobra prevista'}</small><b class="${sobra < 0 ? 'neg' : ''}">${money0(sobra)}</b></div>
    <div class="stat" style="--c:#e8833a"><small>Guardar</small><b>${money0(apTotal)}</b></div>
  </div>
  ${retirada}
  <section class="card"><h2>O que fazer</h2><ul class="actions">${pm.steps.map((s) => `<li class="${s.done ? 'done' : ''}"><label>${chipIcon(STEP_ICON[s.icon] || '•', STEP_COLOR[s.icon] || '#8a8f94', 42)}<span>${esc(s.text)}</span><input type="checkbox" data-act="pm-step" data-id="${esc(pm.id)}" data-s="${esc(s.id)}" ${s.done ? 'checked' : ''} aria-label="Feito"><i class="tick"></i></label></li>`).join('')}</ul></section>
  ${aportes.length ? `<section class="card"><h2>Guardar este mês</h2>${aportes.map((x) => { const r = S.get(x.accountId); return `<div class="aprow">${chipIcon(x.accountId === 'sofisa_impostos' ? '📄' : '🐷', x.accountId === 'sofisa_bebe' ? '#8f73e0' : x.accountId === 'sofisa_impostos' ? '#5560c8' : '#e8833a', 36)}<span>${esc((r?.name || '').replace('Sofisa — ', 'Reserva '))}</span><b>${money0(x.amount)}</b></div>`; }).join('')}${m >= cur ? `<button class="btn small block ghost" data-act="pm-aporte" data-id="${esc(pm.id)}">Já guardei: registrar</button>` : ''}</section>` : ''}
  <section class="card"><h2>Reservas no fim do mês</h2>${res.map((r) => { const g = goals.filter((x) => x.accountId === r.id && (!x.deadline || x.deadline >= m + '-01')).sort((x, y) => (x.deadline || '').localeCompare(y.deadline || ''))[0]; const v = proj[m]?.[r.id] ?? 0; const p = g ? Math.round((v / g.target) * 100) : 0; const col = r.id === 'sofisa_bebe' ? '#8f73e0' : r.id === 'sofisa_impostos' ? '#5560c8' : '#e8833a'; return `<div class="goalbar"><div class="kv"><span>${r.id === 'sofisa_bebe' ? '👶' : r.id === 'sofisa_impostos' ? '📄' : '🛟'} ${esc(r.name.replace('Sofisa — ', ''))}</span><b>${money0(v)}</b></div><div class="gbar" style="--c:${col}"><span style="width:${Math.min(100, p)}%"></span></div>${g ? `<small class="muted">meta ${money0(g.target)} em ${esc(monthName(ym(g.deadline), true))} · ${p}%</small>` : ''}</div>`; }).join('')}</section>
  <div class="row-btns"><button class="link" data-act="go-sub" data-v="anual">projeção do ano</button><button class="link" data-act="go-sub" data-v="fluxo">fluxo de caixa</button></div>`;
}
// ---------- CARTÕES ----------
function viewCartoesTab() {
  const e = eng(), t = today();
  const cards = S.all('card');
  if (!st.cardSel || !S.get(st.cardSel)) st.cardSel = cards[0]?.id;
  const c = S.get(st.cardSel); if (!c) return header('Cartões') + empty('Nenhum cartão.');
  const cur = invoiceMonthFor(c, t);
  const months = [-1, 0, 1, 2, 3].map((k) => addMonths(cur, k));
  if (!st.cardMonth || !months.includes(st.cardMonth)) {
    st.cardMonth = [addMonths(cur, -1), cur].find((mm) => e.invoice(c.id, mm).open > 0) || cur;
  }
  const i = e.invoice(c.id, st.cardMonth);
  const used = e.cardUsed(c.id);
  const statusTone = { paga: 'ok', vencida: 'over', fechada: 'warn', parcial: 'warn' }[i.status] || '';
  const byCat = {};
  for (const x of i.items) { const cat = x.kind === 'tx' ? splitsOf(x.tx)[0].cat : x.kind === 'parcela' ? x.plan.cat : x.rec.cat; (byCat[cat] ||= []).push(x); }
  const plans = S.all('plan').filter((p) => p.cardId === c.id && planInstallments(p).some((k) => k.month >= cur));
  return header('Cartões') + `<div class="cardsel" data-scroll>${cards.map((k) => `<button class="ccard sm ${k.id === c.id ? 'on' : ''}" data-act="sel-card" data-id="${esc(k.id)}" style="--c:${cardColor(k)};--i:${cardInk(k)}"><b>${esc(k.name.replace(' (terceiro)', ''))}</b></button>`).join('')}</div>
  <section class="card bank" style="--c:${cardColor(c)};--i:${cardInk(c)}">
    <div class="h2row"><b>${esc(c.name)}</b><button class="link inv" data-act="edit-card" data-id="${esc(c.id)}">ajustar</button></div>
    <small>Fatura de ${esc(monthName(st.cardMonth, true))}</small>
    <div class="big">${money(i.amount)}</div>
    <div class="row-btns"><span class="badge ${statusTone}">${esc(i.status)}</span><small>${i.close ? `fecha ${esc(br(i.close).slice(0, 5))} · ` : ''}vence ${esc(br(i.due).slice(0, 5))}</small></div>
    ${c.limit ? `<div class="limbar"><span style="width:${Math.min(100, Math.round((used / c.limit) * 100))}%"></span></div><small>limite livre ${money0(c.limit - used)} de ${money0(c.limit)}</small>` : ''}
  </section>
  ${monthPills('cardMonth', months)}
  <div class="row-btns"><button class="btn primary" data-act="invoice" data-card="${esc(c.id)}" data-m="${st.cardMonth}">${i.open > 0 ? `Pagar ${money(i.open)}` : 'Detalhes da fatura'}</button>${i.confirmed != null ? `<small class="muted">total conferido</small>` : `<small class="muted">ainda pode mudar</small>`}</div>
  <section class="card"><h2>O que tem nesta fatura</h2>
    ${Object.keys(byCat).length ? Object.entries(byCat).map(([cat, list]) => { const cc = eng().catById[cat]; const l = catLook(cc); const sum = list.reduce((s, x) => s + x.amount, 0); return `<details class="catgrp"><summary>${chipIcon(l.icon, l.color, 32)}<span>${esc(cc?.name || cat)} <small class="muted">${list.length}</small></span><b>${money(sum)}</b></summary><ul class="list">${list.map((x) => x.kind === 'tx' ? `<li data-act="edit-tx" data-id="${esc(x.tx.id)}"><div>${esc(x.tx.desc || '—')}<br><small class="muted">${dt(x.tx.date)}${REEMBOLSAVEL.has(splitsOf(x.tx)[0].resp) ? ' · reembolsável' : ''}</small></div><b>${money(x.amount)}</b></li>` : x.kind === 'parcela' ? `<li><div>${esc(x.plan.desc)}<br><small class="muted">parcela ${x.n}</small></div><b>${money(x.amount)}</b></li>` : `<li class="plan"><div>${esc(x.rec.desc)}<br><small class="muted">previsto</small></div><b>${money(x.amount)}</b></li>`).join('')}</ul></details>`; }).join('') : empty(i.confirmed != null ? 'Total conferido antes do app. Os itens novos aparecem aqui.' : 'Nada nesta fatura ainda.')}
    ${i.confirmed != null && i.computed !== i.confirmed ? `<small class="muted">${money(i.confirmed - i.computed)} são compras de antes do app.</small>` : ''}
  </section>
  ${plans.length ? `<section class="card"><h2>Parcelados</h2><ul class="plist">${plans.map((p) => { const inst = planInstallments(p); const left = inst.filter((k) => k.month >= cur).length; const pctDone = Math.round(((inst.length - left) / inst.length) * 100); return `<li data-act="edit-plan" data-id="${esc(p.id)}"><div><b>${esc(p.desc)}</b><div class="gbar" style="--c:${cardColor(c)}"><span style="width:${pctDone}%"></span></div><small class="muted">faltam ${left}× ${esc(fmt(p.parcel))} · até ${esc(monthName(inst[inst.length - 1].month, true))}</small></div><b>${money(planRemaining(p, addMonths(cur, -1)))}</b></li>`; }).join('')}</ul></section>` : ''}`;
}
function pmModal(id) {
  const pm = id ? S.get(id) : null;
  const m = pm?.month || addMonths(S.all('planmonth').map((x) => x.month).sort().pop() || ym(today()), pm ? 0 : 1);
  const res = S.all('account').filter((a) => a.type === 'reserva');
  openModal(`<h2>Plano de ${esc(monthName(m))}</h2><form data-form="pm" data-id="${esc(pm?.id || 'pm_' + m)}" data-m="${m}">
    ${field({ name: 'steps', label: 'Passos do mês (um por linha)', type: 'textarea', value: (pm?.steps || []).map((s) => s.text).join('\n'), attrs: 'rows="7"' })}
    ${res.map((r) => field({ name: 'ap_' + r.id, label: `Guardar em ${r.name}`, type: 'money', value: (pm?.aportes || []).find((x) => x.accountId === r.id)?.amount ?? null })).join('')}
    <button class="btn primary block">Salvar</button></form>
    ${pm ? `<button class="btn ghost block danger-text" data-act="del" data-id="${esc(pm.id)}">Excluir este mês do plano</button>` : ''}`);
}

// ---------- MAIS ----------
const MAIS = [['receber', 'A receber (reembolsos)'], ['fluxo', 'Fluxo de caixa dia a dia'], ['anual', 'Projeção do ano'], ['reservas', 'Reservas e metas'], ['bebe', 'Bebê e enxoval'], ['relatorios', 'Relatórios'], ['lancamentos', 'Todos os lançamentos'], ['recorrencias', 'Contas fixas e rendas'], ['categorias', 'Categorias'], ['contas', 'Contas e cartões'], ['importar', 'Importar extrato ou fatura (CSV/OFX)'], ['backup', 'Exportar e backup'], ['config', 'Configurações'], ['ajuda', 'Como usar']];
function viewMais() {
  if (S.isEmpty() && !st.sub) return header('Mais') + viewSetup();
  if (!st.sub) return header('Mais') + `<section class="card menu">${MAIS.map(([id, l]) => `<button data-act="sub" data-v="${id}">${esc(l)}<span>›</span></button>`).join('')}</section>`;
  const t = MAIS.find((x) => x[0] === st.sub)?.[1] || '';
  const v = { receber: viewReceber, fluxo: viewFluxo, anual: viewAnual, reservas: viewReservas, bebe: viewBebe, relatorios: viewRelatorios, lancamentos: viewLancamentos, recorrencias: viewRecorrencias, categorias: viewCategorias, contas: viewContas, importar: viewImportar, backup: viewBackup, config: viewConfig, ajuda: viewAjuda }[st.sub];
  return header(t, true) + (v ? v() : '');
}
function viewReservas() {
  const e = eng();
  const res = S.all('account').filter((a) => a.type === 'reserva');
  return `<section class="card"><h2>Reservas</h2>${res.map((a) => `<div class="brow"><div class="kv"><span>${esc(a.name)}</span><b>${money(e.accountBalance(a.id))}</b></div><small class="muted">Liquidez: ${esc(a.liquidity || '—')}</small>
      <div class="row-btns"><button class="btn small" data-act="aporte" data-id="${esc(a.id)}">Guardar</button><button class="btn small ghost" data-act="retirada" data-id="${esc(a.id)}">Retirar</button></div></div>`).join('')}
    <small class="muted">Guardar e retirar são transferências: não contam como gasto. Para pagar algo direto da reserva, lance a despesa com pagamento pela reserva.</small></section>
  <section class="card"><h2>Metas</h2>${S.all('goal').map((g) => `<div data-act="edit-goal" data-id="${esc(g.id)}">${g.target ? goalRow(g) : `<div class="brow"><div class="kv"><span>${esc(g.name)}</span><b>a definir</b></div><small class="muted">${esc(g.notes || '')}</small></div>`}</div>`).join('')}
  <button class="btn ghost block" data-act="new-goal">+ Nova meta</button></section>`;
}
function goalModal(id) {
  const g = id ? S.get(id) : { rt: 'goal', id: S.uid('g'), kind: 'reserva', name: '', target: 0 };
  openModal(`<h2>${id ? 'Editar meta' : 'Nova meta'}</h2><form data-form="goal" data-id="${esc(g.id)}">
    ${field({ name: 'name', label: 'Nome', value: g.name, required: true })}
    ${field({ name: 'kind', label: 'Tipo', type: 'select', value: g.kind, options: [['reserva', 'Juntar dinheiro numa reserva'], ['categoria', 'Limite de gasto num período']] })}
    ${field({ name: 'target', label: 'Valor da meta', type: 'money', value: g.target })}
    ${field({ name: 'accountId', label: 'Reserva', type: 'select', value: g.accountId || '', options: [['', '—'], ...S.all('account').filter((a) => a.type === 'reserva').map((a) => [a.id, a.name])] })}
    ${field({ name: 'cat', label: 'Categoria (para limite de gasto)', type: 'select', value: g.cat || '', options: catOptions(true) })}
    ${field({ name: 'start', label: 'Início', type: 'date', value: g.start || '' })}
    ${field({ name: 'deadline', label: 'Prazo', type: 'date', value: g.deadline || '' })}
    ${field({ name: 'notes', label: 'Observação', type: 'textarea', value: g.notes || '' })}
    <button class="btn primary block">Salvar</button></form>
    ${id ? `<button class="btn ghost block danger-text" data-act="del" data-id="${esc(id)}">Excluir meta</button>` : ''}`);
}
function viewBebe() {
  const e = eng();
  const items = S.all('baby').sort((a, b) => (a.group || '').localeCompare(b.group || '') || a.name.localeCompare(b.name) || (a.size || '').localeCompare(b.size || ''));
  const missing = (i) => (i.need == null ? 0 : Math.max(0, i.need - (i.have || 0)));
  const faltando = items.filter((i) => missing(i) > 0);
  const essenciais = faltando.filter((i) => i.priority === 'Essencial');
  const priced = faltando.filter((i) => i.est != null);
  const restEst = priced.reduce((s, i) => s + i.est * missing(i), 0);
  const babyCats = ['enxoval', 'fraldas', 'bebe_roupas', 'bebe_higiene', 'bebe_saude', 'bebe_fotos', 'pos_parto', 'roupas_gestacao'];
  let spent = 0; for (const t of S.all('tx')) if (t.status !== 'previsto' && t.type !== 'transferencia') for (const sp of splitsOf(t)) if (babyCats.includes(sp.cat) && !REEMBOLSAVEL.has(sp.resp)) spent += (t.type === 'estorno' ? -1 : t.type === 'despesa' ? 1 : 0) * sp.amount;
  const verbas = settings().babyBudget || [];
  const totalVerba = verbas.reduce((s, v) => s + v.v, 0);
  const g = S.get('g_bebe'); const gp = g ? e.goalProgress(g) : null;
  const f = st.babyFilter;
  const shown = items.filter((i) => f === 'todos' || (f === 'faltando' && missing(i) > 0) || (f === 'essenciais' && missing(i) > 0 && i.priority === 'Essencial'));
  const groups = {}; for (const i of shown) (groups[i.group] ||= []).push(i);
  const unsafe = (n) => /ninho|travesseiro|protetor|kit berço/i.test(n);
  return `<section class="card">
    ${gp ? `<div class="kv"><span>Preparação do bebê</span><b>${gp.pct}%</b></div>${bar(gp.pct, 'goal')}<small class="muted">Reserva ${money(gp.balance)} + compras ${money(gp.eligible)} = ${money(gp.current)} de ${money(gp.target)} · faltam ${money(gp.missing)}${gp.perMonth ? ` (${money(gp.perMonth)}/mês)` : ''}</small>` : ''}
    <div class="kv"><span>Verba total proposta</span><b>${money(totalVerba)}</b></div>
    <div class="kv"><span>Já gasto com bebê e gestação</span><b>${money(spent)}</b></div>
    <div class="kv"><span>Itens faltando</span><b>${faltando.length} (${essenciais.length} essenciais)</b></div>
    <div class="kv"><span>Custo estimado do que falta</span><b>${priced.length ? money(restEst) : '—'}</b></div>
    <small class="muted">${faltando.length - priced.length} itens faltando ainda não têm preço. Toque num item para pôr o preço.</small>
  </section>
  <details class="card"><summary><b>Verbas propostas (não são cotações)</b></summary><ul class="list">${verbas.map((v) => `<li><div>${esc(v.name)}</div><b>${money(v.v)}</b></li>`).join('')}</ul>
    <p class="small muted">Priorizar RN/P, sono seguro, transporte e higiene. Carrinho é condicional. Reserva pós-parto adicional R$ 2.000.</p></details>
  <div class="seg">${[['faltando', 'Faltando'], ['essenciais', 'Essenciais'], ['todos', 'Todos']].map(([v, l]) => `<button class="${f === v ? 'on' : ''}" data-act="baby-filter" data-v="${v}">${l}</button>`).join('')}</div>
  ${Object.entries(groups).map(([gname, list]) => `<section class="card"><h2>${esc(gname)}</h2><ul class="list">${list.map((i) => `<li data-act="baby" data-id="${esc(i.id)}"><div><b>${esc(i.name)}</b> ${i.size ? badge(i.size) : ''} ${i.priority === 'Essencial' ? badge('essencial', 'warn') : ''} ${unsafe(i.name) ? badge('não usar no sono', 'over') : ''}<br><small class="muted">tem ${i.have || 0}${i.need != null ? ` de ${i.need}` : ''}${i.est != null ? ` · ${fmt(i.est)} cada` : ''}</small></div><b>${missing(i) ? `falta ${missing(i)}` : '✓'}</b></li>`).join('')}</ul></section>`).join('') || empty('Nenhum item.')}
  <button class="btn ghost block" data-act="baby-new">+ Novo item</button>
  <p class="small muted">Lista copiada do Notion (Enxoval — Compras). O Notion não é alterado pelo app.</p>`;
}
function babyModal(id) {
  const i = id ? S.get(id) : { rt: 'baby', id: S.uid('b'), name: '', group: 'Roupas', need: 1, have: 0, priority: 'Essencial' };
  const groups = [...new Set(S.all('baby').map((x) => x.group))];
  openModal(`<h2>${esc(i.name || 'Novo item')}</h2>${i.obs ? `<p class="muted">${esc(i.obs)}</p>` : ''}
    ${/ninho|travesseiro|protetor/i.test(i.name) ? '<p class="alert warn">O planejamento pede para não comprar ninho, protetores ou travesseiros para o bebê dormir.</p>' : ''}
    <form data-form="baby" data-id="${esc(i.id)}" class="noautofocus">
    ${field({ name: 'name', label: 'Item', value: i.name, required: true })}
    ${field({ name: 'group', label: 'Categoria', type: 'select', value: i.group, options: groups.map((x) => [x, x]) })}
    ${field({ name: 'size', label: 'Tamanho', type: 'select', value: i.size || '', options: [['', '—'], ['RN', 'RN'], ['P', 'P'], ['M', 'M'], ['G', 'G'], ['Único', 'Único']] })}
    <div class="grid2">${field({ name: 'need', label: 'Precisa', type: 'number', value: i.need ?? '' })}${field({ name: 'have', label: 'Já tem', type: 'number', value: i.have ?? 0 })}</div>
    ${field({ name: 'est', label: 'Preço estimado (cada)', type: 'money', value: i.est })}
    ${field({ name: 'priority', label: 'Prioridade', type: 'select', value: i.priority || '', options: [['', '—'], ['Essencial', 'Essencial'], ['Desejável', 'Desejável'], ['Extra', 'Extra']] })}
    <button class="btn primary block">Salvar</button></form>
    <button class="btn ghost block" data-act="baby-buy" data-id="${esc(i.id)}">Registrar compra deste item</button>`);
}
function viewRelatorios() {
  const e = eng(); const end = st.month; const months = monthsBetween(addMonths(end, -5), end);
  const byM = months.map((m) => ({ m, lines: e.consumoLines(m) }));
  const groupTotals = {};
  for (const { m, lines } of byM) for (const l of lines) { const g = e.catById[l.cat]?.group || 'Outros'; (groupTotals[g] ||= {})[m] = ((groupTotals[g] ||= {})[m] || 0) + l.amount; }
  const cur = byM[byM.length - 1].lines, prev = byM[byM.length - 2]?.lines || [];
  const total = (ls) => ls.reduce((s, l) => s + l.amount, 0);
  const merch = {};
  for (const { lines } of byM) for (const l of lines) if (l.tx) { const k = normMerchant(l.tx.desc) || '—'; const o = (merch[k] ||= { name: l.tx.desc, n: 0, sum: 0 }); o.n++; o.sum += l.amount; }
  const top = Object.values(merch).sort((a, b) => b.sum - a.sum).slice(0, 12);
  const small = cur.filter((l) => l.tx && l.amount > 0 && l.amount < 3000);
  const byResp = {}; for (const l of e.consumoLines(end, { includeReimbursable: true })) byResp[l.resp] = (byResp[l.resp] || 0) + l.amount;
  const max = Math.max(1, ...Object.values(groupTotals).flatMap((o) => Object.values(o)));
  const alim = (ls) => ls.filter((l) => ['mercado', 'lanches'].includes(l.cat)).reduce((s, l) => s + l.amount, 0);
  return monthNav() + `
  <section class="card"><div class="kv"><span>Consumo em ${esc(monthName(end, true))}</span><b>${money(total(cur))}</b></div><div class="kv muted"><span>Mês anterior</span><b>${money(total(prev))}</b></div>
    <div class="kv"><span>Alimentação (mercado + fora)</span><b>${money(alim(cur))}</b></div><small class="muted">Meta combinada R$ 1.900. Inclui parcelas de cartão no mês da fatura; não inclui reembolsáveis.</small></section>
  <section class="card"><h2>Por grupo (últimos 6 meses)</h2>${Object.entries(groupTotals).sort((a, b) => (b[1][end] || 0) - (a[1][end] || 0)).map(([g, o]) => `<div class="brow"><div class="kv"><span>${esc(g)}</span><b>${money(o[end] || 0)}</b></div><div class="spark">${months.map((m) => `<span title="${esc(monthName(m, true))}: ${esc(fmt(o[m] || 0))}" style="height:${Math.round(((o[m] || 0) / max) * 100)}%"></span>`).join('')}</div></div>`).join('') || empty('Sem gastos ainda.')}</section>
  <section class="card"><h2>Onde mais gastam (6 meses)</h2><ul class="list">${top.map((x) => `<li><div><b>${esc(x.name)}</b><br><small class="muted">${x.n}× · média ${money(Math.round(x.sum / x.n))}</small></div><b>${money(x.sum)}</b></li>`).join('') || '<li class="muted">—</li>'}</ul></section>
  <section class="card"><h2>Compras pequenas no mês (até R$ 30)</h2><div class="kv"><span>${small.length} compras</span><b>${money(total(small))}</b></div></section>
  <section class="card"><h2>Por responsável no mês</h2>${Object.entries(byResp).map(([k, v]) => `<div class="kv"><span>${esc(PESSOAS_RESP[k] || k)}</span><b>${money(v)}</b></div>`).join('') || empty('—')}</section>
  <button class="btn ghost block" data-act="export-month">Exportar este mês (CSV)</button>`;
}
function viewLancamentos() {
  const f = st.filters; const q = normMerchant(f.q || '');
  let list = S.all('tx').filter((t) => (!f.m || ym(t.date) === f.m) && (!q || normMerchant(t.desc).includes(q)) && (!f.resp || splitsOf(t).some((s) => s.resp === f.resp)) && (!f.pay || ('card:' + t.cardId) === f.pay || ('acc:' + t.accountId) === f.pay) && (!f.by || who(t.createdBy) === f.by));
  list = list.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  return `<form class="card filters" data-form="filters">
    <div class="grid2">${field({ name: 'q', label: 'Buscar', value: f.q || '' })}${field({ name: 'm', label: 'Mês', type: 'month', value: f.m ?? st.month })}</div>
    <div class="grid2">${field({ name: 'resp', label: 'Responsável', type: 'select', value: f.resp || '', options: [['', 'Todos'], ...respOptions()] })}${field({ name: 'by', label: 'Lançado por', type: 'select', value: f.by || '', options: [['', 'Qualquer uma'], ['Jéssie', 'Jéssie'], ['Sônia', 'Sônia']] })}</div>
    ${field({ name: 'pay', label: 'Conta ou cartão', type: 'select', value: f.pay || '', options: [['', 'Todos'], ...payOptions()] })}
    <button class="btn small">Filtrar</button></form>
  <section class="card"><ul class="list">${list.slice(0, 300).map((t) => `<li data-act="edit-tx" data-id="${esc(t.id)}"><div><b>${esc(t.desc || ({ transferencia: 'Transferência', receita: 'Receita' }[t.type] || '—'))}</b> ${t.status === 'previsto' ? badge('previsto') : ''}${t.type === 'estorno' ? badge('estorno') : ''}<br><small class="muted">${dt(t.date)} · ${esc(t.cardId ? S.get(t.cardId)?.name : accName(t.accountId))} · ${esc(splitsOf(t).map((s) => eng().catById[s.cat]?.name || '').filter(Boolean).join(' + ') || t.type)}${who(t.createdBy) ? ' · ' + esc(who(t.createdBy)) : ''}</small></div><b class="${['receita', 'estorno'].includes(t.type) ? 'pos' : ''}">${money(t.amount)}</b></li>`).join('') || '<li class="muted">Nenhum lançamento.</li>'}</ul></section>`;
}
function viewRecorrencias() {
  const list = S.all('recurrence').sort((a, b) => (a.kind > b.kind ? -1 : 1) || a.desc.localeCompare(b.desc));
  const rowr = (r) => `<li data-act="edit-rec" data-id="${esc(r.id)}"><div><b>${esc(r.desc)}</b> ${r.scenario ? badge('cenário') : ''}${r.estimate ? badge('estimativa') : ''}${!r.start ? badge('mês a definir', 'warn') : ''}<br><small class="muted">${esc(dayLabel(r.day))}${r.dayEstimate ? ' (a confirmar)' : ''} · ${esc(r.cardId ? S.get(r.cardId)?.name : accName(r.accountId))} · ${r.start ? esc(monthName(r.start, true)) : '?'}${r.end ? ' a ' + esc(monthName(r.end, true)) : ' em diante'}</small></div><b>${r.fillBudget ? 'mesada' : money(r.amount)}</b></li>`;
  return `<section class="card"><h2>Rendas</h2><ul class="list">${list.filter((r) => r.kind === 'receita').map(rowr).join('')}</ul></section>
    <section class="card"><h2>Contas fixas</h2><ul class="list">${list.filter((r) => r.kind === 'despesa').map(rowr).join('')}</ul></section>
    <button class="btn ghost block" data-act="new-rec">+ Nova conta fixa ou renda</button>
    <p class="small muted">Os dias marcados "a confirmar" foram postos no dia 10 até vocês ajustarem.</p>`;
}
function recModal(id) {
  const r = id ? S.get(id) : { rt: 'recurrence', id: S.uid('r'), kind: 'despesa', desc: '', amount: 0, day: 10, start: ym(today()), accountId: 'caixa', resp: 'casal', every: 1 };
  const pay = r.cardId ? 'card:' + r.cardId : 'acc:' + (r.accountId || 'caixa');
  openModal(`<h2>${id ? 'Editar' : 'Nova'} conta fixa / renda</h2>${r.notes ? `<p class="muted">${esc(r.notes)}</p>` : ''}<form data-form="rec" data-id="${esc(r.id)}">
    ${field({ name: 'kind', label: 'Tipo', type: 'select', value: r.kind, options: [['despesa', 'Conta / despesa'], ['receita', 'Renda / entrada']] })}
    ${field({ name: 'desc', label: 'Nome', value: r.desc, required: true })}
    ${r.fillBudget ? '<p class="small muted">O valor da mesada vem do limite da categoria (menos o que já caiu no cartão).</p>' : field({ name: 'amount', label: 'Valor', type: 'money', value: r.amount })}
    ${field({ name: 'cat', label: 'Categoria', type: 'select', value: r.cat || '', options: catOptions(true) })}
    ${field({ name: 'pay', label: 'Pagamento', type: 'select', value: pay, options: payOptions() })}
    ${field({ name: 'day', label: 'Dia', type: 'select', value: String(r.day), options: [['du5', '5º dia útil'], ['du1', '1º dia útil'], ['ultimo', 'Último dia'], ...Array.from({ length: 31 }, (_, i) => [String(i + 1), `Dia ${i + 1}`])] })}
    ${field({ name: 'dayEstimate', label: 'Dia ainda a confirmar', type: 'checkbox', value: r.dayEstimate })}
    <div class="grid2">${field({ name: 'start', label: 'Começa em', type: 'month', value: r.start || '' })}${field({ name: 'end', label: 'Termina em', type: 'month', value: r.end || '' })}</div>
    ${field({ name: 'every', label: 'A cada quantos meses', type: 'number', value: r.every || 1, attrs: 'min="1" max="12"' })}
    ${field({ name: 'match', label: 'Texto no extrato (para ligar sozinho na importação)', value: r.match || '' })}
    ${field({ name: 'estimate', label: 'Valor é estimativa', type: 'checkbox', value: r.estimate })}
    ${field({ name: 'tax', label: 'É imposto (aparece na coluna Impostos)', type: 'checkbox', value: r.tax })}
    ${field({ name: 'scenario', label: 'Só cenário (não confirmado)', type: 'checkbox', value: r.scenario })}
    <button class="btn primary block">Salvar</button></form>
    ${id ? `<button class="btn ghost block danger-text" data-act="del" data-id="${esc(id)}">Excluir</button>` : ''}`);
}
function recConfirm(recId, month) {
  const it = eng().recurrenceItems(month).find((i) => i.rec.id === recId); if (!it) return;
  const r = it.rec; const t = today();
  st.prefill = { type: r.kind === 'receita' ? 'receita' : 'despesa', amount: it.amount, desc: r.desc, cat: r.cat, resp: r.resp, accountId: r.accountId, cardId: r.cardId, date: it.date < t ? it.date : t, recurrenceId: r.id, recMonth: month };
  st.ltype = st.prefill.type; st.edit = null; st.splits = null; st.returnTo = st.tab; st.tab = 'lancar'; closeModal(); render(); window.scrollTo(0, 0);
}
function viewCategorias() {
  const m = ym(today());
  const groups = {}; for (const c of cats()) (groups[c.group || 'Outros'] ||= []).push(c);
  return Object.entries(groups).map(([g, list]) => `<section class="card"><h2>${esc(g)}</h2><ul class="list">${list.map((c) => `<li data-act="cat-detail" data-cat="${esc(c.id)}"><div>${esc(c.name)} ${c.base ? badge('base') : ''}</div><b>${limitFor(c, m) != null ? money(limitFor(c, m)) : '—'}</b></li>`).join('')}</ul></section>`).join('') + `<button class="btn ghost block" data-act="new-cat">+ Nova categoria</button>`;
}
function catModal(id) {
  const c = id ? S.get(id) : { rt: 'category', id: S.uid('c'), name: '', group: 'Outros', limits: [], base: false };
  const groups = [...new Set(S.all('category').map((x) => x.group))];
  openModal(`<h2>${id ? 'Editar categoria' : 'Nova categoria'}</h2><form data-form="cat" data-id="${esc(c.id)}">
    ${field({ name: 'name', label: 'Nome', value: c.name, required: true })}
    ${field({ name: 'group', label: 'Grupo', value: c.group, attrs: 'list="groups"' })}<datalist id="groups">${groups.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
    ${!id ? field({ name: 'limit', label: 'Limite mensal (opcional)', type: 'money', value: null }) : ''}
    ${field({ name: 'base', label: 'Faz parte do orçamento-base mensal', type: 'checkbox', value: c.base })}
    ${field({ name: 'estimate', label: 'Limite é estimativa', type: 'checkbox', value: c.estimate })}
    <button class="btn primary block">Salvar</button></form>`);
}
function viewContas() {
  const e = eng();
  return `<section class="card"><h2>Contas</h2><ul class="list">${S.all('account').map((a) => `<li data-act="edit-acc" data-id="${esc(a.id)}"><div><b>${esc(a.name)}</b><br><small class="muted">${esc({ caixa: 'caixa do casal', corrente: 'conta corrente', reserva: 'reserva' }[a.type] || a.type)} · saldo inicial ${fmt(a.opening || 0)} em ${br(a.openingDate)}</small></div><b>${money(e.accountBalance(a.id))}</b></li>`).join('')}</ul>
    <button class="btn ghost block" data-act="new-acc">+ Nova conta ou reserva</button></section>
    <section class="card"><h2>Cartões</h2><ul class="list">${S.all('card').map((c) => `<li data-act="edit-card" data-id="${esc(c.id)}"><div><b>${esc(c.name)}</b><br><small class="muted">${c.closeDay ? `fecha ${c.closeDay} · ` : ''}vence ${c.dueDay}</small></div><b>${c.limit ? money(c.limit) : ''}</b></li>`).join('')}</ul>
    <button class="btn ghost block" data-act="new-card">+ Novo cartão</button></section>
    <p class="small muted">O app nunca guarda número de cartão, senha ou acesso a banco.</p>`;
}
function accModal(id) {
  const a = id ? S.get(id) : { rt: 'account', id: S.uid('a'), name: '', type: 'corrente', opening: 0, openingDate: today() };
  openModal(`<h2>${id ? 'Editar conta' : 'Nova conta'}</h2><form data-form="acc" data-id="${esc(a.id)}">
    ${field({ name: 'name', label: 'Nome', value: a.name, required: true })}
    ${field({ name: 'type', label: 'Tipo', type: 'select', value: a.type, options: [['caixa', 'Caixa do casal'], ['corrente', 'Conta corrente'], ['reserva', 'Reserva / investimento']] })}
    <div class="grid2">${field({ name: 'opening', label: 'Saldo inicial', type: 'money', value: a.opening })}${field({ name: 'openingDate', label: 'Em', type: 'date', value: a.openingDate })}</div>
    ${field({ name: 'liquidity', label: 'Liquidez', value: a.liquidity || '' })}
    ${field({ name: 'notes', label: 'Observação', type: 'textarea', value: a.notes || '' })}
    <button class="btn primary block">Salvar</button></form>`);
}
function cardModal(id) {
  const c = id ? S.get(id) : { rt: 'card', id: S.uid('k'), name: '', owner: 'casal', limit: 0, closeDay: 1, dueDay: 10, payAccount: 'caixa' };
  openModal(`<h2>${id ? 'Editar cartão' : 'Novo cartão'}</h2>${c.notes ? `<p class="muted">${esc(c.notes)}</p>` : ''}<form data-form="card" data-id="${esc(c.id)}">
    ${field({ name: 'name', label: 'Nome', value: c.name, required: true })}
    ${field({ name: 'owner', label: 'De quem', type: 'select', value: c.owner, options: [['casal', 'Do casal'], ['terceiro', 'De outra pessoa']] })}
    ${field({ name: 'limit', label: 'Limite', type: 'money', value: c.limit })}
    <div class="grid2">${field({ name: 'closeDay', label: 'Fecha dia', type: 'number', value: c.closeDay ?? '', attrs: 'min="1" max="31"' })}${field({ name: 'dueDay', label: 'Vence dia', type: 'number', value: c.dueDay, attrs: 'min="1" max="31"' })}</div>
    ${field({ name: 'payAccount', label: 'Fatura paga com', type: 'select', value: c.payAccount || 'caixa', options: S.all('account').map((a) => [a.id, a.name]) })}
    <button class="btn primary block">Salvar</button></form>`);
}
function planModal(id) {
  const p = S.get(id); if (!p) return;
  openModal(`<h2>${esc(p.desc)}</h2><form data-form="plan" data-id="${esc(id)}">
    ${field({ name: 'desc', label: 'Descrição', value: p.desc })}
    <div class="grid2">${field({ name: 'parcel', label: 'Parcela', type: 'money', value: p.parcel })}${field({ name: 'count', label: 'Quantas restam', type: 'number', value: p.count })}</div>
    ${field({ name: 'firstMonth', label: 'Primeira fatura', type: 'month', value: p.firstMonth })}
    ${field({ name: 'cat', label: 'Categoria', type: 'select', value: p.cat, options: catOptions() })}
    ${field({ name: 'resp', label: 'Responsável', type: 'select', value: p.resp, options: respOptions() })}
    <p class="small muted">Total: ${money(p.total || p.parcel * p.count)} · cada parcela conta no mês da fatura.</p>
    <button class="btn primary block">Salvar</button></form>
    <button class="btn ghost block danger-text" data-act="del" data-id="${esc(id)}">Excluir parcelamento</button>`);
}

// ---------- IMPORTAÇÃO ----------
function viewImportar() {
  const rows = st.importRows;
  if (!rows) return `<section class="card"><p>Baixe o extrato ou a fatura no app do banco (Nubank e Inter exportam CSV ou OFX) e escolha o arquivo aqui. Nada é gravado antes da sua confirmação, e o que já foi importado não entra de novo.</p>
    <form data-form="import-file">
      ${field({ name: 'target', label: 'De onde é o arquivo?', type: 'select', value: 'card:nubank', options: payOptions() })}
      ${field({ name: 'invoiceMonth', label: 'Se for fatura de cartão: mês do vencimento', type: 'month', value: '' , hint: 'Deixe vazio para calcular pela data de cada compra.' })}
      <div class="field"><label for="f_file">Arquivo (.csv ou .ofx)</label><input id="f_file" type="file" name="file" accept=".csv,.ofx,.txt,text/csv"></div>
      <button class="btn primary block">Ver prévia</button></form></section>`;
  const sel = rows.filter((r) => r.on).length;
  return `<section class="card"><div class="kv"><span>${rows.length} linhas · ${sel} marcadas</span><button class="link" data-act="import-cancel">cancelar</button></div><small class="muted">Confira categoria e responsável. Desmarque o que não deve entrar.</small></section>
  <section class="card imp">${rows.map((r, i) => `<div class="improw ${r.on ? '' : 'off'}">
      <label class="check"><input type="checkbox" data-act="imp-on" data-i="${i}" ${r.on ? 'checked' : ''}> <b>${esc(r.desc)}</b></label>
      <div class="kv"><small class="muted">${dt(r.date)} · ${esc(r.typeLabel)}${r.parcel ? ` · parcela ${r.parcel.n}/${r.parcel.of}` : ''}</small><b>${money(r.value)}</b></div>
      ${r.flag ? `<small class="${r.flagTone}">${esc(r.flag)}</small>` : ''}
      ${r.type === 'despesa' || r.type === 'estorno' ? `<div class="grid2"><select data-act="imp-cat" data-i="${i}">${catOptions().map((g) => `<optgroup label="${esc(g.group)}">${g.items.map(([v, l]) => `<option value="${esc(v)}" ${v === r.cat ? 'selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>`).join('')}</select>
      <select data-act="imp-resp" data-i="${i}">${respOptions().map(([v, l]) => `<option value="${v}" ${v === r.resp ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>` : ''}
    </div>`).join('')}</section>
  <button class="btn primary block" data-act="import-go">Importar ${sel} lançamentos</button>`;
}
async function readImport(form) {
  const f = readForm(form); const file = form.elements.file.files[0]; if (!file) return toast('Escolha o arquivo');
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf); if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(buf);
  const [kind, id] = f.target.split(':'); const isCard = kind === 'card';
  const parsed = parseStatement(text, { cardMode: isCard });
  if (!parsed.length) return toast('Não encontrei lançamentos neste arquivo');
  const existing = new Set(S.all('tx').map((t) => t.importId).filter(Boolean));
  const manual = S.all('tx').filter((t) => !t.importId && (isCard ? t.cardId === id : t.accountId === id));
  const card = isCard ? S.get(id) : null;
  const occ = {};
  st.importRows = parsed.map((r) => {
    const k = r.date + r.value + r.desc; occ[k] = (occ[k] || 0) + 1;
    const iid = importId(f.target, r, occ[k] - 1);
    let type = r.outflow ? 'despesa' : isCard ? 'estorno' : 'receita'; let on = true, flag = '', flagTone = 'muted';
    if (!r.outflow && /pagamento|pgto|payment/i.test(r.desc) && isCard) { on = false; flag = 'Pagamento de fatura: registre na tela de cartões.'; }
    if (r.outflow && !isCard && /fatura|cart[aã]o/i.test(r.desc)) { on = false; flag = 'Parece pagamento de fatura: registre na tela de cartões para não contar duas vezes.'; }
    if (!isCard && /transf|pix/i.test(r.desc) && /sofisa|pr[oó]pria|mesma titularidade/i.test(r.desc)) { type = 'transferencia'; }
    let invoiceMonth = isCard ? f.invoiceMonth || null : null;
    let date = r.date;
    if (isCard && r.parcel && r.parcel.n > 1) {
      const plan = S.all('plan').find((p) => p.cardId === id && Math.abs(p.parcel - r.value) <= 5);
      if (plan) { on = false; flag = `Já está no parcelamento "${plan.desc}".`; }
      else { const im = invoiceMonth || invoiceMonthFor(card, todaySP()); invoiceMonth = im; date = addMonths(im, card.dueDay > card.closeDay ? 0 : -1) + '-01'; flag = 'Parcela de compra antiga: conta só no mês desta fatura.'; }
    }
    if (existing.has(iid)) { on = false; flag = 'Já importado antes.'; flagTone = 'neg'; }
    else if (manual.some((t) => t.amount === r.value && Math.abs(diffDays(t.date, r.date)) <= 3)) { on = false; flag = 'Possível duplicata de um lançamento feito à mão.'; flagTone = 'neg'; }
    const rec = S.all('recurrence').find((x) => x.match && normMerchant(r.desc).includes(x.match) && !eng().recLinks.has(`${x.id}|${ym(r.date)}`));
    return { ...r, date, iid, on, flag, flagTone, type, typeLabel: { despesa: 'gasto', estorno: 'estorno/crédito', receita: 'entrada', transferencia: 'transferência' }[type], cat: rec?.cat || suggestCat(r.desc) || 'outros', resp: rec?.resp || 'casal', recId: rec?.id, invoiceMonth, target: f.target };
  });
  render();
}
function doImport() {
  const rows = st.importRows.filter((r) => r.on);
  const list = rows.map((r) => {
    const [kind, id] = r.target.split(':');
    const t = { rt: 'tx', id: S.uid('t'), type: r.type, amount: r.value, desc: r.desc, date: r.date, cardId: kind === 'card' ? id : null, accountId: kind === 'acc' ? id : null, status: 'confirmado', origin: 'import', importId: r.iid, invoiceMonth: r.invoiceMonth || null };
    if (r.type === 'despesa' || r.type === 'estorno') { t.cat = r.cat; t.resp = r.resp; }
    if (r.type === 'transferencia') { t.toAccountId = null; }
    if (r.recId) { t.recurrenceId = r.recId; t.recMonth = ym(r.date); }
    if (r.parcel) t.notes = `Parcela ${r.parcel.n}/${r.parcel.of}`;
    return t;
  });
  S.putMany(list); list.forEach(syncReceivables);
  st.importRows = null; toast(`${list.length} lançamentos importados`); render();
}

// ---------- BACKUP / CONFIG / AJUDA ----------
function viewBackup() {
  return `<section class="card"><h2>Exportar</h2>
    <button class="btn block" data-act="export-json">Backup completo (JSON)</button>
    <button class="btn block ghost" data-act="export-csv">Lançamentos (CSV para planilha)</button>
    <small class="muted">Faça um backup por mês e guarde no Drive.</small></section>
  <section class="card"><h2>Restaurar backup</h2><form data-form="restore"><input type="file" name="file" accept=".json,application/json"><button class="btn ghost block">Restaurar</button></form>
    <small class="muted">Restaurar mistura o backup com os dados atuais (o mais recente de cada registro fica).</small></section>
`;
}
function viewConfig() {
  const s = settings(); const u = S.currentUser();
  return `<form class="card" data-form="settings">
    ${field({ name: 'notifications', label: 'Mostrar avisos na tela inicial', type: 'checkbox', value: s.notifications !== false })}
    <div class="grid2">${field({ name: 'a1', label: 'Avisar em (%)', type: 'number', value: s.alertPct?.[0] ?? 80 })}${field({ name: 'a2', label: 'Estourado em (%)', type: 'number', value: s.alertPct?.[1] ?? 100 })}</div>
    ${field({ name: 'dueDate', label: 'Mês previsto do nascimento', type: 'month', value: s.dueDate || '2027-08' })}
    <button class="btn primary block">Salvar</button></form>
  <section class="card"><h2>Conta</h2>${u ? `<p>Entrou como ${esc(u.email)}</p><button class="btn ghost block" data-act="change-pw">Trocar senha</button><button class="btn ghost block danger-text" data-act="logout">Sair deste aparelho</button>` : `<p>Modo local: os dados ficam só neste aparelho. Siga o LEIAME para ligar a sincronização.</p>`}
  <p class="small muted">Sincronização: ${esc(S.syncState().remote ? `ligada · ${S.syncState().pending} pendentes` : 'desligada')}</p></section>`;
}
function viewAjuda() {
  return `<section class="card prose">
  <h2>Rotina</h2><ol><li>Lançou na hora: valor, categoria, cartão ou Pix, e pronto.</li><li>Antes de comprar, olhe "Ainda posso gastar" no Início.</li><li>No dia do salário, toque em "Salário" no Início e confirme.</li><li>Pagou uma conta prevista? Toque nela e confirme o valor real.</li><li>Uma vez por mês, importe a fatura do Nubank e do Inter (CSV) e registre o pagamento da fatura em Planejar › Cartões.</li><li>Revisão semanal a duas: Orçamento e Fluxo de caixa.</li></ol>
  <h2>Regras que o app segue</h2><ul><li>Compra no crédito conta no mês da compra. A fatura paga depois só tira dinheiro da conta.</li><li>Parcelas antigas contam no mês de cada fatura.</li><li>Compras da Arcana ou de terceiros entram na fatura, mas viram "a receber" e não gastam o orçamento.</li><li>Mesada é o valor fixo de cada uma. Se algo pessoal cair no cartão, marque como mesada e o app desconta do valor a transferir.</li><li>Guardar na reserva é transferência, não gasto.</li><li>Reembolso só conta quando entra.</li></ul>
  <h2>Instalar no celular</h2><p>iPhone: abra no Safari › Compartilhar › Adicionar à Tela de Início. Android: Chrome › menu › Instalar app.</p></section>`;
}

// ---------- modais de movimento de reserva ----------
function reserveMove(id, dir) {
  const a = S.get(id);
  openModal(`<h2>${dir === 'in' ? 'Guardar em' : 'Retirar de'} ${esc(a.name)}</h2><form data-form="reserve" data-id="${esc(id)}" data-dir="${dir}">
    ${field({ name: 'amount', label: 'Valor', type: 'money', value: null, required: true })}
    ${field({ name: 'other', label: dir === 'in' ? 'Saiu de' : 'Foi para', type: 'select', value: 'caixa', options: S.all('account').filter((x) => x.id !== id).map((x) => [x.id, x.name]) })}
    ${field({ name: 'date', label: 'Data', type: 'date', value: today() })}
    <button class="btn primary block">Salvar</button></form>`);
}

// ---------- eventos ----------
function afterRender() {
  const form = $('form[data-form=tx]');
  if (form) {
    const pay = form.elements.pay, parc = form.querySelector('.parc'), desc = form.elements.desc, cat = form.elements.cat;
    const upd = () => {
      if (parc) parc.hidden = !(pay && pay.value.startsWith('card:'));
      const n = parseInt(form.elements.parcelas?.value || '1', 10), amt = toCents(form.elements.amount.value);
      const box = $('#parc-impact');
      if (box && n > 1 && amt > 0 && pay.value.startsWith('card:')) {
        const card = S.get(pay.value.split(':')[1]); const first = invoiceMonthFor(card, form.elements.date.value || today());
        box.innerHTML = `<p class="alert warn">${n}× de ${money(Math.floor(amt / n))} de ${esc(monthName(first, true))} a ${esc(monthName(addMonths(first, n - 1), true))}. Compromete ${money(amt)} dos próximos meses.</p>`;
      } else if (box) box.innerHTML = '';
      const sumEl = $('#split-sum');
      if (sumEl && st.splits) { const s = readSplits(form).reduce((a, x) => a + x.amount, 0); sumEl.textContent = `Soma ${fmt(s)} de ${fmt(amt)}`; sumEl.className = 'small ' + (s !== amt ? 'neg' : 'muted'); }
    };
    form.addEventListener('input', upd); form.addEventListener('change', (ev) => {
      if (ev.target.name === 'resp') { const d = form.querySelector('.debtor'); if (d) d.hidden = !REEMBOLSAVEL.has(ev.target.value); }
      upd();
    });
    if (desc && cat) desc.addEventListener('change', () => { if (!cat.value) { const s = suggestCat(desc.value); if (s) { cat.value = s; form.querySelectorAll('[data-act=pick-cat]').forEach((b) => b.classList.toggle('on', b.dataset.cat === s)); } } });
    upd();
  }
}

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, d = el.dataset;
  const form = el.closest('form');
  switch (a) {
    case 'tab': st.tab = d.tab; st.sub = null; st.edit = null; if (d.tab === 'lancar') { st.prefill = null; st.splits = null; st.ltype = null; } render(); window.scrollTo(0, 0); break;
    case 'back': if (st.edit) { resetLaunch(true); } else { st.sub = null; st.importRows = null; render(); } break;
    case 'month': st.month = addMonths(st.month, +d.d); render(); break;
    case 'year': st.year = String(+(st.year || '2027') + +d.d); render(); break;
    case 'plan': case 'go-sub': st.tab = 'mais'; st.sub = d.v; render(); window.scrollTo(0, 0); break;
    case 'set-month': st[d.key] = d.m; render(); break;
    case 'rec-pay': {
      const items = eng().recurrenceItems(d.m).filter((i) => (d.rec ? i.rec.id === d.rec : i.rec.cat === d.cat) && i.pending && i.rec.kind === 'despesa' && !i.rec.fillBudget);
      if (!items.length) break;
      const t = today();
      S.putMany(items.map((i) => ({ rt: 'tx', id: S.uid('t'), type: 'despesa', amount: i.amount, desc: i.rec.desc, date: i.date < t ? i.date : t, accountId: i.rec.cardId ? null : i.rec.accountId || 'caixa', cardId: i.rec.cardId || null, cat: i.rec.cat, resp: i.rec.resp || 'casal', recurrenceId: i.rec.id, recMonth: d.m, status: 'confirmado', origin: 'manual', notes: '' })));
      toast(`✓ ${items.map((i) => i.rec.desc).join(', ')} pago`); break;
    }
    case 'open-card': st.cardSel = d.id; st.cardMonth = d.m || null; st.tab = 'cartoes'; closeModal(); render(); window.scrollTo(0, 0); break;
    case 'sel-card': st.cardSel = d.id; st.cardMonth = null; render(); break;
    case 'q-cat': case 'q-pay': case 'pick-cat': case 'pick-pay': {
      const f = el.closest('form'); const name = a.endsWith('cat') ? 'cat' : 'pay'; const v = name === 'cat' ? d.cat : d.v;
      f.elements[name].value = v; f.querySelectorAll(`[data-act="${a}"]`).forEach((b) => b.classList.toggle('on', b === el));
      if (a.startsWith('q-')) st.q = { ...(st.q || { pay: 'acc:caixa' }), [name]: v };
      f.elements[name].dispatchEvent(new Event('change', { bubbles: true })); break;
    }
    case 'sub': st.sub = d.v; render(); window.scrollTo(0, 0); break;
    case 'seed': el.disabled = true; await doSeed(true); break;
    case 'seed-empty': if (await confirmBox('Começar sem o planejamento? Dá para restaurar o arquivo depois em Mais › Exportar e backup.', 'Começar do zero')) await doSeed(false); break;
    case 'seed-cancel': st.seedPreview = null; render(); break;
    case 'modal-close': closeModal(); break;
    case 'ltype': st.ltype = d.v; st.splits = null; { const f = $('form[data-form=tx]'); if (f) st.prefill = { ...(st.prefill || {}), amount: toCents(f.elements.amount.value) || null, desc: f.elements.desc?.value, date: f.elements.date?.value, type: d.v }; } render(); break;
    case 'split-start': { const f = el.closest('form'); const amt = toCents(f.elements.amount.value); st.prefill = { ...(st.prefill || {}), ...readForm(f), amount: amt, type: st.ltype }; st.splits = [{ cat: f.elements.cat?.value || 'mercado', resp: 'casal', amount: amt }, { cat: 'outros', resp: 'casal', amount: 0 }]; render(); break; }
    case 'split-add': { const f = el.closest('form'); st.splits = [...readSplits(f), { cat: 'outros', resp: 'casal', amount: 0 }]; st.prefill = { ...(st.prefill || {}), amount: toCents(f.elements.amount.value), desc: f.elements.desc?.value, date: f.elements.date.value, type: st.ltype }; render(); break; }
    case 'split-del': { const f = el.closest('form'); const s = readSplits(f); s.splice(+d.i, 1); st.splits = s.length > 1 ? s : null; st.prefill = { ...(st.prefill || {}), amount: toCents(f.elements.amount.value), desc: f.elements.desc?.value, date: f.elements.date.value, type: st.ltype, cat: s[0]?.cat }; render(); break; }
    case 'split-cancel': { const f = el.closest('form'); const s = readSplits(f); st.splits = null; st.prefill = { ...(st.prefill || {}), amount: toCents(f.elements.amount.value), desc: f.elements.desc?.value, date: f.elements.date.value, cat: s[0]?.cat, type: st.ltype }; render(); break; }
    case 'del-tx': if (await confirmBox('Excluir este lançamento?', 'Excluir')) { S.all('receivable').filter((r) => r.sourceTx === d.id && !(r.received || []).length).forEach((r) => S.remove(r.id)); S.remove(d.id); toast('Excluído'); resetLaunch(true); } break;
    case 'del': if (await confirmBox('Excluir este item?', 'Excluir')) { S.remove(d.id); closeModal(); toast('Excluído'); } break;
    case 'edit-tx': startEdit(d.id); break;
    case 'plan-all': st.planAll = true; render(); break;
    case 'pm-edit': pmModal(d.id); break;
    case 'pm-new': pmModal(null); break;
    case 'pm-step': { const pm = S.get(d.id); S.put({ ...pm, steps: pm.steps.map((s) => (s.id === d.s ? { ...s, done: el.checked, doneAt: el.checked ? today() : null } : s)) }); break; }
    case 'pm-aporte': { const pm = S.get(d.id); const ap = (pm.aportes || []).filter((x) => x.amount); if (!(await confirmBox(`Registrar as transferências deste mês? ${ap.map((x) => `${accName(x.accountId)}: ${fmt(x.amount)}`).join('; ')}. Saem do Caixa do casal.`, 'Registrar'))) break; S.putMany(ap.map((x) => ({ rt: 'tx', id: S.uid('t'), type: 'transferencia', amount: x.amount, date: today(), accountId: 'caixa', toAccountId: x.accountId, desc: `Guardar em ${accName(x.accountId)}`, status: 'confirmado', origin: 'plano' }))); toast('Aportes registrados'); break; }
    case 'retirada-go': st.prefill = { type: 'receita', amount: +d.v || null, desc: 'Retirada da Arcana para a transição', accountId: 'caixa', date: today(), recurrenceId: 'r_retirada', recMonth: '2027-01' }; st.ltype = 'receita'; st.edit = null; st.returnTo = 'plano'; st.tab = 'lancar'; render(); window.scrollTo(0, 0); break;
    case 'later-list': { const fb = eng().freeBalance(); openModal(`<h2>Vence de ${dt(addDays(fb.until, 1))} a ${dt(fb.monthEnd)}</h2><ul class="list">${fb.later.map(evRow).join('')}</ul>`); break; }
    case 'month-result': { const mr = monthResult(); openModal(`<h2>Até ${dt(mr.end)}</h2><h3>⬆ Entra ${money(mr.in)}</h3><ul class="list">${mr.opening ? `<li><div>Saldo de hoje</div><b class="pos">${money(mr.opening)}</b></li>` : ''}${mr.ins.map(evRow).join('')}</ul><h3>⬇ Sai ${money(mr.out)}</h3><ul class="list">${mr.outs.map(evRow).join('')}</ul><p class="small muted">Inclui contas, faturas, mesadas e o orçamento do dia a dia até o fim do mês.</p>`); break; }
    case 'due-list': { const fb = eng().freeBalance(); openModal(`<h2>Vence até ${dt(fb.until)}</h2><ul class="list">${fb.due.map(evRow).join('')}</ul><p class="small muted">Sempre conta tudo até o dia 10, mesmo que o salário entre antes.</p>`); break; }
    case 'cat-detail': catDetail(d.cat); break;
    case 'edit-cat': catModal(d.cat); break;
    case 'new-cat': catModal(null); break;
    case 'launch-cat': st.prefill = { type: 'despesa', cat: d.cat }; st.ltype = 'despesa'; st.tab = 'lancar'; st.edit = null; closeModal(); render(); break;
    case 'rec-confirm': recConfirm(d.rec, d.m); break;
    case 'invoice': invoiceModal(d.card, d.m); break;
    case 'inv-unpay': { const r = invRecord(d.card, d.m); const p = [...(r.payments || [])]; p.splice(+d.k, 1); S.put({ ...r, payments: p }); invoiceModal(d.card, d.m); break; }
    case 'receive': receiveModal(d.id); break;
    case 'rc-unreceive': { const r = S.get(d.id); const x = [...(r.received || [])]; x.splice(+d.k, 1); S.put({ ...r, received: x }); receiveModal(d.id); break; }
    case 'rc-cancel': await cancelReceivable(d.id); break;
    case 'new-rc': openModal(`<h2>Novo valor a receber</h2><form data-form="rc-edit" data-id="${S.uid('rc')}">${field({ name: 'debtor', label: 'Quem deve', required: true })}${field({ name: 'desc', label: 'Descrição' })}${field({ name: 'amount', label: 'Valor', type: 'money', required: true })}${field({ name: 'expected', label: 'Data prevista', type: 'date', value: '' })}<button class="btn primary block">Salvar</button></form>`); break;
    case 'toggle-scenario': st.scenario = el.checked; render(); break;
    case 'toggle-rc': st.withRc = el.checked; render(); break;
    case 'toggle-var': st.withVar = el.checked; render(); break;
    case 'edit-card': cardModal(d.id); break;
    case 'new-card': cardModal(null); break;
    case 'edit-acc': accModal(d.id); break;
    case 'new-acc': accModal(null); break;
    case 'edit-plan': planModal(d.id); break;
    case 'edit-rec': recModal(d.id); break;
    case 'new-rec': recModal(null); break;
    case 'edit-goal': goalModal(d.id); break;
    case 'new-goal': goalModal(null); break;
    case 'aporte': reserveMove(d.id, 'in'); break;
    case 'retirada': reserveMove(d.id, 'out'); break;
    case 'baby': babyModal(d.id); break;
    case 'baby-new': babyModal(null); break;
    case 'baby-filter': st.babyFilter = d.v; render(); break;
    case 'baby-buy': { const b = S.get(d.id); const catMap = { Roupas: 'bebe_roupas', 'Higiene & Banho': 'bebe_higiene', 'Itens para a Mãe': 'pos_parto' }; st.prefill = { type: 'despesa', desc: b.name, cat: catMap[b.group] || 'enxoval', babyItem: b.id }; st.ltype = 'despesa'; st.babyBuy = b.id; st.tab = 'lancar'; st.returnTo = 'mais'; closeModal(); render(); break; }
    case 'import-cancel': st.importRows = null; render(); break;
    case 'imp-on': st.importRows[+d.i].on = el.checked; el.closest('.improw').classList.toggle('off', !el.checked); { const b = $('[data-act=import-go]'); if (b) b.textContent = `Importar ${st.importRows.filter((r) => r.on).length} lançamentos`; } break;
    case 'import-go': doImport(); break;
    case 'export-json': download(`financas-casal-${today()}.json`, JSON.stringify(S.exportAll(), null, 1), 'application/json'); break;
    case 'export-csv': download(`lancamentos-${today()}.csv`, txCsv(S.all('tx')), 'text/csv'); break;
    case 'export-month': download(`lancamentos-${st.month}.csv`, txCsv(S.all('tx').filter((t) => ym(t.date) === st.month)), 'text/csv'); break;
    case 'logout': if (await confirmBox('Sair deste aparelho? Os dados continuam salvos na nuvem.', 'Sair')) S.signOut(); break;
    case 'change-pw': openModal(`<h2>Nova senha</h2><form data-form="newpw">${field({ name: 'pw', label: 'Nova senha', type: 'password', required: true })}<button class="btn primary block">Salvar</button></form>`); break;
  }
  void form;
});
document.addEventListener('change', (ev) => {
  const el = ev.target; const a = el.dataset?.act; if (!a) return;
  if (a === 'imp-cat') st.importRows[+el.dataset.i].cat = el.value;
  if (a === 'imp-resp') st.importRows[+el.dataset.i].resp = el.value;
});
document.addEventListener('submit', async (ev) => {
  const form = ev.target; const kind = form.dataset.form; if (!kind) return;
  ev.preventDefault();
  const f = readForm(form); const id = form.dataset.id;
  switch (kind) {
    case 'tx': {
      const babyId = st.babyBuy; saveTx(form);
      if (babyId) { const b = S.get(babyId); if (b) S.put({ ...b, have: (b.have || 0) + 1 }); st.babyBuy = null; }
      break;
    }
    case 'quick': {
      const amount = toCents(form.elements.amount.value); if (!amount || amount <= 0) return toast('Digite o valor');
      const cat = form.elements.cat.value; if (!cat) return toast('Toque numa categoria');
      const [pk, pid] = (form.elements.pay.value || 'acc:caixa').split(':'); const c = eng().catById[cat];
      S.put({ rt: 'tx', id: S.uid('t'), type: 'despesa', amount, desc: c?.name || cat, date: today(), accountId: pk === 'acc' ? pid : null, cardId: pk === 'card' ? pid : null, cat, resp: cat.startsWith('mesada') ? cat : 'casal', status: 'confirmado', origin: 'rapido', notes: '' });
      st.q = { cat: '', pay: form.elements.pay.value }; toast(`✓ ${fmt(amount)} em ${c?.name || cat}`); render(); break;
    }
    case 'cat-limit': saveCatLimit(form); break;
    case 'cat': {
      const c = S.get(id) || { rt: 'category', id, limits: [] };
      const limits = c.limits?.length ? c.limits : f.limit != null ? [{ from: ym(today()), v: f.limit }] : [];
      S.put({ ...c, name: f.name, group: f.group || 'Outros', base: f.base, estimate: f.estimate, limits }); closeModal(); toast('Categoria salva'); break;
    }
    case 'inv-pay': { if (!f.amount) return toast('Informe o valor'); const r = invRecord(form.dataset.card, form.dataset.m); S.put({ ...r, payments: [...(r.payments || []), { date: f.date, amount: f.amount, accountId: f.accountId }] }); toast('Pagamento registrado'); invoiceModal(form.dataset.card, form.dataset.m); break; }
    case 'inv-total': { const r = invRecord(form.dataset.card, form.dataset.m); S.put({ ...r, confirmedTotal: f.total }); toast('Total salvo'); invoiceModal(form.dataset.card, form.dataset.m); break; }
    case 'rc-receive': { if (!f.amount) return toast('Informe o valor'); const r = S.get(id); S.put({ ...r, received: [...(r.received || []), { date: f.date, amount: f.amount, accountId: f.accountId }] }); toast('Recebimento registrado'); receiveModal(id); break; }
    case 'rc-edit': { const r = S.get(id) || { rt: 'receivable', id, received: [], accountId: 'caixa' }; S.put({ ...r, debtor: f.debtor, desc: f.desc, amount: f.amount || 0, expected: f.expected || null }); closeModal(); toast('Salvo'); break; }
    case 'goal': { const g = S.get(id) || { rt: 'goal', id }; S.put({ ...g, name: f.name, kind: f.kind, target: f.target || 0, accountId: f.accountId || null, cat: f.cat || null, start: f.start || null, deadline: f.deadline || null, notes: f.notes }); closeModal(); toast('Meta salva'); break; }
    case 'baby': { const b = S.get(id) || { rt: 'baby', id, bought: [] }; S.put({ ...b, name: f.name, group: f.group, size: f.size, need: f.need === '' ? null : +f.need, have: +f.have || 0, est: f.est, priority: f.priority }); closeModal(); toast('Item salvo'); break; }
    case 'rec': {
      const r = S.get(id) || { rt: 'recurrence', id, resp: 'casal' }; const [pk, pid] = f.pay.split(':');
      const day = /^\d+$/.test(f.day) ? +f.day : f.day;
      S.put({ ...r, kind: f.kind, desc: f.desc, amount: r.fillBudget ? 0 : f.amount || 0, cat: f.cat || null, accountId: pk === 'acc' ? pid : null, cardId: pk === 'card' ? pid : null, day, dayEstimate: f.dayEstimate, start: f.start || null, end: f.end || null, every: +f.every || 1, match: normMerchant(f.match) || null, estimate: f.estimate, tax: f.tax, scenario: f.scenario });
      closeModal(); toast('Salvo'); break;
    }
    case 'acc': { const a = S.get(id) || { rt: 'account', id }; S.put({ ...a, name: f.name, type: f.type, opening: f.opening || 0, openingDate: f.openingDate, liquidity: f.liquidity, notes: f.notes }); closeModal(); toast('Conta salva'); break; }
    case 'card': { const c = S.get(id) || { rt: 'card', id }; S.put({ ...c, name: f.name, owner: f.owner, limit: f.limit || 0, closeDay: f.closeDay === '' ? null : +f.closeDay, dueDay: +f.dueDay || 10, payAccount: f.payAccount }); closeModal(); toast('Cartão salvo'); break; }
    case 'plan': { const p = S.get(id); const count = +f.count || 1; S.put({ ...p, desc: f.desc, parcel: f.parcel, count, total: f.parcel * count, firstMonth: f.firstMonth, cat: f.cat, resp: f.resp }); closeModal(); toast('Parcelamento salvo'); break; }
    case 'reserve': {
      if (!f.amount) return toast('Informe o valor');
      const from = form.dataset.dir === 'in' ? f.other : id, to = form.dataset.dir === 'in' ? id : f.other;
      S.put({ rt: 'tx', id: S.uid('t'), type: 'transferencia', amount: f.amount, date: f.date, accountId: from, toAccountId: to, desc: form.dataset.dir === 'in' ? `Guardar em ${accName(id)}` : `Retirada de ${accName(id)}`, status: 'confirmado', origin: 'manual' });
      closeModal(); toast('Movimento salvo'); break;
    }
    case 'pm': {
      const pm = S.get(id) || { rt: 'planmonth', id, month: form.dataset.m, steps: [] };
      const lines = (f.steps || '').split('\n').map((x) => x.trim()).filter(Boolean);
      const steps = lines.map((text, i) => pm.steps.find((s) => s.text === text) || { id: pm.month + '_' + Date.now() + '_' + i, text, done: false });
      const aportes = S.all('account').filter((a) => a.type === 'reserva').map((a) => ({ accountId: a.id, amount: f['ap_' + a.id] || 0 })).filter((x) => x.amount);
      S.put({ ...pm, steps, aportes }); closeModal(); toast('Plano salvo'); break;
    }
    case 'filters': st.filters = { q: f.q, m: f.m, resp: f.resp, by: f.by, pay: f.pay }; render(); break;
    case 'import-file': await readImport(form); break;
    case 'seed-file': await readSeedFile(form); break;
    case 'restore': {
      const file = form.elements.file.files[0]; if (!file) return;
      try { const j = JSON.parse(await file.text()); const list = Array.isArray(j) ? j : j.records; if (!(await confirmBox(`Restaurar ${list.length} registros?`, 'Restaurar'))) return; toast(`${S.importAll(list)} registros restaurados`); } catch { toast('Arquivo inválido'); }
      break;
    }
    case 'settings': { const s = settings(); S.put({ ...s, rt: 'settings', id: 'settings', notifications: f.notifications, alertPct: [+f.a1 || 80, +f.a2 || 100], dueDate: f.dueDate }); toast('Configurações salvas'); break; }
    case 'newpw': try { await S.updatePassword(f.pw); closeModal(); toast('Senha alterada'); } catch (e) { toast(e.message); } break;
    case 'login': await doLogin(form, f); break;
  }
});
$('#modal').addEventListener('click', (ev) => { if (ev.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('#modal').hidden) closeModal(); });

function txCsv(list) {
  const e = eng();
  const head = ['data', 'tipo', 'descricao', 'valor', 'categoria', 'responsavel', 'conta_ou_cartao', 'fatura', 'status', 'origem', 'lancado_por'];
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [head.join(';')];
  for (const t of list.sort((a, b) => a.date.localeCompare(b.date))) for (const s of splitsOf(t)) {
    lines.push([br(t.date), t.type, t.desc, (s.amount / 100).toFixed(2).replace('.', ','), e.catById[s.cat]?.name || s.cat || '', PESSOAS_RESP[s.resp] || '', t.cardId ? S.get(t.cardId)?.name : accName(t.accountId), t.cardId ? e.txInvoiceMonth(t) : '', t.status, t.origin, who(t.createdBy)].map(q).join(';'));
  }
  return '\uFEFF' + lines.join('\n');
}

// ---------- login ----------
function viewLogin(msg = '', mode = 'in') {
  const up = mode === 'up';
  app.innerHTML = `<div class="login"><h1>Finanças do casal</h1>
    <p class="muted">${up ? 'Primeiro acesso: digite o seu e-mail e <b>invente uma senha nova</b> para o app (mínimo 6 letras ou números).' : 'Entre com o seu e-mail e a senha do app. Só os e-mails da Jéssie e da Sônia têm acesso.'}</p>
    <form class="card" data-form="login">${field({ name: 'email', label: 'E-mail', type: 'email', required: true, attrs: 'autocomplete="email"' })}${field({ name: 'password', label: up ? 'Crie uma senha' : 'Senha', type: 'password', required: true, attrs: `autocomplete="${up ? 'new-password' : 'current-password'}" minlength="6"` })}
    <input type="hidden" name="mode" value="${up ? 'up' : 'in'}">
    <button class="btn primary block">${up ? 'Criar meu acesso' : 'Entrar'}</button>
    ${up ? `<button class="btn ghost block" type="button" data-go="in">Já tenho senha: entrar</button>` : `<button class="btn ghost block" type="button" data-go="up">Primeiro acesso: criar senha</button>
    <button class="link" type="button" data-go="reset">Esqueci a senha</button>`}
    ${msg ? `<p class="alert warn">${esc(msg)}</p>` : ''}</form></div>`;
  app.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
    const form = b.closest('form'); const email = form.elements.email.value;
    if (b.dataset.go === 'reset') { if (!email) return toast('Digite o e-mail'); S.resetPassword(email).then(() => viewLogin('Enviamos um link para criar uma nova senha.')).catch((er) => viewLogin(er.message)); return; }
    viewLogin('', b.dataset.go); if (email) app.querySelector('[name=email]').value = email;
  }));
}
async function doLogin(form, f) {
  try {
    const res = f.mode === 'up' ? await S.signUp(f.email.trim(), f.password) : await S.signIn(f.email.trim(), f.password);
    handleMode(res);
  } catch (e) { viewLogin(e.message, f.mode); }
}
function handleMode(res) {
  if (res.mode === 'login') return viewLogin();
  if (res.mode === 'confirm') return viewLogin('Pronto! Agora abra o e-mail que o app mandou (veja também o spam), toque no link de confirmação e depois entre aqui com a senha que você criou.');
  if (res.mode === 'denied') { app.innerHTML = `<div class="login card"><h1>Sem acesso</h1><p>Este e-mail não está liberado para o app.</p><button class="btn block" data-act="logout">Sair</button></div>`; return; }
  render();
}

(async function start() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  app.innerHTML = '<p class="loading">Carregando…</p>';
  try {
    const res = await S.init();
    S.onAuthRecovery(() => openModal(`<h2>Crie uma nova senha</h2><form data-form="newpw">${field({ name: 'pw', label: 'Nova senha', type: 'password', required: true })}<button class="btn primary block">Salvar</button></form>`));
    handleMode(res);
  } catch (e) { console.error(e); app.innerHTML = `<div class="login card"><h1>Não consegui conectar</h1><p>Verifique a internet e tente de novo.</p><pre class="small">${esc(e.message)}</pre></div>`; }
})();
