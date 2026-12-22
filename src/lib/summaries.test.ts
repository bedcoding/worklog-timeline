import { describe, expect, it } from 'vitest';
import { normalizeSummaries, parseSummary, summaryKey } from './summaries';

describe('분기 요약', () => {
  it('"이름: 내용" 줄은 이름을 떼고, 빈 줄은 뺀다', () => {
    expect(parseSummary('자동화 도구를 만들었다.\n\n기억할 판단: 화면부터 만들었다.\n숫자: 커밋 10개')).toEqual([
      { text: '자동화 도구를 만들었다.' },
      { head: '기억할 판단', text: '화면부터 만들었다.' },
      { head: '숫자', text: '커밋 10개' },
    ]);
  });

  it('시각과 주소는 이름으로 보지 않는다', () => {
    expect(parseSummary('12. 23. 19:50에 연다')).toEqual([{ text: '12. 23. 19:50에 연다' }]);
    expect(parseSummary('https://example.com 참고')).toEqual([{ text: 'https://example.com 참고' }]);
  });

  it('분기 열쇠와 글이 맞는 것만 남긴다', () => {
    expect(summaryKey(2026, 4)).toBe('2026-Q4');
    expect(normalizeSummaries({ '2026-Q4': ' 글 ', '2026-Q5': '글', '2026-Q1': '  ', '2026-Q2': 3 })).toEqual({ '2026-Q4': '글' });
    expect(normalizeSummaries(null)).toEqual({});
  });
});
