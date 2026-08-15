import { GripVertical } from 'lucide-react';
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
  const [playRatio, setPlayRatio] = useState(100 - state.profile.studyRatio);
  const dragStart = useRef(0);
  const pointerOffset = useRef(0);
  const dragHeight = useRef(72);
  const pressed = useRef(false);
  const moved = useRef(false);

  useEffect(() => {
    setPlayRatio(100 - state.profile.studyRatio);
  }, [state.profile.studyRatio]);

  const persistRatio = () => {
    void updateProfile({ ...state.profile, studyRatio: 100 - playRatio })
      .catch(() => setPlayRatio(100 - state.profile.studyRatio));
  };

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
      aria-label="학습 균형 도구"
    >
      <div className="balance-slider-card" title="잡아서 오른쪽 위/아래로 옮길 수 있어요">
        <GripVertical className="balance-slider-card__grip" size={16} />
        <div className="balance-slider-card__labels"><span>Study</span><span>Play</span></div>
        <input
          type="range"
          min="0"
          max="100"
          value={playRatio}
          aria-label="Study와 Play 비율"
          onChange={(event) => setPlayRatio(Number(event.target.value))}
          onPointerUp={persistRatio}
          onKeyUp={persistRatio}
        />
      </div>
    </div>
  );
}
