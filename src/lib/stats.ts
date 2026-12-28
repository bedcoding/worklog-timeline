/*
 * 기록의 성과 숫자. 한 줄에 하나씩 "이름: 숫자"로 적고, 뒤에 괄호로 짧은 설명을 덧붙일 수 있습니다.
 * "출처: "로 시작하는 줄은 숫자를 어디서 가져왔는지 적은 글이라, 카드로 만들지 않고 카드 아래에 작게 적습니다.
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

const SOURCE = /^출처\s*[:：]\s*(.*)$/;

const splitLines = (text: string) => text.split(/\r?\n/).map((line) => line.trim());

export function parseStats(text: string): Stat[] {
  return splitLines(text).flatMap((line) => {
    const match = SOURCE.test(line) ? null : LINE.exec(line);
    if (!match) return [];
    const [, label = '', value, note] = match;
    return [{ label: label.trim(), value, ...(note ? { note } : {}) }];
  });
}

/** 숫자의 출처. 적지 않았으면 빈 글이고, 여러 줄이면 쉼표로 잇습니다. */
export function statSource(text: string): string {
  return splitLines(text)
    .map((line) => SOURCE.exec(line)?.[1])
    .filter(Boolean)
    .join(', ');
}
