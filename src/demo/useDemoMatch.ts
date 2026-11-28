import { useCallback, useEffect, useRef, useState } from 'react';
import type { MatchFrame } from '../rink/types';
import { MatchSimulation, type MatchHud } from './sim/match';

/**
 * Hält die Demo-Simulation am Laufen und liefert dem Spielfeld einen Frame
 * über eine Ref (kein React-Render pro Animationsframe). Das HUD wird
 * gedrosselt aktualisiert.
 */
export function useDemoMatch() {
  const simRef = useRef<MatchSimulation | null>(null);
  if (!simRef.current) simRef.current = new MatchSimulation();
  const sim = simRef.current;

  const frameRef = useRef<MatchFrame | null>(sim.getFrame());
  const [hud, setHud] = useState<MatchHud>(() => sim.getHud());
  const [paused, setPaused] = useState(false);
  const [speed, setSpeedState] = useState(1);
  const pausedRef = useRef(false);
  const speedRef = useRef(1);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let hudTimer = 0;
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (!pausedRef.current) sim.advance(dt * speedRef.current);
      frameRef.current = sim.getFrame();
      hudTimer += dt;
      if (hudTimer > 0.12) {
        hudTimer = 0;
        setHud(sim.getHud());
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sim]);

  // Dev-Hilfe: erlaubt das Abgreifen von Frames/HUD für Bewegungsanalysen im Browser.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __rink?: unknown };
    w.__rink = {
      frame: () => sim.getFrame(),
      hud: () => sim.getHud(),
    };
    return () => {
      delete w.__rink;
    };
  }, [sim]);

  const togglePause = useCallback(() => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  }, []);

  const setSpeed = useCallback((value: number) => {
    speedRef.current = value;
    setSpeedState(value);
  }, []);

  const nextScene = useCallback(() => {
    sim.skipToNextPlay();
    setHud(sim.getHud());
  }, [sim]);

  return { frameRef, hud, paused, speed, togglePause, setSpeed, nextScene };
}
