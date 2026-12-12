import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

type Dimensions = { width: number; height: number };

export function PreviewViewport({
  dimensions,
  view,
  children,
}: {
  dimensions: Dimensions;
  view: 'fit' | 'real';
  children: ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState<Dimensions | null>(null);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      if (!entry || !entry.contentRect.width || !entry.contentRect.height) return;
      const { width, height } = entry.contentRect;
      setSpace({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const scale =
    view === 'fit' && space
      ? Math.min(1, space.width / dimensions.width, space.height / dimensions.height)
      : 1;
  const style = {
    '--preview-width': `${dimensions.width}px`,
    '--preview-height': `${dimensions.height}px`,
    '--preview-scale': scale,
  } as CSSProperties;

  return (
    <div ref={stage} className="preview-scroll" aria-label="Preview viewport" tabIndex={0}>
      <div className={`preview-window preview-${view}`} style={style}>
        {children}
      </div>
    </div>
  );
}
