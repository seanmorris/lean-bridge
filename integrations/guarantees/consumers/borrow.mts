import { newTicket, close } from "@owned/borrow";
import { mixedTicket, transferTicket, serial } from "@owned/borrow/checked";

const ticket = newTicket(7n, "input");
const read = serial.create(ticket);
if (serial(read) !== 7n) throw Error("Wrong serial");
const collision = mixedTicket.tryCreate(ticket, ticket);
if (collision.ok || !(collision.error instanceof Error)
    || !("status" in collision.error) || collision.error.status !== 1)
  throw Error("Missing alias error");
const moved = transferTicket(transferTicket.create(ticket));
if (serial(serial.create(moved)) !== 7n) throw Error("Transfer failed");
if (serial.tryCreate(ticket).ok) throw Error("Accepted an expired ticket");
moved.dispose();
close();

if (false) {
  // @ts-expect-error: A read does not authorize a transfer.
  transferTicket(read);
  // @ts-expect-error: A raw reference is not an owner.
  transferTicket.create(ticket.get());
}
