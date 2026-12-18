use structured_api::{self as api, BigUint, Error, Payload};

fn main() -> Result<(), Error> {
    for n in [BigUint::from(0u8), (BigUint::from(1u8) << 130usize) + 7u8] {
        let seed = Payload { text: "seed".into(), rows: vec![], count: n.clone(), nested: None };
        let other = Payload { text: "other".into(), count: n.clone() + 1u8, ..seed.clone() };
        let mut seen = vec![];
        let mut replace = |rows: Vec<Option<Payload>>| {
            assert!(rows[1].is_none());
            assert_eq!(rows[0].as_ref().unwrap().count, rows[2].as_ref().unwrap().count);
            seen.push(rows[0].as_ref().unwrap().count.clone());
            Ok(vec![Some(other.clone()), None])
        };
        assert_eq!(api::call_nested_alias(&seed, &mut replace)?, "other<none>");
        assert_eq!(api::call_nested_alias(&seed, |_| Err(Error::Allocation)), Err(Error::Allocation));
        let held = api::make_nested_alias(&seed)?;
        let out = held.call(&[Some(other.clone()), None])?;
        assert!(out[1].is_none());
        assert_eq!(out[2].as_ref().unwrap().count, n);
        let plain = api::call_nested_plain(&seed, &mut replace)?;
        let recovered = api::call_nested_alias(&seed, &mut replace)?;
        assert_eq!(seen, vec![n.clone(); 3]);
        println!("{},{},error-propagated,{},{}", n, out[0].as_ref().unwrap().count, plain, recovered);
    }
    Ok(())
}
