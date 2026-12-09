use variants_api::{self as api, Nested, Packet, Signal};
fn round_trip(current: &Signal, events: &[Signal]) -> Result<Packet, api::Error> {
    let packet = Packet { current: current.clone(), events: events.to_vec(), fallback: None, modes: vec![] };
    let out = api::echo_nested(&Nested::Packet { value: packet.clone() })?;
    let Nested::Packet { value } = out else { panic!("not a packet") };
    assert_eq!(value.current, packet.current); assert_eq!(value.events, packet.events);
    Ok(value)
}
fn count(s: &Signal) -> u32 { match s { Signal::Data {count, ..} => *count, _ => panic!("not data") } }
fn main() -> Result<(), api::Error> {
    let data = Signal::Data {count:42,label:"a\0🌱".into()};
    if __EDGE__ {
        let highest = Signal::Data {count:u32::MAX,label:"max".into()};
        let mut lengths = Vec::new();
        for events in [vec![], vec![data.clone()], vec![data.clone(), highest.clone(), data.clone()]] {
            lengths.push(round_trip(&highest, &events)?.events.len());
        }
        assert_eq!(lengths,vec![0,1,3]);
        println!("packet-events:{},{},{};current:{};recovered:{}",lengths[0],lengths[1],lengths[2],count(&round_trip(&highest,&[])?.current),count(&round_trip(&data,&[])?.current));
    } else {
        let mut events = vec![Signal::Idle,data.clone()];
        let out = round_trip(&data,&events)?; events[0]=Signal::Stopped;
        assert_eq!(out.events[0],Signal::Idle); assert_eq!(out.current,data);
        println!("variants-packet:{}",out.events.len());
    }
    Ok(())
}
