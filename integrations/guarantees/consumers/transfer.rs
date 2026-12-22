use transfer::{bundle, callback_record, checked, echo_record, new_ticket, retain_ticket, serial, Bundle, Error, Payload};

fn main() -> Result<(), Error> {
    let mut ticket = new_ticket(&42u32.into(), "window")?;
    let independent = ticket.retain()?;
    let mut peers = vec![ticket.clone()];
    let data = Payload { count: 0.into(), bytes: vec![] };

    // The two transferred arguments cannot claim the same owner.
    assert_eq!(checked::bundle(&ticket, &None, &peers, &[], &data), Err(Error::InvalidArgument));
    assert!(matches!(bundle(&mut ticket, &None, &mut peers, &[], &data), Err(Error::InvalidArgument)));
    assert_eq!(serial(&ticket)?, 42u32.into());
    assert_eq!(serial(&peers[0])?, 42u32.into());

    // Repeated aliases within one argument transfer together.
    let peer = new_ticket(&7u32.into(), "peer")?;
    peers = vec![peer.clone(), peer.clone()];
    checked::bundle(&ticket, &None, &peers, &[], &data)?;
    assert_eq!(serial(&peer)?, 7u32.into());
    let mut result = bundle(&mut ticket, &None, &mut peers, &[], &data)?;
    assert!(ticket.is_closed() && peer.is_closed());
    assert_eq!(checked::retain_ticket(&ticket), Err(Error::Closed));
    assert_eq!(serial(&independent)?, 42u32.into());

    checked::echo_record(&result)?;
    let sibling = result.peers[0].clone();
    let mut next = echo_record(&mut result)?;
    assert!(sibling.is_closed());
    assert_eq!(checked::echo_record(&result), Err(Error::Closed));
    assert_eq!(serial(&next.peers[1])?, 7u32.into());
    checked::retain_ticket(&next.primary)?;
    let moved = retain_ticket(&mut next.primary)?;
    assert!(next.peers[0].is_closed());
    assert_eq!(serial(&moved)?, 42u32.into());
    // Once Lean has received the record, a callback error cannot undo the transfer.
    let mut request = Bundle {
        primary: moved, spare: None, peers: vec![], history: vec![], payload: data,
    };
    let observed = request.primary.clone();
    let calls = std::cell::Cell::new(0);
    let reject = |mut input: Bundle| -> Result<Bundle, Error> {
        calls.set(calls.get() + 1);
        assert!(observed.is_closed());
        assert_eq!(checked::echo_record(&input), Err(Error::InvalidArgument));
        assert_eq!(echo_record(&mut input), Err(Error::InvalidArgument));
        assert_eq!(serial(&input.primary)?, 42u32.into());
        Err(Error::CallOrder)
    };
    checked::callback_record(&request, &reject)?;
    assert_eq!(calls.get(), 0);
    assert!(!observed.is_closed());
    assert!(matches!(callback_record(&mut request, reject), Err(Error::CallOrder)));
    assert_eq!(calls.get(), 1);
    assert!(request.primary.is_closed());
    assert_eq!(serial(&independent)?, 42u32.into());
    println!("rejected=duplicate expired=true retained=42 callbacks=1");
    Ok(())
}
