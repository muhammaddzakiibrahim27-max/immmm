import React from 'react';
import { Download, Power, PowerOff, RotateCcw } from 'lucide-react';
import {
  CompressorMode,
  SimulationParams,
  SimulationSpeed,
  SimulationState,
} from '../types/simulation';

interface ControlPanelProps {
  params: SimulationParams;
  state: SimulationState;
  onUpdateParams: (patch: Partial<SimulationParams>) => void;
  onSetRunning: (running: boolean) => void;
  onReset: () => void;
  onExportCsv: () => void;
}

const SPEED_OPTIONS: SimulationSpeed[] = [1, 10, 60, 240];

export const ControlPanel: React.FC<ControlPanelProps> = ({
  params,
  state,
  onUpdateParams,
  onSetRunning,
  onReset,
  onExportCsv,
}) => {
  const {
    targetTemp,
    hysteresisBand,
    outdoorTemp,
    occupants,
    sunlight,
    speed,
    compressorMode,
    windowOpen,
    ecoMode,
    noisySensor,
    dailyCycle,
  } = params;
  const { isRunning, history, effectiveTarget, effectiveOutdoorTemp } = state;

  const isOnOff = compressorMode === 'onoff';
  const resetTempPreview = (outdoorTemp - 2).toFixed(1);

  return (
    <aside className="space-y-5">
      {/* Power ON/OFF, Mode & Speed Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Sakelar &amp; Pengendali
          </h2>
          <span
            className={`text-xs font-semibold ${
              isRunning
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isRunning ? 'Otomatis Aktif' : 'Simulasi Mati'}
          </span>
        </div>

        {/* Dedicated Nyalakan / Matikan Simulation Switch */}
        <div
          className="mb-4 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          role="group"
          aria-label="Kontrol nyala dan mati simulasi"
        >
          <button
            type="button"
            onClick={() => onSetRunning(true)}
            aria-pressed={isRunning}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 ${
              isRunning
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <Power className="h-3.5 w-3.5" aria-hidden="true" />
            Nyalakan
          </button>

          <button
            type="button"
            onClick={() => onSetRunning(false)}
            aria-pressed={!isRunning}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 ${
              !isRunning
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
            Matikan
          </button>
        </div>

        {/* Compressor Mode Selector */}
        <div className="mb-4">
          <span className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Mode Kompresor AC
          </span>
          <div
            className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
            role="group"
            aria-label="Mode kompresor AC"
          >
            {(['onoff', 'inverter'] as CompressorMode[]).map((mode) => {
              const active = compressorMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateParams({ compressorMode: mode })}
                  aria-pressed={active}
                  className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {mode === 'onoff' ? 'On/Off (Histeresis)' : 'Inverter (Proporsional)'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Speed Selector (1x, 10x, 60x, 240x) */}
        <div className="mb-4">
          <span className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Kecepatan Simulasi
          </span>
          <div
            className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
            role="group"
            aria-label="Kecepatan simulasi"
          >
            {SPEED_OPTIONS.map((opt) => {
              const active = speed === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onUpdateParams({ speed: opt })}
                  aria-pressed={active}
                  className={`rounded-md px-2 py-2 font-mono text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {opt}×
                </button>
              );
            })}
          </div>
        </div>

        {/* Reset & Export */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset ({resetTempPreview}°)
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            disabled={history.length === 0}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Ekspor CSV
          </button>
        </div>
      </section>

      {/* Parameter Sliders */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-100">
          Parameter Ruangan &amp; Termostat
        </h2>

        <div className="space-y-4">
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label
                htmlFor="slider-target-temp"
                className="text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Target Suhu
              </label>
              <span className="font-mono text-sm font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                {targetTemp.toFixed(1)} °C
                {effectiveTarget !== targetTemp && (
                  <span className="ml-1 text-xs font-normal text-emerald-600 dark:text-emerald-300">
                    (efektif {effectiveTarget.toFixed(1)}°)
                  </span>
                )}
              </span>
            </div>
            <input
              id="slider-target-temp"
              type="range"
              min={18}
              max={30}
              step={0.5}
              value={targetTemp}
              onChange={(e) =>
                onUpdateParams({ targetTemp: parseFloat(e.target.value) })
              }
              className="sim-slider w-full bg-slate-200 dark:bg-slate-700"
            />
            <div className="mt-0.5 flex justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
              <span>18 °C</span>
              <span>24 °C</span>
              <span>30 °C</span>
            </div>
          </div>

          <div className={!isOnOff ? 'opacity-60' : undefined}>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label
                htmlFor="slider-hysteresis"
                className="text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Lebar Pita Histeresis (h)
              </label>
              <span className="font-mono text-sm font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                {isOnOff ? `±${hysteresisBand.toFixed(1)} °C` : 'Mode Inverter'}
              </span>
            </div>
            <input
              id="slider-hysteresis"
              type="range"
              min={0.5}
              max={2.0}
              step={0.5}
              disabled={!isOnOff}
              value={hysteresisBand}
              onChange={(e) =>
                onUpdateParams({ hysteresisBand: parseFloat(e.target.value) })
              }
              className="sim-slider w-full bg-slate-200 disabled:cursor-not-allowed dark:bg-slate-700"
            />
            <div className="mt-0.5 flex justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
              <span>±0,5 °C</span>
              <span>±1,0 °C</span>
              <span>±2,0 °C</span>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label
                htmlFor="slider-outdoor-temp"
                className="text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Suhu Luar
              </label>
              <span className="font-mono text-sm font-semibold text-orange-700 tabular-nums dark:text-orange-400">
                {outdoorTemp.toFixed(1)} °C
                {dailyCycle && (
                  <span className="ml-1 text-xs font-normal text-orange-600 dark:text-orange-300">
                    (saat ini {effectiveOutdoorTemp.toFixed(1)}°)
                  </span>
                )}
              </span>
            </div>
            <input
              id="slider-outdoor-temp"
              type="range"
              min={20}
              max={40}
              step={0.5}
              value={outdoorTemp}
              onChange={(e) =>
                onUpdateParams({ outdoorTemp: parseFloat(e.target.value) })
              }
              className="sim-slider w-full bg-slate-200 dark:bg-slate-700"
            />
            <div className="mt-0.5 flex justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
              <span>20 °C</span>
              <span>30 °C</span>
              <span>40 °C</span>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label
                htmlFor="slider-occupants"
                className="text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Jumlah Orang
              </label>
              <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                {occupants} orang
              </span>
            </div>
            <input
              id="slider-occupants"
              type="range"
              min={0}
              max={10}
              step={1}
              value={occupants}
              onChange={(e) =>
                onUpdateParams({ occupants: parseInt(e.target.value, 10) })
              }
              className="sim-slider w-full bg-slate-200 dark:bg-slate-700"
            />
            <div className="mt-0.5 flex justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
              <span>0</span>
              <span>5</span>
              <span>10</span>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label
                htmlFor="slider-sunlight"
                className="text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Sinar Matahari
              </label>
              <span className="font-mono text-sm font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                {sunlight}%
              </span>
            </div>
            <input
              id="slider-sunlight"
              type="range"
              min={0}
              max={100}
              step={5}
              value={sunlight}
              onChange={(e) =>
                onUpdateParams({ sunlight: parseInt(e.target.value, 10) })
              }
              className="sim-slider w-full bg-slate-200 dark:bg-slate-700"
            />
            <div className="mt-0.5 flex justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </div>
          </div>
        </div>

        {/* Checkboxes */}
        <div className="mt-5 space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Sensor &amp; Kondisi Lingkungan
          </h3>

          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={windowOpen}
              onChange={(e) => onUpdateParams({ windowOpen: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            />
            <span>
              Jendela terbuka{' '}
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Mematikan &amp; mengunci AC serta memperbesar kebocoran panas
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={ecoMode}
              onChange={(e) => onUpdateParams({ ecoMode: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            />
            <span>
              Mode eco hunian{' '}
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Saat 0 orang, target otomatis dinaikkan +3 °C
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={noisySensor}
              onChange={(e) => onUpdateParams({ noisySensor: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            />
            <span>
              Sensor suhu berisik (±0,3 °C){' '}
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Menambah derau acak pada bacaan sensor (konstanta waktu 100 dtk)
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={dailyCycle}
              onChange={(e) => onUpdateParams({ dailyCycle: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            />
            <span>
              Siklus suhu luar harian (±4 °C){' '}
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Suhu luar naik-turun mengikuti siklus 24 jam simulasi
              </span>
            </span>
          </label>
        </div>
      </section>
    </aside>
  );
};
