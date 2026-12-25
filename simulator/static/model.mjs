// Capacity assumptions in docs/CAPACITY.md. The queue counts accepted records,
// independent of the 25-line fixture. Track fractional arrivals across ticks.
export const WRITER = 8000;
const DAY = 86400;
const DAILY = 50_000_000;

export function initial() {
  return {elapsed: 0, load: 1, down: false, accepted: 0, written: 0, remainder: 0,
          queue: 0, throughput: 0};
}

export function advance(state, seconds = 1) {
  const units = state.remainder + DAILY * state.load * seconds;
  const incoming = Math.floor(units / DAY);
  const available = state.queue + incoming;
  const processed = state.down ? 0 : Math.min(available, WRITER * seconds);
  return {...state, elapsed: state.elapsed + seconds, remainder: units % DAY,
          accepted: state.accepted + incoming, written: state.written + processed,
          queue: available - processed, throughput: processed / seconds};
}

export function estimates(state) {
  const rate = DAILY * state.load / DAY;
  const monthly = (DAILY + (state.load - 1) * DAILY * 900 / DAY) * 30;
  // Fixed provisioned resources, allowances and contingency. Only PUTs vary.
  const puts = Math.round(monthly / 1e6 * 0.014 * 100) / 100;
  return {
    rate, monthly,
    cost: (3077.92 + puts + 3000) * 1.30,
    latency: state.down ? null : 4 + state.queue / WRITER,
    drain: state.down ? null : Math.ceil(state.queue / (WRITER - rate))
  };
}
