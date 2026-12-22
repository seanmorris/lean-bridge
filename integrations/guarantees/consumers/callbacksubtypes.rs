use callbacksubtypes::{call_host, checked::{self, CheckError, PathPart}, make_container_closure,
    make_mixed_closure, with_recovery, BigUint, Error};
use std::cell::Cell;

fn rejected(error: CheckError, code: &str, argument: usize, path: Vec<PathPart>) {
    assert_eq!(error, CheckError::Rejected { code: code.into(), argument, path, bound: None });
}

fn main() -> Result<(), CheckError> {
    let zero = BigUint::from(0u32);
    let one = BigUint::from(1u32);
    let calls = Cell::new(0);
    let invalid = |_: BigUint| {
        calls.set(calls.get() + 1);
        Ok(BigUint::from(0u32))
    };
    let fallback = with_recovery(invalid, zero.clone());
    rejected(checked::validate_call_host(&fallback).unwrap_err(), "validation.callback.recovery",
        0, vec![PathPart::Field("recovery".into())]);
    rejected(checked::call_host(fallback).unwrap_err(), "validation.callback.recovery",
        0, vec![PathPart::Field("recovery".into())]);
    assert_eq!(calls.get(), 0);
    let bad_reply = with_recovery(invalid, one.clone());
    checked::validate_call_host(&bad_reply)?;
    assert_eq!(calls.get(), 0);
    rejected(checked::call_host(bad_reply).unwrap_err(), "validation.callback.result",
        0, vec![PathPart::Field("result".into())]);
    assert_eq!(calls.get(), 1);
    assert!(matches!(call_host(with_recovery(invalid, one.clone())), Err(Error::Native { code: 1, .. })));
    assert_eq!(calls.get(), 2);

    // A failure reported by the application is not a Lean rejection.
    let host = Error::Native { code: 1, message: "application".into() };
    let callback = with_recovery(|_| Err(host.clone()), one.clone());
    assert_eq!(checked::call_host(callback), Err(CheckError::Bridge(host)));
    let mixed = make_mixed_closure(&zero)?;
    rejected(mixed.call_checked(&one, &zero).unwrap_err(), "validation.closure.argument", 1, vec![]);
    assert!(matches!(mixed.call(&one, &zero), Err(Error::Native { code: 1, .. })));
    let list = make_container_closure(&zero)?;
    rejected(list.call_checked(&[None, Some(zero.clone())]).unwrap_err(), "validation.closure.argument",
        0, vec![PathPart::Index(1), PathPart::Field("value".into())]);
    assert_eq!(list.call_checked(&[None, Some(one.clone())])?, None);
    let nested = with_recovery(|value| mixed.call(&zero, &value), one.clone());
    assert_eq!(checked::call_host(nested)?, one);
    mixed.close()?;
    assert_eq!(mixed.call_checked(&zero, &one), Err(CheckError::Bridge(Error::Closed)));
    println!("fallback=0 replies=2 path=[1, value] recovered=1 closed=true");
    Ok(())
}
