//! Exercise the installed crate with the same arbitrary-precision value on both sides of the bound.
use dependentfin::{label, mirror, BigUint, Error};

fn main() {
    let n = BigUint::from(1u8) << 130usize;
    let next = &n + 1u8;
    let edge = String::from("edge");
    println!("{}", mirror(&next, &n).unwrap());
    match label(&n, &n, &n, &edge) {
        Err(Error::Native { code: 1, message }) => println!("{message}"),
        other => panic!("expected live-bound failure, got {other:?}"),
    }
    println!("{}", label(&n, &next, &n, &edge).unwrap());
}
