import { describe, expect, it } from 'vitest';
import { findBrokenLink, parseLinks } from './links';

describe('바로 가기', () => {
  it('한 줄에 하나씩 이름과 주소, 메모를 나눈다', () => {
    expect(parseLinks('이벤트 페이지: https://example.com/event?tab=1\n\n 상품 페이지: http://example.com/shop (로그인해야 보임) ')).toEqual([
      { label: '이벤트 페이지', url: 'https://example.com/event?tab=1' },
      { label: '상품 페이지', url: 'http://example.com/shop', note: '로그인해야 보임' },
    ]);
  });

  it('이름을 적지 않으면 주소를 짧게 줄여 이름으로 쓴다', () => {
    expect(parseLinks('https://www.example.com/event/')).toEqual([{ label: 'example.com/event', url: 'https://www.example.com/event/' }]);
  });

  it('http와 https 주소가 아니면 바로 가기로 만들지 않는다', () => {
    expect(parseLinks('위험한 주소: javascript:alert(1)\n파일: file:///etc/hosts\n주소 없음\n깨진 주소: https://')).toEqual([]);
  });

  it('주소가 없는 첫 줄을 찾아 준다', () => {
    expect(findBrokenLink('이벤트 페이지: https://example.com\n상품 페이지: example.com/shop')).toBe('상품 페이지: example.com/shop');
    expect(findBrokenLink('이벤트 페이지: https://example.com\n')).toBeUndefined();
    expect(findBrokenLink('')).toBeUndefined();
  });
});
