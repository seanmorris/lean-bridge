use tariff_quotes::{
    apply_tariff_with_host_fields as apply, echo_tariff_with_host_fields as echo,
    make_tariff, staged_quote, visit_application_quote_with as visit, with_recovery, Error, TariffInput,
};

fn exercise(base: u32) -> Result<(), Error> {
    let mut hits = Vec::new();
    let (a, b, escaped) = {
        let mut row = TariffInput { quote: |n: u32| { hits.push(n); Ok(40+n+hits.len() as u32) } };
        (apply(&mut row, 2)?, apply(&mut row, 2)?, echo(&mut row)?.quote)
    };
    assert_eq!(escaped.call(2), Err(Error::CallbackFailed));
    assert_eq!((a,b,hits.as_slice()), (43,44,&[2,2][..]));
    let mut views = None;
    let incoming = {
        let source = make_tariff(base)?.quote;
        let mut error = Some(String::from("reject"));
        let original = error.as_ref().unwrap().as_ptr();
        match visit(&source, |_,_| Err(Error::Load(error.take().unwrap())), 1) {
            Err(Error::Load(s)) => assert_eq!(s.as_ptr(), original),
            other => panic!("lost original failure: {other:?}"),
        }
        visit(&source, |q,n| {
            let result = q.call(n)?;
            let kept = q.retain()?;
            views = Some((q, kept));
            Ok(result)
        }, 2)?
    };
    let (view, kept) = views.unwrap();
    assert_eq!(view.call(1), Err(Error::Closed));
    let retained = kept.call(3)?;
    let choose = |n| { assert_eq!(n, 9); Ok(kept.clone()) };
    let staged = staged_quote(with_recovery(choose, make_tariff(800)?.quote), 9, 4)?;
    assert_eq!([incoming,retained,staged], [2,3,4].map(|n| base.wrapping_add(n)));
    println!("{base},{a},{b},{},{incoming},{retained},{staged}",hits.len());
    Ok(())
}
fn main() -> Result<(), Error> {
    for base in [0, 40, u32::MAX - 1] { exercise(base)?; }
    Ok(())
}
