// This consumer depends on workshop, peer, and async-io. Both published components
// resolve the runtime through Cargo. domain.rs supplies the application's host objects.
#[allow(dead_code)]
mod app {
    include!("domain.rs");
    use async_io::block_on;
    use workshop::{CallbackError, Error};

    pub fn run() {
        let a = workshop::Binding::<A>::new().unwrap();
        let b = peer::Binding::<B>::new().unwrap();
        let x = a.make(0).unwrap();
        for value in [u32::MIN, u32::MAX] {
            x.level.set(value);
            x.dial.0.set(value);
            let same = b.identity(&x).unwrap();
            assert!(same.ptr_eq(&x));
            assert_eq!(a.read(&same).unwrap(), value);
            let expected = x.clone();
            let dial = x.dial.clone();
            let reply = block_on(a.handoff(&x, move |arg| {
                assert!(arg.ptr_eq(&expected));
                Ok(arg.dial.clone())
            }, move |arg| {
                assert!(std::ptr::eq::<Dial>(&*arg, &*dial));
                Ok(arg.read())
            }).unwrap()).unwrap();
            assert_eq!(reply, value);
            println!("Box identity and Box-to-Dial handoff: {reply}");
        }
        match block_on(a.checked_relay(&x, true, |_| -> Result<Rc<Meter>, CallbackError> {
            panic!("factory rejection called the callback")
        }).unwrap()) {
            Err(Error::Start(original)) => assert!(original.ptr_eq(&x)),
            _ => panic!("lost the typed factory failure"),
        }
        let fail = CallbackError::new(std::io::Error::other("application"));
        let raised = fail.clone();
        let work = b.relay(&x, move |_| -> Result<Rc<Meter>, CallbackError> { Err(raised.clone()) }).unwrap();
        assert!(matches!(block_on(work), Err(Error::Callback { declaration: "Jobs.relay", error }) if error.same_error(&fail)));
        assert!(matches!(block_on(a.later_failure(&x, true).unwrap()), Err(Error::Boundary(Fault::TaskIo { declaration: "Jobs.laterFailure", message })) if message == "late IO"));
        assert!(block_on(a.checked_relay(&x, false, Ok).unwrap()).unwrap().ptr_eq(&x));
        println!("typed factory error, retained callback error, deferred IO error, recovery");
        for value in [i16::MIN, i16::MAX] {
            assert_eq!(block_on(a.signed_echo(value).unwrap()).unwrap(), value);
        }
        let mut stream = b.finite(&x).unwrap();
        assert!(block_on(stream.next()).unwrap().unwrap().ptr_eq(&x));
        assert!(block_on(stream.next()).is_none() && block_on(stream.next()).is_none());
        let mut broken = a.broken(&x).unwrap();
        assert!(matches!(block_on(broken.next()), Some(Err(Error::Boundary(Fault::TaskIo { declaration: "Jobs.nextBroken", message }))) if message == "pull IO"));
        assert!(block_on(broken.next()).is_none());
        stream.close().unwrap(); broken.close().unwrap();
        let mut cancelled = b.echo(&x).unwrap();
        cancelled.cancel().unwrap(); cancelled.cancel().unwrap();
        assert!(matches!(block_on(cancelled), Err(Error::Boundary(Fault::Cancelled))));
        let retained = a.dormant().unwrap();
        a.close().unwrap();
        assert!(matches!(block_on(retained), Err(Error::Boundary(Fault::Closed))));
        assert!(block_on(b.echo(&x).unwrap()).unwrap().ptr_eq(&x));
        b.close().unwrap();
        println!("signed task boundaries, stream value/end/failure, idempotent cancellation, isolated close");
    }
}
fn main() { app::run(); }
