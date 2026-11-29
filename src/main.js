import './style.css';

const MENU = [
  {
    id: 'americano',
    name: '아메리카노',
    price: 4500,
    desc: '에스프레소에 뜨거운 물을 부어 깔끔하게.',
    // 컵 단면: 위에서 아래 순서, 비율(%)
    layers: [
      { label: '크레마', kind: 'crema', size: 8 },
      { label: '물과 에스프레소', kind: 'americano', size: 72 },
    ],
  },
  {
    id: 'latte',
    name: '카페라떼',
    price: 5000,
    desc: '에스프레소에 데운 우유를 넉넉히 더해 부드럽게.',
    layers: [
      { label: '우유 거품', kind: 'foam', size: 14 },
      { label: '데운 우유', kind: 'milk', size: 44 },
      { label: '에스프레소', kind: 'espresso', size: 22 },
    ],
  },
  {
    id: 'vanilla',
    name: '바닐라라떼',
    price: 5500,
    desc: '카페라떼에 바닐라 시럽을 더해 달콤하게.',
    layers: [
      { label: '우유 거품', kind: 'foam', size: 12 },
      { label: '데운 우유', kind: 'milk', size: 38 },
      { label: '에스프레소', kind: 'espresso', size: 18 },
      { label: '바닐라 시럽', kind: 'vanilla', size: 12 },
    ],
  },
];

const won = new Intl.NumberFormat('ko-KR');
const formatWon = (n) => `${won.format(n)}원`;

// 상태는 한 곳에만 둔다
const cart = Object.fromEntries(MENU.map((m) => [m.id, 0]));

const menuEl = document.getElementById('menu');
const countEl = document.getElementById('cart-count');
const totalEl = document.getElementById('cart-total');
const orderBtn = document.getElementById('order-btn');
const clearBtn = document.getElementById('clear-btn');
const receipt = document.getElementById('receipt');
const receiptLines = document.getElementById('receipt-lines');
const receiptTotal = document.getElementById('receipt-total');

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
  orderBtn.disabled = count === 0;
  clearBtn.disabled = count === 0;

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

menuEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-add]');
  if (!btn) return;
  cart[btn.dataset.add] += 1;
  render();
  bump(totalEl);
});

clearBtn.addEventListener('click', () => {
  for (const id in cart) cart[id] = 0;
  render();
});

orderBtn.addEventListener('click', () => {
  const { count, price } = totals();
  if (count === 0) return;
  receiptLines.innerHTML = MENU.filter((m) => cart[m.id] > 0)
    .map(
      (m) =>
        `<li><span>${m.name} ${cart[m.id]}잔</span><span>${formatWon(m.price * cart[m.id])}</span></li>`
    )
    .join('');
  receiptTotal.textContent = formatWon(price);
  for (const id in cart) cart[id] = 0;
  render();
  if (typeof receipt.showModal === 'function') {
    receipt.showModal();
  } else {
    alert(`주문했어요. 합계 ${formatWon(price)}`);
  }
});

renderMenu();
render();
