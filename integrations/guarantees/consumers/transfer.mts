import { close, newTicket, serial, type Bundle } from "@owned/transfer";
import { bundle, echoRecord } from "@owned/transfer/checked";

const primary = newTicket(8n, "input");
const record: Bundle = {
  primary, spare: { tag: "none" }, peers: [primary], history: [],
  payload: { count: 1n, bytes: Uint8Array.of(7) },
};
const conflict = bundle.tryCreate(primary, record.spare, record.peers, [], record.payload);
if (conflict.ok || !(conflict.error instanceof TypeError) || primary.disposed)
  throw Error("Failed transfer consumed the ticket");
const checked = echoRecord.create(record);
const output = echoRecord(checked);
if (!primary.disposed || serial(output.primary) !== 8n) throw Error("Transfer did not recover");
output.primary.dispose();
close();

if (false) {
  // @ts-expect-error: A bundle call takes a different token.
  bundle(checked);
}
