use dials::{checked, counts, sequence, units, CallError};

fn main() {
    let initial = counts().unwrap();
    let mut empty = sequence(0).unwrap();
    let opened = counts().unwrap();
    assert_eq!(empty.next(), None);
    let ended = counts().unwrap();
    drop(empty);
    let dropped = counts().unwrap();
    let factory = match checked(0) {
        Err(CallError::Declared { declaration, payload }) => (declaration, payload),
        _ => panic!("expected a factory failure"),
    };
    let mut cursor = checked(1).unwrap();
    let first = cursor.next().unwrap().unwrap();
    let step = match cursor.next() {
        Some(Err(CallError::Declared { declaration, payload })) => (declaration, payload),
        _ => panic!("expected a pull failure"),
    };
    assert_eq!(cursor.next(), None);
    let yielded_units = units(4).unwrap().collect::<Result<Vec<_>, _>>().unwrap();
    let recovered = sequence(2).unwrap().collect::<Result<Vec<_>, _>>().unwrap();
    println!("counts:{initial},{opened},{ended},{dropped}; first:{first}; factory:{}={}; step:{}={}; units:{}; recovered:{recovered:?}",
        factory.0, factory.1, step.0, step.1, yielded_units.len());
}
