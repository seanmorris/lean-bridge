import org.leanbridge.callables.Api;
import org.leanbridge.callables.Unit;

public final class UnitCaller {
    static int observations;
    static void observe(Unit value) {
        if (value != Unit.INSTANCE) throw new AssertionError("not the public Unit singleton");
        observations++;
    }
    public static void main(String[] args) {
        Api.callUnit(Unit.INSTANCE, UnitCaller::observe);
        Api.twiceUnit(Unit.INSTANCE, UnitCaller::observe);
        if (observations != 3) throw new AssertionError("wrong invocation count");
        var marker = new IllegalStateException("unit callback");
        try {
            Api.callUnit(Unit.INSTANCE, value -> { observe(value); throw marker; });
            throw new AssertionError("callback failure was lost");
        } catch (IllegalStateException e) { if (e != marker) throw e; }
        Api.callUnit(Unit.INSTANCE, UnitCaller::observe);
        if (observations != 5) throw new AssertionError("failed to recover");
        System.out.println("java: Unit.INSTANCE x5; same exception; recovered");
    }
}
