import {
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
  type ITableCellBorders,
} from 'docx';
import { splitContent, workLabel, type CaseRow, type DateRow } from './cases';
import type { DayRange } from './dates';
import { blobToPng, fetchImageBlob, imageSize, type Png } from './images';
import { parseLinks } from './links';
import { buildReport, type ReportLine, type ReportRow } from './report';
import { parseStats, statSource, type Stat } from './stats';
import { parseSummary, type SummaryLine } from './summaries';
import type { ImageEntry, Settings, WorkRecord } from './types';
import { isOffline } from './util';

/** 문서 제목은 전자결재 양식 이름 그대로 씁니다 */
const FORM_TITLE = '분기별 업무결과물 보고서';
const FONT = 'Malgun Gothic';
const MUTED = '71786F';
const PLACEHOLDER = '8C8C8C';
/** Word가 링크에 쓰는 파란색 */
const LINK = '0563C1';
/** 결재 양식 문서와 같은 A4 여백과 표 폭(twip) */
const PAGE = { width: 11906, height: 16838 };
export const MARGIN = { top: 850, right: 1134, bottom: 850, left: 1134 };
const LABEL_WIDTH = 2268;
const BODY_WIDTH = 7370;
const BORDER = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER, insideHorizontal: BORDER, insideVertical: BORDER };
const GRAY = { type: ShadingType.CLEAR, color: 'auto', fill: 'D9D9D9' };
const CELL_MARGINS = { top: 80, bottom: 40, left: 108, right: 108 };
/** 표 안 글자 9pt, 작은 글자 8.5pt */
const CELL_TEXT = 18;
const SMALL_TEXT = 17;
/** 기록 표: 왼쪽 증빙 칸과 오른쪽 작업 칸의 폭(twip). 합은 양식 표와 같습니다. */
const SHOT_WIDTH = 5300;
const NOTE_WIDTH = LABEL_WIDTH + BODY_WIDTH - SHOT_WIDTH;
/**
 * 기록 내용 안 날짜 표의 날짜 칸 폭(twip).
 * 10. 27.~10. 30.처럼 월과 일이 모두 두 자리인 기간도 한 줄에 들어갑니다.
 * 이 기간은 맑은 고딕 9pt로 1203twip이고, 칸 안쪽 여백 216twip을 더하면 1419twip입니다.
 */
const DATE_WIDTH = 1500;
/** 기록 내용 안 사용 기술 표에서 부분 이름을 적는 칸의 폭(twip) */
const STACK_WIDTH = 1700;
/** 성과 숫자 카드의 연한 바탕색. 카드 사이는 굵은 흰 선으로 띄웁니다. */
const CARD = { type: ShadingType.CLEAR, color: 'auto', fill: 'F0F2EC' };
const CARD_GAP = { style: BorderStyle.SINGLE, size: 36, color: 'FFFFFF' };
const CARD_GAPS = { top: CARD_GAP, bottom: CARD_GAP, left: CARD_GAP, right: CARD_GAP, insideHorizontal: CARD_GAP, insideVertical: CARD_GAP };
/** 증빙 칸에 들어가는 이미지 크기(px). 칸 폭에서 안쪽 여백을 뺀 만큼입니다. */
const MAX_IMAGE_WIDTH = 330;
const MAX_IMAGE_HEIGHT = 460;
/**
 * 이미지를 내용 아래에 넣을 때 이미지 크기(px).
 * 폭은 표 폭에서 안쪽 여백을 뺀 만큼입니다.
 * 이미지는 한 장씩 통째로 다음 쪽으로 넘어가므로, 높이는 그때 생기는 빈 곳이 반 쪽 남짓을 넘지 않게 정했습니다.
 */
const WIDE_IMAGE_WIDTH = 620;
const WIDE_IMAGE_HEIGHT = 560;
/** 한 기록을 여러 줄에 담을 때 줄 사이에 선을 긋지 않습니다 */
const NO_BORDER = { style: BorderStyle.NIL };
/** 이보다 넓은 이미지는 줄여서 넣습니다(문서 크기) */
const MAX_SOURCE_WIDTH = 1400;

export interface DocxOptions {
  /** 내보낸 날 */
  generatedOn: string;
  /** 첫 쪽 보고서 본문(결재 양식 칸)을 넣을지. 빼면 기록 표만 담습니다. 기본은 넣습니다. */
  includeForm?: boolean;
  /** 이미지를 내용 아래에 표 폭으로 크게 넣을지. 기본은 왼쪽 칸에 작게 넣고 오른쪽 칸에 내용을 씁니다. */
  imagesBelow?: boolean;
  /** 기록마다 맨 위에 적는 날짜 줄(예: 9/3 목, 11/3 ~ 12/21)을 뺄지. 기본은 넣습니다. */
  hideDates?: boolean;
  /** 기록 id마다 걸친 기간. 날짜별로 한 일을 빼고 넘긴 기록은 본문으로 기간을 알 수 없어서, 빼기 전에 구한 값을 받습니다. */
  spans?: ReadonlyMap<string, DayRange>;
  /** 같은 이미지를 여러 번 바꾸지 않도록 미리보기 창이 넘기는 변환 함수 */
  toPng?: (url: string) => Promise<Png>;
  onProgress?: (done: number, total: number) => void;
  /** 범위를 바꿔 다시 만들 때 하던 일을 멈춥니다 */
  signal?: AbortSignal;
}

/** 저장 서버의 이미지를 Word 에 넣을 PNG 로 준비합니다 */
export async function imageToPng(url: string): Promise<Png> {
  const blob = await fetchImageBlob(url);
  // 캡처는 대개 PNG 라서, 폭이 넘치지 않으면 다시 그리지 않고 원본을 그대로 넣습니다(미리보기가 훨씬 빨라짐)
  if (blob.type === 'image/png') {
    const { width, height } = await imageSize(blob);
    if (width > 0 && height > 0 && width <= MAX_SOURCE_WIDTH) return { data: await blob.arrayBuffer(), width, height };
  }
  return blobToPng(blob, MAX_SOURCE_WIDTH);
}

/** 줄바꿈을 Word 줄바꿈으로 바꿉니다 */
function textRuns(text: string, style: { color?: string; size?: number } = {}): TextRun[] {
  return text.split(/\r?\n/).map((line, i) => new TextRun({ text: line, break: i ? 1 : undefined, ...style }));
}

/** Word는 칸이 표로 끝나면 문서가 깨졌다고 보므로, 표로 끝나는 칸에는 빈 문단을 붙입니다 */
const closed = (children: (Paragraph | Table)[]) => (children[children.length - 1] instanceof Table ? [...children, new Paragraph({})] : children);

function cell(children: (Paragraph | Table)[], width: number, shaded = false, columnSpan?: number, borders?: ITableCellBorders): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    margins: CELL_MARGINS,
    shading: shaded ? GRAY : undefined,
    columnSpan,
    borders,
    children: closed(children),
  });
}

/** 기록 내용 안의 표 뒤에 두는 작은 빈칸 */
const tableGap = () => new Paragraph({ spacing: { after: 0, line: 200 } });

/** 기록 내용 안 표의 칸 글 */
const cellText = (value: string, bold = false, keepNext = false) => [
  new Paragraph({ keepNext, spacing: { line: 276 }, children: [new TextRun({ text: value, bold, size: CELL_TEXT })] }),
];

/** 기록 내용 안 표의 머리줄. 다음 줄과 같은 쪽에 두어 머리줄만 쪽 끝에 남지 않게 합니다. */
const headRow = (heads: string[], widths: number[]) =>
  new TableRow({ cantSplit: true, children: heads.map((head, i) => cell(cellText(head, true, true), widths[i], true)) });

/**
 * 기록 내용 안의 사례 표. 작성 예시처럼 항목, AI 초안, 담당자 수정본을 나란히 두고 머리줄과 항목 칸을 회색으로 칠합니다.
 * 사례 한 줄은 반 쪽을 넘기도 해서 쪽 사이에서 나뉠 수 있게 둡니다.
 * 나뉘지 않게 하면 남은 자리에 안 들어가는 사례가 통째로 다음 쪽으로 넘어가며 큰 빈 곳이 생깁니다.
 */
function caseTable(rows: CaseRow[], width: number): Table {
  const itemWidth = Math.round(width * 0.2);
  const draftWidth = Math.round((width - itemWidth) / 2);
  const widths = [itemWidth, draftWidth, width - itemWidth - draftWidth];
  return new Table({
    width: { size: width, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    borders: BORDERS,
    rows: [
      headRow(['항목', 'AI 초안', '담당자 수정본'], widths),
      ...rows.map(
        (row) =>
          new TableRow({
            children: [cell(cellText(row.item, true), widths[0], true), cell(cellText(row.draft), widths[1]), cell(cellText(row.revised), widths[2])],
          }),
      ),
    ],
  });
}

/** 기록 내용 안의 날짜 표. 날짜와 한 일 두 칸으로 두고 머리줄을 회색으로 칠합니다. */
function dateTable(rows: DateRow[], width: number): Table {
  const widths = [DATE_WIDTH, width - DATE_WIDTH];
  return new Table({
    width: { size: width, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    borders: BORDERS,
    rows: [
      headRow(['날짜', '한 일'], widths),
      ...rows.map((row) => new TableRow({ cantSplit: true, children: [cell(cellText(row.date), widths[0]), cell(cellText(row.text), widths[1])] })),
    ],
  });
}

/**
 * 성과 숫자 카드. 이미지 옆의 좁은 칸에는 두 장씩, 넓은 칸에는 세 장씩 놓습니다.
 * 마지막 줄에 자리가 남으면 마지막 카드를 넓혀 채웁니다.
 */
function statTable(stats: Stat[], width: number): Table {
  const columns = width < NOTE_WIDTH ? 2 : 3;
  const size = Math.floor(width / columns);
  const line = (text: string, style: { bold?: boolean; color?: string; size: number }) =>
    new Paragraph({ spacing: { line: 264 }, children: [new TextRun({ text, ...style })] });
  const card = (stat: Stat, columnSpan: number) =>
    new TableCell({
      width: { size: size * columnSpan, type: WidthType.DXA },
      margins: CELL_MARGINS,
      shading: CARD,
      columnSpan,
      children: [
        ...(stat.label ? [line(stat.label, { color: MUTED, size: SMALL_TEXT })] : []),
        line(stat.value, { bold: true, size: 28 }),
        ...(stat.note ? [line(stat.note, { color: MUTED, size: 16 })] : []),
      ],
    });
  return new Table({
    width: { size: size * columns, type: WidthType.DXA },
    columnWidths: Array.from({ length: columns }, () => size),
    layout: TableLayoutType.FIXED,
    borders: CARD_GAPS,
    rows: Array.from({ length: Math.ceil(stats.length / columns) }, (_, row) => {
      const cards = stats.slice(row * columns, (row + 1) * columns);
      return new TableRow({ cantSplit: true, children: cards.map((stat, i) => card(stat, i === cards.length - 1 ? columns - i : 1)) });
    }),
  });
}

/** 사용 기술 표. 부분과 사용 기술 두 칸으로 두고 머리줄을 회색으로 칠합니다. */
function stackTable(lines: SummaryLine[], width: number): Table {
  const widths = [STACK_WIDTH, width - STACK_WIDTH];
  return new Table({
    width: { size: width, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    borders: BORDERS,
    rows: [
      headRow(['부분', '사용 기술'], widths),
      ...lines.map((line) => new TableRow({ cantSplit: true, children: [cell(cellText(line.head ?? '', true), widths[0]), cell(cellText(line.text), widths[1])] })),
    ],
  });
}

function lineParagraph(line: ReportLine): Paragraph {
  const runs: TextRun[] = [];
  if (line.head) runs.push(new TextRun({ text: line.head, bold: true, size: CELL_TEXT }));
  if (line.text) {
    runs.push(new TextRun({ text: line.head ? `  ${line.text}` : line.text, size: CELL_TEXT, color: line.muted ? PLACEHOLDER : undefined }));
  }
  return new Paragraph({ spacing: { before: line.gap ? 120 : 0, after: 60, line: 288 }, children: runs });
}

/** 바로 가기 한 줄. 받은 사람이 Word와 PDF에서도 눌러 볼 수 있게 이름에 링크를 겁니다. */
function linkParagraphs(text: string): Paragraph[] {
  const links = parseLinks(text);
  if (!links.length) return [];
  const children = links.flatMap((link, i) => [
    ...(i ? [new TextRun({ text: ', ', size: CELL_TEXT })] : []),
    new ExternalHyperlink({ link: link.url, children: [new TextRun({ text: link.label, size: CELL_TEXT, color: LINK, underline: {} })] }),
    ...(link.note ? [new TextRun({ text: ` (${link.note})`, size: SMALL_TEXT, color: MUTED })] : []),
  ]);
  return [new Paragraph({ spacing: { after: 100, line: 288 }, children: [new TextRun({ text: '바로 가기  ', bold: true, size: CELL_TEXT }), ...children] })];
}

/** 전자결재 양식과 같은 두 칸 표. 왼쪽은 회색 칸 이름, 오른쪽은 채운 내용입니다. */
function reportTable(rows: ReportRow[]): Table {
  return new Table({
    width: { size: LABEL_WIDTH + BODY_WIDTH, type: WidthType.DXA },
    columnWidths: [LABEL_WIDTH, BODY_WIDTH],
    layout: TableLayoutType.FIXED,
    borders: BORDERS,
    rows: rows.map(
      (row) =>
        new TableRow({
          cantSplit: true,
          children: [
            cell(
              [
                new Paragraph({ spacing: { after: 60, line: 288 }, children: [new TextRun({ text: row.label, bold: true, size: CELL_TEXT })] }),
                ...(row.sub ? [new Paragraph({ spacing: { after: 60, line: 288 }, children: textRuns(row.sub, { size: CELL_TEXT }) })] : []),
              ],
              LABEL_WIDTH,
              true,
            ),
            cell(row.lines.length ? row.lines.map(lineParagraph) : [new Paragraph({})], BODY_WIDTH),
          ],
        }),
    ),
  });
}

const headCell = (text: string, width: number) =>
  cell([new Paragraph({ spacing: { line: 288 }, children: [new TextRun({ text, bold: true, size: CELL_TEXT })] })], width, true);

/**
 * 이미지를 내용 아래에 넣는 기록의 줄들입니다.
 * 맨 위 줄에는 날짜와 제목만 담고 회색으로 칠해서, 기록이 어디서 시작하는지 보이게 합니다.
 * 그다음 줄에 내용과 효과를 담고, 그 아래 줄부터 이미지를 한 장씩 담습니다.
 * 내용 줄은 쪽 사이에서 나뉠 수 있어서, 사례 표와 날짜 표로 길어져도 제목 바로 아래부터 이어서 씁니다.
 * 이미지 줄은 나뉘지 않게 해서 한 장이 쪽 사이에서 잘리지 않고 통째로 다음 쪽으로 넘어갑니다.
 * 제목 줄은 다음 줄과 같은 쪽에 붙여 두어 제목만 쪽 끝에 남지 않게 합니다.
 * 내용과 이미지 줄 사이에는 선을 긋지 않아 한 칸처럼 보입니다.
 */
function stackedRows(head: Paragraph, notes: (Paragraph | Table)[], shots: Paragraph[]): TableRow[] {
  const width = { size: SHOT_WIDTH + NOTE_WIDTH, type: WidthType.DXA };
  const parts = [...(notes.length ? [{ children: notes, text: true }] : []), ...shots.map((shot) => ({ children: [shot], text: false }))];
  return [
    new TableRow({ cantSplit: true, children: [new TableCell({ width, margins: CELL_MARGINS, shading: GRAY, children: [head] })] }),
    ...parts.map(
      ({ children, text }, i) =>
        new TableRow({
          cantSplit: !text,
          children: [
            new TableCell({
              width,
              margins: CELL_MARGINS,
              borders: { ...(i > 0 ? { top: NO_BORDER } : {}), ...(i < parts.length - 1 ? { bottom: NO_BORDER } : {}) },
              children: closed(children),
            }),
          ],
        }),
    ),
  ];
}

/**
 * Word(.docx) 문서. 첫 쪽은 전자결재 양식 칸 순서대로 채운 표, 다음 쪽부터 기록마다 증빙 이미지와 내용을 한 줄씩 담은 표입니다.
 * 첫 쪽을 빼면 기록 표만 담습니다. 표 없는 버전으로 받을 때는 내보내기 창이 기록을 그 버전으로 바꿔서 넘깁니다.
 */
export async function buildDocxExport(
  records: readonly WorkRecord[],
  settings: Settings,
  images: Map<string, ImageEntry>,
  options: DocxOptions,
): Promise<Blob> {
  const report = buildReport(records, settings, options.spans);
  const list = report.records;
  const toPng = options.toPng ?? imageToPng;
  const total = list.reduce((n, r) => n + r.images.length, 0);
  const withForm = options.includeForm !== false;
  let done = 0;
  options.onProgress?.(done, total);

  // 머리 부분은 결재 양식 문서와 같은 글자 크기와 간격으로 씁니다
  const children: (Paragraph | Table)[] = withForm
    ? [
        new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(FORM_TITLE)] }),
        new Paragraph({
          spacing: { after: 40, line: 300 },
          children: [new TextRun({ text: `${report.periodLabel}, ${settings.team.trim() || '[부서]'}`, size: 19 })],
        }),
        new Paragraph({
          spacing: { after: 240, line: 300 },
          children: [new TextRun({ text: `업무 기록 ${list.length}건, 증빙 ${total}장. ${options.generatedOn} 내보냄`, color: MUTED, size: 17 })],
        }),
        new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('1. 보고서 본문')] }),
        reportTable(report.rows),
      ]
    : [];
  // 첫 쪽 본문 뒤의 기록 표는 새 쪽에서 시작하고, 제목 없이 기간과 건수만 작게 적습니다.
  // 첫 쪽을 빼면 결과물만 따로 내는 문서라서 이 글 없이 표로 바로 시작합니다.
  if (withForm) {
    children.push(
      new Paragraph({
        pageBreakBefore: true,
        spacing: { after: 120 },
        children: [new TextRun({ text: `${report.periodText}, 날짜순 ${list.length}건`, color: MUTED, size: 17 })],
      }),
    );
  }

  // 기록마다 한 줄: 왼쪽은 증빙 이미지, 오른쪽은 날짜, 제목, 내용과 효과(앱의 상세 화면과 같은 배치).
  // 이미지가 없으면 두 칸을 합칩니다.
  // 이미지를 내용 아래에 넣으면 칸이 하나뿐이라 칸 이름 줄을 두지 않습니다.
  const below = options.imagesBelow === true;
  const [maxWidth, maxHeight] = below ? [WIDE_IMAGE_WIDTH, WIDE_IMAGE_HEIGHT] : [MAX_IMAGE_WIDTH, MAX_IMAGE_HEIGHT];
  const rows: TableRow[] = below
    ? []
    : [new TableRow({ tableHeader: true, cantSplit: true, children: [headCell('증빙', SHOT_WIDTH), headCell('작업', NOTE_WIDTH)] })];
  for (const r of list) {
    const shots: Paragraph[] = [];
    for (const ref of r.images) {
      options.signal?.throwIfAborted();
      const entry = images.get(ref.id);
      try {
        if (!entry) throw new Error('missing');
        const png = await toPng(entry.url);
        const scale = Math.min(1, maxWidth / png.width, maxHeight / png.height);
        const width = Math.max(1, Math.round(png.width * scale));
        const height = Math.max(1, Math.round(png.height * scale));
        // 이미지 아래에 설명은 달지 않습니다.
        // 옆 칸에 여러 장이면 사이만 조금 띄우고, 내용 아래에 넣으면 내용과 첫 장 사이를 띄웁니다(다음 장부터는 줄이 바뀌며 떨어집니다).
        const gap = below ? !shots.length : shots.length > 0;
        shots.push(
          new Paragraph({
            spacing: { before: gap ? 120 : 0 },
            children: [new ImageRun({ type: 'png', data: png.data, transformation: { width, height } })],
          }),
        );
      } catch (err) {
        // 서버가 꺼졌으면 이미지마다 빈칸을 넣지 않고 문서 만들기를 멈춥니다
        if (isOffline(err)) throw err;
        shots.push(new Paragraph({ children: [new TextRun({ text: `이미지를 넣지 못했어요: ${ref.name}`, color: MUTED, size: SMALL_TEXT })] }));
      }
      done += 1;
      options.onProgress?.(done, total);
    }

    // 유형과 도구는 첫 쪽 표에 모아 적으므로 기록마다 되풀이하지 않습니다.
    // 사례 표는 기록 칸 안쪽 폭에 맞춥니다
    const inner = (below || !shots.length ? SHOT_WIDTH + NOTE_WIDTH : NOTE_WIDTH) - CELL_MARGINS.left - CELL_MARGINS.right;
    const day = workLabel(r, options.spans?.get(r.id));
    // 이미지를 내용 아래에 넣을 때는 날짜와 제목을 회색 제목 줄로 따로 뺍니다.
    // 옆 칸에 넣을 때는 기록 줄이 쪽 사이에서 나뉠 수 있어서, 날짜와 제목은 다음 문단과 같은 쪽에 붙여 쪽 끝에 홀로 남지 않게 합니다.
    const notes: (Paragraph | Table)[] = below
      ? []
      : [
          ...(options.hideDates
            ? []
            : [new Paragraph({ keepNext: true, spacing: { after: 40 }, children: [new TextRun({ text: day, color: MUTED, size: SMALL_TEXT })] })]),
          new Paragraph({ keepNext: true, spacing: { after: 100, line: 288 }, children: [new TextRun({ text: r.title, bold: true, size: 20 })] }),
        ];
    notes.push(...linkParagraphs(r.links ?? ''));
    const stats = parseStats(r.stats ?? '');
    if (stats.length) {
      const source = statSource(r.stats ?? '');
      notes.push(statTable(stats, inner));
      notes.push(source ? new Paragraph({ spacing: { before: 40, after: 140, line: 264 }, children: [new TextRun({ text: `출처: ${source}`, color: MUTED, size: 16 })] }) : tableGap());
    }
    // 내용에 "AI 초안:"과 "담당자 수정:" 줄이 짝으로 있으면 그 부분은 사례 표로, 날짜로 시작하는 줄이 이어지면 날짜 표로 바꿉니다
    const parts = splitContent(r.description.trim());
    // 이미지를 옆 칸에 넣을 때 내용 맨 끝의 날짜 표는 기록 칸 아래에 표 폭 그대로 따로 넣습니다.
    // 좁은 오른쪽 칸에 넣으면 한 일이 여러 줄로 접혀 표가 세로로 길게 늘어집니다.
    // 사용 기술 표도 글이 길어서 같은 줄에 이어 넣습니다.
    const beside = !below && shots.length > 0;
    const stack = parseSummary(r.stack ?? '');
    const last = parts[parts.length - 1];
    const trailing = beside && last?.kind === 'dates' ? last : undefined;
    for (const part of trailing ? parts.slice(0, -1) : parts) {
      if (part.kind === 'text') notes.push(new Paragraph({ spacing: { after: 100, line: 288 }, children: textRuns(part.text, { size: CELL_TEXT }) }));
      else notes.push(part.kind === 'cases' ? caseTable(part.rows, inner) : dateTable(part.rows, inner), tableGap());
    }
    if (stack.length && !beside) notes.push(stackTable(stack, inner), tableGap());
    if (r.effect.trim()) {
      notes.push(
        new Paragraph({
          spacing: { line: 288 },
          children: [new TextRun({ text: '효과와 메모  ', bold: true, size: CELL_TEXT }), ...textRuns(r.effect.trim(), { size: CELL_TEXT })],
        }),
      );
    }
    if (below) {
      const head = new Paragraph({
        keepNext: true,
        spacing: { line: 288 },
        children: [
          ...(options.hideDates ? [] : [new TextRun({ text: `${day}   `, size: SMALL_TEXT })]),
          new TextRun({ text: r.title, bold: true, size: 20 }),
        ],
      });
      rows.push(...stackedRows(head, notes, shots));
    } else {
      const wide = SHOT_WIDTH + NOTE_WIDTH - CELL_MARGINS.left - CELL_MARGINS.right;
      const tables = [
        ...(trailing ? [dateTable(trailing.rows, wide), tableGap()] : []),
        ...(stack.length && beside ? [stackTable(stack, wide), tableGap()] : []),
      ];
      // 날짜 표와 사용 기술 표 줄을 아래에 붙일 때는 사이 선을 지워 한 기록으로 보이게 합니다
      const open = tables.length ? { bottom: NO_BORDER } : undefined;
      const cells = shots.length
        ? [cell(shots, SHOT_WIDTH, false, undefined, open), cell(notes, NOTE_WIDTH, false, undefined, open)]
        : [cell(notes, SHOT_WIDTH + NOTE_WIDTH, false, 2)];
      // 기록 줄과 그 아래 표 줄은 쪽 사이에서 나뉠 수 있게 둡니다.
      // 나뉘지 않게 하면 한 쪽을 넘는 기록은 넘친 부분이 잘리고, 그보다 작아도 남은 자리에 안 들어가면 통째로 넘어가며 큰 빈 곳이 생깁니다.
      // 이미지는 한 장씩 통째로 다음 쪽으로 넘어갑니다.
      rows.push(new TableRow({ children: cells }));
      if (tables.length) rows.push(new TableRow({ children: [cell(tables, SHOT_WIDTH + NOTE_WIDTH, false, 2, { top: NO_BORDER })] }));
    }
  }
  children.push(
    new Table({
      width: { size: SHOT_WIDTH + NOTE_WIDTH, type: WidthType.DXA },
      columnWidths: below ? [SHOT_WIDTH + NOTE_WIDTH] : [SHOT_WIDTH, NOTE_WIDTH],
      layout: TableLayoutType.FIXED,
      borders: BORDERS,
      rows,
    }),
  );
  options.signal?.throwIfAborted();

  const doc = new Document({
    creator: 'Worklog',
    title: `${withForm ? FORM_TITLE : '업무 기록'} (${report.periodLabel})`,
    styles: {
      default: {
        document: { run: { font: FONT, size: 20, color: '000000' } },
        title: { run: { font: FONT, size: 30, bold: true, color: '000000' }, paragraph: { spacing: { before: 0, after: 40, line: 300 } } },
        heading1: { run: { font: FONT, size: 23, bold: true, color: '000000' }, paragraph: { spacing: { before: 0, after: 120, line: 300 } } },
        heading2: { run: { font: FONT, size: 21, bold: true, color: '000000' } },
      },
    },
    sections: [{ properties: { page: { size: PAGE, margin: MARGIN } }, children }],
  });
  return Packer.toBlob(doc);
}
