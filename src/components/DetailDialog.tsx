import { useEffect, useState } from 'react';
import { hasCases, plainRecord, splitContent, workSpan } from '../lib/cases';
import { dottedDate, fromDay, weekdayEn } from '../lib/dates';
import { ACCEPT_ATTR, hasFiles, imagesFromClipboard, imagesFromDrop } from '../lib/images';
import { parseLinks } from '../lib/links';
import { READ_ONLY } from '../lib/mode';
import { parseStats, statSource } from '../lib/stats';
import { parseSummary } from '../lib/summaries';
import type { ImageEntry, Settings, WorkRecord } from '../lib/types';
import { shortLabel } from '../lib/util';
import { WORK_TYPES } from '../lib/workTypes';
import { IconChevronLeft, IconChevronRight, IconClose, IconEdit, IconExpand, IconImage, IconStar, IconTrash } from './Icons';
import { Modal } from './Modal';

interface DetailDialogProps {
  open: boolean;
  record: WorkRecord | undefined;
  settings: Settings;
  images: Map<string, ImageEntry>;
  imageIndex: number;
  counter: { index: number; total: number };
  checked: boolean;
  onImageIndex: (i: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleCheck: (value: boolean) => void;
  onToggleFeatured: () => void;
  onAddImages: (files: File[]) => void;
  onRemoveImage: (imageId: string) => void;
  onExpand: (url: string, title: string) => void;
}

/** 기록 상세 화면. 디자인 시안의 상세 화면에 수정, 삭제, 대표 업무 표시, 증빙 추가와 삭제를 더했습니다. */
export function DetailDialog(props: DetailDialogProps) {
  const { open, record, settings, images, imageIndex, counter, checked } = props;
  const [dropActive, setDropActive] = useState(false);
  // 표 없는 버전으로 볼지. 이전, 다음 기록으로 넘겨도 그대로 두고, 창을 닫으면 다음에는 표 있는 버전으로 시작합니다.
  const [plainView, setPlainView] = useState(false);
  useEffect(() => {
    if (!open) setPlainView(false);
  }, [open]);
  // 사례 표가 없는 기록은 버전을 고르는 칸을 숨기고 표 있는 버전의 글을 그대로 보여 줍니다.
  // 고른 쪽은 기억해 두었다가 표가 있는 기록으로 넘어가면 다시 씁니다.
  const versions = !!record && hasCases(record.description);
  const view = record && (plainView && versions ? plainRecord(record) : record);
  const span = record && workSpan(record);

  const refs = record?.images ?? [];
  const index = Math.min(imageIndex, Math.max(0, refs.length - 1));
  const current = refs[index];
  const entry = current ? images.get(current.id) : undefined;
  const tools = record ? record.toolIds.map((id) => settings.tools.find((t) => t.id === id)?.name).filter((n): n is string => !!n) : [];

  return (
    <Modal
      open={open && !!record}
      onClose={props.onClose}
      className={`work-modal${dropActive ? ' drop-active' : ''}`}
      labelledBy="work-dialog-title"
      onPaste={(e) => {
        // 읽기 전용 빌드에서는 이미지를 붙여넣거나 끌어놓아도 기록에 넣지 않습니다
        if (READ_ONLY) return;
        const files = imagesFromClipboard(e.clipboardData);
        if (!files.length) return;
        e.preventDefault();
        props.onAddImages(files);
      }}
      onDragOver={(e) => {
        if (READ_ONLY || !hasFiles(e.dataTransfer)) return;
        e.preventDefault();
        setDropActive(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropActive(false);
      }}
      onDrop={(e) => {
        if (READ_ONLY || !hasFiles(e.dataTransfer)) return;
        e.preventDefault();
        setDropActive(false);
        const files = imagesFromDrop(e.dataTransfer);
        if (files.length) props.onAddImages(files);
      }}
    >
      {record && (
        <>
          <div className="modal-toolbar">
            <div className="modal-heading">
              <h2 id="work-dialog-title">작업 기록 상세</h2>
              {versions && (
                <div className="range-tabs" role="group" aria-label="내용 버전">
                  <button type="button" className="range-tab" aria-pressed={!plainView} onClick={() => setPlainView(false)}>
                    표 있는 버전
                  </button>
                  <button type="button" className="range-tab" aria-pressed={plainView} onClick={() => setPlainView(true)}>
                    표 없는 버전
                  </button>
                </div>
              )}
            </div>
            <div className="modal-actions">
              {!READ_ONLY && (
                <>
                  {/* 대표 업무는 목록 맨 위로 올리는 표시일 뿐이라, 내보내기 체크와 따로 움직입니다 */}
                  <button
                    type="button"
                    className={`icon-button star-toggle${record?.featured ? ' is-on' : ''}`}
                    aria-pressed={!!record?.featured}
                    aria-label={record?.featured ? '대표 업무 표시 빼기' : '대표 업무로 표시'}
                    title={record?.featured ? '대표 업무 표시 빼기' : '대표 업무로 표시'}
                    onClick={props.onToggleFeatured}
                  >
                    <IconStar />
                  </button>
                  <button type="button" className="icon-button" aria-label="기록 수정" title="기록 수정" onClick={props.onEdit}>
                    <IconEdit />
                  </button>
                  <button type="button" className="icon-button" aria-label="기록 삭제" title="기록 삭제" onClick={props.onDelete}>
                    <IconTrash />
                  </button>
                  <span className="modal-divider" aria-hidden="true" />
                </>
              )}
              <button type="button" className="icon-button" aria-label="이전 기록" disabled={counter.index <= 1} onClick={props.onPrev}>
                <IconChevronLeft />
              </button>
              <span className="modal-counter">
                {counter.total ? `${counter.index} / ${counter.total}` : '0 / 0'}
              </span>
              <button type="button" className="icon-button" aria-label="다음 기록" disabled={counter.index >= counter.total} onClick={props.onNext}>
                <IconChevronRight />
              </button>
              <button type="button" className="icon-button modal-close" aria-label="상세 화면 닫기" onClick={props.onClose}>
                <IconClose />
              </button>
            </div>
          </div>
          <div className="showcase" aria-label="선택한 작업의 증빙과 설명">
            <div className="evidence">
              <div className="section-label">
                <span className="label-text">
                  <IconImage />
                  증빙 미리보기
                </span>
                <div className="image-tools">
                  <span>
                    {String(refs.length ? index + 1 : 0).padStart(2, '0')} / {String(refs.length).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="증빙 이미지 크게 보기"
                    disabled={!entry}
                    onClick={() => entry && current && props.onExpand(entry.url, current.label)}
                  >
                    <IconExpand />
                  </button>
                </div>
              </div>
              <div className="stage">
                {entry && current ? (
                  <>
                    {/* 캡처와 상자의 비율이 다르면 빈 곳이 남아서, 같은 캡처를 흐리게 깔아 채웁니다 */}
                    <img className="stage-fill" src={entry.url} alt="" aria-hidden="true" />
                    <img src={entry.url} alt={`${record.title}의 ${current.label}`} />
                  </>
                ) : (
                  <div className="stage-empty">
                    <strong>{READ_ONLY ? '증빙 이미지가 없어요.' : '증빙 이미지가 아직 없어요.'}</strong>
                    {!READ_ONLY && <span>화면을 캡처한 뒤 이 창에 붙여넣거나(Ctrl+V) 끌어다 놓으세요.</span>}
                  </div>
                )}
                {record.sample && entry && <span className="demo-mark">가상 증빙 화면</span>}
              </div>
              {refs.length > 0 && (
                <div className="thumbnails" role="group" aria-label="증빙 이미지 선택">
                  {refs.map((ref, i) => {
                    const thumb = images.get(ref.id);
                    return (
                      <button
                        key={ref.id}
                        type="button"
                        className={`thumb${i === index ? ' active' : ''}`}
                        aria-pressed={i === index}
                        title={ref.label}
                        onClick={() => props.onImageIndex(i)}
                      >
                        {thumb ? <img src={thumb.url} alt="" /> : <span className="thumb-missing" />}
                        <span className="thumb-label">{shortLabel(ref.label)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <article className="detail">
              <div className="detail-meta">
                <span className="date-large">
                  {span && span.start !== span.end ? (
                    `${dottedDate(fromDay(span.start))} ~ ${dottedDate(fromDay(span.end))}`
                  ) : (
                    <>
                      {dottedDate(record.date)}
                      <span className="date-weekday">{weekdayEn(record.date)}</span>
                    </>
                  )}
                </span>
                <span className="meta-slash">/</span>
                <span className="tag" style={{ color: WORK_TYPES[record.type].tagInk }}>
                  {WORK_TYPES[record.type].label}
                </span>
                {record.featured && (
                  <span className="tag featured-tag">
                    <IconStar />
                    대표 업무
                  </span>
                )}
              </div>
              <h2>{view?.title}</h2>
              {record.links && <Links text={record.links} />}
              {record.stats && <Stats text={record.stats} />}
              {view?.description && <Description text={view.description} />}
              {record.stack && <Stack text={record.stack} />}
              {tools.length > 0 && (
                <div className="tool-row">
                  {tools.map((t) => (
                    <span key={t} className="tool-chip">
                      {t}
                    </span>
                  ))}
                </div>
              )}
              <dl className="notes">
                <dt>활용 효과와 메모</dt>
                <dd>
                  {view?.effect || (READ_ONLY ? '적어 둔 효과가 없어요.' : '아직 적지 않았어요. 수정 버튼을 눌러 이전 방식과 비교한 효과를 적어 두세요.')}
                </dd>
              </dl>
              {record.basis && <Basis text={record.basis} />}
              <label className="detail-check">
                <input type="checkbox" checked={checked} onChange={(e) => props.onToggleCheck(e.target.checked)} />
                선택 내보내기에 포함
              </label>
            </article>
          </div>
          {!READ_ONLY && (
            <div className="modal-attach">
              <span>이미지를 붙여넣거나 끌어놓으면 이 기록에 증빙이 추가돼요.</span>
              <div className="attach-actions">
                {current && (
                  <button type="button" className="text-button" onClick={() => props.onRemoveImage(current.id)}>
                    이 이미지 삭제
                  </button>
                )}
                <label>
                  증빙 이미지 추가
                  <input
                    type="file"
                    accept={ACCEPT_ATTR}
                    multiple
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      e.target.value = '';
                      if (files.length) props.onAddImages(files);
                    }}
                  />
                </label>
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}

/** 직접 들어가 볼 수 있는 주소. 읽기 전에 눌러 볼 수 있게 제목 바로 아래에 둡니다. */
function Links({ text }: { text: string }) {
  return (
    <ul className="record-links" aria-label="바로 가기">
      {parseLinks(text).map((link, i) => (
        <li key={i}>
          <a href={link.url} target="_blank" rel="noopener noreferrer">
            {link.label}
          </a>
          {link.note && <span>{link.note}</span>}
        </li>
      ))}
    </ul>
  );
}

/** 큰 숫자로 보여 주는 성과. 내용을 읽기 전에 눈에 들어오게 제목 아래에 카드로 둡니다. */
function Stats({ text }: { text: string }) {
  const source = statSource(text);
  return (
    <div className="stat-block">
      <ul className="stat-cards" aria-label="성과 숫자">
        {parseStats(text).map((stat, i) => (
          <li key={i}>
            {stat.label && <span>{stat.label}</span>}
            <strong>{stat.value}</strong>
            {stat.note && <span>{stat.note}</span>}
          </li>
        ))}
      </ul>
      {source && <p className="stat-source">출처: {source}</p>}
    </div>
  );
}

/** 어느 부분에 어떤 기술을 썼는지. 날짜 표와 같은 모양의 두 칸 표로 내용 바로 아래에 둡니다. */
function Stack({ text }: { text: string }) {
  return (
    <table className="date-table stack-table">
      <thead>
        <tr>
          <th scope="col">부분</th>
          <th scope="col">사용 기술</th>
        </tr>
      </thead>
      <tbody>
        {parseSummary(text).map((line, i) => (
          <tr key={i}>
            <td>{line.head}</td>
            <td>{line.text}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 티켓 번호(ABC-123). 줄 끝의 붙임표에서 갈라지지 않게 한 덩어리로 묶습니다. */
const TICKET = /([A-Z]{2,10}-\d+)/;

/** 내용과 숫자를 어디서 확인했는지. 본문을 읽는 데 걸리지 않게 맨 아래에 작은 글씨로 둡니다. */
function Basis({ text }: { text: string }) {
  return (
    <section className="basis">
      <h3>작성 근거</h3>
      <ul>
        {parseSummary(text).map((line, i) => (
          <li key={i}>
            {line.head && <strong>{line.head}</strong>}{' '}
            {line.text.split(TICKET).map((part, j) => (j % 2 ? <span key={j}>{part}</span> : part))}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * 기록 내용을 보여 주고, 내용 안의 사례 묶음과 이어 쓴 날짜 줄은 표로 바꿉니다.
 * 상세 화면은 폭이 좁아서 사례는 Word처럼 가로 세 칸으로 두지 않습니다.
 * 사례마다 항목을 머리로 두고, 이름표 아래에 글을 놓아 글이 칸 폭을 다 쓰게 합니다.
 */
function Description({ text }: { text: string }) {
  return (
    <div className="description">
      {splitContent(text).map((part, i) =>
        part.kind === 'text' ? (
          <p key={i}>{part.text}</p>
        ) : part.kind === 'dates' ? (
          <table key={i} className="date-table">
            <thead>
              <tr>
                <th scope="col">날짜</th>
                <th scope="col">한 일</th>
              </tr>
            </thead>
            <tbody>
              {part.rows.map((row, j) => (
                <tr key={j}>
                  <td>{row.date}</td>
                  <td>{row.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div key={i} className="case-tables">
            {part.rows.map((row, j) => (
              <section key={j} className="case-view">
                <h3>{row.item || `사례 ${j + 1}`}</h3>
                <dl>
                  <dt>AI 초안</dt>
                  <dd>{row.draft}</dd>
                  <dt>담당자 수정본</dt>
                  <dd className="case-revised">{row.revised}</dd>
                </dl>
              </section>
            ))}
          </div>
        ),
      )}
    </div>
  );
}
