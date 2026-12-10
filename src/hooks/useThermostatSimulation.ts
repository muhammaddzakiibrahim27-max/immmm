import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CONTROL_INTERVAL_SEC,
  COST_PER_KWH_IDR,
  DEFAULT_PARAMS,
  HeatComponents,
  MAX_HISTORY_POINTS,
  MAX_SIM_STEP_DT,
  MIN_COMPRESSOR_LOCK_SEC,
  MODEL_C,
  MODEL_KA,
  MODEL_KB_CLOSED,
  MODEL_KB_OPEN,
  MODEL_KM,
  MODEL_KO,
  MODEL_QM,
  MODEL_QP,
  MODEL_QS,
  SAMPLE_INTERVAL_SEC,
  SENSOR_NOISE_STD,
  SENSOR_TAU,
  SimulationParams,
  SimulationState,
  TemperatureDataPoint,
} from '../types/simulation';

function sampleGaussian(stdDev: number): number {
  const u1 = Math.max(1e-7, Math.random());
  const u2 = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return z * stdDev;
}

function getEffectiveOutdoorTemp(
  baseOutdoor: number,
  simTime: number,
  dailyCycle: boolean
): number {
  if (!dailyCycle) return baseOutdoor;
  return baseOutdoor + 4.0 * Math.sin((2 * Math.PI * simTime) / 86400);
}

function getEffectiveTarget(params: SimulationParams): {
  effectiveTarget: number;
  ecoActive: boolean;
} {
  const ecoActive = params.ecoMode && params.occupants === 0;
  return {
    effectiveTarget: params.targetTemp + (ecoActive ? 3.0 : 0.0),
    ecoActive,
  };
}

function computeHeatComponents(
  roomTemp: number,
  massTemp: number,
  effectiveOutdoorTemp: number,
  params: SimulationParams,
  acCapacity: number
): HeatComponents {
  const kb = params.windowOpen ? MODEL_KB_OPEN : MODEL_KB_CLOSED;
  const s = params.sunlight / 100;
  const massCouplingRate = MODEL_KM * (massTemp - roomTemp);
  const leakRate = kb * (effectiveOutdoorTemp - roomTemp);
  const occupantRate = params.occupants * MODEL_QP;
  const sunAirRate = s * MODEL_QS;
  const acRate = -acCapacity * MODEL_C;

  return {
    massCouplingRate,
    leakRate,
    occupantRate,
    sunAirRate,
    acRate,
    netAirRate:
      massCouplingRate + leakRate + occupantRate + sunAirRate + acRate,
  };
}

function computePowerKw(
  mode: SimulationParams['compressorMode'],
  acOn: boolean,
  acCapacity: number
): number {
  if (!acOn || acCapacity <= 0) return 0;
  if (mode === 'onoff') return 1.0;
  return 0.3 + 0.7 * acCapacity;
}

interface ControlEvalResult {
  acOn: boolean;
  acCapacity: number;
  switched: boolean;
  statusNote: string;
}

function evaluateController(
  sensorReading: number,
  params: SimulationParams,
  prevAcOn: boolean,
  simTime: number,
  lastSwitchTime: number
): ControlEvalResult {
  const { effectiveTarget, ecoActive } = getEffectiveTarget(params);

  if (params.windowOpen) {
    return {
      acOn: false,
      acCapacity: 0,
      switched: prevAcOn,
      statusNote: 'Terkunci jendela terbuka: AC dimatikan seketika dan tidak boleh menyala.',
    };
  }

  const ecoPrefix = ecoActive
    ? `Mode eco aktif (0 orang): target dinaikkan +3,0 °C menjadi ${effectiveTarget.toFixed(1)} °C.`
    : '';

  if (params.compressorMode === 'onoff') {
    const upper = effectiveTarget + params.hysteresisBand;
    const lower = effectiveTarget - params.hysteresisBand;
    const elapsedSinceSwitch = simTime - lastSwitchTime;
    const lockRemaining = Math.max(0, Math.ceil(MIN_COMPRESSOR_LOCK_SEC - elapsedSinceSwitch));

    if (!prevAcOn && sensorReading > upper) {
      if (elapsedSinceSwitch >= MIN_COMPRESSOR_LOCK_SEC) {
        return {
          acOn: true,
          acCapacity: 1.0,
          switched: true,
          statusNote:
            ecoPrefix ||
            `AC menyala: bacaan sensor (${sensorReading.toFixed(1)} °C) melewati batas atas ${upper.toFixed(1)} °C.`,
        };
      }
      return {
        acOn: false,
        acCapacity: 0,
        switched: false,
        statusNote: `Menunggu batas kompresor (${lockRemaining} dtk lagi) sebelum menyala.${ecoActive ? ' ' + ecoPrefix : ''}`,
      };
    }

    if (prevAcOn && sensorReading < lower) {
      if (elapsedSinceSwitch >= MIN_COMPRESSOR_LOCK_SEC) {
        return {
          acOn: false,
          acCapacity: 0,
          switched: true,
          statusNote:
            ecoPrefix ||
            `AC mati: bacaan sensor (${sensorReading.toFixed(1)} °C) turun di bawah batas bawah ${lower.toFixed(1)} °C.`,
        };
      }
      return {
        acOn: true,
        acCapacity: 1.0,
        switched: false,
        statusNote: `Menunggu batas kompresor (${lockRemaining} dtk lagi) sebelum mati.${ecoActive ? ' ' + ecoPrefix : ''}`,
      };
    }

    if (ecoActive) {
      return {
        acOn: prevAcOn,
        acCapacity: prevAcOn ? 1.0 : 0,
        switched: false,
        statusNote: ecoPrefix,
      };
    }

    return {
      acOn: prevAcOn,
      acCapacity: prevAcOn ? 1.0 : 0,
      switched: false,
      statusNote: prevAcOn
        ? `AC menyala pada kapasitas 100% menjaga pita ${lower.toFixed(1)}–${upper.toFixed(1)} °C.`
        : `AC siaga di dalam pita histeresis (${lower.toFixed(1)}–${upper.toFixed(1)} °C).`,
    };
  }

  let nextOn = prevAcOn;
  if (sensorReading > effectiveTarget + 0.2) {
    nextOn = true;
  } else if (sensorReading < effectiveTarget - 0.5) {
    nextOn = false;
  }

  if (!nextOn) {
    return {
      acOn: false,
      acCapacity: 0,
      switched: prevAcOn !== nextOn,
      statusNote:
        ecoPrefix ||
        `Mode inverter siaga: bacaan sensor di bawah ${(effectiveTarget - 0.5).toFixed(1)} °C.`,
    };
  }

  const diff = sensorReading - effectiveTarget;
  const capacity = Math.min(1.0, Math.max(0.25, 0.25 + Math.max(0, diff - 0.2) * 0.52));

  return {
    acOn: true,
    acCapacity: capacity,
    switched: prevAcOn !== nextOn,
    statusNote:
      ecoPrefix ||
      `Mode inverter aktif pada kapasitas ${Math.round(capacity * 100)}% (selisih ${diff >= 0 ? '+' : ''}${diff.toFixed(1)} °C dari target).`,
  };
}

function createInitialState(params: SimulationParams): SimulationState {
  const initTemp = params.outdoorTemp - 2.0;
  const { effectiveTarget } = getEffectiveTarget(params);
  const initialNoise = params.noisySensor ? sampleGaussian(SENSOR_NOISE_STD) : 0;
  const sensorTemp = initTemp + initialNoise;

  const ctrl = evaluateController(
    sensorTemp,
    params,
    false,
    0,
    -MIN_COMPRESSOR_LOCK_SEC
  );
  const powerKw = computePowerKw(
    params.compressorMode,
    ctrl.acOn,
    ctrl.acCapacity
  );

  const initialPoint: TemperatureDataPoint = {
    time: 0,
    roomTemp: initTemp,
    sensorTemp,
    targetTemp: params.targetTemp,
    effectiveTarget,
    hysteresisBand: params.hysteresisBand,
    outdoorTemp: params.outdoorTemp,
    occupants: params.occupants,
    sunlight: params.sunlight,
    compressorMode: params.compressorMode,
    acCapacity: ctrl.acCapacity,
    powerKw,
    energyKwh: 0,
  };

  return {
    roomTemp: initTemp,
    massTemp: initTemp,
    sensorTemp,
    effectiveOutdoorTemp: params.outdoorTemp,
    effectiveTarget,
    acOn: ctrl.acOn,
    acCapacity: ctrl.acCapacity,
    powerKw,
    energyKwh: 0,
    costIdr: 0,
    simTime: 0,
    isRunning: true,
    statusNote: ctrl.statusNote,
    history: [initialPoint],
    heatComponents: computeHeatComponents(
      initTemp,
      initTemp,
      params.outdoorTemp,
      params,
      ctrl.acCapacity
    ),
  };
}

export function useThermostatSimulation() {
  const [params, setParamsState] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [state, setState] = useState<SimulationState>(() =>
    createInitialState(DEFAULT_PARAMS)
  );

  const paramsRef = useRef<SimulationParams>(params);
  const simRef = useRef<{
    roomTemp: number;
    massTemp: number;
    sensorClean: number;
    sensorNoise: number;
    sensorReading: number;
    acOn: boolean;
    acCapacity: number;
    energyKwh: number;
    simTime: number;
    lastSwitchTime: number;
    controlAccumulator: number;
    sampleAccumulator: number;
    isRunning: boolean;
    statusNote: string;
    history: TemperatureDataPoint[];
  }>({
    roomTemp: DEFAULT_PARAMS.outdoorTemp - 2.0,
    massTemp: DEFAULT_PARAMS.outdoorTemp - 2.0,
    sensorClean: DEFAULT_PARAMS.outdoorTemp - 2.0,
    sensorNoise: 0,
    sensorReading: DEFAULT_PARAMS.outdoorTemp - 2.0,
    acOn: state.acOn,
    acCapacity: state.acCapacity,
    energyKwh: 0,
    simTime: 0,
    lastSwitchTime: 0,
    controlAccumulator: 0,
    sampleAccumulator: 0,
    isRunning: true,
    statusNote: state.statusNote,
    history: state.history,
  });

  const updateParams = useCallback((patch: Partial<SimulationParams>) => {
    setParamsState((prev) => {
      const next = { ...prev, ...patch };
      paramsRef.current = next;

      const cur = simRef.current;

      if (patch.noisySensor !== undefined) {
        cur.sensorNoise = patch.noisySensor ? sampleGaussian(SENSOR_NOISE_STD) : 0;
        cur.sensorReading = cur.sensorClean + cur.sensorNoise;
      }

      if (next.windowOpen && cur.acOn) {
        cur.acOn = false;
        cur.acCapacity = 0;
        cur.lastSwitchTime = cur.simTime;
      }

      const ctrl = evaluateController(
        cur.sensorReading,
        next,
        cur.acOn,
        cur.simTime,
        cur.lastSwitchTime
      );

      if (next.windowOpen) {
        cur.acOn = false;
        cur.acCapacity = 0;
        cur.statusNote = ctrl.statusNote;
      } else if (
        patch.compressorMode !== undefined ||
        patch.ecoMode !== undefined ||
        patch.occupants !== undefined ||
        patch.targetTemp !== undefined ||
        patch.hysteresisBand !== undefined
      ) {
        if (ctrl.switched) {
          cur.lastSwitchTime = cur.simTime;
        }
        cur.acOn = ctrl.acOn;
        cur.acCapacity = ctrl.acCapacity;
        cur.statusNote = ctrl.statusNote;
      }

      const effOutdoor = getEffectiveOutdoorTemp(
        next.outdoorTemp,
        cur.simTime,
        next.dailyCycle
      );
      const { effectiveTarget } = getEffectiveTarget(next);
      const powerKw = computePowerKw(next.compressorMode, cur.acOn, cur.acCapacity);

      setState((prevState) => ({
        ...prevState,
        sensorTemp: cur.sensorReading,
        effectiveOutdoorTemp: effOutdoor,
        effectiveTarget,
        acOn: cur.acOn,
        acCapacity: cur.acCapacity,
        powerKw,
        statusNote: cur.statusNote,
        heatComponents: computeHeatComponents(
          cur.roomTemp,
          cur.massTemp,
          effOutdoor,
          next,
          cur.acCapacity
        ),
      }));

      return next;
    });
  }, []);

  const setRunning = useCallback((running: boolean) => {
    const cur = simRef.current;
    if (cur.isRunning === running) return;
    cur.isRunning = running;

    const p = paramsRef.current;
    if (!running) {
      cur.statusNote = 'Simulasi dimatikan sementara. Tekan Nyalakan untuk melanjutkan otomatis.';
    } else {
      const ctrl = evaluateController(
        cur.sensorReading,
        p,
        cur.acOn,
        cur.simTime,
        cur.lastSwitchTime
      );
      cur.statusNote = ctrl.statusNote;
    }

    setState((prev) => ({
      ...prev,
      isRunning: running,
      statusNote: cur.statusNote,
    }));
  }, []);

  const toggleRunning = useCallback(() => {
    setRunning(!simRef.current.isRunning);
  }, [setRunning]);

  const resetSimulation = useCallback(() => {
    const curParams = paramsRef.current;
    const fresh = createInitialState(curParams);
    simRef.current = {
      roomTemp: fresh.roomTemp,
      massTemp: fresh.massTemp,
      sensorClean: fresh.roomTemp,
      sensorNoise: fresh.sensorTemp - fresh.roomTemp,
      sensorReading: fresh.sensorTemp,
      acOn: fresh.acOn,
      acCapacity: fresh.acCapacity,
      energyKwh: 0,
      simTime: 0,
      lastSwitchTime: 0,
      controlAccumulator: 0,
      sampleAccumulator: 0,
      isRunning: true,
      statusNote: fresh.statusNote,
      history: fresh.history,
    };
    setState(fresh);
  }, []);

  const exportCsv = useCallback(() => {
    const rows = simRef.current.history;
    if (rows.length === 0) return;

    const header = [
      'waktu_detik',
      'suhu_udara_C',
      'bacaan_sensor_C',
      'target_pengguna_C',
      'target_efektif_C',
      'suhu_luar_C',
      'sinar_matahari_persen',
      'jumlah_orang',
      'mode_kompresor',
      'kapasitas_ac_persen',
      'daya_kW',
      'energi_kWh',
    ].join(',');

    const body = rows
      .map((pt) =>
        [
          pt.time.toFixed(0),
          pt.roomTemp.toFixed(2),
          pt.sensorTemp.toFixed(2),
          pt.targetTemp.toFixed(1),
          pt.effectiveTarget.toFixed(1),
          pt.outdoorTemp.toFixed(1),
          pt.sunlight,
          pt.occupants,
          pt.compressorMode,
          Math.round(pt.acCapacity * 100),
          pt.powerKw.toFixed(2),
          pt.energyKwh.toFixed(4),
        ].join(',')
      )
      .join('\n');

    const csvContent = `${header}\n${body}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `simulasi-termostat-ac-v2-${Math.round(simRef.current.simTime)}s.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTimestamp = performance.now();

    const step = (now: number) => {
      const rawDt = Math.max(0, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      const cur = simRef.current;
      const p = paramsRef.current;

      if (cur.isRunning && rawDt > 0) {
        const clampedRealDt = Math.min(rawDt, 0.1);
        let remainingSimDt = clampedRealDt * p.speed;

        while (remainingSimDt > 1e-6) {
          const subDt = Math.min(remainingSimDt, MAX_SIM_STEP_DT);
          remainingSimDt -= subDt;

          const effOutdoor = getEffectiveOutdoorTemp(
            p.outdoorTemp,
            cur.simTime,
            p.dailyCycle
          );
          const kb = p.windowOpen ? MODEL_KB_OPEN : MODEL_KB_CLOSED;
          const s = p.sunlight / 100;

          const dTa =
            MODEL_KM * (cur.massTemp - cur.roomTemp) +
            kb * (effOutdoor - cur.roomTemp) +
            p.occupants * MODEL_QP +
            s * MODEL_QS -
            cur.acCapacity * MODEL_C;

          const dTm =
            MODEL_KO * (effOutdoor - cur.massTemp) +
            MODEL_KA * (cur.roomTemp - cur.massTemp) +
            s * MODEL_QM;

          const dTs = (cur.roomTemp - cur.sensorClean) / SENSOR_TAU;

          cur.roomTemp = Math.max(10, Math.min(50, cur.roomTemp + dTa * subDt));
          cur.massTemp = Math.max(10, Math.min(50, cur.massTemp + dTm * subDt));
          cur.sensorClean = Math.max(10, Math.min(50, cur.sensorClean + dTs * subDt));

          const stepPowerKw = computePowerKw(p.compressorMode, cur.acOn, cur.acCapacity);
          cur.energyKwh += stepPowerKw * (subDt / 3600);

          cur.simTime += subDt;
          cur.controlAccumulator += subDt;
          cur.sampleAccumulator += subDt;

          while (cur.controlAccumulator >= CONTROL_INTERVAL_SEC) {
            cur.controlAccumulator -= CONTROL_INTERVAL_SEC;
            cur.sensorNoise = p.noisySensor ? sampleGaussian(SENSOR_NOISE_STD) : 0;
            cur.sensorReading = cur.sensorClean + cur.sensorNoise;

            const ctrl = evaluateController(
              cur.sensorReading,
              p,
              cur.acOn,
              cur.simTime,
              cur.lastSwitchTime
            );
            if (ctrl.switched) {
              cur.lastSwitchTime = cur.simTime;
            }
            cur.acOn = ctrl.acOn;
            cur.acCapacity = ctrl.acCapacity;
            cur.statusNote = ctrl.statusNote;
          }

          cur.sensorReading = cur.sensorClean + cur.sensorNoise;

          while (cur.sampleAccumulator >= SAMPLE_INTERVAL_SEC) {
            cur.sampleAccumulator -= SAMPLE_INTERVAL_SEC;
            const { effectiveTarget } = getEffectiveTarget(p);
            const ptPowerKw = computePowerKw(p.compressorMode, cur.acOn, cur.acCapacity);
            const point: TemperatureDataPoint = {
              time: cur.simTime,
              roomTemp: cur.roomTemp,
              sensorTemp: cur.sensorReading,
              targetTemp: p.targetTemp,
              effectiveTarget,
              hysteresisBand: p.hysteresisBand,
              outdoorTemp: effOutdoor,
              occupants: p.occupants,
              sunlight: p.sunlight,
              compressorMode: p.compressorMode,
              acCapacity: cur.acCapacity,
              powerKw: ptPowerKw,
              energyKwh: cur.energyKwh,
            };
            cur.history = [...cur.history, point].slice(-MAX_HISTORY_POINTS);
          }
        }

        const effOutdoor = getEffectiveOutdoorTemp(
          p.outdoorTemp,
          cur.simTime,
          p.dailyCycle
        );
        const { effectiveTarget } = getEffectiveTarget(p);
        const powerKw = computePowerKw(p.compressorMode, cur.acOn, cur.acCapacity);

        setState({
          roomTemp: cur.roomTemp,
          massTemp: cur.massTemp,
          sensorTemp: cur.sensorReading,
          effectiveOutdoorTemp: effOutdoor,
          effectiveTarget,
          acOn: cur.acOn,
          acCapacity: cur.acCapacity,
          powerKw,
          energyKwh: cur.energyKwh,
          costIdr: cur.energyKwh * COST_PER_KWH_IDR,
          simTime: cur.simTime,
          isRunning: cur.isRunning,
          statusNote: cur.statusNote,
          history: cur.history,
          heatComponents: computeHeatComponents(
            cur.roomTemp,
            cur.massTemp,
            effOutdoor,
            p,
            cur.acCapacity
          ),
        });
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return {
    params,
    state,
    updateParams,
    setRunning,
    toggleRunning,
    resetSimulation,
    exportCsv,
  };
}
