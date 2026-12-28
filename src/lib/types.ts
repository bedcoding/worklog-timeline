/** 작업 유형. 타임라인 점 색과 목록 칩 색을 정합니다. */
export type WorkType = 'dev' | 'doc' | 'design' | 'etc';

/** 기록에 붙은 증빙 이미지의 참조. 실제 파일은 데이터 폴더의 기록 폴더 안에 있습니다. */
export interface ImageRef {
  id: string;
  label: string;
  /** 처음 넣을 때의 파일 이름 */
  name: string;
  /** 기록 폴더 안 파일 이름(1.png 등). 저장 서버가 저장할 때 정하므로 새로 넣는 이미지에는 없습니다. */
  file?: string;
}

/** 기록 1건 */
export interface WorkRecord {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  type: WorkType;
  /** 사용한 도구(좌석) id 목록. 설정의 tools 를 가리킵니다. */
  toolIds: string[];
  title: string;
  /** 작업 내용: 무엇을 했고 도구를 어떻게 썼는지 */
  description: string;
  /** 효과와 메모: 이전 방식과 비교, 한계 */
  effect: string;
  /**
   * 성과 숫자: 한 줄에 하나씩 "이름: 숫자 (설명)"으로 적은 글.
   * 상세 화면과 Word, PDF에 큰 숫자 카드로 넣습니다.
   * "출처: "로 시작하는 줄은 카드 아래에 작게 넣습니다.
   * 적었을 때만 record.json 에 남깁니다.
   */
  stats?: string;
  /**
   * 바로 가기: 직접 들어가 볼 수 있는 주소를 한 줄에 하나씩 "이름: 주소"로 적은 글.
   * 상세 화면과 Word, PDF에서 누르면 열립니다.
   * 적었을 때만 record.json 에 남깁니다.
   */
  links?: string;
  /**
   * 사용 기술: 어느 부분에 어떤 기술을 썼는지 한 줄에 하나씩 "부분: 기술"로 적은 글.
   * 상세 화면과 Word, PDF에 두 칸 표로 넣습니다.
   * 적었을 때만 record.json 에 남깁니다.
   */
  stack?: string;
  /**
   * 작성 근거: 내용과 숫자를 어디서 확인했는지 한 줄에 하나씩 적은 글.
   * 상세 화면에만 보여 주고 Word와 PDF에는 넣지 않습니다.
   * 적었을 때만 record.json 에 남깁니다.
   */
  basis?: string;
  /** 표 없는 버전으로 따로 쓴 글. 위의 제목, 내용, 효과는 표 있는 버전입니다. */
  plain?: PlainVersion;
  /**
   * 대표 업무인지.
   * 목록 맨 위 대표 업무 묶음으로 올리고 타임라인 점과 목록에 별을 붙입니다.
   * 화면에만 쓰고, 내보내기의 선택이나 보고서 내용에는 영향을 주지 않습니다.
   * 대표 업무일 때만 record.json 에 적습니다.
   */
  featured?: boolean;
  images: ImageRef[];
  /** 예시 데이터 여부. 설정이나 상단 버튼으로 한 번에 지울 수 있습니다. */
  sample: boolean;
  createdAt: number;
  updatedAt: number;
}

/**
 * 사례 표 없이 따로 쓴 제목, 내용, 효과. 내보내기에서 "표 없는 버전으로"를 고르면 이 글을 씁니다.
 * 비워 둔 칸은 표 있는 버전의 글을 쓰고, 내용에서는 사례 표만 뺍니다.
 */
export interface PlainVersion {
  title?: string;
  description?: string;
  effect?: string;
}

/** 팀이 쓰는 도구(좌석). 보고서의 「사용 도구 / 좌석 등급」 칸을 만듭니다. */
export interface Tool {
  id: string;
  name: string;
  /** 좌석 등급. 예: Premium */
  seat: string;
  /** 좌석 수, 사용자, 부여일 같은 메모 */
  note: string;
}

/** 보고서 표에서 내보내기 창이 고쳐 쓰게 하는 칸 */
export type ReportField = 'tools' | 'outputs' | 'effects' | 'opinion' | 'attachments';

export interface Settings {
  team: string;
  author: string;
  tools: Tool[];
  /**
   * 내보내기 창에서 보고 분기 칸을 고쳐 쓴 값. 기록 날짜로 정한 기간 글(예: 2026년 3분기(7. 1.~9. 30.))을 열쇠로 둬서
   * 같은 기간을 다시 내보낼 때만 불러옵니다.
   */
  periods?: Record<string, string>;
  /** 내보내기 창에서 고쳐 쓴 보고서 칸. 보고 분기처럼 기록 날짜로 정한 기간 글을 열쇠로 두고, 같은 기간을 다시 내보낼 때만 불러옵니다. */
  reportEdits?: Record<string, Partial<Record<ReportField, string>>>;
}

/** 아직 저장하지 않은 이미지 원본(예시 그림, 예전 브라우저 저장소에서 꺼낸 이미지) */
export interface StoredImage {
  id: string;
  blob: Blob;
  name: string;
}

/** 화면에서 쓰는 이미지. url 은 저장 서버가 데이터 폴더의 파일을 내려주는 주소입니다. */
export interface ImageEntry {
  id: string;
  name: string;
  url: string;
}

export type ViewKind = 'recent' | 'month' | 'quarter' | 'year';

/** 기록 추가와 수정 폼이 넘기는 값 */
export interface RecordDraft {
  date: string;
  type: WorkType;
  toolIds: string[];
  title: string;
  description: string;
  effect: string;
  stats?: string;
  links?: string;
  stack?: string;
  basis?: string;
  plain?: PlainVersion;
  featured?: boolean;
}
