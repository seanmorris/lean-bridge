use structuralsubtypes::{scalar, BigUint, Error};

fn main() {
    let one = BigUint::from(1u8);
    println!("{}", scalar(&((&one << 130usize) + BigUint::from(7u8))).unwrap());
    match scalar(&BigUint::from(0u8)) {
        Err(Error::Native { code: 1, message }) if message == "arg0 was rejected by StructuralSubtypes.checkedPositive" => println!("checkedPositive rejected zero"),
        other => panic!("wrong result for zero: {other:?}"),
    }
    println!("{}", scalar(&one).unwrap());
}
