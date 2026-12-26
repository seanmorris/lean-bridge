import { withRecovery } from "callbacksubtypes";
import { callHost } from "callbacksubtypes/checked";

const valid = callHost.create(withRecovery((value: bigint) => value, 1n));
if (callHost(valid) !== 1n) throw Error("Initial callback failed");
const bad = callHost.tryCreate(withRecovery(() => 1n, 0n));
if (bad.ok || !(bad.error instanceof Error)
    || !("code" in bad.error) || bad.error.code !== "validation.callback.recovery")
  throw Error("Missing fallback rejection");
if (callHost(valid) !== 1n) throw Error("Callback did not recover");

if (false) {
  // @ts-expect-error: A callback must return bigint.
  callHost.create(() => "1");
}
