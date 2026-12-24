/*
 * 분기 요약. 분기마다 글 하나이고, 데이터 폴더의 summaries/2026-Q4.md 파일에 쓴 그대로 저장합니다.
 * 나만 보는 글이라 Word와 PDF, 읽기 전용 빌드에는 넣지 않습니다.
 * 저장 서버도 이 파일을 불러오므로 브라우저 전용 기능을 쓰지 않습니다.
 */

/** 분기 요약을 찾는 열쇠이자 파일 이름: 2026-Q4 */
export const SUMMARY_KEY = /^\d{4}-Q[1-4]$/;

export const MAX_SUMMARY_LENGTH = 10_000;

export const summaryKey = (year: number, quarter: number) => `${year}-Q${quarter}`;

/** 요약 글 한 줄. head 는 "기억할 판단: "처럼 줄 앞에 붙인 이름입니다. 기록의 사용 기술과 작성 근거도 같은 꼴로 적어서 함께 씁니다. */
export interface SummaryLine {
  head?: string;
  text: string;
}

/** "이름: 내용" 줄. 쌍점 뒤를 띄어 쓴 짧은 이름만 보고, 시각(19:50)이나 주소(https://)는 이름으로 보지 않습니다. */
const HEAD = /^([^:：]{1,20}?)\s*[:：]\s+(\S.*)$/;

/** 요약 글을 화면에 그릴 줄로 나눕니다. 빈 줄은 뺍니다. */
export function parseSummary(text: string): SummaryLine[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = HEAD.exec(line);
      return match ? { head: match[1], text: match[2] } : { text: line };
    });
}

/** 바깥에서 들어온 값(서버 응답, 백업 파일)에서 분기 요약만 골라냅니다 */
export function normalizeSummaries(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!SUMMARY_KEY.test(key) || typeof value !== 'string') continue;
    const text = value.trim();
    if (text && text.length <= MAX_SUMMARY_LENGTH) out[key] = text;
  }
  return out;
}
