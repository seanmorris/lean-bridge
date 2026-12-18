use nestedcheckedrecords::{produce_array, BigUint, Error, Packet};

fn main() -> Result<(), Error> {
    for n in [BigUint::from(0u8), (BigUint::from(1u8) << 130usize) + 7u8] {
        let packets = produce_array(&n)?;
        let [Packet { digit: a, word: b }, Packet { digit: c, word: d }] = packets.as_slice() else {
            panic!("wrong packet count")
        };
        println!("{n},{a},{b},{c},{d}");
    }
    Ok(())
}
