use borrow::{callback_record, checked, copy_value, make_record, mixed_ticket, new_ticket,
    retain_ticket, serial, transfer_ticket, Bundle, Error, Payload, Ticket};

fn main() -> Result<(), Error> {
    let mut ticket = new_ticket(&42u32.into(), "window")?;
    let alias = ticket.clone();
    checked::retain_ticket(&ticket)?;
    let view = retain_ticket(&ticket)?;
    let mut child = retain_ticket(&view)?;
    let independent = child.retain()?;

    // A borrowed result cannot be transferred, nor can its original owner
    // be transferred by the same call that needs it for the result.
    assert_eq!(checked::transfer_ticket(&child), Err(Error::InvalidArgument));
    assert_eq!(transfer_ticket(&mut child), Err(Error::InvalidArgument));
    assert_eq!(checked::mixed_ticket(&child, &ticket), Err(Error::InvalidArgument));
    assert_eq!(mixed_ticket(&child, &mut ticket), Err(Error::InvalidArgument));
    assert_eq!(serial(child.get()?)?, 42u32.into());

    checked::transfer_ticket(&alias)?;
    let moved = transfer_ticket(&mut ticket)?;
    assert!(ticket.is_closed() && alias.is_closed());
    assert_eq!(checked::transfer_ticket(&alias), Err(Error::Closed));
    assert_eq!(checked::retain_ticket(&view), Err(Error::Closed));
    assert_eq!(child.get(), Err(Error::Closed));
    assert!(moved.get()?.same_identity(independent.get()?)?);
    assert_eq!(serial(independent.get()?)?, 42u32.into());

    let mut original = new_ticket(&7u32.into(), "close")?;
    let mut shared = original.clone();
    let borrowed = retain_ticket(&original)?;
    original.close();
    checked::retain_ticket(&borrowed)?;
    shared.close();
    assert_eq!(borrowed.get(), Err(Error::Closed));
    let record = Bundle {
        primary: independent.get()?.clone(), spare: None, peers: vec![], history: vec![],
        payload: Payload { count: 0.into(), bytes: vec![] },
    };
    let mut parent = copy_value(&record)?;
    let mut escaped = Ticket::default();
    let visitor = |value: Bundle| {
        escaped = value.primary.clone();
        Ok(value)
    };
    checked::callback_record(&parent, &visitor)?;
    let result = callback_record(&parent, visitor)?;
    assert!(escaped.is_closed());
    assert_eq!(serial(&result.get()?.primary)?, 42u32.into());
    let closure = make_record(&parent)?;
    let kept = closure.retain()?;
    parent.close();
    assert!(result.is_closed() && closure.is_closed());
    let reply = kept.call(true, &record)?;
    assert_eq!(serial(&reply.get()?.primary)?, 42u32.into());
    println!("rejected=borrow,ancestor expired=true retained=42 closure=42");
    Ok(())
}
