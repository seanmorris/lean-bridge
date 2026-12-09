use aliases_api as api;
fn change(count: api::Count) -> Result<api::Count, api::Error> {
    let packet = api::PacketView { count, text: "a\0🌱".into(), rows: vec![vec![1,2]], maybe: None, outcome: Err("kept".into()) };
    let out: api::PacketView = api::change_packet(&packet)?;
    assert_eq!(packet.count, count);
    assert_eq!((&out.text, &out.rows, &out.outcome), (&packet.text, &packet.rows, &packet.outcome));
    Ok(out.count)
}
fn main() -> Result<(), api::Error> {
    if __EDGE__ {
        let values = [change(0)?, change(u32::MAX - 1)?, change(u32::MAX)?];
        assert_eq!(values,[1,4294967295,0]);
        println!("alias-count:{},{},{};recovered:{}", values[0],values[1],values[2],change(41)?);
    } else {
        let values = [change(41)?, change(7)?]; assert_eq!(values,[42,8]); println!("aliases-packet:{}",values.len());
    }
    Ok(())
}
