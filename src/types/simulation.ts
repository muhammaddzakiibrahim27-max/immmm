export type SimulationSpeed = 1 | 10 | 60 | 240;
export type CompressorMode = 'onoff' | 'inverter';
export type ViewMode = '3d' | 'monitoring' | '2d';
export type ThemeMode = 'light' | 'dark';

export interface SimulationParams {
  targetTemp: number;
  hysteresisBand: number;
  outdoorTemp: number;
  occupants: number;
  sunlight: number; // 0 to 100 (%)
  speed: SimulationSpeed;
  compressorMode: CompressorMode;
  windowOpen: boolean;
  ecoMode: boolean;
  noisySensor: boolean;
  dailyCycle: boolean;
}

export interface HeatComponents {
  massCouplingRate: number;
  leakRate: number;
  occupantRate: number;
  sunAirRate: number;
  acRate: number;
  netAirRate: number;
}

export interface TemperatureDataPoint {
  time: number;
  roomTemp: number;
  sensorTemp: number;
  targetTemp: number;
  effectiveTarget: number;
  hysteresisBand: number;
  outdoorTemp: number;
  occupants: number;
  sunlight: number;
  compressorMode: CompressorMode;
  acCapacity: number; // 0 to 1
  powerKw: number;
  energyKwh: number;
}

export interface SimulationState {
  roomTemp: number; // T_a
  massTemp: number; // T_m
  sensorTemp: number; // T_sensor (displayed, with lag + optional noise)
  effectiveOutdoorTemp: number;
  effectiveTarget: number;
  acOn: boolean;
  acCapacity: number; // 0 to 1 (u)
  powerKw: number;
  energyKwh: number;
  costIdr: number;
  simTime: number;
  isRunning: boolean;
  statusNote: string;
  history: TemperatureDataPoint[];
  heatComponents: HeatComponents;
}

// PRD v2.0 Model Constants
export const MODEL_KM = 0.0015; // 1/s air <-> mass
export const MODEL_KB_CLOSED = 0.0003; // 1/s air <-> outdoor (closed window)
export const MODEL_KB_OPEN = 0.004; // 1/s air <-> outdoor (open window)
export const MODEL_QP = 0.0006; // °C/s per person
export const MODEL_QS = 0.002; // °C/s sun to air at 100%
export const MODEL_C = 0.015; // °C/s AC cooling capacity at u = 1
export const MODEL_KO = 0.0004; // 1/s mass <-> outdoor
export const MODEL_KA = 0.0006; // 1/s mass <-> air
export const MODEL_QM = 0.0004; // °C/s sun to mass at 100%
export const SENSOR_TAU = 100; // seconds time constant
export const SENSOR_NOISE_STD = 0.3; // °C std dev
export const CONTROL_INTERVAL_SEC = 10; // controller reads every 10s
export const MIN_COMPRESSOR_LOCK_SEC = 180; // 180s min on/off period
export const COST_PER_KWH_IDR = 1500; // Rp 1.500 / kWh

export const MAX_SIM_STEP_DT = 5.0; // max 5s simulation step
export const SAMPLE_INTERVAL_SEC = 30; // 1 point per 30s simulation
export const MAX_HISTORY_POINTS = 120; // 120 points = 1 hour

export const DEFAULT_PARAMS: SimulationParams = {
  targetTemp: 24.0,
  hysteresisBand: 1.0,
  outdoorTemp: 33.0,
  occupants: 2,
  sunlight: 30,
  speed: 60,
  compressorMode: 'onoff',
  windowOpen: false,
  ecoMode: false,
  noisySensor: false,
  dailyCycle: false,
};
