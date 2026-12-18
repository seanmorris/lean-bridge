use optionalparameters::{self as api, BigUint};

fn main() {
    let zero = BigUint::from(0u32);
    let large = (BigUint::from(1u32) << 160usize) + 1u32;
    assert_eq!(api::present!().unwrap(), Some(9));
    assert_eq!(api::present(&None).unwrap(), None);
    assert_eq!(api::maybe(&Some(0)).unwrap(), Some(0));
    assert_eq!(api::text("").unwrap(), "");
    assert_eq!(api::character('🌱').unwrap(), '🌱');
    assert_eq!(api::word(0).unwrap(), 0);
    assert_eq!(api::natural(&zero).unwrap(), zero);
    assert_eq!(api::natural(&large).unwrap(), large);
    println!("{}\n{}\n{}", api::natural!().unwrap(), api::natural(&large).unwrap(), api::word!().unwrap());
}
