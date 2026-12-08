use specialized as api;
use api::BigUint;

fn main() -> Result<(), api::Error> {
    let wide = (BigUint::from(1u8) << 130usize) + 7u8;
    println!("{},{},{},{},{},{}", api::echo_word(u32::MAX)?,
             api::choose_word(false, 99)?, api::first_text_word("left", 0)?,
             api::double_nat(&wide)?, api::double_word((1u32 << 31) + 1)?,
             api::choose_word(true, 23)?);
    Ok(())
}
