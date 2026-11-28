import { useEffect, useRef } from 'react';
import type { MatchFrame, RinkViewOptions, RinkViewProps, TeamAppearance } from './types';
import { RinkRenderer } from './render/RinkRenderer';

/**
 * Eigenständige Live-Spielfeldansicht.
 *
 * Rendert einen `MatchFrame` (Spieler + Puck + Effekte) auf eine Canvas.
 * Die Komponente enthält keinerlei Spiellogik – sie zeichnet nur den Zustand,
 * den die übergebene Simulation liefert. Hochfrequente Demos können statt
 * `frame` die `frameRef`-Variante nutzen, um React-Renders pro Frame zu sparen.
 */
export function RinkView({ frame, frameRef, teams, options, className }: RinkViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<RinkRenderer | null>(null);
  const propsRef = useRef({ frame, frameRef, teams, options });
  propsRef.current = { frame, frameRef, teams, options };

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const renderer = new RinkRenderer(canvas);
    rendererRef.current = renderer;

    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      renderer.resize(rect.width, rect.height, Math.min(window.devicePixelRatio || 1, 2));
    };
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(wrap);

    let raf = 0;
    const loop = () => {
      const p = propsRef.current;
      const current: MatchFrame | null = p.frameRef?.current ?? p.frame ?? null;
      renderer.render(current, p.teams, p.options);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      rendererRef.current = null;
    };
  }, []);

  const teamsArray: TeamAppearance[] = teams;

  return (
    <div ref={wrapRef} className={className ?? 'rink-view'}>
      <canvas ref={canvasRef} className="rink-view__canvas" aria-label="Live-Spielfeld" role="img" />
      <span className="sr-only">
        Live-Spielfeld mit {teamsArray.map((t) => t.name).join(' gegen ')}
      </span>
    </div>
  );
}
