use finreplies::{self as api, BigUint, Error};
fn n(x: u32) -> BigUint { BigUint::from(x) }
fn main() -> Result<(), Error> {
    let wide: BigUint = "184467440737095516170".parse().unwrap();
    assert_eq!(api::maybe(|_| Ok(None))?, n(28));
    assert_eq!(api::maybe(|_| Ok(Some(n(4))))?, n(200));
    let mut seen = Vec::new();
    assert_eq!(api::maybe(|i| { seen.push(i.clone()); Ok(Some(i)) })?, n(100));
    assert_eq!(seen, (0..4).map(n).collect::<Vec<_>>());
    assert_eq!(api::none0(|_| Ok(None))?, n(11));
    assert_eq!(api::wide(|_| Ok(Some(&wide - n(1))))?, wide);
    assert_eq!(api::wide(|_| Ok(None))?, n(0));
    assert_eq!(api::twice(|_| Ok(Some(n(4))), |x| Ok(x + n(1)))?, n(101));
    println!("option-fin-valid:8");
    Ok(())
}
