import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Box,
  Clock,
  Layers,
  Lock,
  Moon,
  Power,
  PowerOff,
  Snowflake,
  Sun,
  Thermometer,
  Wallet,
  Zap,
} from 'lucide-react';
import { ControlPanel } from './components/ControlPanel';
import { Simulation2DView } from './components/Simulation2DView';
import { Simulation3DView } from './components/Simulation3DView';
import { TemperatureChart } from './components/TemperatureChart';
import { useThermostatSimulation } from './hooks/useThermostatSimulation';
import { ThemeMode, ViewMode } from './types/simulation';

function formatSimClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('3d');
  const [theme, setTheme] = useState<ThemeMode>('light');

  const {
    params,
    state,
    updateParams,
    setRunning,
    resetSimulation,
    exportCsv,
  } = useThermostatSimulation();

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const capacityPct = Math.round(state.acCapacity * 100);
  const formattedCost = Math.round(state.costIdr).toLocaleString('id-ID');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-150 dark:bg-slate-950 dark:text-slate-100">
      {/* Three-zone Top Navigation Bar */}
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          {/* Zone 1: Single-line Brand Title */}
          <h1 className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-100">
            Simulasi Termostat &amp; AC
          </h1>

          {/* Zone 2: Separate Tabs for 3D View, Monitoring, and 2D Schematic */}
          <div
            className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
            role="tablist"
            aria-label="Tab tampilan aplikasi"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === '3d'}
              onClick={() => setViewMode('3d')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 ${
                viewMode === '3d'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Box className="h-4 w-4" aria-hidden="true" />
              Gambar 3D
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'monitoring'}
              onClick={() => setViewMode('monitoring')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 ${
                viewMode === 'monitoring'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              Monitoring
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === '2d'}
              onClick={() => setViewMode('2d')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 ${
                viewMode === '2d'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              Skematik 2D
            </button>
          </div>

          {/* Zone 3: Theme Switch Action */}
          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            aria-label={
              theme === 'light' ? 'Aktifkan mode gelap' : 'Aktifkan mode terang'
            }
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-4 w-4" aria-hidden="true" />
                Mode Gelap
              </>
            ) : (
              <>
                <Sun className="h-4 w-4" aria-hidden="true" />
                Mode Terang
              </>
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1380px] px-4 py-5 sm:px-6">
        {/* Global Workspace Strip: Instant Nyalakan/Matikan Switch + Live Readout Summary */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
              role="group"
              aria-label="Tombol nyala dan mati simulasi"
            >
              <button
                type="button"
                onClick={() => setRunning(true)}
                aria-pressed={state.isRunning}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 ${
                  state.isRunning
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white/80 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
                Nyalakan Simulasi
              </button>
              <button
                type="button"
                onClick={() => setRunning(false)}
                aria-pressed={!state.isRunning}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 ${
                  !state.isRunning
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white/80 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
                Matikan Simulasi
              </button>
            </div>

            <span
              role="status"
              aria-live="polite"
              className="text-xs text-slate-600 dark:text-slate-300"
            >
              {state.statusNote}
            </span>
          </div>

          {/* Compact live telemetry summary always visible across tabs */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
            <span>
              Udara <strong className="text-slate-900 dark:text-slate-100">{state.roomTemp.toFixed(1)}°C</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Sensor <strong className="text-violet-700 dark:text-violet-400">{state.sensorTemp.toFixed(1)}°C</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              AC{' '}
              <strong
                className={
                  params.windowOpen
                    ? 'text-red-700 dark:text-red-400'
                    : state.acOn
                    ? 'text-sky-700 dark:text-sky-400'
                    : 'text-amber-700 dark:text-amber-400'
                }
              >
                {params.windowOpen ? 'Terkunci' : state.acOn ? `${capacityPct}%` : 'Mati'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatSimClock(state.simTime)}</span>
          </div>
        </div>

        {/* Main Split Layout: Active Tab Content | Unified Parameter Control Panel */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="space-y-5 lg:col-span-8">
            {viewMode === '3d' && (
              <Simulation3DView
                params={params}
                state={state}
                theme={theme}
                onSwitchToMonitoring={() => setViewMode('monitoring')}
              />
            )}

            {viewMode === 'monitoring' && (
              <div className="space-y-5">
                {/* 6-Stat Dashboard Panel (F15 & Section 8) */}
                <section
                  aria-label="Statistik lengkap monitoring"
                  className="grid grid-cols-2 gap-3 sm:grid-cols-3"
                >
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>Suhu Sebenarnya</span>
                      <Thermometer className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {state.roomTemp.toFixed(1)} °C
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      Suhu massa {state.massTemp.toFixed(1)} °C
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>Bacaan Sensor</span>
                      <Activity className="h-4 w-4 text-violet-500" aria-hidden="true" />
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-bold text-violet-700 tabular-nums dark:text-violet-400">
                      {state.sensorTemp.toFixed(1)} °C
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {params.noisySensor ? 'Lag 100 dtk + derau' : 'Lag 100 dtk · stabil'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>Status AC</span>
                      {params.windowOpen ? (
                        <Lock className="h-4 w-4 text-red-500" aria-hidden="true" />
                      ) : state.acOn ? (
                        <Snowflake className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                      ) : (
                        <Power className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      )}
                    </div>
                    <div
                      className={`mt-1.5 text-xl font-bold tracking-tight ${
                        params.windowOpen
                          ? 'text-red-700 dark:text-red-400'
                          : state.acOn
                          ? 'text-sky-700 dark:text-sky-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {params.windowOpen
                        ? 'Terkunci'
                        : state.acOn
                        ? `Menyala (${capacityPct}%)`
                        : 'Mati (0%)'}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      Target efektif {state.effectiveTarget.toFixed(1)} °C
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>Daya Listrik</span>
                      <Zap className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {state.powerKw.toFixed(2)} kW
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {params.compressorMode === 'onoff' ? 'Mode On/Off' : 'Mode Inverter'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>Waktu Simulasi</span>
                      <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {formatSimClock(state.simTime)}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      Laju {params.speed}× · {state.isRunning ? 'Menyala' : 'Mati'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>Energi &amp; Biaya</span>
                      <Wallet className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {state.energyKwh.toFixed(2)} kWh
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                      Rp {formattedCost} (Rp 1.500/kWh)
                    </div>
                  </div>
                </section>

                {/* 1-Hour 120-Point Temperature & Hysteresis Graph */}
                <TemperatureChart
                  history={state.history}
                  effectiveTarget={state.effectiveTarget}
                  hysteresisBand={params.hysteresisBand}
                  compressorMode={params.compressorMode}
                  roomTemp={state.roomTemp}
                  sensorTemp={state.sensorTemp}
                  acOn={state.acOn}
                  acCapacity={state.acCapacity}
                />

                {/* Detailed Thermal Node Breakdown & Educational Notes */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="mb-3 text-base font-semibold text-slate-900 dark:text-slate-100">
                    Rincian Laju Panas Udara (Model 2 Simpul Termal)
                  </h2>

                  <dl className="grid grid-cols-1 gap-x-8 gap-y-2 text-xs sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 py-1.5 dark:border-slate-800">
                      <dt className="text-slate-600 dark:text-slate-400">
                        Pertukaran massa termal ({state.massTemp.toFixed(1)} °C)
                      </dt>
                      <dd className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                        {state.heatComponents.massCouplingRate >= 0 ? '+' : ''}
                        {state.heatComponents.massCouplingRate.toFixed(4)} °C/dtk
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 py-1.5 dark:border-slate-800">
                      <dt className="text-slate-600 dark:text-slate-400">
                        Kebocoran luar ({params.windowOpen ? 'jendela buka' : 'jendela tutup'})
                      </dt>
                      <dd className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                        {state.heatComponents.leakRate >= 0 ? '+' : ''}
                        {state.heatComponents.leakRate.toFixed(4)} °C/dtk
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 py-1.5 dark:border-slate-800">
                      <dt className="text-slate-600 dark:text-slate-400">
                        Panas penghuni ({params.occupants} orang)
                      </dt>
                      <dd className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                        +{state.heatComponents.occupantRate.toFixed(4)} °C/dtk
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 py-1.5 dark:border-slate-800">
                      <dt className="text-slate-600 dark:text-slate-400">
                        Sinar matahari ({params.sunlight}%)
                      </dt>
                      <dd className="font-mono font-medium text-amber-700 tabular-nums dark:text-amber-400">
                        +{state.heatComponents.sunAirRate.toFixed(4)} °C/dtk
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 py-1.5 dark:border-slate-800">
                      <dt className="text-slate-600 dark:text-slate-400">
                        Pendinginan AC ({capacityPct}%)
                      </dt>
                      <dd className="font-mono font-medium text-sky-700 tabular-nums dark:text-sky-400">
                        {state.heatComponents.acRate.toFixed(4)} °C/dtk
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-1.5 font-semibold">
                      <dt className="text-slate-900 dark:text-slate-100">
                        Perubahan suhu udara bersih
                      </dt>
                      <dd
                        className={`font-mono tabular-nums ${
                          state.heatComponents.netAirRate < 0
                            ? 'text-sky-700 dark:text-sky-400'
                            : 'text-orange-700 dark:text-orange-400'
                        }`}
                      >
                        {state.heatComponents.netAirRate >= 0 ? '+' : ''}
                        {state.heatComponents.netAirRate.toFixed(4)} °C/dtk
                      </dd>
                    </div>
                  </dl>

                  <p className="mt-3 border-t border-slate-200 pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Catatan edukasi: Parameter model ini belum dikalibrasi terhadap perangkat nyata, suhu udara diasumsikan seragam di seluruh ruangan, dan mode inverter proporsional murni menyisakan selisih mantap sekitar +0,9 °C di atas target pada pengaturan bawaan.
                  </p>
                </section>
              </div>
            )}

            {viewMode === '2d' && (
              <div className="space-y-5">
                <Simulation2DView params={params} state={state} />
                <TemperatureChart
                  history={state.history}
                  effectiveTarget={state.effectiveTarget}
                  hysteresisBand={params.hysteresisBand}
                  compressorMode={params.compressorMode}
                  roomTemp={state.roomTemp}
                  sensorTemp={state.sensorTemp}
                  acOn={state.acOn}
                  acCapacity={state.acCapacity}
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-4">
            <ControlPanel
              params={params}
              state={state}
              onUpdateParams={updateParams}
              onSetRunning={setRunning}
              onReset={resetSimulation}
              onExportCsv={exportCsv}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
