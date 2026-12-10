import React, { useMemo, useState } from 'react';
import {
  CompressorMode,
  MAX_HISTORY_POINTS,
  TemperatureDataPoint,
} from '../types/simulation';

interface TemperatureChartProps {
  history: TemperatureDataPoint[];
  effectiveTarget: number;
  hysteresisBand: number;
  compressorMode: CompressorMode;
  roomTemp: number;
  sensorTemp: number;
  acOn: boolean;
  acCapacity: number;
}

const CHART_WIDTH = 760;
const CHART_HEIGHT = 288;
const PAD = { top: 20, right: 20, bottom: 38, left: 48 };
const PLOT_W = CHART_WIDTH - PAD.left - PAD.right;
const PLOT_H = CHART_HEIGHT - PAD.top - PAD.bottom;

// Fixed Y-axis range per PRD v2.0 F17: 18 to 38 °C
const Y_MIN = 18;
const Y_MAX = 38;
const Y_TICKS = [18, 22, 26, 30, 34, 38];

function formatSimClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const TemperatureChart: React.FC<TemperatureChartProps> = ({
  history,
  effectiveTarget,
  hysteresisBand,
  compressorMode,
  roomTemp,
  sensorTemp,
  acOn,
  acCapacity,
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const toX = (idx: number, count: number) => {
    if (count <= 1) return PAD.left;
    const denom = Math.max(count - 1, 1);
    return PAD.left + (idx / denom) * PLOT_W;
  };

  const toY = (temp: number) => {
    const clamped = Math.max(Y_MIN, Math.min(Y_MAX, temp));
    const ratio = (clamped - Y_MIN) / (Y_MAX - Y_MIN);
    return PAD.top + PLOT_H - ratio * PLOT_H;
  };

  const upperLimit =
    compressorMode === 'onoff'
      ? effectiveTarget + hysteresisBand
      : effectiveTarget + 0.2;
  const lowerLimit =
    compressorMode === 'onoff'
      ? effectiveTarget - hysteresisBand
      : effectiveTarget - 0.5;

  const yTarget = toY(effectiveTarget);
  const yUpper = toY(upperLimit);
  const yLower = toY(lowerLimit);

  const roomPath = useMemo(() => {
    if (history.length === 0) return '';
    return history
      .map((pt, i) => {
        const x = toX(i, history.length);
        const y = toY(pt.roomTemp);
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [history]);

  const sensorPath = useMemo(() => {
    if (history.length === 0) return '';
    return history
      .map((pt, i) => {
        const x = toX(i, history.length);
        const y = toY(pt.sensorTemp);
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [history]);

  const acSegments = useMemo(() => {
    if (history.length < 2) return [];
    const segments: { x1: number; x2: number; capacity: number }[] = [];
    for (let i = 0; i < history.length - 1; i++) {
      if (history[i].acCapacity > 0) {
        segments.push({
          x1: toX(i, history.length),
          x2: toX(i + 1, history.length),
          capacity: history[i].acCapacity,
        });
      }
    }
    return segments;
  }, [history]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (history.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * CHART_WIDTH;
    const clampedX = Math.max(PAD.left, Math.min(PAD.left + PLOT_W, relX));
    const ratio = (clampedX - PAD.left) / PLOT_W;
    const idx = Math.round(ratio * Math.max(history.length - 1, 0));
    setHoveredIndex(Math.max(0, Math.min(history.length - 1, idx)));
  };

  const activePoint =
    hoveredIndex !== null && history[hoveredIndex]
      ? history[hoveredIndex]
      : history[history.length - 1];

  const activeIdx =
    hoveredIndex !== null && history[hoveredIndex]
      ? hoveredIndex
      : history.length - 1;

  const firstTime = history[0]?.time ?? 0;
  const lastTime = history[history.length - 1]?.time ?? 0;
  const midTime = (firstTime + lastTime) / 2;

  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Grafik Suhu 1 Jam Terakhir (18–38 °C)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Menampilkan {history.length} dari maks. {MAX_HISTORY_POINTS} titik (1 titik / 30 detik simulasi)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-sky-600 dark:bg-sky-400" aria-hidden="true" />
            Suhu Sebenarnya
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-4 border-t-2 border-dashed border-violet-600 dark:border-violet-400"
              aria-hidden="true"
            />
            Bacaan Sensor
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-emerald-500" aria-hidden="true" />
            Target ({effectiveTarget.toFixed(1)} °C)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-4 rounded-xs border border-emerald-500/40 bg-emerald-500/20"
              aria-hidden="true"
            />
            Pita Kontrol
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-4 rounded-xs bg-sky-500/35" aria-hidden="true" />
            Strip AC Menyala
          </span>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50/40 p-2 dark:border-slate-800 dark:bg-slate-950/40">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="h-auto w-full select-none touch-pan-y"
          role="img"
          aria-label={`Grafik suhu 1 jam: suhu sebenarnya ${roomTemp.toFixed(1)} °C, bacaan sensor ${sensorTemp.toFixed(1)} °C, target ${effectiveTarget.toFixed(1)} °C`}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoveredIndex(null)}
        >
          {/* Active AC strip along bottom & subtle column */}
          {acSegments.map((seg, i) => (
            <g key={i}>
              <rect
                x={seg.x1}
                y={PAD.top}
                width={Math.max(seg.x2 - seg.x1, 1)}
                height={PLOT_H}
                className="fill-sky-500 dark:fill-sky-400"
                fillOpacity={0.05 + seg.capacity * 0.08}
              />
              <rect
                x={seg.x1}
                y={PAD.top + PLOT_H - 8 * seg.capacity}
                width={Math.max(seg.x2 - seg.x1, 1)}
                height={Math.max(2, 8 * seg.capacity)}
                className="fill-sky-500 dark:fill-sky-400"
                fillOpacity={0.65}
              />
            </g>
          ))}

          {/* Horizontal Y grid & labels (18..38 °C) */}
          {Y_TICKS.map((tick) => {
            const y = toY(tick);
            return (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  y1={y}
                  x2={PAD.left + PLOT_W}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth="1"
                />
                <text
                  x={PAD.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[11px] dark:fill-slate-400"
                >
                  {tick}°C
                </text>
              </g>
            );
          })}

          {/* Hysteresis deadband region */}
          <rect
            x={PAD.left}
            y={Math.min(yUpper, yLower)}
            width={PLOT_W}
            height={Math.max(Math.abs(yLower - yUpper), 1)}
            className="fill-emerald-500/12 dark:fill-emerald-400/12"
          />

          {/* Upper threshold line */}
          <line
            x1={PAD.left}
            y1={yUpper}
            x2={PAD.left + PLOT_W}
            y2={yUpper}
            className="stroke-amber-500/75 dark:stroke-amber-400/75"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <text
            x={PAD.left + PLOT_W - 4}
            y={yUpper - 4}
            textAnchor="end"
            className="fill-amber-700 font-mono text-[10px] dark:fill-amber-300"
          >
            Nyala &gt; {upperLimit.toFixed(1)} °C
          </text>

          {/* Lower threshold line */}
          <line
            x1={PAD.left}
            y1={yLower}
            x2={PAD.left + PLOT_W}
            y2={yLower}
            className="stroke-sky-600/75 dark:stroke-sky-400/75"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <text
            x={PAD.left + PLOT_W - 4}
            y={yLower + 11}
            textAnchor="end"
            className="fill-sky-700 font-mono text-[10px] dark:fill-sky-300"
          >
            Mati &lt; {lowerLimit.toFixed(1)} °C
          </text>

          {/* Green target setpoint line */}
          <line
            x1={PAD.left}
            y1={yTarget}
            x2={PAD.left + PLOT_W}
            y2={yTarget}
            stroke="#10b981"
            strokeWidth="2"
          />

          {/* True air temperature curve */}
          {roomPath && (
            <path
              d={roomPath}
              fill="none"
              className="stroke-sky-600 dark:stroke-sky-400"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Sensor reading curve (lag + optional noise) */}
          {sensorPath && (
            <path
              d={sensorPath}
              fill="none"
              className="stroke-violet-600 dark:stroke-violet-400"
              strokeWidth="1.75"
              strokeDasharray="5 3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Active/Hovered point markers */}
          {activePoint && (
            <g>
              {hoveredIndex !== null && (
                <line
                  x1={toX(activeIdx, history.length)}
                  y1={PAD.top}
                  x2={toX(activeIdx, history.length)}
                  y2={PAD.top + PLOT_H}
                  className="stroke-slate-400/60 dark:stroke-slate-500/60"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              )}
              <circle
                cx={toX(activeIdx, history.length)}
                cy={toY(activePoint.sensorTemp)}
                r="3.5"
                className="fill-violet-600 stroke-white dark:fill-violet-400 dark:stroke-slate-900"
                strokeWidth="1.5"
              />
              <circle
                cx={toX(activeIdx, history.length)}
                cy={toY(activePoint.roomTemp)}
                r="4.5"
                className={
                  activePoint.acCapacity > 0
                    ? 'fill-sky-500 stroke-white dark:stroke-slate-900'
                    : 'fill-amber-500 stroke-white dark:stroke-slate-900'
                }
                strokeWidth="2"
              />
            </g>
          )}

          {/* X-axis baseline & simulation clock timestamps */}
          <line
            x1={PAD.left}
            y1={PAD.top + PLOT_H}
            x2={PAD.left + PLOT_W}
            y2={PAD.top + PLOT_H}
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth="1"
          />
          <text
            x={PAD.left}
            y={CHART_HEIGHT - 10}
            textAnchor="start"
            className="fill-slate-500 font-mono text-[11px] dark:fill-slate-400"
          >
            {formatSimClock(firstTime)}
          </text>
          <text
            x={PAD.left + PLOT_W / 2}
            y={CHART_HEIGHT - 10}
            textAnchor="middle"
            className="fill-slate-500 font-mono text-[11px] dark:fill-slate-400"
          >
            {formatSimClock(midTime)}
          </text>
          <text
            x={PAD.left + PLOT_W}
            y={CHART_HEIGHT - 10}
            textAnchor="end"
            className="fill-slate-500 font-mono text-[11px] dark:fill-slate-400"
          >
            {formatSimClock(lastTime)}
          </text>
        </svg>
      </div>

      {activePoint && (
        <figcaption className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            {hoveredIndex !== null ? 'Titik Dipilih' : 'Pembacaan Terkini'} ({formatSimClock(activePoint.time)}):{' '}
            <strong className="text-sky-700 dark:text-sky-400">
              Udara {activePoint.roomTemp.toFixed(1)} °C
            </strong>{' '}
            ·{' '}
            <strong className="text-violet-700 dark:text-violet-400">
              Sensor {activePoint.sensorTemp.toFixed(1)} °C
            </strong>
          </span>
          <span className="font-mono tabular-nums">
            AC:{' '}
            <strong
              className={
                (hoveredIndex !== null ? activePoint.acCapacity > 0 : acOn)
                  ? 'text-sky-700 dark:text-sky-400'
                  : 'text-amber-700 dark:text-amber-400'
              }
            >
              {(hoveredIndex !== null ? activePoint.acCapacity > 0 : acOn)
                ? `Menyala (${Math.round((hoveredIndex !== null ? activePoint.acCapacity : acCapacity) * 100)}%)`
                : 'Mati (0%)'}
            </strong>
          </span>
        </figcaption>
      )}
    </figure>
  );
};
