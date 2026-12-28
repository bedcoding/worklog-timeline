import { useEffect, useRef, useState } from 'react';
import { joinDescription, splitDescription, splitTrailingDates } from '../lib/cases';
import { isValidISO } from '../lib/dates';
import { ACCEPT_ATTR, hasFiles, imagesFromClipboard, imagesFromDrop } from '../lib/images';
import { findBrokenLink } from '../lib/links';
import type { ImageEntry, PlainVersion, RecordDraft, Settings, WorkRecord, WorkType } from '../lib/types';
import { uid } from '../lib/util';
import { WORK_TYPES, WORK_TYPE_ORDER } from '../lib/workTypes';
import { IconClose } from './Icons';
import { Modal } from './Modal';

interface RecordFormDialogProps {
  open: boolean;
  mode: 'add' | 'edit';
  record?: WorkRecord;
  initialFiles?: File[];
  defaultDate: string;
  settings: Settings;
  images: Map<string, ImageEntry>;
  onClose: () => void;
  onSubmit: (draft: RecordDraft, files: File[], removedImageIds: string[]) => Promise<void>;
  onManageTools: () => void;
}

export function RecordFormDialog(props: RecordFormDialogProps) {
  return (
    <Modal open={props.open} onClose={props.onClose} labelledBy="record-form-title" className="record-dialog">
      <RecordForm {...props} />
    </Modal>
  );
}

interface Pending {
  key: string;
  file: File;
}

const TITLE_HINT = '예: 반복하던 정리 작업을 자동화함';
const DESCRIPTION_HINT = '무엇을 했고, 도구를 어떻게 썼는지 짧게 적어 보세요.';
const DATES_HINT = '8. 7. 서버 주소를 한 곳으로 모음\n8. 11.~8. 13. 배너 메뉴를 새 서버로 옮김';
const LINKS_HINT = '이벤트 페이지: https://example.com/event';
const STACK_HINT = '화면: React와 TypeScript로 만듦\n저장: 기록 하나를 JSON 파일 하나로 남김';
const STATS_HINT = '처리 시간: 30초 (전에는 10분)\n절약한 시간: 주 3시간';
const BASIS_HINT = '정렬 기준: 8월 11일 커밋\n처리 시간 10초: 시험 서버에서 직접 잼';
const EFFECT_HINT = '이전 방식과 비교해 적으면 보고서에 그대로 쓰기 좋아요. 예: 1건에 하루 걸리던 초안이 반나절로 줄었음';

/**
 * 고른 파일 미리보기. 미리보기 주소를 effect 안에서 만들고 정리합니다.
 * (React 개발 모드는 화면을 한 번 붙였다 떼었다 다시 붙이는데, 처음에 만든 주소를 그때 정리해 버리면 그림이 깨집니다.)
 */
function FilePreview({ file }: { file: File }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url ? <img src={url} alt="" /> : <span className="thumb-missing" />;
}

/** 대화상자가 열릴 때마다 새로 그려져서, 열 때의 기록 값으로 시작합니다 */
function RecordForm({ mode, record, initialFiles, defaultDate, settings, images, onClose, onSubmit, onManageTools }: RecordFormDialogProps) {
  const [date, setDate] = useState(record?.date ?? defaultDate);
  const [type, setType] = useState<WorkType>(record?.type ?? 'dev');
  const [toolIds, setToolIds] = useState<string[]>(record?.toolIds ?? (settings.tools[0] ? [settings.tools[0].id] : []));
  const [title, setTitle] = useState(record?.title ?? '');
  // 내용 끝의 사례 묶음과 날짜 줄은 사례 칸과 날짜 칸으로 꺼내 보여 주고, 저장할 때 다시 내용 끝에 붙입니다
  const [initial] = useState(() => splitDescription(record?.description ?? ''));
  const [description, setDescription] = useState(initial.body);
  const [cases, setCases] = useState(() => initial.cases.map((c) => ({ ...c, key: uid() })));
  const [dates, setDates] = useState(initial.dates);
  // 방금 추가한 사례의 항목 칸에만 포커스를 줍니다
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [effect, setEffect] = useState(record?.effect ?? '');
  const [stats, setStats] = useState(record?.stats ?? '');
  const [links, setLinks] = useState(record?.links ?? '');
  const [stack, setStack] = useState(record?.stack ?? '');
  const [basis, setBasis] = useState(record?.basis ?? '');
  // 제목, 내용, 효과 칸은 고른 버전의 글을 보여 줍니다. 표 없는 버전에서 비워 둔 칸은 표 있는 버전의 글이 흐리게 보입니다.
  const [version, setVersion] = useState<'table' | 'plain'>('table');
  const [plainTitle, setPlainTitle] = useState(record?.plain?.title ?? '');
  const [plainInitial] = useState(() => splitTrailingDates(record?.plain?.description ?? ''));
  const [plainDescription, setPlainDescription] = useState(plainInitial.body);
  const [plainDates, setPlainDates] = useState(plainInitial.dates);
  const [plainEffect, setPlainEffect] = useState(record?.plain?.effect ?? '');
  const isPlain = version === 'plain';
  // 표 없는 버전의 내용 칸과 날짜 칸은 한 글로 저장되므로, 둘 다 비었을 때만 표 있는 버전의 글을 흐리게 보여 줍니다
  const plainBlank = !plainDescription.trim() && !plainDates.trim();
  const [featured, setFeatured] = useState(record?.featured ?? false);
  const [removed, setRemoved] = useState<string[]>([]);
  const [pending, setPending] = useState<Pending[]>(() => (initialFiles ?? []).map((file) => ({ key: uid(), file })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dropActive, setDropActive] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const addFiles = (files: File[]) => {
    if (!files.length) return;
    setPending((list) => [...list, ...files.map((file) => ({ key: uid(), file }))]);
  };
  const removePending = (key: string) => setPending((list) => list.filter((p) => p.key !== key));
  const toggleTool = (id: string) => setToolIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const addCase = () => {
    const key = uid();
    setCases((list) => [...list, { key, item: '', draft: '', revised: '' }]);
    setFocusKey(key);
  };
  const editCase = (key: string, field: 'item' | 'draft' | 'revised', value: string) =>
    setCases((list) => list.map((c) => (c.key === key ? { ...c, [field]: value } : c)));
  const removeCase = (key: string) => setCases((list) => list.filter((c) => c.key !== key));

  const existing = (record?.images ?? []).filter((img) => !removed.includes(img.id));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('어떤 작업을 했는지 한 줄로 적어 주세요.');
      setVersion('table');
      titleRef.current?.focus();
      return;
    }
    if (!isValidISO(date)) {
      setError('날짜를 다시 골라 주세요.');
      return;
    }
    const brokenLink = findBrokenLink(links);
    if (brokenLink) {
      setError(`바로 가기에 https://로 시작하는 주소가 없는 줄이 있어요: ${brokenLink}`);
      return;
    }
    const plain: PlainVersion = {};
    const plainText = joinDescription(plainDescription, [], plainDates);
    if (plainTitle.trim()) plain.title = plainTitle.trim();
    if (plainText) plain.description = plainText;
    if (plainEffect.trim()) plain.effect = plainEffect.trim();
    setBusy(true);
    setError('');
    try {
      await onSubmit(
        {
          date,
          type,
          toolIds,
          title: cleanTitle,
          description: joinDescription(description, cases, dates),
          effect: effect.trim(),
          stats: stats.trim() || undefined,
          links: links.trim() || undefined,
          stack: stack.trim() || undefined,
          basis: basis.trim() || undefined,
          plain: Object.keys(plain).length ? plain : undefined,
          featured,
        },
        pending.map((p) => p.file),
        removed,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장하지 못했어요. 다시 시도해 주세요.');
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      onPaste={(e) => {
        const files = imagesFromClipboard(e.clipboardData);
        if (!files.length) return;
        e.preventDefault();
        addFiles(files);
      }}
    >
      <div className="dialog-top">
        <h2 id="record-form-title">{mode === 'add' ? '작업 하나 남기기' : '기록 수정'}</h2>
        <button type="button" className="icon-button" aria-label="닫기" onClick={onClose}>
          <IconClose />
        </button>
      </div>
      <p className="dialog-note">한 줄 메모와 화면 한 장이면 충분해요. 캡처한 화면은 이 창에서 Ctrl+V로 바로 붙여 넣을 수 있어요.</p>
      <div className="form-grid">
        <label className="field">
          시작일
          <input type="date" value={date} required onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          작업 유형
          <select value={type} onChange={(e) => setType(e.target.value as WorkType)}>
            {WORK_TYPE_ORDER.map((t) => (
              <option key={t} value={t}>
                {WORK_TYPES[t].label}
              </option>
            ))}
          </select>
        </label>
        <div className="field wide">
          <span className="field-label">사용한 도구</span>
          {settings.tools.length ? (
            <div className="tool-picker" role="group" aria-label="사용한 도구">
              {settings.tools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  className="tool-option"
                  aria-pressed={toolIds.includes(tool.id)}
                  onClick={() => toggleTool(tool.id)}
                >
                  {tool.name}
                </button>
              ))}
              <button type="button" className="text-button" onClick={onManageTools}>
                도구 관리
              </button>
            </div>
          ) : (
            <p className="field-hint">
              등록된 도구가 없어요.{' '}
              <button type="button" className="text-button inline" onClick={onManageTools}>
                설정에서 도구 추가
              </button>
            </p>
          )}
        </div>
        <div className="range-tabs version-tabs" role="group" aria-label="내용 버전">
          <button type="button" className="range-tab" aria-pressed={!isPlain} onClick={() => setVersion('table')}>
            표 있는 버전
          </button>
          <button type="button" className="range-tab" aria-pressed={isPlain} onClick={() => setVersion('plain')}>
            표 없는 버전
          </button>
        </div>
        <label className="field wide">
          어떤 작업을 했나요?
          <input
            ref={titleRef}
            value={isPlain ? plainTitle : title}
            maxLength={80}
            placeholder={isPlain ? title.trim() || TITLE_HINT : TITLE_HINT}
            onChange={(e) => (isPlain ? setPlainTitle : setTitle)(e.target.value)}
          />
        </label>
        <label className="field wide">
          작업 내용
          <textarea
            value={isPlain ? plainDescription : description}
            maxLength={600}
            placeholder={isPlain ? (plainBlank && description.trim()) || DESCRIPTION_HINT : DESCRIPTION_HINT}
            onChange={(e) => (isPlain ? setPlainDescription : setDescription)(e.target.value)}
          />
        </label>
        {!isPlain && (
          <div className="field wide">
            <span className="field-label">AI 초안과 담당자 수정 (선택)</span>
            {cases.length > 0 && (
              <div className="case-list">
                {cases.map((c, i) => (
                  <div key={c.key} className="case-card" role="group" aria-label={`사례 ${i + 1}`}>
                    <div className="case-head">
                      <span>사례 {i + 1}</span>
                      <button type="button" className="text-button" aria-label={`사례 ${i + 1} 빼기`} onClick={() => removeCase(c.key)}>
                        빼기
                      </button>
                    </div>
                    <input
                      className="case-item"
                      value={c.item}
                      maxLength={40}
                      autoFocus={c.key === focusKey}
                      placeholder="항목 (예: 정렬 기준)"
                      aria-label={`사례 ${i + 1} 항목`}
                      onChange={(e) => editCase(c.key, 'item', e.target.value)}
                    />
                    <label className="case-field">
                      AI 초안
                      <textarea
                        value={c.draft}
                        maxLength={300}
                        placeholder="AI가 처음 만든 것"
                        aria-label={`사례 ${i + 1} AI 초안`}
                        onChange={(e) => editCase(c.key, 'draft', e.target.value)}
                      />
                    </label>
                    <label className="case-field">
                      담당자 수정
                      <textarea
                        value={c.revised}
                        maxLength={300}
                        placeholder="검토해서 고친 것"
                        aria-label={`사례 ${i + 1} 담당자 수정`}
                        onChange={(e) => editCase(c.key, 'revised', e.target.value)}
                      />
                    </label>
                  </div>
                ))}
              </div>
            )}
            <p className="field-hint">
              <button type="button" className="text-button inline" onClick={addCase}>
                사례 추가
              </button>{' '}
              Word와 PDF에서 &ldquo;항목 | AI 초안 | 담당자 수정본&rdquo; 표로 들어가요.
            </p>
          </div>
        )}
        <div className="field wide">
          <span className="field-label">날짜별로 한 일 (선택)</span>
          <textarea
            className="dates-input"
            value={isPlain ? plainDates : dates}
            maxLength={2000}
            placeholder={isPlain ? (plainBlank && dates.trim()) || DATES_HINT : DATES_HINT}
            aria-label="날짜별로 한 일"
            onChange={(e) => (isPlain ? setPlainDates : setDates)(e.target.value)}
          />
          <p className="field-hint">한 줄에 하나씩 날짜로 시작해 두 줄 이상 적으면 Word와 PDF에서 &ldquo;날짜 | 한 일&rdquo; 표로 들어가요.</p>
        </div>
        <div className="field wide">
          <span className="field-label">사용 기술 (선택)</span>
          <textarea
            className="dates-input"
            value={stack}
            maxLength={4000}
            placeholder={STACK_HINT}
            aria-label="사용 기술"
            onChange={(e) => setStack(e.target.value)}
          />
          <p className="field-hint">어느 부분에 어떤 기술을 썼는지 한 줄에 하나씩 적어요. 상세 화면과 Word, PDF에 &ldquo;부분 | 사용 기술&rdquo; 표로 들어가요.</p>
        </div>
        <div className="field wide">
          <span className="field-label">성과 숫자 (선택)</span>
          <textarea
            className="dates-input"
            value={stats}
            maxLength={2000}
            placeholder={STATS_HINT}
            aria-label="성과 숫자"
            onChange={(e) => setStats(e.target.value)}
          />
          <p className="field-hint">한 줄에 하나씩 &ldquo;이름: 숫자 (설명)&rdquo;으로 적어요. 상세 화면과 Word, PDF에 큰 숫자 카드로 들어가요. &ldquo;출처: &rdquo;로 시작하는 줄은 카드 아래에 작게 들어가요.</p>
        </div>
        <label className="field wide">
          효과와 메모
          <textarea
            value={isPlain ? plainEffect : effect}
            maxLength={600}
            placeholder={isPlain ? effect.trim() || EFFECT_HINT : EFFECT_HINT}
            onChange={(e) => (isPlain ? setPlainEffect : setEffect)(e.target.value)}
          />
        </label>
        <div className="field wide">
          <span className="field-label">바로 가기 (선택)</span>
          <textarea
            className="dates-input"
            value={links}
            maxLength={2000}
            placeholder={LINKS_HINT}
            aria-label="바로 가기"
            onChange={(e) => setLinks(e.target.value)}
          />
          <p className="field-hint">직접 들어가 볼 수 있는 주소를 한 줄에 하나씩 적어요. 상세 화면과 Word, PDF에서 누르면 열려요.</p>
        </div>
        <div className="field wide">
          <span className="field-label">작성 근거 (선택)</span>
          <textarea
            className="dates-input"
            value={basis}
            maxLength={4000}
            placeholder={BASIS_HINT}
            aria-label="작성 근거"
            onChange={(e) => setBasis(e.target.value)}
          />
          <p className="field-hint">내용과 숫자를 어디서 확인했는지 한 줄에 하나씩 적어요. 상세 화면에만 보이고 Word와 PDF에는 들어가지 않아요.</p>
        </div>
        <div className="field wide checks">
          <label className="check-line">
            <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
            대표 업무로 표시
          </label>
        </div>
        <div className="field wide">
          <span className="field-label">증빙 이미지 (선택)</span>
          <div
            className={`drop-zone${dropActive ? ' active' : ''}`}
            onDragOver={(e) => {
              if (!hasFiles(e.dataTransfer)) return;
              e.preventDefault();
              setDropActive(true);
            }}
            onDragLeave={() => setDropActive(false)}
            onDrop={(e) => {
              if (!hasFiles(e.dataTransfer)) return;
              e.preventDefault();
              setDropActive(false);
              addFiles(imagesFromDrop(e.dataTransfer));
            }}
          >
            {(existing.length > 0 || pending.length > 0) && (
              <div className="form-thumbs">
                {existing.map((img) => {
                  const entry = images.get(img.id);
                  return (
                    <figure key={img.id} className="form-thumb">
                      {entry ? <img src={entry.url} alt="" /> : <span className="thumb-missing" />}
                      <figcaption>{img.label}</figcaption>
                      <button type="button" aria-label={`${img.label} 빼기`} onClick={() => setRemoved((r) => [...r, img.id])}>
                        <IconClose />
                      </button>
                    </figure>
                  );
                })}
                {pending.map((p, i) => (
                  <figure key={p.key} className="form-thumb is-new">
                    <FilePreview file={p.file} />
                    <figcaption>새 이미지 {i + 1}</figcaption>
                    <button type="button" aria-label={`새 이미지 ${i + 1} 빼기`} onClick={() => removePending(p.key)}>
                      <IconClose />
                    </button>
                  </figure>
                ))}
              </div>
            )}
            <div className="drop-copy">
              <span>여기에 끌어놓거나 Ctrl+V로 붙여넣기</span>
              <label className="file-button">
                파일 고르기
                <input
                  type="file"
                  accept={ACCEPT_ATTR}
                  multiple
                  onChange={(e) => {
                    addFiles(Array.from(e.target.files ?? []));
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <span className="drop-help">PNG, JPG, WebP, GIF 파일을 10MB까지 넣을 수 있어요. 이미지는 이 PC의 데이터 폴더에 원본 그대로 저장되고 밖으로 보내지 않습니다.</span>
          </div>
        </div>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button type="button" className="btn" onClick={onClose}>
          취소
        </button>
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? '저장하는 중' : mode === 'add' ? '기록 남기기' : '수정 저장'}
        </button>
      </div>
    </form>
  );
}
