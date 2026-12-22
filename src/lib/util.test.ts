import { describe, expect, it } from 'vitest';
import { shortLabel } from './util';

describe('shortLabel', () => {
  it('화면 캡처(...) 꼴이면 괄호 안의 설명만 남긴다', () => {
    expect(shortLabel('화면 캡처(로그인 화면)')).toBe('로그인 화면');
    expect(shortLabel('화면 캡처(목록(PC), 이름은 가림)')).toBe('목록(PC), 이름은 가림');
  });

  it('그 밖의 설명은 그대로 둔다', () => {
    expect(shortLabel('증빙 1')).toBe('증빙 1');
    expect(shortLabel('화면 캡처')).toBe('화면 캡처');
  });
});
