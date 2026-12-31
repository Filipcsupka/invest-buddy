"use client";

import { useState, type PointerEvent } from "react";

export type HoverPoint = readonly [y: number, date: string, close: string, ma50?: string, ma200?: string];

export function pointX(index: number, count: number): number {
  return count < 2 ? 0 : (index / (count - 1)) * 100;
}

/** Pointer crosshair over the chart plot: snaps to the nearest session and shows its close and moving averages. */
export function ChartHover({ points, labels }: { points: readonly HoverPoint[]; labels: { close: string; ma50: string; ma200: string } }) {
  const [index, setIndex] = useState<number | null>(null);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    setIndex(Math.round(ratio * (points.length - 1)));
  };
  const point = index === null ? null : points[index];
  const x = index === null ? 0 : pointX(index, points.length);
  return (
    <div className="chart-hover" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setIndex(null)} aria-hidden="true">
      {point ? (
        <>
          <span className="hover-line" style={{ left: `${x}%` }} />
          <span className="hover-dot" style={{ left: `${x}%`, top: `${point[0]}%` }} />
          <div className={x > 60 ? "hover-tip is-left" : "hover-tip"} style={{ left: `${x}%` }}>
            <span className="hover-date">{point[1]}</span>
            <span className="hover-row"><b>{labels.close}</b><span className="num">{point[2]}</span></span>
            {point[3] ? <span className="hover-row"><b>{labels.ma50}</b><span className="num">{point[3]}</span></span> : null}
            {point[4] ? <span className="hover-row"><b>{labels.ma200}</b><span className="num">{point[4]}</span></span> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
