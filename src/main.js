import './style.css';
import { MENU } from './menu.js';

const won = new Intl.NumberFormat('ko-KR');
const formatWon = (n) => `${won.format(n)}원`;
const timeFmt = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' });

const HISTORY_LIMIT = 8;

// 상태는 한 곳에만 둔다
const cart = Object.fromEntries(MENU.map((m) => [m.id, 0]));
const state = {
  submitting: false,
  history: [],
  historyStatus: 'loading', // loading | ready | error
  historyError: '',
  newOrderId: null,
};

const menuEl = document.getElementById('menu');
const countEl = document.getElementById('cart-count');
const totalEl = document.getElementById('cart-total');
const orderBtn = document.getElementById('order-btn');
const clearBtn = document.getElementById('clear-btn');
const receipt = document.getElementById('receipt');
const receiptLines = document.getElementById('receipt-lines');
const receiptTotal = document.getElementById('receipt-total');
const receiptTitle = document.getElementById('receipt-title');
const receiptNumber = document.getElementById('receipt-number');
const receiptTotalRow = document.getElementById('receipt-total-row');
const receiptNote = document.getElementById('receipt-note');
const historyList = document.getElementById('history-list');
const historyStatus = document.getElementById('history-status');
const historyRefresh = document.getElementById('history-refresh');

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function api(path, options = {}) {
  let res;
  try {
    res = await fetch(path, {
      ...options,
      headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
    });
  } catch {
    throw new Error('인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // 본문이 JSON이 아니면 아래에서 처리
  }
  if (!res.ok) {
    throw new Error(data?.error || `서버가 응답하지 않습니다(${res.status}). 잠시 후 다시 시도해 주세요.`);
  }
  return data;
}

function cupMarkup(item) {
  const layers = item.layers
    .map(
      (l) =>
        `<span class="cup__layer cup__layer--${l.kind}" style="flex-basis:${l.size}%"></span>`
    )
    .join('');
  const legend = item.layers
    .map((l) => `<li><span class="swatch swatch--${l.kind}" aria-hidden="true"></span>${l.label}</li>`)
    .join('');
  return `
    <div class="cup" aria-hidden="true">
      <div class="cup__glass">${layers}</div>
      <span class="cup__handle"></span>
    </div>
    <ul class="legend" aria-label="${item.name} 구성">${legend}</ul>`;
}

function renderMenu() {
  menuEl.innerHTML = MENU.map(
    (item) => `
    <li class="card" data-id="${item.id}">
      <div class="card__figure">${cupMarkup(item)}</div>
      <h2 class="card__name">${item.name}</h2>
      <p class="card__desc">${item.desc}</p>
      <div class="card__action">
        <p class="card__price">${formatWon(item.price)}</p>
        <button type="button" class="btn btn--add" data-add="${item.id}"
          aria-label="${item.name} 담기">
          담기<span class="btn__qty" data-qty="${item.id}" aria-hidden="true"></span>
        </button>
      </div>
    </li>`
  ).join('');
}

function totals() {
  let count = 0;
  let price = 0;
  for (const item of MENU) {
    count += cart[item.id];
    price += cart[item.id] * item.price;
  }
  return { count, price };
}

function render() {
  const { count, price } = totals();
  countEl.textContent = `${won.format(count)}잔`;
  totalEl.textContent = formatWon(price);
  orderBtn.disabled = count === 0 || state.submitting;
  clearBtn.disabled = count === 0 || state.submitting;
  orderBtn.textContent = state.submitting ? '보내는 중' : '주문하기';
  orderBtn.setAttribute('aria-busy', String(state.submitting));

  for (const item of MENU) {
    const qty = cart[item.id];
    const badge = menuEl.querySelector(`[data-qty="${item.id}"]`);
    badge.textContent = qty > 0 ? String(qty) : '';
    badge.classList.toggle('is-on', qty > 0);
    const btn = menuEl.querySelector(`[data-add="${item.id}"]`);
    btn.setAttribute('aria-label', qty > 0 ? `${item.name} 담기, 지금 ${qty}잔` : `${item.name} 담기`);
  }
}

function bump(el) {
  el.classList.remove('is-bumped');
  void el.offsetWidth;
  el.classList.add('is-bumped');
}

function whenText(iso) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay ? `오늘 ${timeFmt.format(d)}` : `${dateFmt.format(d)} ${timeFmt.format(d)}`;
}

function renderHistory() {
  historyRefresh.disabled = state.historyStatus === 'loading';

  if (state.historyStatus === 'loading' && state.history.length === 0) {
    historyStatus.textContent = '주문 내역을 불러오는 중입니다.';
    historyStatus.hidden = false;
  } else if (state.historyStatus === 'error') {
    historyStatus.textContent = `주문 내역을 불러오지 못했습니다. ${state.historyError}`;
    historyStatus.hidden = false;
  } else if (state.history.length === 0) {
    historyStatus.textContent = '아직 주문이 없습니다. 위에서 음료를 담고 주문해 보세요.';
    historyStatus.hidden = false;
  } else {
    historyStatus.textContent = '';
    historyStatus.hidden = true;
  }
  historyStatus.classList.toggle('is-error', state.historyStatus === 'error');

  historyList.innerHTML = state.history
    .map((o) => {
      const lines = o.items
        .map(
          (it) =>
            `<li><span>${escapeHtml(it.name)}</span><span class="ticket__qty">${won.format(it.quantity)}잔</span></li>`
        )
        .join('');
      const isNew = o.id === state.newOrderId ? ' is-new' : '';
      return `
      <li class="ticket${isNew}">
        <div class="ticket__head">
          <p class="ticket__no"><span class="visually-hidden">주문번호 </span>${o.id}<span class="ticket__no-unit">번</span></p>
          <p class="ticket__time"><time datetime="${escapeHtml(o.createdAt)}">${whenText(o.createdAt)}</time></p>
        </div>
        <ul class="ticket__lines">${lines}</ul>
        <p class="ticket__total"><span>${won.format(o.count)}잔</span><strong>${formatWon(o.total)}</strong></p>
      </li>`;
    })
    .join('');
}

async function loadHistory() {
  state.historyStatus = 'loading';
  renderHistory();
  try {
    const data = await api(`/api/orders?limit=${HISTORY_LIMIT}`);
    state.history = Array.isArray(data?.orders) ? data.orders : [];
    state.historyStatus = 'ready';
  } catch (err) {
    state.historyStatus = 'error';
    state.historyError = err.message;
  }
  renderHistory();
}

function showReceipt({ ok, order, message }) {
  receipt.classList.toggle('is-error', !ok);
  if (ok) {
    receiptTitle.textContent = '주문했어요';
    receiptNumber.textContent = `주문번호 ${order.id}번`;
    receiptNumber.hidden = false;
    receiptLines.innerHTML = order.items
      .map(
        (it) =>
          `<li><span>${escapeHtml(it.name)} ${won.format(it.quantity)}잔</span><span>${formatWon(it.unitPrice * it.quantity)}</span></li>`
      )
      .join('');
    receiptLines.hidden = false;
    receiptTotal.textContent = formatWon(order.total);
    receiptTotalRow.hidden = false;
    receiptNote.textContent = '준비되면 주문번호를 불러 드릴게요.';
  } else {
    receiptTitle.textContent = '주문을 보내지 못했어요';
    receiptNumber.hidden = true;
    receiptLines.hidden = true;
    receiptTotalRow.hidden = true;
    receiptNote.textContent = `${message} 담아 둔 음료는 그대로 남아 있습니다.`;
  }
  if (typeof receipt.showModal === 'function') {
    receipt.showModal();
  } else {
    alert(ok ? `주문했어요. 주문번호 ${order.id}번, 합계 ${formatWon(order.total)}` : message);
  }
}

menuEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-add]');
  if (!btn || state.submitting) return;
  cart[btn.dataset.add] += 1;
  render();
  bump(totalEl);
});

clearBtn.addEventListener('click', () => {
  for (const id in cart) cart[id] = 0;
  render();
});

orderBtn.addEventListener('click', async () => {
  const { count } = totals();
  if (count === 0 || state.submitting) return;

  const items = MENU.filter((m) => cart[m.id] > 0).map((m) => ({ id: m.id, quantity: cart[m.id] }));
  state.submitting = true;
  render();

  try {
    const data = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
    const order = data.order;
    for (const id in cart) cart[id] = 0;
    state.submitting = false;
    render();

    // 새 주문을 맨 앞에 바로 보여 주고, 서버 목록으로 맞춘다
    state.newOrderId = order.id;
    state.history = [order, ...state.history.filter((o) => o.id !== order.id)].slice(0, HISTORY_LIMIT);
    state.historyStatus = 'ready';
    renderHistory();
    showReceipt({ ok: true, order });
    loadHistory();
  } catch (err) {
    state.submitting = false;
    render();
    showReceipt({ ok: false, message: err.message });
  }
});

historyRefresh.addEventListener('click', () => {
  state.newOrderId = null;
  loadHistory();
});

renderMenu();
render();
loadHistory();
