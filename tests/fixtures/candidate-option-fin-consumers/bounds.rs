use finreplies::{self as api, BigUint, Error};
fn n(x: u32) -> BigUint { BigUint::from(x) }
fn rejects(result: Result<BigUint, Error>, bound: &BigUint) {
    match result {
        Err(Error::Native { code: 1 | 5, message }) => {
            assert!(message.contains("callback result") && message.contains(&format!("Fin {bound} bound")), "{message}");
        }
        _ => panic!("expected a bounded callback refusal"),
    }
}
fn main() -> Result<(), Error> {
    let wide: BigUint = "184467440737095516170".parse().unwrap();
    for value in [n(5), n(1) << 200usize] {
        let mut seen = Vec::new();
        rejects(api::maybe(|i| { seen.push(i.clone()); Ok(Some(if i == n(2) { value.clone() } else { i })) }), &n(5));
        assert_eq!(seen, (0..3).map(n).collect::<Vec<_>>());
        assert_eq!(api::maybe(|_| Ok(Some(n(4))))?, n(200));
    }
    rejects(api::none0(|_| Ok(Some(n(0)))), &n(0));
    assert_eq!(api::none0(|_| Ok(None))?, n(11));
    for value in [wide.clone(), &wide + n(1)] {
        rejects(api::wide(|_| Ok(Some(value.clone()))), &wide);
        assert_eq!(api::wide(|_| Ok(Some(&wide - n(1))))?, wide);
    }
    let mut after = Vec::new();
    rejects(api::twice(|_| Ok(Some(n(5))), |x| { after.push(x.clone()); Ok(x + n(1)) }), &n(5));
    assert!(after.is_empty());
    assert_eq!(api::twice(|_| Ok(Some(n(4))), |x| { after.push(x.clone()); Ok(x + n(1)) })?, n(101));
    assert_eq!(after, vec![n(50)]);
    println!("option-fin-bounds:6-refused:6-recovered:continuation-suppressed");
    Ok(())
}
