// 화면과 서버가 함께 쓰는 메뉴. 가격은 서버가 이 값으로 다시 계산한다.
export const MENU = [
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
