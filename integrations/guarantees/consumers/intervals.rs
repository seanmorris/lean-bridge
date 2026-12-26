use intervals::{checked::{CheckError, PathPart, WidthInput, WidthsInput}, width, widths, Error, Interval};

fn interval(lo: u32, hi: u32) -> Interval {
    Interval { lo: lo.into(), hi: hi.into() }
}

fn reversed(error: CheckError, path: Vec<PathPart>) {
    assert_eq!(error, CheckError::Rejected {
        code: "interval.reversed".into(), argument: 0, path, bound: None,
    });
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    use PathPart::{Field, Index};
    let invalid = interval(10, 3);
    reversed(WidthInput::try_new(&invalid).err().unwrap(), vec![Field("hi".into())]);
    assert!(matches!(width(&invalid), Err(Error::Native { code: 1, .. })));

    let mut rows = vec![vec![], vec![interval(3, 10), interval(7, 7), invalid]];
    reversed(WidthsInput::try_new(&rows).err().unwrap(), vec![Index(1), Index(2), Field("hi".into())]);
    assert!(matches!(widths(&rows), Err(Error::Native { code: 1, .. })));

    rows[1][2] = interval(1, 3);
    let input = WidthInput::try_new(&rows[1][0])?;
    assert_eq!(input.call()?, 7u32.into());
    assert_eq!(width(&rows[1][0])?, input.call()?);
    let batch = WidthsInput::try_new(&rows)?;
    assert_eq!(batch.call()?, vec![vec![], vec![7u32.into(), 0u32.into(), 2u32.into()]]);
    assert_eq!(widths(&rows)?, batch.call()?);
    println!("interval.reversed [1, 2, hi] recovered=7,0,2");
    Ok(())
}
