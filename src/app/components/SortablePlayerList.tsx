import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GripVertical } from 'lucide-react';

export interface SortableItem {
  id: string;
  name: string;
}

interface SortablePlayerListProps<T extends SortableItem> {
  items: T[];
  onReorder: (orderedIds: string[]) => void;
  testIdPrefix: string;
  rowTestIdPrefix: string;
  containerClassName?: string;
  renderRowContent: (item: T, index: number, isDragging: boolean) => ReactNode;
}

interface DragState {
  id: string;
  pointerId: number;
  grabOffsetY: number;
  offsetY: number;
}

function buildSwappedIds<T extends SortableItem>(
  items: T[],
  fromIndex: number,
  toIndex: number,
): string[] {
  const next = items.map((item) => item.id);
  const moved = next[fromIndex];
  if (!moved) return next;
  next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function SortablePlayerList<T extends SortableItem>({
  items,
  onReorder,
  testIdPrefix,
  rowTestIdPrefix,
  containerClassName = 'space-y-2.5',
  renderRowContent,
}: SortablePlayerListProps<T>) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragStateRef = useRef<DragState | null>(null);
  const itemsRef = useRef(items);
  const onReorderRef = useRef(onReorder);
  const pendingOrderKeyRef = useRef<string | null>(null);

  useEffect(() => {
    itemsRef.current = items;
    pendingOrderKeyRef.current = null;
  }, [items]);

  useEffect(() => {
    onReorderRef.current = onReorder;
  }, [onReorder]);

  useEffect(() => {
    if (!draggingId) return;

    function handlePointerMove(e: PointerEvent) {
      const drag = dragStateRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      if (e.cancelable) {
        e.preventDefault();
      }

      const currentItems = itemsRef.current;
      const idx = currentItems.findIndex((item) => item.id === drag.id);
      const draggedEl = rowRefs.current.get(drag.id);
      if (idx < 0 || !draggedEl) return;

      const draggedRect = draggedEl.getBoundingClientRect();
      const naturalTop = draggedRect.top - drag.offsetY;
      let nextOffsetY = e.clientY - (naturalTop + drag.grabOffsetY);

      if (!pendingOrderKeyRef.current) {
        if (idx > 0) {
          const prevEl = rowRefs.current.get(currentItems[idx - 1]!.id);
          if (prevEl) {
            const prevRect = prevEl.getBoundingClientRect();
            if (e.clientY < prevRect.top + prevRect.height / 2) {
              const nextIds = buildSwappedIds(currentItems, idx, idx - 1);
              pendingOrderKeyRef.current = nextIds.join('|');
              nextOffsetY += naturalTop - prevRect.top;
              onReorderRef.current(nextIds);
            }
          }
        }

        if (!pendingOrderKeyRef.current && idx < currentItems.length - 1) {
          const nextEl = rowRefs.current.get(currentItems[idx + 1]!.id);
          if (nextEl) {
            const nextRect = nextEl.getBoundingClientRect();
            if (e.clientY > nextRect.top + nextRect.height / 2) {
              const nextIds = buildSwappedIds(currentItems, idx, idx + 1);
              pendingOrderKeyRef.current = nextIds.join('|');
              nextOffsetY -= nextRect.top - naturalTop;
              onReorderRef.current(nextIds);
            }
          }
        }
      }

      drag.offsetY = nextOffsetY;
      setDragOffsetY(nextOffsetY);

      if (typeof window !== 'undefined') {
        if (e.clientY < 64 && window.scrollY > 0) {
          window.scrollBy(0, -10);
        } else if (e.clientY > window.innerHeight - 64) {
          window.scrollBy(0, 10);
        }
      }
    }

    function finishDrag(e: PointerEvent) {
      const drag = dragStateRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      dragStateRef.current = null;
      pendingOrderKeyRef.current = null;
      setDraggingId(null);
      setDragOffsetY(0);
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, [draggingId]);

  function handleHandlePointerDown(item: T, e: React.PointerEvent<HTMLButtonElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rowEl = rowRefs.current.get(item.id);
    if (!rowEl) return;

    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignora em navegadores ou testes sintéticos sem capture
    }

    const rowRect = rowEl.getBoundingClientRect();
    dragStateRef.current = {
      id: item.id,
      pointerId: e.pointerId,
      grabOffsetY: e.clientY - rowRect.top,
      offsetY: 0,
    };
    pendingOrderKeyRef.current = null;
    setDragOffsetY(0);
    setDraggingId(item.id);
  }

  function handleHandleKeyDown(index: number, e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowUp' && index > 0) {
      e.preventDefault();
      onReorder(buildSwappedIds(items, index, index - 1));
    } else if (e.key === 'ArrowDown' && index < items.length - 1) {
      e.preventDefault();
      onReorder(buildSwappedIds(items, index, index + 1));
    }
  }

  return (
    <div className={containerClassName}>
      {items.map((item, index) => {
        const isDragging = draggingId === item.id;
        return (
          <div
            key={item.id}
            ref={(el) => {
              if (el) {
                rowRefs.current.set(item.id, el);
              } else {
                rowRefs.current.delete(item.id);
              }
            }}
            data-testid={`${rowTestIdPrefix}-${index}`}
            className={`relative flex items-center gap-2 rounded-2xl border px-2.5 py-2.5 transition-shadow ${
              isDragging
                ? 'z-30 border-amber-400/80 bg-[#161E31] shadow-2xl select-none'
                : 'border-slate-800 bg-[#111726]'
            }`}
            style={
              isDragging
                ? { transform: `translate3d(0, ${dragOffsetY}px, 0) scale(1.02)` }
                : undefined
            }
          >
            <button
              type="button"
              onPointerDown={(e) => handleHandlePointerDown(item, e)}
              onKeyDown={(e) => handleHandleKeyDown(index, e)}
              data-testid={`${testIdPrefix}-drag-handle-${item.id}`}
              aria-label={`Arrastar para reordenar ${item.name}`}
              title="Arraste para cima ou para baixo para mudar a ordem"
              style={{ touchAction: 'none' }}
              className="flex h-10 w-8 shrink-0 cursor-grab items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800/80 hover:text-amber-300 active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <GripVertical className="h-4 w-4" />
            </button>

            {renderRowContent(item, index, isDragging)}
          </div>
        );
      })}
    </div>
  );
}
