use native_fin::{label, mirror, only, succ_huge, wrap, BigUint};

fn main() {
    let n = BigUint::from;
    for i in 0u64..10 {
        assert_eq!(mirror(&n(i)).unwrap(), n(9 - i));
    }
    let last = (n(1) << 70usize) - n(1);
    println!("direct-fin: {} {} {} {}", only(&n(0)).unwrap(), wrap(&n(14)).unwrap(),
             succ_huge(&last).unwrap(), label(&n(11), &n(3), "slot").unwrap());
}
