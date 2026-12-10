import React from 'react';
import { SimulationParams, SimulationState } from '../types/simulation';

interface Simulation2DViewProps {
  params: SimulationParams;
  state: SimulationState;
}

function getRoomTint(temp: number): { light: string; dark: string; label: string } {
  const t = Math.max(0, Math.min(1, (temp - 20) / 14));
  if (t < 0.35) {
    return {
      light: 'rgba(224, 242, 254, 0.72)',
      dark: 'rgba(12, 74, 110, 0.28)',
      label: 'Sejuk',
    };
  }
  if (t < 0.65) {
    return {
      light: 'rgba(236, 253, 245, 0.65)',
      dark: 'rgba(6, 78, 59, 0.22)',
      label: 'Nyaman',
    };
  }
  return {
    light: 'rgba(255, 237, 213, 0.78)',
    dark: 'rgba(124, 45, 18, 0.28)',
    label: 'Hangat / Panas',
  };
}

export const Simulation2DView: React.FC<Simulation2DViewProps> = ({
  params,
  state,
}) => {
  const {
    roomTemp,
    sensorTemp,
    effectiveOutdoorTemp,
    effectiveTarget,
    acOn,
    acCapacity,
    heatComponents,
  } = state;
  const { occupants, hysteresisBand, compressorMode, windowOpen, sunlight } = params;
  const roomTint = getRoomTint(roomTemp);

  const upperLimit =
    compressorMode === 'onoff'
      ? effectiveTarget + hysteresisBand
      : effectiveTarget + 0.2;
  const lowerLimit =
    compressorMode === 'onoff'
      ? effectiveTarget - hysteresisBand
      : effectiveTarget - 0.5;

  const thermoRatio = Math.max(0, Math.min(1, (roomTemp - 18) / 20));
  const targetRatio = Math.max(0, Math.min(1, (effectiveTarget - 18) / 20));
  const leakInward = heatComponents.leakRate >= 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Diagram Skematik Ruangan 2D
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tampilan 2D klasik v1.0 · Menampilkan data langsung dari model termal v2.0
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <span>
            Kondisi: <strong className="text-slate-900 dark:text-slate-100">{roomTint.label}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            Suhu Massa:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {state.massTemp.toFixed(1)} °C
            </strong>
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
        <svg
          viewBox="0 0 720 320"
          className="block h-auto w-full"
          role="img"
          aria-label={`Diagram 2D ruangan: suhu udara ${roomTemp.toFixed(1)} °C, bacaan sensor ${sensorTemp.toFixed(1)} °C, suhu luar ${effectiveOutdoorTemp.toFixed(1)} °C, ${occupants} orang, AC ${acOn ? 'menyala' : 'mati'}`}
        >
          {/* Outdoor Exterior Zone (Left) */}
          <rect
            x="0"
            y="0"
            width="148"
            height="320"
            className="fill-amber-100/80 dark:fill-amber-950/50"
          />
          <circle
            cx="52"
            cy="54"
            r={16 + (sunlight / 100) * 12}
            className="fill-amber-400 dark:fill-amber-500"
            fillOpacity={0.3 + (sunlight / 100) * 0.7}
          />
          <text
            x="74"
            y="108"
            textAnchor="middle"
            className="fill-amber-900 text-[12px] font-semibold dark:fill-amber-200"
          >
            Udara Luar
          </text>
          <text
            x="74"
            y="132"
            textAnchor="middle"
            className="fill-amber-950 font-mono text-[20px] font-semibold dark:fill-amber-100"
          >
            {effectiveOutdoorTemp.toFixed(1)} °C
          </text>
          <text
            x="74"
            y="152"
            textAnchor="middle"
            className="fill-amber-800 font-mono text-[10px] dark:fill-amber-300"
          >
            Matahari {sunlight}% · {windowOpen ? 'Jendela Buka' : 'Tutup'}
          </text>

          {/* Room Interior Envelope */}
          <rect
            x="164"
            y="22"
            width="536"
            height="276"
            rx="6"
            className="fill-slate-50 dark:fill-slate-950"
          />
          <rect
            x="164"
            y="22"
            width="536"
            height="276"
            rx="6"
            style={{ fill: roomTint.light }}
            className="transition-colors duration-300 dark:hidden"
          />
          <rect
            x="164"
            y="22"
            width="536"
            height="276"
            rx="6"
            style={{ fill: roomTint.dark }}
            className="hidden transition-colors duration-300 dark:block"
          />

          {/* Architectural Wall & Sliding Window */}
          <rect x="148" y="16" width="16" height="72" className="fill-slate-300 dark:fill-slate-700" />
          <rect x="148" y="184" width="16" height="120" className="fill-slate-300 dark:fill-slate-700" />
          {!windowOpen ? (
            <rect
              x="150"
              y="88"
              width="12"
              height="96"
              className="fill-sky-200 stroke-slate-500 dark:fill-sky-900 dark:stroke-slate-500"
              strokeWidth="1.5"
            />
          ) : (
            <rect
              x="150"
              y="142"
              width="12"
              height="42"
              className="fill-sky-200 stroke-orange-500 dark:fill-sky-900 dark:stroke-orange-400"
              strokeWidth="1.5"
            />
          )}
          <rect x="148" y="12" width="558" height="12" className="fill-slate-300 dark:fill-slate-700" />
          <rect x="698" y="12" width="12" height="296" className="fill-slate-300 dark:fill-slate-700" />
          <rect x="148" y="294" width="562" height="14" className="fill-slate-400 dark:fill-slate-600" />

          {/* Heat Leakage Arrows */}
          {[104, 136, 168].map((yPos, idx) => (
            <g key={idx} opacity={Math.abs(heatComponents.leakRate) < 0.0001 ? 0.25 : 0.95}>
              {leakInward ? (
                <>
                  <line
                    x1="126"
                    y1={yPos}
                    x2="196"
                    y2={yPos}
                    className="stroke-orange-500 dark:stroke-orange-400"
                    strokeWidth={windowOpen ? 3.5 : 2}
                    strokeDasharray="5 3"
                  />
                  <polygon
                    points={`202,${yPos} 192,${yPos - 5} 192,${yPos + 5}`}
                    className="fill-orange-500 dark:fill-orange-400"
                  />
                </>
              ) : (
                <>
                  <line
                    x1="202"
                    y1={yPos}
                    x2="132"
                    y2={yPos}
                    className="stroke-sky-500 dark:stroke-sky-400"
                    strokeWidth={windowOpen ? 3.5 : 2}
                    strokeDasharray="5 3"
                  />
                  <polygon
                    points={`126,${yPos} 136,${yPos - 5} 136,${yPos + 5}`}
                    className="fill-sky-500 dark:fill-sky-400"
                  />
                </>
              )}
            </g>
          ))}

          {/* Wall-mounted Split AC Unit */}
          <g transform="translate(230, 36)">
            <rect
              x="0"
              y="0"
              width="172"
              height="46"
              rx="6"
              className="fill-white stroke-slate-300 dark:fill-slate-800 dark:stroke-slate-600"
              strokeWidth="1.5"
            />
            <line x1="14" y1="12" x2="124" y2="12" className="stroke-slate-300 dark:stroke-slate-600" strokeWidth="2" />
            <line x1="14" y1="18" x2="124" y2="18" className="stroke-slate-300 dark:stroke-slate-600" strokeWidth="2" />
            <rect
              x="14"
              y="34"
              width="144"
              height="6"
              rx="2"
              className={acOn ? 'fill-sky-500 dark:fill-sky-400' : 'fill-slate-300 dark:fill-slate-600'}
              transform={acOn ? 'rotate(12 86 37)' : undefined}
            />
            <rect
              x="138"
              y="11"
              width="20"
              height="10"
              rx="2"
              className={acOn ? 'fill-sky-500' : 'fill-slate-300 dark:fill-slate-600'}
            />
            <text
              x="86"
              y="30"
              textAnchor="middle"
              className="fill-slate-700 font-mono text-[10px] font-semibold dark:fill-slate-200"
            >
              {acOn ? `AC MENYALA · ${Math.round(acCapacity * 100)}%` : 'AC MATI · 0%'}
            </text>

            {acOn && (
              <g opacity={0.35 + acCapacity * 0.65}>
                <path
                  d="M 30 46 Q 15 108 5 162"
                  fill="none"
                  className="stroke-sky-500 dark:stroke-sky-400"
                  strokeWidth={1.5 + acCapacity * 1.5}
                  strokeDasharray="6 4"
                />
                <path
                  d="M 68 46 Q 60 118 52 178"
                  fill="none"
                  className="stroke-sky-500 dark:stroke-sky-400"
                  strokeWidth={1.5 + acCapacity * 1.5}
                  strokeDasharray="6 4"
                />
                <path
                  d="M 106 46 Q 112 118 122 176"
                  fill="none"
                  className="stroke-sky-500 dark:stroke-sky-400"
                  strokeWidth={1.5 + acCapacity * 1.5}
                  strokeDasharray="6 4"
                />
                <path
                  d="M 142 46 Q 160 108 176 158"
                  fill="none"
                  className="stroke-sky-500 dark:stroke-sky-400"
                  strokeWidth={1.5 + acCapacity * 1.5}
                  strokeDasharray="6 4"
                />
              </g>
            )}
          </g>

          {/* Thermostat & Thermometer Sensor on Right Wall */}
          <g transform="translate(546, 38)">
            <rect
              x="0"
              y="0"
              width="136"
              height="168"
              rx="8"
              className="fill-white stroke-slate-300 dark:fill-slate-800 dark:stroke-slate-600"
              strokeWidth="1.5"
            />
            <text
              x="68"
              y="20"
              textAnchor="middle"
              className="fill-slate-600 text-[11px] font-semibold dark:fill-slate-300"
            >
              Termostat &amp; Sensor
            </text>
            <rect x="20" y="34" width="12" height="96" rx="6" className="fill-slate-200 dark:fill-slate-700" />
            <rect
              x="22"
              y={34 + (1 - thermoRatio) * 92}
              width="8"
              height={Math.max(4, thermoRatio * 92)}
              rx="4"
              className={
                roomTemp > upperLimit
                  ? 'fill-orange-500'
                  : roomTemp < lowerLimit
                  ? 'fill-sky-500'
                  : 'fill-emerald-500'
              }
            />
            <line
              x1="15"
              y1={34 + (1 - targetRatio) * 92}
              x2="37"
              y2={34 + (1 - targetRatio) * 92}
              stroke="#10b981"
              strokeWidth="2"
            />
            <text
              x="84"
              y="56"
              textAnchor="middle"
              className="fill-slate-900 font-mono text-[16px] font-bold dark:fill-slate-100"
            >
              {roomTemp.toFixed(1)}°
            </text>
            <text
              x="84"
              y="72"
              textAnchor="middle"
              className="fill-violet-700 font-mono text-[10px] font-semibold dark:fill-violet-300"
            >
              Sensor {sensorTemp.toFixed(1)}°
            </text>
            <text
              x="84"
              y="92"
              textAnchor="middle"
              className="fill-emerald-700 font-mono text-[10px] font-semibold dark:fill-emerald-400"
            >
              Target {effectiveTarget.toFixed(1)}°
            </text>
            <text
              x="84"
              y="112"
              textAnchor="middle"
              className="fill-slate-500 font-mono text-[9.5px] dark:fill-slate-400"
            >
              ({lowerLimit.toFixed(1)}–{upperLimit.toFixed(1)})
            </text>
            <text
              x="68"
              y="154"
              textAnchor="middle"
              className={
                occupants > 0
                  ? 'fill-emerald-700 text-[10px] font-semibold dark:fill-emerald-400'
                  : 'fill-slate-500 text-[10px] dark:fill-slate-400'
              }
            >
              Sensor Hunian: {occupants > 0 ? 'Terisi' : 'Kosong'}
            </text>
          </g>

          {/* Occupants inside the room */}
          <g transform="translate(216, 224)">
            {occupants === 0 ? (
              <text
                x="160"
                y="40"
                textAnchor="middle"
                className="fill-slate-500 text-[12px] dark:fill-slate-400"
              >
                Ruangan kosong (0 orang)
              </text>
            ) : (
              <>
                {Array.from({ length: occupants }).map((_, i) => (
                  <g key={i} transform={`translate(${i * 32}, 0)`}>
                    <circle cx="14" cy="14" r="7" className="fill-slate-700 dark:fill-slate-200" />
                    <path
                      d="M 4 50 L 4 32 Q 4 24 14 24 Q 24 24 24 32 L 24 50 Z"
                      className="fill-slate-600 dark:fill-slate-300"
                    />
                  </g>
                ))}
                <text
                  x="0"
                  y="64"
                  className="fill-slate-700 font-mono text-[11px] font-medium dark:fill-slate-300"
                >
                  {occupants} penghuni · +{heatComponents.occupantRate.toFixed(4)} °C/dtk
                </text>
              </>
            )}
          </g>
        </svg>
      </div>
    </div>
  );
};
