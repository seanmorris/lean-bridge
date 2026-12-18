"""Exercise only the installed worker API after pip resolves its runtime offline."""
import asyncio
import hashlib
import json
import os
import sys
from importlib.metadata import distribution
from pathlib import Path

site = Path(sys.argv[1]).resolve(strict=True)
assert __debug__ and sys.flags.isolated and not sys.flags.optimize
assert os.environ["PATH"] == "/no-producer-tools"
sys.path.insert(0, str(site))

import lean_meter as meter
import lean_meter_peer as peer


class Box:
    def __init__(self, value):
        self.value = value

    def read(self):
        return self.value


class Child(Box):
    pass


class Pin:
    def read(self):
        return 1


def installed():
    out = {}
    for name in ("lean-meter", "lean-meter-peer", "lean-bridge-host-runtime"):
        dist = distribution(name)
        assert Path(dist.locate_file("")).resolve() == site
        out[name] = dist.version
    for module in (meter, peer):
        root = Path(module.__file__).resolve().parent
        assert root.parent == site
        raw = (root / "host-component.json").read_bytes()
        manifest = json.loads(raw)
        native = root / manifest["binary"]
        assert hashlib.sha256(native.read_bytes()).hexdigest() == manifest["binarySha256"]
        out[module.__name__] = hashlib.sha256(raw).hexdigest()
    return out


async def exercise():
    lo, hi = Box(0), Child(2**32 - 1)
    seen, boundaries, caught = [], [], []
    async with peer.bind_hosts(Box=Box, Pinned=Pin):
        async with meter.bind_hosts(Box=Box):
            def swap(received):
                assert received is lo
                seen.append(meter.read_level(received))
                return hi

            assert await meter.relay(lo, swap) is hi
            assert await peer.exchange(hi, lambda received: lo if received is hi else None) is lo
            for value, expected in ((lo, 0), (hi, 2**32 - 1)):
                number = await meter.project(value, lambda received: received.read())
                assert number == expected
                assert await meter.choose(number, lambda n: value if n == expected else None) is value
                boundaries.append(number)
            for invalid in (-1, 2**32):
                try:
                    await meter.choose(invalid, lambda _: seen.append("invalid"))
                except (TypeError, ValueError, OverflowError):
                    caught.append("uint32")
                else:
                    raise AssertionError("out-of-range input reached the callback")
            try:
                await meter.fallback(hi, lambda _: object())
            except TypeError:
                caught.append("invalid-reply")
            else:
                raise AssertionError("unregistered host object returned from a callback")
            error = ValueError("from the installed application")

            def fail(_):
                raise error

            try:
                await meter.project(lo, fail)
            except ValueError as received:
                assert received is error
                caught.append("callback-exception")
            else:
                raise AssertionError("lost the application exception")
            result = await meter.outcome(lo)
            assert isinstance(result, meter.Err) and result.error is lo
            try:
                await meter.reject(hi)
            except meter.LeanEIOError as received:
                assert received.payload is hi
                caught.append("eio")
            else:
                raise AssertionError("lost a declared EIO failure")
            async with meter.open_cursor(lo) as stream:
                assert await anext(stream) is lo
                try:
                    await anext(stream)
                except meter.LeanStreamError as received:
                    assert received.payload is lo
                    caught.append("typed-step")
                else:
                    raise AssertionError("missing typed cursor failure")
            async with meter.open_error_cursor(hi) as stream:
                assert await anext(stream) is hi
                try:
                    await anext(stream)
                except meter.LeanStreamIOError as received:
                    assert received.declaration == "Workers.openErrorCursor" and "IO.Error" in str(received)
                    caught.append("io-step")
                else:
                    raise AssertionError("missing IO cursor failure")
            pending = asyncio.create_task(meter.relay(hi, lambda _: seen.append("late")))
            await asyncio.sleep(0)
        try:
            await pending
        except asyncio.CancelledError:
            caught.append("scope-cancelled")
        else:
            raise AssertionError("a task escaped its expired binding")
        async with meter.bind_hosts(Box=Box):
            assert await meter.relay(hi, lambda received: lo if received is hi else None) is lo
    assert seen == [0] and boundaries == [0, 2**32 - 1]
    assert caught == ["uint32", "uint32", "invalid-reply", "callback-exception",
                      "eio", "typed-step", "io-step", "scope-cancelled"]
    return {"boundaries": boundaries, "caught": caught, "seen": seen}


print(json.dumps({"installed": installed(), "python": list(sys.version_info[:3]),
                  "observed": asyncio.run(exercise())}, sort_keys=True, separators=(",", ":")))
