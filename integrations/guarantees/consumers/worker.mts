// The test replaces @fixture with each installed package coordinate.
import * as api from "@fixture";
import * as checked from "@fixture/checked";
import { exercise } from "./web-calls.mjs";

type Message = {
  request: unknown;
  ticket: unknown;
  refused?: boolean;
  input: { lo: bigint; hi: bigint };
};
const port: DedicatedWorkerGlobalScope = self as DedicatedWorkerGlobalScope;

port.onmessage = ({ data }: MessageEvent<Message>) => {
  if (data.input.lo !== 3n || data.input.hi !== 10n) throw Error("Wrong snapshot");
  const name: string = "@fixture";
  const owned = name.startsWith("@owned/");
  const operation = checked["@method"];
  let rejected = false;
  try {
    // @ts-expect-error: A cloned object cannot authorize a checked call.
    operation(data.request);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    rejected = true;
  }
  if (!rejected) throw Error("Page token authorized a worker call");
  // @ts-expect-error: A ticket from another runtime is not a local owner.
  if (owned && !data.refused && (!data.ticket || operation.tryCreate(data.ticket).ok))
    throw Error("Page ticket authorized a worker call");
  if (!owned && data.refused) throw Error("Failed to clone a plain token");
  const rejection = exercise(name, api, checked, data.input);
  port.postMessage({
    rejection,
    foreignToken: "rejected",
    ticket: owned ? (data.refused ? "uncloneable" : "rejected") : null,
  });
  port.close();
};
// Wasm initialization awaits imports. Do not send work until the handler exists.
port.postMessage({ ready: true });
