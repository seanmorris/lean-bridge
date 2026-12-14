use journal_rs::{self as api, CallError, Fault};

fn main() {
    assert_eq!(api::read("state").unwrap(), "open");
    let a = api::count().unwrap();
    let b = api::bump(u32::MAX).unwrap();
    let c = api::bump(1).unwrap();
    let d = api::bump(7).unwrap();
    assert_eq!([a, b, c, d], [0, u32::MAX, 0, 7]);
    assert_eq!(api::echo(0), Ok(0));
    assert_eq!(api::echo(u32::MAX), Ok(u32::MAX));
    let mut typed = 0;
    for text in ["", "a\0b 🦀"] {
        for tag in [false, true] {
            let payload: Result<String, u32> = if tag { Ok(text.into()) } else { Err(37) };
            let returned: Result<Result<String, u32>, CallError<Result<String, u32>>> = api::choose(false, tag, text);
            assert_eq!(returned, Ok(payload.clone()));
            assert_eq!(api::choose(true, tag, text), Err(CallError::Declared { declaration: "Journal.choose", payload }));
            typed += 2;
        }
    }
    assert!(matches!(api::read("missing"), Err(CallError::Io { declaration: "Journal.read", message }) if message.contains("missing")));
    assert!(matches!(api::store("missing-parent/state", "no"), Err(CallError::Io { declaration: "Journal.store", .. })));
    api::store("payload", "a\0b 🦀").unwrap();
    assert_eq!(api::read("payload").unwrap(), "a\0b 🦀");
    std::fs::remove_file("payload").unwrap();
    let wrong_thread = std::thread::spawn(|| api::store("wrong-thread", "no")).join().unwrap() == Err(CallError::Boundary(Fault::WrongContext));
    assert!(wrong_thread);
    assert!(!std::path::Path::new("wrong-thread").exists());
    assert_eq!(api::store("state", &"a".repeat(16 * 1024 * 1024)), Err(CallError::Boundary(Fault::Limit)));
    assert_eq!(api::read("state").unwrap(), "open");
    let recovered = api::count().unwrap();
    assert_eq!(recovered, 7);
    api::store("state", "closed").unwrap();
    assert_eq!(api::read("state").unwrap(), "closed");
    println!("counts:{:?}; typed:{}; io-errors:2; wrong-thread:{}; recovered:{}", [a, b, c, d], typed, wrong_thread, recovered);
}
