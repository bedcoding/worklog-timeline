import { useEffect, useRef, useState } from 'react';
import { parseSummary, type SummaryLine } from '../lib/summaries';
import { IconEdit, IconPlus } from './Icons';

interface QuarterSummaryProps {
  /** 2026년 4분기 */
  label: string;
  text: string;
  /** 고치는 중인 글. 고치지 않을 때는 undefined 입니다. */
  draft: string | undefined;
  onDraft: (draft: string | undefined) => void;
  onSave: (text: string) => Promise<void>;
}

const PLACEHOLDER = ['이번 분기에 만든 것을 한두 줄로 적어요.', '기억할 판단: 내가 정했거나 바꾼 방향', 'AI가 놓쳐서 고친 것: ', '숫자: 커밋 수보다 결과가 보이는 숫자'].join('\n');

/** 이름이 붙은 줄은 이어진 것끼리 묶어서 이름과 내용 두 칸으로 놓습니다 */
function groupLines(lines: SummaryLine[]): SummaryLine[][] {
  const groups: SummaryLine[][] = [];
  for (const line of lines) {
    const last = groups[groups.length - 1];
    if (line.head && last?.[0].head) last.push(line);
    else groups.push([line]);
  }
  return groups;
}

/**
 * 분기별 보기 맨 위의 요약. 그 분기에 무엇을 했는지 내가 다시 볼 글이라 보고서에는 넣지 않습니다.
 * 고치는 글은 바깥(App)에 분기마다 따로 두어서, 다른 분기를 보고 와도 쓰던 글이 남아 있습니다.
 */
export function QuarterSummary({ label, text, draft, onDraft, onSave }: QuarterSummaryProps) {
  const editing = draft !== undefined;
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  // 고치기를 누른 뒤에만 커서를 옮깁니다. 쓰던 글이 있는 분기로 돌아왔을 때는 화면이 움직이지 않게 둡니다.
  const focusNext = useRef(false);

  useEffect(() => {
    if (!editing || !focusNext.current) return;
    focusNext.current = false;
    const el = input.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, [editing]);

  const start = () => {
    focusNext.current = true;
    onDraft(text);
  };

  const save = async () => {
    if (draft === undefined || saving) return;
    setSaving(true);
    try {
      await onSave(draft);
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <section className="summary-card is-editing" aria-label={`${label} 요약 고치기`}>
        <div className="summary-head">
          <h2>{label} 요약</h2>
          <span className="summary-note">나만 보는 글이에요. Word와 PDF, 읽기 전용 화면에는 들어가지 않아요.</span>
        </div>
        <textarea
          ref={input}
          value={draft}
          rows={Math.max(6, draft.split('\n').length + 1)}
          placeholder={PLACEHOLDER}
          aria-label={`${label} 요약`}
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={(e) => {
            // 한글을 조합하는 중에 누른 Enter 와 Esc 는 글자를 마무리하는 키라서 건드리지 않습니다
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void save();
            } else if (e.key === 'Escape' && draft === text) onDraft(undefined);
          }}
        />
        <div className="summary-actions">
          <span className="summary-note">"숫자: 커밋 10개"처럼 이름과 쌍점으로 시작하면 이름이 따로 보여요.</span>
          <button type="button" className="btn" onClick={() => onDraft(undefined)} disabled={saving}>
            취소
          </button>
          <button type="button" className="btn primary" onClick={save} disabled={saving}>
            {saving ? '저장 중' : '저장'}
          </button>
        </div>
      </section>
    );
  }

  if (!text) {
    return (
      <button type="button" className="summary-empty" onClick={start}>
        <IconPlus />
        {label} 요약 적기
      </button>
    );
  }

  return (
    <section className="summary-card" aria-label={`${label} 요약`}>
      <div className="summary-head">
        <h2>{label} 요약</h2>
        <span className="summary-note">나만 보는 글</span>
        <button type="button" className="icon-button" aria-label={`${label} 요약 고치기`} title="요약 고치기" onClick={start}>
          <IconEdit />
        </button>
      </div>
      {groupLines(parseSummary(text)).map((group, i) =>
        group[0].head ? (
          <dl key={i} className="summary-lines">
            {group.map((line, j) => (
              <div key={j}>
                <dt>{line.head}</dt>
                <dd>{line.text}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p key={i}>{group[0].text}</p>
        ),
      )}
    </section>
  );
}
