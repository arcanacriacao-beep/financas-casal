// Identidade visual: ícones e cores por categoria, cartão e passo do plano.
import { esc } from './ui.js';

export const GROUP = {
  Moradia: ['🏠', '#4a7bd0'], Alimentação: ['🛒', '#e8833a'], Transporte: ['🚗', '#2a9d8f'], Saúde: ['💗', '#d95d8a'],
  FIV: ['🧪', '#8e6bd1'], Gestação: ['🤰', '#a77bd6'], Bebê: ['🍼', '#8f73e0'], Pet: ['🐾', '#a0704a'],
  Telefonia: ['📱', '#5b8def'], Assinaturas: ['📺', '#5560c8'], Dívidas: ['💳', '#d0533f'], Mesadas: ['💚', '#3e9a5e'],
  Lazer: ['🌴', '#d9a520'], Casa: ['🛋️', '#7a8a99'], Pessoal: ['💇', '#c0679a'], Outros: ['📦', '#8a8f94'],
};
const CAT_ICON = {
  mercado: '🛒', lanches: '🍔', gasolina: '⛽', seguro: '🛡️', carro: '🚗', oficina: '🔧', ipva: '📄', iptu: '📄',
  condominio: '🏢', energia: '💡', apartamento: '🏠', casa_praia: '🏖️', plano: '🩺', terapia: '🧠', natacao: '🏊', pilates: '🧘',
  farmacia: '💊', cabelo: '💇', fiv: '🧪', acido_folico: '💊', prenatal: '🩻', roupas_gestacao: '👗', enxoval: '👶', fraldas: '🧷',
  bebe_roupas: '🧦', bebe_higiene: '🛁', bebe_saude: '🩹', bebe_fotos: '📷', bebe_mensal: '🍼', pos_parto: '🤱', pet: '🐾',
  tim_sonia: '📱', tim_jessie: '📱', netflix: '📺', meli: '📦', google_one: '☁️', spotify: '🎵', hbo: '🎬', claude: '✨',
  banco_familia: '🤝', parcelas: '💳', juros: '⚠️', mesada_jessie: '💚', mesada_sonia: '💜', ferias: '🌴', lazer: '🎉',
  casa_decor: '🛋️', presentes: '🎁', outros: '📦',
};
export function catLook(c) {
  const g = GROUP[c?.group] || GROUP.Outros;
  return { icon: CAT_ICON[c?.id] || c?.icon || g[0], color: c?.color || g[1] };
}
export const STEP_ICON = { pix: '⚡', saque: '🏦', reserva: '🐷', reembolso: '↩️', nocard: '🚫', bebe: '👶', meta: '🎯', casa: '🏡', coracao: '💚', anotar: '✏️' };
export const STEP_COLOR = { pix: '#2a9d8f', saque: '#4a7bd0', reserva: '#e8833a', reembolso: '#5560c8', nocard: '#d0533f', bebe: '#8f73e0', meta: '#3e9a5e', casa: '#7a8a99', coracao: '#3e9a5e', anotar: '#a0704a' };
const CARD_COLOR = { inter: '#ff7a00', nubank: '#820ad1', smiles: '#f2c200', cris: '#6c757d' };
export function cardColor(c) { return c?.color || CARD_COLOR[c?.id] || '#4a5560'; }
export function cardInk(c) { const h = cardColor(c).replace('#', ''); const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 > 170 ? '#1f2a27' : '#ffffff'; }

export const money0 = (c) => esc(((c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0, minimumFractionDigits: 0 }));
export function donut(pct, color, inner, size = 64) {
  const p = Math.max(0, Math.min(100, pct || 0));
  const col = pct > 100 ? 'var(--neg)' : pct >= 85 ? 'var(--warn)' : color;
  return `<div class="donut" style="--p:${p};--c:${col};--s:${size}px"><span>${inner}</span></div>`;
}
export function chipIcon(icon, color, size = 40) {
  return `<span class="ico" style="--c:${color};--s:${size}px">${icon}</span>`;
}

const svg = (d) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const NAV_ICON = {
  inicio: svg('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
  orcamento: svg('<circle cx="12" cy="12" r="9"/><path d="M12 3v9l6.4 6.4"/>'),
  lancar: svg('<path d="M12 5v14M5 12h14"/>'),
  plano: svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="m8.5 14.5 2 2 4-4"/>'),
  cartoes: svg('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
};
