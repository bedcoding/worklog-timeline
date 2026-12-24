/*
 * 기록의 성과 숫자. 한 줄에 하나씩 "이름: 숫자"로 적고, 뒤에 괄호로 짧은 설명을 덧붙일 수 있습니다.
 * 상세 화면과 Word가 같은 규칙으로 읽습니다.
 */

export interface Stat {
  label: string;
  value: string;
  /** 맨 끝 괄호 안에 적은 설명. 예: 전에는 10분 */
  note?: string;
}

/** 이름은 첫 쌍점 앞까지입니다. 숫자 쪽에는 20:14처럼 쌍점이 또 들어가도 됩니다. */
const LINE = /^(?:([^:：]+)[:：]\s*)?(.+?)\s*(?:\(([^()]*)\))?$/;

export function parseStats(text: string): Stat[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const match = LINE.exec(line.trim());
    if (!match) return [];
    const [, label = '', value, note] = match;
    return [{ label: label.trim(), value, ...(note ? { note } : {}) }];
  });
}
