'use strict';

import { l } from './translations.js';

function fmt(template, vars = {}) {
  return String(template).replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));
}

export const SPRING_RETURN_DEFAULTS = Object.freeze({
  armThreshold: 0.90,
  armDurationMs: 2000,
  startThreshold: 0.85,
  zeroThreshold: 0.04,
  settleDurationMs: 40,
  maxMeasureMs: 5000,
});

export const MODULE_PRESETS = Object.freeze(['Alps', 'TMR', '80GF', '100GF']);

/**
 * Pure state-machine analyzer for stick spring-return tests driven by raw HID reports.
 * All timing uses caller-supplied performance.now() timestamps directly, independent of UI FPS.
 */
export class SpringReturnAnalyzer {
  constructor(config = {}) {
    this.armThreshold = SPRING_RETURN_DEFAULTS.armThreshold;
    this.armDurationMs = SPRING_RETURN_DEFAULTS.armDurationMs;
    this.startThreshold = SPRING_RETURN_DEFAULTS.startThreshold;
    this.zeroThreshold = SPRING_RETURN_DEFAULTS.zeroThreshold;
    this.settleDurationMs = SPRING_RETURN_DEFAULTS.settleDurationMs;
    this.maxMeasureMs = SPRING_RETURN_DEFAULTS.maxMeasureMs;

    this.lastTrial = null;
    this.resetState();
    this.setConfig(config);
  }

  /**
   * Update configuration thresholds/timings and reset active measurement state.
   */
  setConfig(config = {}) {
    if (Number.isFinite(config.armThreshold)) {
      this.armThreshold = Math.min(1.0, Math.max(0.10, config.armThreshold));
    }
    if (Number.isFinite(config.armDurationMs)) {
      this.armDurationMs = Math.max(50, config.armDurationMs);
    }
    if (Number.isFinite(config.startThreshold)) {
      this.startThreshold = Math.min(0.99, Math.max(0.05, config.startThreshold));
    }
    if (Number.isFinite(config.zeroThreshold)) {
      this.zeroThreshold = Math.min(0.50, Math.max(0.005, config.zeroThreshold));
    }
    if (Number.isFinite(config.settleDurationMs)) {
      this.settleDurationMs = Math.max(1, config.settleDurationMs);
    }
    if (Number.isFinite(config.maxMeasureMs)) {
      this.maxMeasureMs = Math.max(500, config.maxMeasureMs);
    }
    const effectiveStart = this.getEffectiveStartThreshold();
    if (this.zeroThreshold >= effectiveStart) {
      this.zeroThreshold = Math.max(0.005, +(effectiveStart - 0.01).toFixed(4));
    }
    this.resetState();
  }

  /**
   * Ensure start threshold always remains strictly below armThreshold so arming and start
   * retain hysteresis even if the user lowers armThreshold in the UI.
   */
  getEffectiveStartThreshold() {
    if (this.startThreshold < this.armThreshold) {
      return this.startThreshold;
    }
    return Math.max(0.05, +(this.armThreshold - 0.05).toFixed(4));
  }

  /**
   * Reset transient state back to IDLE while keeping lastTrial for display.
   */
  resetState() {
    this.state = 'IDLE';
    this.armHoldStartTime = null;
    this.armHoldElapsedMs = 0;
    this.lastArmedVector = null;
    this.tStart = null;
    this.firstZeroMs = null;
    this.inZeroSince = null;
    this.maxOvershoot = 0;
    this.maxOvershootSample = null;
    this.unitPull = null;
    this.samples = [];
    this.statusReason = null;
  }

  /**
   * Process a single raw HID stick sample.
   * @param {number} x - Normalized X axis [-1, 1]
   * @param {number} y - Normalized Y axis [-1, 1]
   * @param {number} t - Timestamp from performance.now() in ms
   * @returns {Object} Transition/sample summary
   */
  processSample(x, y, t) {
    const r = Math.hypot(x, y);

    if (this.state === 'IDLE' || this.state === 'DONE') {
      if (r >= this.armThreshold) {
        if (this.armHoldStartTime === null) {
          this.armHoldStartTime = t;
        }
        this.armHoldElapsedMs = Math.max(0, t - this.armHoldStartTime);
        this.lastArmedVector = { x, y, r };

        if (this.armHoldElapsedMs >= this.armDurationMs) {
          this.state = 'ARMED';
          this.armHoldStartTime = null;
          this.statusReason = null;
          return { state: this.state, event: 'armed', r, armHoldElapsedMs: this.armHoldElapsedMs };
        }
        return { state: this.state, event: 'arming', r, armHoldElapsedMs: this.armHoldElapsedMs };
      }

      this.armHoldStartTime = null;
      this.armHoldElapsedMs = 0;
      return { state: this.state, event: 'sample', r, armHoldElapsedMs: 0 };
    }

    const effectiveStart = this.getEffectiveStartThreshold();

    if (this.state === 'ARMED') {
      if (r >= effectiveStart) {
        this.lastArmedVector = { x, y, r };
        return { state: this.state, event: 'armed_wait', r, armHoldElapsedMs: this.armDurationMs };
      }

      // First sample after arming where r < startThreshold: begin measuring at t_start
      this.state = 'MEASURING';
      this.tStart = t;
      const ref = this.lastArmedVector || { x, y };
      const mag = Math.hypot(ref.x, ref.y) || 1;
      this.unitPull = { ux: ref.x / mag, uy: ref.y / mag };
      this.firstZeroMs = null;
      this.inZeroSince = null;
      this.maxOvershoot = 0;
      this.maxOvershootSample = null;
      this.samples = [];
      this.statusReason = null;
      // Fall through to record this t_start sample immediately
    }

    // state === 'MEASURING'
    const tRel = Math.max(0, t - this.tStart);
    if (tRel > this.maxMeasureMs) {
      this.state = 'IDLE';
      this.armHoldStartTime = null;
      this.armHoldElapsedMs = 0;
      this.samples = [];
      this.statusReason = 'timeout';
      return { state: this.state, event: 'timeout', r, tRel };
    }

    const proj = x * this.unitPull.ux + y * this.unitPull.uy;
    const sample = { t: tRel, x, y, r, proj };
    this.samples.push(sample);

    if (this.firstZeroMs === null && r <= this.zeroThreshold) {
      this.firstZeroMs = tRel;
    }

    // Opposite side of center along the pull axis (after crossing zero)
    if (proj < 0 && r > this.maxOvershoot) {
      this.maxOvershoot = r;
      this.maxOvershootSample = sample;
    }

    if (r <= this.zeroThreshold) {
      if (this.inZeroSince === null) {
        this.inZeroSince = t;
      }
      if (t - this.inZeroSince >= this.settleDurationMs) {
        const tSettled = tRel;
        const sampleRateHz = (this.samples.length >= 2 && tSettled > 0)
          ? ((this.samples.length - 1) / tSettled) * 1000
          : null;

        const trial = {
          t_first_zero: this.firstZeroMs,
          t_settled: tSettled,
          max_overshoot: this.maxOvershoot,
          maxOvershootSample: this.maxOvershootSample,
          samplesCount: this.samples.length,
          sampleRateHz,
          samples: this.samples.slice(),
          armThreshold: this.armThreshold,
          armDurationMs: this.armDurationMs,
          startThreshold: effectiveStart,
          zeroThreshold: this.zeroThreshold,
          settleDurationMs: this.settleDurationMs,
          timestampIso: new Date().toISOString(),
        };

        this.state = 'DONE';
        this.lastTrial = trial;
        this.armHoldStartTime = null;
        this.armHoldElapsedMs = 0;
        return { state: this.state, event: 'done', trial, r, tRel };
      }
    } else {
      this.inZeroSince = null;
    }

    return { state: this.state, event: 'measuring', r, tRel };
  }
}

function quantile(sorted, p) {
  if (sorted.length === 0) return null;
  if (sorted.length === 1) return sorted[0];
  const pos = p * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const frac = pos - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

/**
 * Compute summary statistics (median, IQR, sample standard deviation, mean, min, max).
 * @param {number[]} values
 */
export function computeSeriesStats(values) {
  const valid = values.filter((v) => Number.isFinite(v));
  const count = valid.length;
  if (count === 0) {
    return {
      count: 0,
      median: null,
      iqr: null,
      q1: null,
      q3: null,
      stdDev: null,
      mean: null,
      min: null,
      max: null,
    };
  }

  const sorted = [...valid].sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const mean = sorted.reduce((acc, v) => acc + v, 0) / count;
  const variance = count > 1
    ? sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (count - 1)
    : 0;

  return {
    count,
    median,
    iqr,
    q1,
    q3,
    stdDev: Math.sqrt(variance),
    mean,
    min: sorted[0],
    max: sorted[count - 1],
  };
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Build RFC-4180 CSV text for all recorded trials.
 */
export function buildSpringReturnCsv(trials, fallbackModuleLabel = '') {
  const headers = [
    'trial',
    'timestamp_iso',
    'controller',
    'axis',
    'module_label',
    'arm_threshold',
    'arm_duration_ms',
    'start_threshold',
    'zero_threshold',
    'settle_duration_ms',
    't_first_zero_ms',
    't_settled_ms',
    'max_overshoot',
    'samples_count',
    'sample_rate_hz',
  ];

  const rows = trials.map((t, idx) => [
    idx + 1,
    t.timestampIso || '',
    t.controllerName || '',
    t.axis || '',
    t.moduleLabel || fallbackModuleLabel || '',
    t.armThreshold.toFixed(2),
    t.armDurationMs,
    t.startThreshold.toFixed(2),
    t.zeroThreshold.toFixed(3),
    t.settleDurationMs,
    t.t_first_zero.toFixed(2),
    t.t_settled.toFixed(2),
    t.max_overshoot.toFixed(4),
    t.samplesCount,
    t.sampleRateHz ? t.sampleRateHz.toFixed(1) : '',
  ].map(escapeCsvCell).join(','));

  return [headers.join(','), ...rows].join('\n');
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// --- Chart Rendering ---

export function drawSpringReturnChart(canvas, trial, config) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const cssWidth = Math.max(300, canvas.clientWidth || 600);
  const cssHeight = Math.max(220, canvas.clientHeight || 300);

  if (canvas.width !== Math.round(cssWidth * dpr) || canvas.height !== Math.round(cssHeight * dpr)) {
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  const isDark = document.documentElement.getAttribute('data-bs-theme') === 'dark';
  const colors = {
    bg: isDark ? '#1e2226' : '#ffffff',
    grid: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
    axis: isDark ? '#8b949e' : '#495057',
    text: isDark ? '#adb5bd' : '#495057',
    curve: isDark ? '#4dabf7' : '#0d6efd',
    zeroLine: '#20c997',
    startLine: isDark ? 'rgba(255,193,7,0.45)' : 'rgba(255,152,0,0.55)',
    firstZero: '#0dcaf0',
    settled: '#198754',
    overshoot: '#fd7e14',
  };

  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  const pad = { top: 20, right: 20, bottom: 36, left: 48 };
  const plotW = cssWidth - pad.left - pad.right;
  const plotH = cssHeight - pad.top - pad.bottom;

  if (!trial || !trial.samples || trial.samples.length === 0) {
    ctx.strokeStyle = colors.grid;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);
    ctx.fillStyle = colors.text;
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(l('No completed trial yet — pull stick to arm, then release.'), cssWidth / 2, cssHeight / 2);
    ctx.restore();
    return;
  }

  const samples = trial.samples;
  const maxT = Math.max(10, trial.t_settled || samples[samples.length - 1].t);
  const peakR = samples.reduce((m, s) => Math.max(m, s.r), 1.0);
  const maxR = Math.max(1.0, Math.ceil(peakR * 10) / 10);

  const xOf = (t) => pad.left + (t / maxT) * plotW;
  const yOf = (r) => pad.top + (1 - r / maxR) * plotH;

  // Grid & Y labels
  ctx.font = '11px monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  const yTicks = [0, 0.25, 0.5, 0.75, 1.0];
  if (maxR > 1.05) yTicks.push(maxR);

  for (const tick of yTicks) {
    const y = yOf(tick);
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();

    ctx.fillStyle = colors.text;
    ctx.fillText(tick.toFixed(2), pad.left - 6, y);
  }

  // X grid & labels
  const xSteps = 5;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i <= xSteps; i++) {
    const tVal = (maxT * i) / xSteps;
    const x = xOf(tVal);
    ctx.strokeStyle = colors.grid;
    ctx.beginPath();
    ctx.moveTo(x, pad.top);
    ctx.lineTo(x, pad.top + plotH);
    ctx.stroke();

    ctx.fillStyle = colors.text;
    ctx.fillText(`${Math.round(tVal)} ms`, x, pad.top + plotH + 6);
  }

  // Axes border
  ctx.strokeStyle = colors.axis;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad.left, pad.top);
  ctx.lineTo(pad.left, pad.top + plotH);
  ctx.lineTo(pad.left + plotW, pad.top + plotH);
  ctx.stroke();

  // Horizontal threshold lines: zeroThreshold & startThreshold
  const drawHLine = (rVal, color, label) => {
    const y = yOf(rVal);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = color;
    ctx.font = '10px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, pad.left + 4, y - 2);
  };

  const zeroThr = trial.zeroThreshold ?? config.zeroThreshold;
  const startThr = trial.startThreshold ?? config.startThreshold;
  drawHLine(zeroThr, colors.zeroLine, `r=${zeroThr.toFixed(2)}`);
  drawHLine(startThr, colors.startLine, `start=${startThr.toFixed(2)}`);

  // Vertical markers: t_first_zero and t_settled
  const drawVLine = (tVal, color, label, alignRight = false, labelYOffset = 4) => {
    if (!Number.isFinite(tVal)) return;
    const x = xOf(tVal);
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x, pad.top);
    ctx.lineTo(x, pad.top + plotH);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = color;
    ctx.font = '10px monospace';
    ctx.textAlign = alignRight ? 'right' : 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(label, alignRight ? x - 4 : x + 4, pad.top + labelYOffset);
  };

  const t0X = Number.isFinite(trial.t_first_zero) ? xOf(trial.t_first_zero) : 0;
  const tsX = Number.isFinite(trial.t_settled) ? xOf(trial.t_settled) : plotW;
  const labelsClose = Math.abs(tsX - t0X) < 150;
  drawVLine(trial.t_first_zero, colors.firstZero, `${l('1st zero')}=${trial.t_first_zero.toFixed(1)}ms`, false, 4);
  drawVLine(trial.t_settled, colors.settled, `${l('settled')}=${trial.t_settled.toFixed(1)}ms`, true, labelsClose ? 17 : 4);

  // Plot r(t) polyline
  ctx.strokeStyle = colors.curve;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  samples.forEach((s, i) => {
    const x = xOf(s.t);
    const y = yOf(s.r);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Sample dots when resolution is readable
  if (samples.length <= 160) {
    ctx.fillStyle = colors.curve;
    for (const s of samples) {
      ctx.beginPath();
      ctx.arc(xOf(s.t), yOf(s.r), 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Highlight peak overshoot if on opposite side of center
  if (trial.maxOvershootSample && trial.max_overshoot > 0) {
    const ov = trial.maxOvershootSample;
    const ox = xOf(ov.t);
    const oy = yOf(ov.r);
    ctx.fillStyle = colors.overshoot;
    ctx.beginPath();
    ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '10px monospace';
    ctx.textAlign = ox > pad.left + plotW * 0.7 ? 'right' : 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${l('overshoot')}=${ov.r.toFixed(3)}`, ox + (ox > pad.left + plotW * 0.7 ? -6 : 6), oy - 4);
  }

  ctx.restore();
}

// --- UI Controller State ---

const STORAGE_MODULE_KEY = 'springReturnModuleLabel';

const uiState = {
  analyzer: new SpringReturnAnalyzer(),
  axis: 'L',
  moduleLabel: 'Alps',
  trials: [],
  getControllerName: () => 'DualSense',
  lastReportTimestamp: null,
  emaDtMs: null,
  liveTelemetry: { x: 0, y: 0, r: 0, armHoldElapsedMs: 0 },
  rafPending: false,
  initialized: false,
};

function getElements() {
  return {
    tabBtn: document.getElementById('spring-return-tab'),
    axisL: document.getElementById('sr-axis-l'),
    axisR: document.getElementById('sr-axis-r'),
    moduleInput: document.getElementById('sr-module-label'),
    presetBtns: document.querySelectorAll('.sr-module-preset'),
    armThreshold: document.getElementById('sr-arm-threshold'),
    armDuration: document.getElementById('sr-arm-duration'),
    startThreshold: document.getElementById('sr-start-threshold'),
    zeroThreshold: document.getElementById('sr-zero-threshold'),
    settleDuration: document.getElementById('sr-settle-duration'),
    resetStateBtn: document.getElementById('sr-reset-state-btn'),
    clearSeriesBtn: document.getElementById('sr-clear-series-btn'),
    exportCsvBtn: document.getElementById('sr-export-csv-btn'),
    stateBadge: document.getElementById('sr-state-badge'),
    stateHint: document.getElementById('sr-state-hint'),
    liveX: document.getElementById('sr-live-x'),
    liveY: document.getElementById('sr-live-y'),
    liveR: document.getElementById('sr-live-r'),
    liveHz: document.getElementById('sr-live-hz'),
    armProgressBar: document.getElementById('sr-arm-progress-bar'),
    armProgressText: document.getElementById('sr-arm-progress-text'),
    lastFirstZero: document.getElementById('sr-last-t0'),
    lastSettled: document.getElementById('sr-last-ts'),
    lastOvershoot: document.getElementById('sr-last-overshoot'),
    lastSamples: document.getElementById('sr-last-samples'),
    chartCanvas: document.getElementById('springReturnChart'),
    statsBody: document.getElementById('sr-stats-body'),
    trialsBody: document.getElementById('sr-trials-body'),
    trialsCount: document.getElementById('sr-trials-count'),
  };
}

function updatePresetHighlight() {
  const current = uiState.moduleLabel.trim().toLowerCase();
  document.querySelectorAll('.sr-module-preset').forEach((btn) => {
    const val = (btn.getAttribute('data-preset') || '').toLowerCase();
    btn.classList.toggle('btn-primary', val === current);
    btn.classList.toggle('btn-outline-secondary', val !== current);
  });
}

function resetAnalyzerState({ clearTelemetry = false } = {}) {
  uiState.analyzer.resetState();
  uiState.liveTelemetry.armHoldElapsedMs = 0;
  if (clearTelemetry) {
    uiState.liveTelemetry = { x: 0, y: 0, r: 0, armHoldElapsedMs: 0 };
  }
  renderStateStatus();
  renderLiveTelemetry();
}

function syncConfigFromInputs() {
  const el = getElements();
  const armThreshold = parseFloat(el.armThreshold?.value);
  const armDurationMs = parseFloat(el.armDuration?.value);
  const startThreshold = parseFloat(el.startThreshold?.value);
  const zeroThreshold = parseFloat(el.zeroThreshold?.value);
  const settleDurationMs = parseFloat(el.settleDuration?.value);

  uiState.analyzer.setConfig({
    armThreshold: Number.isFinite(armThreshold) ? armThreshold : SPRING_RETURN_DEFAULTS.armThreshold,
    armDurationMs: Number.isFinite(armDurationMs) ? armDurationMs : SPRING_RETURN_DEFAULTS.armDurationMs,
    startThreshold: Number.isFinite(startThreshold) ? startThreshold : SPRING_RETURN_DEFAULTS.startThreshold,
    zeroThreshold: Number.isFinite(zeroThreshold) ? zeroThreshold : SPRING_RETURN_DEFAULTS.zeroThreshold,
    settleDurationMs: Number.isFinite(settleDurationMs) ? settleDurationMs : SPRING_RETURN_DEFAULTS.settleDurationMs,
  });

  if (el.armThreshold) el.armThreshold.value = uiState.analyzer.armThreshold.toFixed(2);
  if (el.armDuration) el.armDuration.value = String(Math.round(uiState.analyzer.armDurationMs));
  if (el.startThreshold) el.startThreshold.value = uiState.analyzer.getEffectiveStartThreshold().toFixed(2);
  if (el.zeroThreshold) el.zeroThreshold.value = uiState.analyzer.zeroThreshold.toFixed(2);
  if (el.settleDuration) el.settleDuration.value = String(Math.round(uiState.analyzer.settleDurationMs));

  uiState.liveTelemetry.armHoldElapsedMs = 0;
  renderStateStatus();
  renderLiveTelemetry();
}

function renderStateStatus() {
  const el = getElements();
  if (!el.stateBadge) return;

  const state = uiState.analyzer.state;
  const badgeClasses = {
    IDLE: 'bg-secondary',
    ARMED: 'bg-warning text-dark',
    MEASURING: 'bg-primary',
    DONE: 'bg-success',
  };
  const badgeLabels = {
    IDLE: l('IDLE'),
    ARMED: l('ARMED'),
    MEASURING: l('MEASURING'),
    DONE: l('DONE'),
  };
  el.stateBadge.className = `badge fs-6 px-3 py-2 ${badgeClasses[state] || 'bg-secondary'}`;
  el.stateBadge.textContent = badgeLabels[state] || state;

  if (el.stateHint) {
    if (uiState.analyzer.statusReason === 'timeout' && state === 'IDLE') {
      el.stateHint.textContent = fmt(
        l('Measurement timed out (did not stay <= {zero} for {ms} ms).'),
        { zero: uiState.analyzer.zeroThreshold.toFixed(2), ms: uiState.analyzer.settleDurationMs }
      );
      el.stateHint.className = 'small text-danger mb-0';
    } else {
      el.stateHint.className = 'small text-muted mb-0';
      const armThr = uiState.analyzer.armThreshold.toFixed(2);
      const armMs = uiState.analyzer.armDurationMs;
      const startThr = uiState.analyzer.getEffectiveStartThreshold().toFixed(2);
      const hints = {
        IDLE: fmt(l('Hold {axis} stick at r >= {thr} for {ms} ms to arm.'), { axis: uiState.axis, thr: armThr, ms: armMs }),
        ARMED: fmt(l('ARMED! Release stick cleanly (triggers when r < {thr}).'), { thr: startThr }),
        MEASURING: l('Measuring raw HID spring return...'),
        DONE: fmt(l('Trial recorded. Hold r >= {thr} for {ms} ms for next trial.'), { thr: armThr, ms: armMs }),
      };
      el.stateHint.textContent = hints[state] || '';
    }
  }
}

function renderLiveTelemetry() {
  uiState.rafPending = false;
  const el = getElements();
  if (!el.liveR) return;

  const { x, y, r, armHoldElapsedMs } = uiState.liveTelemetry;
  el.liveX.textContent = (x >= 0 ? '+' : '') + x.toFixed(3);
  el.liveY.textContent = (y >= 0 ? '+' : '') + y.toFixed(3);
  el.liveR.textContent = r.toFixed(3);

  const hz = uiState.emaDtMs && uiState.emaDtMs > 0 ? (1000 / uiState.emaDtMs) : 0;
  el.liveHz.textContent = hz > 0 ? `${Math.round(hz)} Hz (${uiState.emaDtMs.toFixed(2)} ms)` : '—';

  const armTarget = uiState.analyzer.armDurationMs;
  const state = uiState.analyzer.state;
  const pct = state === 'ARMED'
    ? 100
    : Math.min(100, Math.round((armHoldElapsedMs / armTarget) * 100));

  if (el.armProgressBar) {
    el.armProgressBar.style.width = `${pct}%`;
    el.armProgressBar.className = `progress-bar ${state === 'ARMED' ? 'bg-warning' : 'bg-info'}`;
  }
  if (el.armProgressText) {
    const shownMs = state === 'ARMED' ? armTarget : Math.min(armTarget, Math.round(armHoldElapsedMs));
    el.armProgressText.textContent = `${shownMs} / ${armTarget} ms`;
  }
}

function scheduleLiveTelemetryPaint() {
  if (uiState.rafPending) return;
  uiState.rafPending = true;
  requestAnimationFrame(renderLiveTelemetry);
}

function renderLastTrialSummary() {
  const el = getElements();
  const trial = uiState.analyzer.lastTrial;
  if (!el.lastFirstZero) return;

  if (!trial) {
    el.lastFirstZero.textContent = '—';
    el.lastSettled.textContent = '—';
    el.lastOvershoot.textContent = '—';
    el.lastSamples.textContent = '—';
  } else {
    el.lastFirstZero.textContent = `${trial.t_first_zero.toFixed(2)} ms`;
    el.lastSettled.textContent = `${trial.t_settled.toFixed(2)} ms`;
    el.lastOvershoot.textContent = trial.max_overshoot.toFixed(4);
    const hzText = trial.sampleRateHz ? ` (${Math.round(trial.sampleRateHz)} Hz)` : '';
    el.lastSamples.textContent = `${trial.samplesCount}${hzText}`;
  }

  drawSpringReturnChart(el.chartCanvas, trial, uiState.analyzer);
}

function fmtStat(val, digits) {
  return Number.isFinite(val) ? val.toFixed(digits) : '—';
}

function renderSeriesTables() {
  const el = getElements();
  if (!el.statsBody || !el.trialsBody) return;

  const trials = uiState.trials;
  if (el.trialsCount) {
    el.trialsCount.textContent = String(trials.length);
  }
  if (el.exportCsvBtn) {
    el.exportCsvBtn.disabled = trials.length === 0;
  }
  if (el.clearSeriesBtn) {
    el.clearSeriesBtn.disabled = trials.length === 0;
  }

  const metricDefs = [
    {
      label: `${l('First Zero')} (ms)`,
      title: `${l('Time to first reach center')} (t_first_zero)`,
      values: trials.map((t) => t.t_first_zero),
      digits: 2,
    },
    {
      label: `${l('Settled Time')} (ms)`,
      title: `${l('Time until stable in center')} (t_settled)`,
      values: trials.map((t) => t.t_settled),
      digits: 2,
    },
    {
      label: `${l('Max Overshoot')} (r)`,
      title: `${l('Peak bounce past center')} (max_overshoot)`,
      values: trials.map((t) => t.max_overshoot),
      digits: 4,
    },
  ];

  el.statsBody.innerHTML = metricDefs.map(({ label, title, values, digits }) => {
    const s = computeSeriesStats(values);
    const minMax = s.count > 0 ? `${s.min.toFixed(digits)} – ${s.max.toFixed(digits)}` : '—';
    return `<tr>
      <td class="fw-semibold" title="${escapeHtml(title)}">${escapeHtml(label)}</td>
      <td class="text-end">${s.count}</td>
      <td class="text-end">${fmtStat(s.median, digits)}</td>
      <td class="text-end">${fmtStat(s.iqr, digits)}</td>
      <td class="text-end">${fmtStat(s.stdDev, digits)}</td>
      <td class="text-end">${fmtStat(s.mean, digits)}</td>
      <td class="text-end">${minMax}</td>
    </tr>`;
  }).join('');

  if (trials.length === 0) {
    el.trialsBody.innerHTML = `<tr><td colspan="8" class="text-center text-muted py-3">${escapeHtml(l('No trials recorded yet.'))}</td></tr>`;
    return;
  }

  const removeTitle = escapeHtml(l('Remove trial'));
  el.trialsBody.innerHTML = trials.map((t, idx) => {
    const hz = t.sampleRateHz ? `${Math.round(t.sampleRateHz)} Hz` : '—';
    return `<tr>
      <td class="text-end">${idx + 1}</td>
      <td class="text-center"><span class="badge bg-secondary">${escapeHtml(t.axis)}</span></td>
      <td>${escapeHtml(t.moduleLabel || '—')}</td>
      <td class="text-end">${t.t_first_zero.toFixed(2)}</td>
      <td class="text-end">${t.t_settled.toFixed(2)}</td>
      <td class="text-end">${t.max_overshoot.toFixed(4)}</td>
      <td class="text-end">${t.samplesCount} (${hz})</td>
      <td class="text-end">
        <button type="button" class="btn btn-sm btn-outline-danger py-0 px-1 sr-delete-trial" data-index="${idx}" title="${removeTitle}">
          <i class="fas fa-times"></i>
        </button>
      </td>
    </tr>`;
  }).join('');
}

function exportCsv() {
  if (uiState.trials.length === 0) return;
  const csv = buildSpringReturnCsv(uiState.trials, uiState.moduleLabel);
  const modPart = (uiState.moduleLabel || '')
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'module';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `spring-return-test_${modPart}_${uiState.axis}_${stamp}.csv`;

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// --- Public Lifecycle Hooks ---

export function init_spring_return(getControllerName = () => 'DualSense') {
  if (uiState.initialized) return;
  uiState.initialized = true;
  uiState.getControllerName = getControllerName;

  const el = getElements();
  if (!el.tabBtn) return;

  try {
    const savedModule = localStorage.getItem(STORAGE_MODULE_KEY);
    if (savedModule) {
      uiState.moduleLabel = savedModule;
    }
  } catch (_e) {
    // Ignore storage errors
  }
  if (el.moduleInput) {
    el.moduleInput.value = uiState.moduleLabel;
  }
  updatePresetHighlight();

  const onAxisChange = (axis) => {
    uiState.axis = axis;
    resetAnalyzerState();
  };
  el.axisL?.addEventListener('change', () => el.axisL.checked && onAxisChange('L'));
  el.axisR?.addEventListener('change', () => el.axisR.checked && onAxisChange('R'));

  el.moduleInput?.addEventListener('input', () => {
    uiState.moduleLabel = el.moduleInput.value;
    try {
      localStorage.setItem(STORAGE_MODULE_KEY, uiState.moduleLabel);
    } catch (_e) {
      // Ignore storage errors
    }
    updatePresetHighlight();
  });

  el.presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-preset') || '';
      uiState.moduleLabel = val;
      if (el.moduleInput) el.moduleInput.value = val;
      try {
        localStorage.setItem(STORAGE_MODULE_KEY, val);
      } catch (_e) {
        // Ignore storage errors
      }
      updatePresetHighlight();
    });
  });

  [el.armThreshold, el.armDuration, el.startThreshold, el.zeroThreshold, el.settleDuration]
    .filter(Boolean)
    .forEach((input) => {
      input.addEventListener('change', syncConfigFromInputs);
    });

  el.resetStateBtn?.addEventListener('click', () => {
    resetAnalyzerState();
  });

  el.clearSeriesBtn?.addEventListener('click', () => {
    uiState.trials = [];
    uiState.analyzer.lastTrial = null;
    resetAnalyzerState();
    renderLastTrialSummary();
    renderSeriesTables();
  });

  el.exportCsvBtn?.addEventListener('click', exportCsv);

  el.trialsBody?.addEventListener('click', (e) => {
    const btn = e.target.closest('.sr-delete-trial');
    if (!btn) return;
    const idx = parseInt(btn.getAttribute('data-index'), 10);
    if (Number.isInteger(idx) && idx >= 0 && idx < uiState.trials.length) {
      uiState.trials.splice(idx, 1);
      uiState.analyzer.lastTrial = uiState.trials[uiState.trials.length - 1] || null;
      renderLastTrialSummary();
      renderSeriesTables();
    }
  });

  // Reset active capture when switching away from the tab or backgrounding the page; redraw chart when shown
  $(el.tabBtn).on('hidden.bs.tab', () => {
    uiState.lastReportTimestamp = null;
    resetAnalyzerState();
  });
  $(el.tabBtn).on('shown.bs.tab', () => {
    renderLastTrialSummary();
    renderStateStatus();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      uiState.lastReportTimestamp = null;
      resetAnalyzerState();
    }
  });

  document.getElementById('colorModeSwitch')?.addEventListener('change', () => {
    drawSpringReturnChart(getElements().chartCanvas, uiState.analyzer.lastTrial, uiState.analyzer);
  });
  window.addEventListener('resize', () => {
    if (el.tabBtn.classList.contains('active')) {
      drawSpringReturnChart(getElements().chartCanvas, uiState.analyzer.lastTrial, uiState.analyzer);
    }
  });

  const refreshDynamicI18n = () => {
    const curEl = getElements();
    if (curEl.moduleInput) {
      curEl.moduleInput.placeholder = l('e.g. Alps, TMR, 80GF, 100GF');
    }
    renderStateStatus();
    renderLastTrialSummary();
    renderSeriesTables();
  };

  window.addEventListener('ds-lang-changed', refreshDynamicI18n);

  syncConfigFromInputs();
  refreshDynamicI18n();
}

export function spring_return_on_connect(controllerInstance) {
  const el = getElements();
  const numSticks = controllerInstance?.getNumberOfSticks?.() ?? 2;
  if (el.axisR) {
    el.axisR.disabled = numSticks < 2;
    if (numSticks < 2 && uiState.axis === 'R') {
      uiState.axis = 'L';
      if (el.axisL) el.axisL.checked = true;
    }
  }
  uiState.lastReportTimestamp = null;
  uiState.emaDtMs = null;
  resetAnalyzerState({ clearTelemetry: true });
  renderLastTrialSummary();
}

export function spring_return_on_disconnect() {
  uiState.lastReportTimestamp = null;
  uiState.emaDtMs = null;
  resetAnalyzerState({ clearTelemetry: true });
}

/**
 * Called synchronously from the WebHID oninputreport handler with performance.now().
 * All timing and threshold transitions execute at raw HID rate without waiting for rAF.
 */
export function spring_return_handle_input(rawSticks, timestamp) {
  if (!rawSticks) return;

  if (uiState.lastReportTimestamp !== null) {
    const dt = timestamp - uiState.lastReportTimestamp;
    if (dt > 0 && dt < 200) {
      uiState.emaDtMs = uiState.emaDtMs === null ? dt : (uiState.emaDtMs * 0.9 + dt * 0.1);
    }
  }
  uiState.lastReportTimestamp = timestamp;

  const stick = uiState.axis === 'R' ? rawSticks.right : rawSticks.left;
  const x = stick?.x ?? 0;
  const y = stick?.y ?? 0;

  const prevState = uiState.analyzer.state;
  const res = uiState.analyzer.processSample(x, y, timestamp);

  uiState.liveTelemetry = {
    x,
    y,
    r: res.r,
    armHoldElapsedMs: res.armHoldElapsedMs ?? 0,
  };

  if (res.event === 'done' && res.trial) {
    const record = {
      ...res.trial,
      axis: uiState.axis,
      moduleLabel: uiState.moduleLabel.trim(),
      controllerName: uiState.getControllerName(),
    };
    uiState.trials.push(record);
    uiState.analyzer.lastTrial = record;
    renderStateStatus();
    renderLastTrialSummary();
    renderSeriesTables();
  } else if (res.state !== prevState || res.event === 'timeout') {
    renderStateStatus();
  }

  scheduleLiveTelemetryPaint();
}
