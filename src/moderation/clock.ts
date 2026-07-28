/** One clock seam for verification deadlines and audit timestamps. */
let readNow: () => number = () => Date.now();

export function now(): number {
  return readNow();
}

/** Test hook. Production code always uses the default wall clock. */
export function setClockForTests(clock: (() => number) | undefined): void {
  readNow = clock ?? (() => Date.now());
}
