import lean_variants as api


def round_trip(current, events):
    packet = api.Packet(current, events, None, [])
    out = api.echo_nested(api.NestedPacket(packet))
    assert type(out) is api.NestedPacket and out.value is not packet
    assert out.value.current == current and tuple(out.value.events) == tuple(events)
    return out.value


data = api.SignalData(42, "a\0🌱")
if __EDGE__:
    highest = api.SignalData(2**32 - 1, "max")
    lengths = [len(round_trip(highest, events).events) for events in [[], [data], [data, highest, data]]]
    assert lengths == [0, 1, 3]
    for current, events in [(api.ModeFirst(), []), (data, [api.ModeFirst()])]:
        try:
            round_trip(current, events)
        except TypeError:
            assert round_trip(data, []).current.count == 42
        else:
            raise AssertionError("accepted a wrong variant in a packet member")
    print("packet-events:" + ",".join(map(str, lengths)) + ";current:" + str(round_trip(highest, []).current.count) + ";recovered:" + str(round_trip(data, []).current.count))
else:
    events = [api.SignalIdle(), data]
    out = round_trip(data, events)
    events[0] = api.SignalStopped()
    assert type(out.events[0]) is api.SignalIdle and out.current.label == "a\0🌱"
    print("variants-packet:" + str(len(out.events)))
