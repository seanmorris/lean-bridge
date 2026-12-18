// Standalone downstream caller for the prepared crate. No FFI or runtime setup.
use std::cell::Cell;
use tariff_quotes::{exchange_ticket, new_ticket, ticket_serial, with_recovery, Error, Ticket};

fn main() -> Result<(), Error> {
    let mut observed = Vec::new();
    for (serial, expected) in [(0, 1), (42, 43), (71, 72), (u32::MAX, u32::MAX - 1)] {
        let input = new_ticket(serial)?;
        let mut reply = Some(new_ticket(expected)?);
        let hits = Cell::new(0);
        let accepted = |incoming: Ticket| {
            hits.set(hits.get() + 1);
            assert_eq!(ticket_serial(&incoming)?, serial);
            Ok(reply.take().expect("only one callback invocation"))
        };
        let actual = exchange_ticket(&input, with_recovery(accepted, new_ticket(800)?))?;
        assert_eq!(actual, expected);
        assert_eq!(hits.get(), 1);
        let marker = Error::Load(format!("reject Ticket {serial}"));
        let rejected = |incoming: Ticket| -> Result<Ticket, Error> {
            hits.set(hits.get() + 1);
            assert_eq!(ticket_serial(&incoming)?, serial);
            Err(marker.clone())
        };
        assert_eq!(exchange_ticket(&input, with_recovery(rejected, new_ticket(800)?)), Err(marker.clone()));
        assert_eq!(hits.get(), 2);
        assert_eq!(ticket_serial(&input)?, serial);
        observed.push(actual);
    }
    println!("transferred={observed:?}; rejected=4; recovered=4");
    Ok(())
}
