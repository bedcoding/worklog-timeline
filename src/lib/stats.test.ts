import { describe, expect, it } from 'vitest';
import { parseStats, statSource } from './stats';

describe('성과 숫자', () => {
  it('한 줄에 하나씩 이름과 숫자, 설명을 나눈다', () => {
    expect(parseStats('처리 시간: 30초 (전에는 10분)\n\n 절약한 시간： 주 3시간 ')).toEqual([
      { label: '처리 시간', value: '30초', note: '전에는 10분' },
      { label: '절약한 시간', value: '주 3시간' },
    ]);
  });

  it('숫자 쪽의 쌍점과 괄호는 그대로 두고, 맨 끝 괄호만 설명으로 본다', () => {
    expect(parseStats('가장 몰린 때: 20:14 (끝나기 2분 전)\n점수: 69점(전체) 기준')).toEqual([
      { label: '가장 몰린 때', value: '20:14', note: '끝나기 2분 전' },
      { label: '점수', value: '69점(전체) 기준' },
    ]);
  });

  it('이름을 적지 않은 줄도 숫자로 남기고, 빈 글은 비운다', () => {
    expect(parseStats('99.8%')).toEqual([{ label: '', value: '99.8%' }]);
    expect(parseStats(' \n ')).toEqual([]);
  });

  it('출처 줄은 카드에서 빼고 따로 읽는다', () => {
    const text = '방문자: 1,200명\n출처: 분석 대시보드 (7. 1. 집계)\n 출처：접속 기록 ';
    expect(parseStats(text)).toEqual([{ label: '방문자', value: '1,200명' }]);
    expect(statSource(text)).toBe('분석 대시보드 (7. 1. 집계), 접속 기록');
    expect(statSource('방문자: 1,200명\n출처:')).toBe('');
  });
});
