import java.math.BigInteger;
import java.util.List;
import org.leanbridge.callbacksubtypes.*;
import static java.math.BigInteger.*;

public class Callbacks {
    static void reject(String code, int argument, List<Object> path, Runnable action) {
        try { action.run(); }
        catch (RuntimeException error) {
            if (!(error instanceof Api.ValidationIssue issue)) throw error;
            if (code.equals("callback.result")) {
                assert error instanceof LeanBridgeException failure && failure.status() == 1;
            } else assert error instanceof IllegalArgumentException;
            assert issue.code().equals("validation." + code);
            assert issue.argument() == argument && issue.path().equals(path) && issue.parameters().isEmpty();
            return;
        }
        throw new AssertionError("Expected " + code);
    }

    @SuppressWarnings("unchecked")
    static Option<BigInteger>[] items(BigInteger item) {
        return new Option[] { Option.none(), Option.some(item) };
    }

    public static void main(String[] args) throws Exception {
        assert Api.class.getMethod("callHost", WithRecovery.class).getParameters()[0].getName().equals(args[0]);
        int[] calls = {0};
        FnNatToNatHost reply = value -> { calls[0]++; return ZERO; };
        var invalid = new WithRecovery<>(reply, ZERO);
        reject("callback.recovery", 0, List.of("recovery"), () -> Api.CallHostInput.create(invalid));
        reject("callback.recovery", 0, List.of("recovery"), () -> Api.callHost(invalid));
        var ready = Api.CallHostInput.create(new WithRecovery<>(reply, ONE));
        assert calls[0] == 0;
        reject("callback.result", 0, List.of("result"), ready::run);
        assert calls[0] == 1;
        var sentinel = new RuntimeException("application");
        try {
            Api.CallHostInput.create(new WithRecovery<>(value -> { throw sentinel; }, ONE)).run();
            throw new AssertionError();
        } catch (RuntimeException error) { assert error == sentinel; }
        assert Api.callHost(new WithRecovery<>(value -> value, ONE)).equals(ONE);

        var mixed = Api.MakeMixedClosureInput.create(ZERO).run();
        try (mixed; var list = Api.MakeContainerClosureInput.create(ZERO).run()) {
            reject("closure.argument", 1, List.of(), () -> mixed.invoke(ONE, ZERO));
            assert mixed.invoke(ZERO, ONE).equals(ONE);
            reject("closure.argument", 0, List.of(1, "value"), () -> list.invoke(items(ZERO)));
            assert !list.invoke(items(ONE)).isSome();
            var nested = Api.CallHostInput.create(new WithRecovery<>(v -> mixed.invoke(ZERO, v), ONE));
            assert nested.run().equals(ONE);
        }
        try { mixed.invoke(ZERO, ONE); throw new AssertionError(); }
        catch (IllegalStateException closed) { assert mixed.isClosed(); }
        System.out.println("fallback=0 replies=" + calls[0] + " path=[1, value] recovered=1 closed=true");
    }
}
