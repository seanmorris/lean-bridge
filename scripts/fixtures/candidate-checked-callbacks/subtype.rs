use callback_subtypes as api;
use api::{BigUint, Error};
fn invoke(seen: &mut Vec<BigUint>, reply: &BigUint, fallback: u32) -> Result<BigUint, Error> {
    api::call_host(api::with_recovery(|value| {
        seen.push(value); Ok(reply.clone())
    }, BigUint::from(fallback)))
}
fn main() -> Result<(), Error> {
    let n = BigUint::from;
    let wide: BigUint = (n(1u32) << 130usize) + n(7u32);
    let mut seen = Vec::new();
    let value = invoke(&mut seen,&wide,1)?;
    let mut rejected = 0;
    for (reply, fallback, before) in [(&wide,0,1),(&n(0u32),1,2)] {
        assert!(matches!(invoke(&mut seen,reply,fallback),Err(Error::Native { code: 1, .. })));
        assert_eq!(seen.len(),before);
        rejected += 1;
    }
    let recovered = invoke(&mut seen,&n(1u32),1)?;
    assert_eq!(seen,vec![n(1u32);3]); assert_eq!(value,wide); assert_eq!(recovered,n(1u32));
    println!("subtype,{},{},{},{},{}",seen[0],value,rejected,recovered,seen.len());
    Ok(())
}
