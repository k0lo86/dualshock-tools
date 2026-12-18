import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SpringReturnAnalyzer,
  computeSeriesStats,
  buildSpringReturnCsv,
} from '../js/spring-return-test.js';

function approx(actual, expected, eps = 1e-6) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `Expected ${actual} to be within ${eps} of ${expected}`
  );
}

test('ARMED requires r >= 0.90 continuously for >= 2000 ms and resets if dropped early', () => {
  const analyzer = new SpringReturnAnalyzer();

  // Below threshold: stays IDLE
  assert.equal(analyzer.processSample(0.89, 0, 0).state, 'IDLE');
  assert.equal(analyzer.processSample(0.89, 0, 2500).state, 'IDLE');

  // Hold >= 0.90 for 1900 ms: still IDLE
  assert.equal(analyzer.processSample(0.95, 0, 3000).state, 'IDLE');
  assert.equal(analyzer.processSample(0.95, 0, 4900).state, 'IDLE');

  // Drop below 0.90 briefly: resets arming timer
  assert.equal(analyzer.processSample(0.88, 0, 4950).state, 'IDLE');
  assert.equal(analyzer.armHoldElapsedMs, 0);

  // Hold >= 0.90 for full 2000 ms: transitions to ARMED
  assert.equal(analyzer.processSample(0.91, 0, 5000).state, 'IDLE');
  assert.equal(analyzer.processSample(0.91, 0, 6999).state, 'IDLE');
  const armedRes = analyzer.processSample(0.91, 0, 7000);
  assert.equal(armedRes.state, 'ARMED');
  assert.equal(armedRes.event, 'armed');
});

test('Configurable armThreshold and armDurationMs work with automatic start hysteresis', () => {
  const analyzer = new SpringReturnAnalyzer({
    armThreshold: 0.75,
    armDurationMs: 500,
  });

  // Start threshold should automatically adjust below 0.75
  assert.ok(analyzer.getEffectiveStartThreshold() < 0.75);

  analyzer.processSample(0, 0.76, 100);
  const armed = analyzer.processSample(0, 0.76, 600);
  assert.equal(armed.state, 'ARMED');

  // Holding at 0.74 (above adjusted start threshold 0.70) should still wait
  const wait = analyzer.processSample(0, 0.74, 610);
  assert.equal(wait.state, 'ARMED');

  // Dropping below effective start threshold starts measurement
  const start = analyzer.processSample(0, 0.65, 620);
  assert.equal(start.state, 'MEASURING');

  // zeroThreshold is always kept strictly below effectiveStartThreshold
  analyzer.setConfig({ armThreshold: 0.20, startThreshold: 0.15, zeroThreshold: 0.25 });
  assert.ok(analyzer.zeroThreshold < analyzer.getEffectiveStartThreshold());
});

test('Full spring return lifecycle: t_start, t_first_zero, overshoot, and 40 ms settle', () => {
  const analyzer = new SpringReturnAnalyzer();

  // Arm on +X
  analyzer.processSample(0.95, 0, 1000);
  analyzer.processSample(0.95, 0, 3000);
  assert.equal(analyzer.state, 'ARMED');

  // Still >= 0.85: wait
  assert.equal(analyzer.processSample(0.86, 0, 3004).state, 'ARMED');

  // First sample < 0.85 -> t_start = 3008
  const s0 = analyzer.processSample(0.84, 0, 3008);
  assert.equal(s0.state, 'MEASURING');

  // Moving toward center
  analyzer.processSample(0.40, 0, 3012);
  analyzer.processSample(0.10, 0, 3016);

  // First entry into r <= 0.04 at t = 3020 -> t_first_zero = 12 ms
  analyzer.processSample(0.03, 0, 3020);
  // Brief bounce inside zero zone doesn't trigger settle yet
  analyzer.processSample(-0.02, 0, 3024);

  // Overshoots to opposite side (-X) at t = 3028 and 3032 (peak 0.22)
  analyzer.processSample(-0.15, 0, 3028);
  analyzer.processSample(-0.22, 0, 3032);
  analyzer.processSample(-0.09, 0, 3036);

  // Re-enters r <= 0.04 at t = 3040
  analyzer.processSample(0.03, 0, 3040);
  analyzer.processSample(0.02, 0, 3060);
  analyzer.processSample(0.01, 0, 3076);
  assert.equal(analyzer.state, 'MEASURING'); // 36 ms < 40 ms

  // Completes 40 ms continuous hold at t = 3080 -> t_settled = 72 ms
  const done = analyzer.processSample(0.01, 0, 3080);
  assert.equal(done.state, 'DONE');
  assert.equal(done.event, 'done');
  approx(done.trial.t_first_zero, 12);
  approx(done.trial.t_settled, 72);
  approx(done.trial.max_overshoot, 0.22);
  assert.equal(done.trial.samplesCount, 12);
});

test('Diagonal pull overshoot detected even when center band is crossed between HID reports', () => {
  const analyzer = new SpringReturnAnalyzer();

  // Pull diagonally to (0.70, -0.70) => r ≈ 0.9899
  analyzer.processSample(0.70, -0.70, 0);
  analyzer.processSample(0.70, -0.70, 2000);
  assert.equal(analyzer.state, 'ARMED');

  // Release: start at t = 2004
  analyzer.processSample(0.55, -0.55, 2004);
  // Same side (no overshoot yet)
  analyzer.processSample(0.10, -0.10, 2008);
  // Skips past center to opposite quadrant (-0.15, +0.15)
  analyzer.processSample(-0.15, 0.15, 2012);
  // Settles at origin from t = 2016 to 2056
  analyzer.processSample(0, 0, 2016);
  const done = analyzer.processSample(0, 0, 2056);

  assert.equal(done.state, 'DONE');
  approx(done.trial.t_first_zero, 12); // 2016 - 2004
  approx(done.trial.t_settled, 52);    // 2056 - 2004
  approx(done.trial.max_overshoot, Math.hypot(-0.15, 0.15));
});

test('Can re-arm directly from DONE state for consecutive series trials', () => {
  const analyzer = new SpringReturnAnalyzer({ armDurationMs: 100 });
  analyzer.processSample(0.95, 0, 0);
  analyzer.processSample(0.95, 0, 100);
  analyzer.processSample(0.50, 0, 104);
  analyzer.processSample(0, 0, 110);
  const t1 = analyzer.processSample(0, 0, 150);
  assert.equal(t1.state, 'DONE');

  // Immediately pull and hold again from DONE
  analyzer.processSample(0, -0.95, 200);
  const rearmed = analyzer.processSample(0, -0.95, 300);
  assert.equal(rearmed.state, 'ARMED');
});

test('Measurement times out safely back to IDLE if stick never settles', () => {
  const analyzer = new SpringReturnAnalyzer({ armDurationMs: 100, maxMeasureMs: 500 });
  analyzer.processSample(0.95, 0, 0);
  analyzer.processSample(0.95, 0, 100);
  analyzer.processSample(0.50, 0, 110);
  const timedOut = analyzer.processSample(0.20, 0, 620);
  assert.equal(timedOut.state, 'IDLE');
  assert.equal(timedOut.event, 'timeout');
  assert.equal(analyzer.statusReason, 'timeout');
});

test('computeSeriesStats calculates median, IQR, and sample stdDev accurately', () => {
  const statsOdd = computeSeriesStats([10, 20, 30, 40, 50]);
  assert.equal(statsOdd.count, 5);
  approx(statsOdd.median, 30);
  approx(statsOdd.q1, 20);
  approx(statsOdd.q3, 40);
  approx(statsOdd.iqr, 20);
  approx(statsOdd.mean, 30);
  approx(statsOdd.stdDev, Math.sqrt(250));

  const statsEven = computeSeriesStats([10, 20, 30, 40]);
  assert.equal(statsEven.count, 4);
  approx(statsEven.median, 25);
  approx(statsEven.iqr, 15);

  const statsEmpty = computeSeriesStats([]);
  assert.equal(statsEmpty.count, 0);
  assert.equal(statsEmpty.median, null);
});

test('buildSpringReturnCsv exports module label and metrics properly', () => {
  const csv = buildSpringReturnCsv([
    {
      timestampIso: '2026-12-18T14:00:00.000Z',
      controllerName: 'Sony DualSense',
      axis: 'L',
      moduleLabel: 'TMR "Hall", v2',
      armThreshold: 0.90,
      armDurationMs: 2000,
      startThreshold: 0.85,
      zeroThreshold: 0.04,
      settleDurationMs: 40,
      t_first_zero: 14.25,
      t_settled: 58.75,
      max_overshoot: 0.1234,
      samplesCount: 24,
      sampleRateHz: 500,
    },
  ]);

  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].includes('module_label'));
  assert.ok(lines[1].includes('"TMR ""Hall"", v2"'));
  assert.ok(lines[1].includes('14.25'));
  assert.ok(lines[1].includes('58.75'));
  assert.ok(lines[1].includes('0.1234'));
});

test('ControllerManager emits rawSticks and performance.now timestamp on every HID report even when stick values repeat', async () => {
  globalThis.window = globalThis.window || globalThis;
  globalThis.localStorage = globalThis.localStorage || {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
  globalThis.$ = globalThis.$ || (() => ({
    prop: () => globalThis.$(),
    toggleClass: () => globalThis.$(),
  }));
  const { initControllerManager } = await import('../js/controller-manager.js');
  const manager = initControllerManager({ handleNvStatusUpdate: () => {} });
  const received = [];

  manager.setControllerInstance({
    getInputConfig: () => ({
      buttonMap: [],
      dpadByte: undefined,
      l2AnalogByte: undefined,
      r2AnalogByte: undefined,
      imuOffset: undefined,
      touchpadOffset: undefined,
    }),
    parseDeviceSpecificInputs: () => ({}),
    parseBatteryStatus: () => ({ charge_level: 100, cable_connected: true, is_charging: false, is_error: false }),
    getSerialNumber: async () => 'TEST123',
  });

  manager.setInputHandler((res) => received.push(res));

  const buf = new Uint8Array(64);
  buf[0] = 128; // LX slightly above center (+0.0039)
  buf[1] = 127; // LY slightly below center (-0.0039)
  buf[2] = 255; // RX full right (+0.99609375)
  buf[3] = 0;   // RY full up (-0.99609375)
  const view = new DataView(buf.buffer);

  manager.processControllerInput({ data: view });
  manager.processControllerInput({ data: view });

  assert.equal(received.length, 2);
  assert.ok(typeof received[0].timestamp === 'number');
  assert.ok(received[1].timestamp >= received[0].timestamp);

  // First report sees rounded change; second report has NO changes.sticks yet STILL has rawSticks!
  assert.ok(received[0].changes.sticks);
  assert.equal(received[1].changes.sticks, undefined);
  approx(received[1].rawSticks.left.x, (128 - 127.5) / 128);
  approx(received[1].rawSticks.right.x, (255 - 127.5) / 128);
  approx(received[1].rawSticks.right.y, (0 - 127.5) / 128);
});
