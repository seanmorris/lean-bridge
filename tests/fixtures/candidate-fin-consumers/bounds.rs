// A standalone consumer: no generated implementation or raw adapter.
use reviewedcallbacks::{self as api, BigUint, Error};
fn n(x: u32) -> BigUint { BigUint::from(x) }
fn main() -> Result<(), Error> {
    let (scale, count) = (api::scaler(&n(3))?, api::counter(&n(8))?);
    let huge = n(1) << 200usize;
    for i in 0..10 { assert_eq!(scale.call(&n(i))?, n(3*i)); }
    for outside in [n(10), huge.clone()] {
        assert!(matches!(scale.call(&outside), Err(Error::Native { code: 1 | 5, .. })));
        assert_eq!(scale.call(&n(9))?, n(27));
    }
    for (input, expected) in [n(0), n(1), n(2), n(10), huge].into_iter().zip([8, 9, 0, 8, 4]) {
        assert_eq!(count.call(&input)?, n(expected));
    }
    let tiles = api::tiles(())?;
    let tile = |digit| api::Tile { digit: n(digit), count: n(2) };
    for i in 0..5 { assert_eq!(tiles.call(&[tile(i)])?, n(100*i+2)); }
    assert!(matches!(tiles.call(&[tile(5)]), Err(Error::Native { code: 1 | 5, .. })));
    assert_eq!(tiles.call(&[tile(4)])?, n(402));
    tiles.close()?;
    let mut seen = Vec::new();
    let total = api::visit(|x| { seen.push(x.clone()); Ok(x) })?;
    assert_eq!(total, n(10));
    assert_eq!(seen, (0..5).map(n).collect::<Vec<_>>());
    count.close()?;
    scale.close()?;
    println!("fin-bounds:10:2:2:8,9,0,8,4:0,1,2,3,4");
    Ok(())
}
