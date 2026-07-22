import { GripVertical, MessageCircle, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useApp } from '../../contexts/AppContext';

type DockPosition = 'top' | 'bottom';

export function FloatingControls() {
  const { state, updateProfile } = useApp();
  const [dock, setDock] = useState<DockPosition>(() => (
    window.localStorage.getItem('cq-floating-dock') === 'bottom' ? 'bottom' : 'top'
  ));
  const [dragging, setDragging] = useState(false);
  const [previewTop, setPreviewTop] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const dragStart = useRef(0);
  const pointerOffset = useRef(0);
  const dragHeight = useRef(72);
  const pressed = useRef(false);
  const moved = useRef(false);

  useEffect(() => {
    const handlePointerMove = (event: globalThis.PointerEvent) => {
      if (!pressed.current) return;
      if (!moved.current && Math.abs(event.clientY - dragStart.current) < 5) return;
      moved.current = true;
      setDragging(true);
      setPreviewTop(Math.max(10, Math.min(
        window.innerHeight - dragHeight.current - 10,
        event.clientY - pointerOffset.current,
      )));
    };

    const handlePointerEnd = (event: globalThis.PointerEvent) => {
      if (!pressed.current) return;
      if (moved.current) {
        const nextDock: DockPosition = event.clientY > window.innerHeight / 2 ? 'bottom' : 'top';
        setDock(nextDock);
        window.localStorage.setItem('cq-floating-dock', nextDock);
      }
      pressed.current = false;
      setDragging(false);
    };

    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', handlePointerEnd);
    document.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerup', handlePointerEnd);
      document.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, []);

  return (
    <div
      className={`floating-tools floating-tools--${dock} ${dragging ? 'is-dragging' : ''}`}
      style={dragging ? { top: previewTop, bottom: 'auto' } as CSSProperties : undefined}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest('input[type="range"]')) return;
        dragStart.current = event.clientY;
        const rect = event.currentTarget.getBoundingClientRect();
        pointerOffset.current = event.clientY - rect.top;
        dragHeight.current = rect.height;
        moved.current = false;
        pressed.current = true;
      }}
      aria-label="학습 균형 및 채팅 도구"
    >
      <div className="balance-slider-card" title="잡아서 오른쪽 위/아래로 옮길 수 있어요">
        <GripVertical className="balance-slider-card__grip" size={16} />
        <div className="balance-slider-card__labels"><span>Study</span><span>Play</span></div>
        <input
          type="range"
          min="0"
          max="100"
          value={state.profile.studyRatio}
          aria-label="Study와 Play 비율"
          onChange={(event) => updateProfile({ ...state.profile, studyRatio: Number(event.target.value) })}
          style={{ '--ratio': `${state.profile.studyRatio}%` } as React.CSSProperties}
        />
      </div>
      <button
        className="floating-chat-button"
        onClick={() => {
          if (moved.current) {
            moved.current = false;
            return;
          }
          setChatOpen((value) => !value);
        }}
        aria-label="CQ 톡 열기"
      >
        <MessageCircle size={25} strokeWidth={1.7} />
      </button>
      {chatOpen && (
        <div className="floating-chat-popover">
          <button onClick={() => setChatOpen(false)} aria-label="닫기"><X size={15} /></button>
          <strong>CQ 톡</strong>
          <p>오늘의 기록을 남겨볼까요? 무엇을 했는지 편하게 이야기해 주세요.</p>
        </div>
      )}
    </div>
  );
}
