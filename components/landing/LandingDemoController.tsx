'use client';

import React, { useEffect, useRef, useState } from 'react';
import styles from './landing.module.css';
import {
  DEMO_ROWS,
  getCurrentDemoState,
  setCurrentDemoRow,
} from './landing-demo-state';

export function LandingHud() {
  const [state, setState] = useState(() => getCurrentDemoState());

  useEffect(() => {
    const sync = () => setState(getCurrentDemoState());
    const id = window.setInterval(sync, 200);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className={styles.hud} aria-live="polite" id="hud">
      <span className={styles.live}>● LIVE DEMO</span>
      <span>
        A=<b id="hA">{state.a}</b> &nbsp;B=<b id="hB">{state.b}</b>
      </span>
      <span className={styles.y}>
        <span className={`${styles.dot} ${state.y ? styles.dotOn : ''}`} id="hDot" />
        Y = A + B = <b id="hY">{state.y}</b>
      </span>
      <span style={{ color: 'var(--muted)', fontSize: '11px' }}>
        OR gate @ Pin 3 of 7432
      </span>
    </div>
  );
}

export function LandingTruthTable() {
  const [activeIdx, setActiveIdx] = useState<number>(() => getCurrentDemoState().rowIndex);
  const lastUserRef = useRef<number>(-1e9);

  const selectRow = (idx: number, fromUser: boolean) => {
    if (fromUser) {
      lastUserRef.current = performance.now();
    }
    setCurrentDemoRow(idx);
    setActiveIdx(idx);
  };

  useEffect(() => {
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduce) return;

    const id = window.setInterval(() => {
      if (document.hidden) return;
      if (performance.now() - lastUserRef.current < 9000) return;
      const next = (getCurrentDemoState().rowIndex + 1) % DEMO_ROWS.length;
      setCurrentDemoRow(next);
      setActiveIdx(next);
    }, 2400);

    return () => window.clearInterval(id);
  }, []);

  return (
    <table className={styles.tt} id="tt">
      <thead>
        <tr>
          <th>
            Input A<small>(I0)</small>
          </th>
          <th>
            Input B<small>(I1)</small>
          </th>
          <th className={styles.s}>
            Step 1: OR Output<small>(A + B @ Pin 3 of 7432)</small>
          </th>
          <th>
            Output LED Status<small>(O0)</small>
          </th>
        </tr>
      </thead>
      <tbody>
        {DEMO_ROWS.map(([a, b], i) => {
          const y = (a | b) as 0 | 1;
          const isCur = activeIdx === i;
          return (
            <tr
              key={`${a}-${b}`}
              tabIndex={0}
              role="button"
              aria-label={`Set A=${a} and B=${b}`}
              className={isCur ? styles.cur : undefined}
              onClick={() => selectRow(i, true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  selectRow(i, true);
                }
              }}
            >
              <td className={a ? styles.one : undefined}>{a}</td>
              <td className={b ? styles.one : undefined}>{b}</td>
              <td className={y ? styles.one : undefined}>{y}</td>
              <td className={styles.res}>
                <b className={y ? styles.on : styles.off}>{y ? 'ON' : 'OFF'}</b>
                <span className={styles.chk} aria-hidden="true">
                  ✓
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
