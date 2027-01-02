// Safari throws after 100 history calls in ten seconds, which a slider drag can
// exceed. Write the first 50 changes at once, then the latest every 250 ms. Any
// ten seconds then hold at most 90 writes, with room left for opening views.
const period = 10_000;
const burst = 50;
const gap = 250;
let writes: number[] = [];
let timer = 0;
let queued: (() => void) | undefined;

function flush() {
  const write = queued;
  cancelAddress();
  if (!write) return;
  writes.push(performance.now());
  write();
}
export function cancelAddress() {
  clearTimeout(timer);
  queued = undefined;
}
export function replaceAddress(state: unknown, hash: string) {
  clearTimeout(timer);
  queued = () => history.replaceState(state, "", hash);
  const now = performance.now();
  writes = writes.filter((t) => now - t < period);
  const wait = writes.length < burst ? 0 : writes.at(-1)! + gap - now;
  if (wait > 0) timer = window.setTimeout(flush, wait);
  else flush();
}
export function pushAddress(state: unknown, hash: string) {
  // The entry being left keeps its latest settings.
  flush();
  if (hash === location.hash) history.replaceState(state, "", hash);
  else history.pushState(state, "", hash);
}
