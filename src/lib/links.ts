/*
 * 기록의 바로 가기. 한 줄에 하나씩 "이름: 주소"로 적고, 주소 뒤에 짧은 메모를 덧붙일 수 있습니다.
 * 상세 화면과 Word가 같은 규칙으로 읽습니다.
 */

export interface RecordLink {
  label: string;
  url: string;
  /** 주소 뒤에 덧붙인 글. 예: 로그인해야 보임 */
  note?: string;
}

const LINE = /^(.*?)(https?:\/\/\S+)\s*(.*)$/i;

const lines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

function parseLine(line: string): RecordLink | null {
  const match = LINE.exec(line);
  // 누르면 바로 열리는 주소라서 브라우저가 읽을 수 있는 http, https 주소만 받습니다
  if (!match || !URL.canParse(match[2])) return null;
  const [, head, url, tail] = match;
  const label = head.replace(/\s*[:：]?\s*$/, '');
  const note = tail.replace(/^\((.*)\)$/, '$1').trim();
  return { label: label || url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''), url, ...(note ? { note } : {}) };
}

/** 적은 글에서 바로 가기를 골라냅니다. 주소가 없는 줄은 뺍니다. */
export function parseLinks(text: string): RecordLink[] {
  return lines(text)
    .map(parseLine)
    .filter((link): link is RecordLink => !!link);
}

/** 주소가 없어서 바로 가기가 되지 못하는 첫 줄. 저장하기 전에 알려 주려고 찾습니다. */
export function findBrokenLink(text: string): string | undefined {
  return lines(text).find((line) => !parseLine(line));
}
