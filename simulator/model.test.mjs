import test from "node:test";
import assert from "node:assert/strict";
import {advance, estimates, initial} from "./static/model.mjs";

test("baseline and peak monthly estimate", () => {
  assert.equal(advance(initial(), 86400).written, 50_000_000);
  assert.equal(estimates({...initial(), load:10}).cost.toFixed(2), "7931.16");
});

test("five minute peak outage drains in 785 seconds", () => {
  const stopped = advance({...initial(), down:true, load:10}, 300);
  assert.equal(stopped.queue, 1736111);
  assert.equal(estimates(stopped).latency, null);
  const restarted = {...stopped, down:false};
  assert.equal(estimates(restarted).drain, 785);
  assert.ok(advance(restarted,784).queue > 0);
  assert.equal(advance(restarted,785).queue, 0);
});

test("changing traffic preserves the accepted count", () => {
  let state = initial();
  for (let n=0;n<100;n++) {
    state = advance({...state, load:n%10+1, down:n%3===0}, n+1);
    assert.equal(state.accepted, state.written+state.queue);
    assert.ok(state.queue >= 0);
  }
});
