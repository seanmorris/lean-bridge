use callback_checked_records as api;
use api::{BigUint, Error, Interval};
fn main() -> Result<(), Error> {
    let n = BigUint::from;
    let wide: BigUint = (n(1u32) << 130usize) + n(7u32);
    let mut seen = Vec::new();
    let mut invoke = |hi: BigUint| {
        api::call_host(api::with_recovery(|Interval { lo, hi: upper }: Interval| {
            seen.push((lo, upper));
            Ok(Interval { lo: wide.clone(), hi: hi.clone() })
        }, Interval { lo: n(1u32), hi: n(1u32) }))
    };
    let width = invoke(&wide + &wide)?;
    let rejected = matches!(invoke(&wide - n(1u32)), Err(Error::Native { code: 1 | 5, .. }));
    let recovered = invoke(wide.clone())?;
    assert!(rejected && width == wide && recovered == n(0u32));
    assert_eq!(seen, vec![(n(1u32),n(3u32));3]);
    println!("record,{},{},{},{},{},{}",seen[0].0,seen[0].1,width,u8::from(rejected),recovered,seen.len());
    Ok(())
}
