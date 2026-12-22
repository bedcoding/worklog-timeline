import { useEffect, useMemo, useRef, useState, type CSSProperties, type InputHTMLAttributes } from 'react';
import { splitDescription, workLabel } from '../lib/cases';
import { groupLabel, groupStartOf, toDay, type ListUnit } from '../lib/dates';
import { READ_ONLY } from '../lib/mode';
import { matchesSearch, searchTerms } from '../lib/search';
import type { ImageEntry, WorkRecord } from '../lib/types';
import { WORK_TYPES } from '../lib/workTypes';
import { IconChevronRight, IconImage, IconStar } from './Icons';

/**
 * 맨 위 대표 업무 묶음을 가리키는 값.
 * 다른 묶음은 첫날의 날짜 번호(1970-01-01부터 며칠째, 0 이상)로 가리키므로 겹치지 않습니다.
 */
const FEATURED_GROUP = -1;

interface WeeklyLogProps {
  records: WorkRecord[];
  /** 주마다 묶을지 달마다 묶을지. 분기별과 연도별 보기는 달마다 묶습니다. */
  unit: ListUnit;
  periodKey: string;
  selectedId: string | null;
  checked: Set<string>;
  checkedTotal: number;
  images: Map<string, ImageEntry>;
  /** 상세 화면을 닫은 뒤 목록에서 그 기록을 다시 보여 줄 때 바뀌는 값 */
  reveal: { id: string; nonce: number } | null;
  onToggleCheck: (id: string, value: boolean) => void;
  /** 여러 기록을 한꺼번에 체크하거나 풉니다(이 기간 모두, 주 단위) */
  onToggleMany: (ids: string[], value: boolean) => void;
  /** 체크를 모두 풉니다(다른 기간과 검색 밖에서 체크한 것까지) */
  onClearChecked: () => void;
  onDeleteChecked: () => void;
  onExportChecked: () => void;
  onOpen: (id: string) => void;
  /** 대표 업무 표시를 켜고 끕니다(읽기 전용 화면에서는 쓰지 않습니다) */
  onToggleFeatured: (id: string) => void;
  onAdd: () => void;
}

/** 일부만 고른 상태(가운데 줄)도 보여 주는 체크 상자 */
function TriCheckbox({ indeterminate, ...rest }: InputHTMLAttributes<HTMLInputElement> & { indeterminate: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return <input ref={ref} type="checkbox" {...rest} />;
}

export function WeeklyLog(props: WeeklyLogProps) {
  const { records: periodRecords, unit, periodKey, selectedId, checked, checkedTotal, images, reveal } = props;
  const listRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // 검색어가 있으면 지금 보는 기간에서 제목, 내용, 효과에 맞는 기록만 보여 줍니다
  const [query, setQuery] = useState('');
  const terms = useMemo(() => searchTerms(query), [query]);
  const searching = terms.length > 0;
  const records = useMemo(() => periodRecords.filter((r) => matchesSearch(r, terms)), [periodRecords, terms]);

  // 대표 업무는 맨 위 대표 업무 묶음으로 올리고, 나머지는 주(월요일부터)나 달로 묶어 최근 묶음이 위로 오게 합니다.
  // 대표 업무는 원래 주나 달 묶음에서는 빼서 한 번만 보입니다.
  const groups = useMemo(() => {
    const map = new Map<number, WorkRecord[]>();
    const featured: WorkRecord[] = [];
    for (const r of records) {
      if (r.featured) {
        featured.push(r);
        continue;
      }
      const start = groupStartOf(toDay(r.date), unit);
      const list = map.get(start) ?? [];
      list.push(r);
      map.set(start, list);
    }
    const dated = [...map.entries()].sort((a, b) => b[0] - a[0]).map(([start, list]) => ({ start, list: [...list].reverse() }));
    return featured.length ? [{ start: FEATURED_GROUP, list: [...featured].reverse() }, ...dated] : dated;
  }, [records, unit]);
  const latestStart = groups.find((g) => g.start !== FEATURED_GROUP)?.start;
  const groupOf = (r: WorkRecord) => (r.featured ? FEATURED_GROUP : groupStartOf(toDay(r.date), unit));

  // 기간이 바뀌면 대표 업무 묶음과 최근 두 주(달로 묶을 때는 최근 석 달)만 펼친 상태로 시작합니다.
  // 검색하는 동안에는 결과가 있는 묶음을 모두 펼친 상태로 시작합니다.
  const openKey = searching ? `${periodKey}|${terms.join(' ')}` : periodKey;
  const [openState, setOpenState] = useState<{ key: string; groups: Set<number> } | null>(null);
  const recent = groups.filter((g) => g.start !== FEATURED_GROUP).slice(0, unit === 'month' ? 3 : 2);
  const opened =
    openState && openState.key === openKey
      ? openState.groups
      : new Set((searching ? groups : [...groups.filter((g) => g.start === FEATURED_GROUP), ...recent]).map((g) => g.start));
  const setGroupOpen = (start: number, value: boolean) => {
    const next = new Set(opened);
    if (value) next.add(start);
    else next.delete(start);
    setOpenState({ key: openKey, groups: next });
  };
  const allOpen = groups.length > 0 && groups.every((g) => opened.has(g.start));
  const setAllOpen = (value: boolean) => setOpenState({ key: openKey, groups: new Set(value ? groups.map((g) => g.start) : []) });

  // 체크한 기록 중 이 기간에 든 것과 그중 지금 보이는 것(검색 결과)
  const inPeriod = periodRecords.filter((r) => checked.has(r.id)).length;
  const inView = records.filter((r) => checked.has(r.id)).length;
  const hidden = [
    checkedTotal > inPeriod ? `다른 기간 ${checkedTotal - inPeriod}개` : '',
    inPeriod > inView ? `검색 밖 ${inPeriod - inView}개` : '',
  ]
    .filter(Boolean)
    .join(', ');

  // 상세 화면을 닫으면 그 기록이 들어 있는 묶음을 펼치고 행으로 포커스를 돌려줍니다
  useEffect(() => {
    if (!reveal) return;
    const record = records.find((r) => r.id === reveal.id);
    if (!record) return;
    const start = groupOf(record);
    if (!opened.has(start)) setGroupOpen(start, true);
    requestAnimationFrame(() => {
      const el = listRef.current?.querySelector<HTMLButtonElement>(`.row-main[data-open="${reveal.id}"]`);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'nearest' });
    });
    // reveal이 바뀔 때만 한 번 처리합니다.
    // opened, records가 바뀔 때 다시 돌지 않도록 의존성에서 뺐습니다.
  }, [reveal]);

  // 해제 단추는 누르면 사라져서 포커스를 바로 왼쪽의 모두 선택 체크로 옮깁니다.
  // 검색 결과가 없어 체크를 누를 수 없으면 검색창으로 옮깁니다.
  const clearChecked = () => {
    props.onClearChecked();
    const box = toolbarRef.current?.querySelector<HTMLInputElement>('.bulk-check input:not(:disabled)');
    (box ?? searchRef.current)?.focus();
  };

  return (
    <section className="log-section" aria-labelledby="weekly-heading">
      <div className="log-heading">
        <div>
          <h2 id="weekly-heading">{unit === 'month' ? '월별 기록' : '주간 기록'}</h2>
          <p>결과물을 누르면 상세 화면이 열립니다.</p>
        </div>
        <div className="log-tools">
          <input
            ref={searchRef}
            type="search"
            className="log-search"
            value={query}
            placeholder="이 기간에서 검색"
            aria-label="이 기간 기록 검색"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuery('');
            }}
          />
        </div>
      </div>
      <div className="bulk-toolbar" ref={toolbarRef}>
        <label className="bulk-check">
          <TriCheckbox
            indeterminate={inView > 0 && inView < records.length}
            disabled={!records.length}
            checked={records.length > 0 && inView === records.length}
            onChange={(e) => props.onToggleMany(records.map((r) => r.id), e.target.checked)}
          />
          <span aria-live="polite">{searching ? `검색 결과 ${records.length}개 모두 선택` : '이 기간 모두 선택'}</span>
        </label>
        {/* 목록에 안 보이는 체크(다른 기간, 검색 밖)는 여기서만 풀 수 있어서 선택 수 바로 옆에 둡니다 */}
        <span className="selection-summary">
          <span id="selection-count" aria-live="polite">
            선택 {checkedTotal}개{hidden ? ` (${hidden} 포함)` : ''}
          </span>
          {checkedTotal > 0 && (
            <button type="button" className="text-button inline selection-clear" aria-label="체크한 기록 모두 해제" onClick={clearChecked}>
              해제
            </button>
          )}
        </span>
        {groups.length > 1 && (
          <button type="button" className="text-button log-toggle" onClick={() => setAllOpen(!allOpen)}>
            {allOpen ? '모두 접기' : '모두 펼치기'}
          </button>
        )}
        <div className="bulk-actions">
          {!READ_ONLY && (
            <button type="button" className="btn danger" disabled={!checkedTotal} onClick={props.onDeleteChecked}>
              선택 삭제
            </button>
          )}
          <button type="button" className="btn" disabled={!checkedTotal} onClick={props.onExportChecked}>
            선택 내보내기
          </button>
        </div>
      </div>
      <div ref={listRef}>
        {groups.length ? (
          groups.map((group) => {
            const isOpen = opened.has(group.start);
            const ids = group.list.map((r) => r.id);
            const picked = ids.filter((id) => checked.has(id)).length;
            const isFeatured = group.start === FEATURED_GROUP;
            const range = isFeatured ? '대표 업무' : groupLabel(group.start, unit);
            const rowsId = isFeatured ? 'week-rows-featured' : `week-rows-${group.start}`;
            return (
              <div key={group.start} className={`week${isOpen ? ' is-open' : ''}${isFeatured ? ' is-featured' : ''}`}>
                {/* 왼쪽 체크는 그 묶음의 기록을 한꺼번에 고르고, 나머지 머리 부분을 누르면 펼치고 접습니다 */}
                <div className="week-head">
                  <label className="week-check">
                    <TriCheckbox
                      aria-label={`${range} 기록 모두 선택`}
                      indeterminate={picked > 0 && picked < ids.length}
                      checked={picked === ids.length}
                      onChange={(e) => props.onToggleMany(ids, e.target.checked)}
                    />
                  </label>
                  <button
                    type="button"
                    className="week-summary"
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? rowsId : undefined}
                    onClick={() => setGroupOpen(group.start, !isOpen)}
                  >
                    <span className="week-range">
                      {isFeatured && <IconStar className="week-star" />}
                      {range}
                    </span>
                    <span className="week-meta">기록 {group.list.length}개</span>
                    {group.start === latestStart && !searching && <span className="week-last">최근 기록</span>}
                    <span className="week-chevron" aria-hidden="true">
                      <IconChevronRight />
                    </span>
                  </button>
                </div>
                {isOpen && (
                  <div className="week-rows" id={rowsId}>
                    {group.list.map((r) => (
                      <WorkRow
                        key={r.id}
                        record={r}
                        active={r.id === selectedId}
                        checked={checked.has(r.id)}
                        thumb={r.images[0] ? images.get(r.images[0].id)?.url : undefined}
                        onCheck={(v) => props.onToggleCheck(r.id, v)}
                        onOpen={() => props.onOpen(r.id)}
                        onToggleFeatured={() => props.onToggleFeatured(r.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })
        ) : searching ? (
          <div className="log-empty">
            이 기간에는 &ldquo;{query.trim()}&rdquo;에 맞는 기록이 없어요.{' '}
            <button type="button" className="text-button inline" onClick={() => setQuery('')}>
              검색 지우기
            </button>
          </div>
        ) : (
          <div className="log-empty">
            이 기간에는 기록이 없어요.
            {!READ_ONLY && (
              <>
                {' '}
                <button type="button" className="text-button inline" onClick={props.onAdd}>
                  새 기록 추가하기
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

interface WorkRowProps {
  record: WorkRecord;
  active: boolean;
  checked: boolean;
  thumb?: string;
  onCheck: (value: boolean) => void;
  onOpen: () => void;
  onToggleFeatured: () => void;
}

function WorkRow({ record: r, active, checked, thumb, onCheck, onOpen, onToggleFeatured }: WorkRowProps) {
  const type = WORK_TYPES[r.type];
  const summary = splitDescription(r.description).body;
  return (
    <article className={`work-row${active ? ' is-active' : ''}`} data-row={r.id}>
      <label className="row-check">
        <input type="checkbox" aria-label={`${r.title} 선택`} checked={checked} onChange={(e) => onCheck(e.target.checked)} />
      </label>
      <button type="button" className="row-preview" aria-label={`${r.title} 증빙 열기`} onClick={onOpen}>
        {thumb ? (
          <img src={thumb} alt="" loading="lazy" />
        ) : (
          <span className="row-noimage" aria-hidden="true">
            <IconImage />
          </span>
        )}
      </button>
      <button type="button" className="row-main" data-open={r.id} onClick={onOpen}>
        <span className="row-meta">
          <span className="row-date">{workLabel(r)}</span>
          <span className="row-category" style={{ '--tint': type.tint, '--category-color': type.ink } as CSSProperties}>
            {type.label}
          </span>
        </span>
        <span className="row-title">{r.title}</span>
        {/* 목록에서는 한 줄만 보이므로 사례 줄은 빼고 앞의 설명만 보여 줍니다 */}
        {summary && <span className="row-description">{summary}</span>}
      </button>
      <div className="row-tail">
        {/* 로컬 앱에서는 별을 눌러 바로 대표 업무를 켜고 끕니다 */}
        {/* 읽기 전용 화면에서는 대표 업무에만 별을 보여 줍니다 */}
        {READ_ONLY ? (
          r.featured && <IconStar className="row-star" />
        ) : (
          <button
            type="button"
            className={`row-star-toggle${r.featured ? ' is-on' : ''}`}
            aria-pressed={!!r.featured}
            aria-label={`${r.title} ${r.featured ? '대표 업무 표시 빼기' : '대표 업무로 표시'}`}
            title={r.featured ? '대표 업무 표시 빼기' : '대표 업무로 표시'}
            onClick={onToggleFeatured}
          >
            <IconStar />
          </button>
        )}
      </div>
    </article>
  );
}
