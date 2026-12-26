import java.math.BigInteger;
import java.util.List;
import org.leanbridge.intervals.Api;
import org.leanbridge.intervals.Interval;

public class Intervals {
    public static void main(String[] args) throws ReflectiveOperationException {
        var parameter = Api.class.getMethod("width", Interval.class).getParameters()[0];
        assert parameter.isNamePresent() && parameter.getName().equals(args[0]);
        var good = new Interval(BigInteger.valueOf(3), BigInteger.TEN);
        var reversed = new Interval(good.hi(), good.lo());
        var seven = BigInteger.valueOf(7);
        assert Api.width(good).equals(seven);
        reject(() -> Api.width(reversed), List.of("hi"));
        reject(() -> Api.WidthInput.create(reversed), List.of("hi"));
        assert Api.WidthInput.create(good).run().equals(seven);

        Interval[][] rows = {{good}, {good, good, reversed}};
        reject(() -> Api.widths(rows), List.of(1, 2, "hi"));
        reject(() -> Api.WidthsInput.create(rows), List.of(1, 2, "hi"));
        rows[1][2] = good;
        var checked = Api.WidthsInput.create(rows);
        rows[1][2] = reversed;
        assert checked.run()[1][2].equals(seven);
        assert Api.width(good).equals(seven);
        System.out.println("width=7 snapshot=7");
    }

    private static void reject(Runnable call, List<?> path) {
        try {
            call.run();
            throw new AssertionError("Expected a reversed interval");
        } catch (Api.ValidationException error) {
            assert error.code().equals("interval.reversed");
            assert error.argument() == 0 && error.path().equals(path);
            assert error.parameters().isEmpty();
            System.out.println(error.code() + " " + path);
        }
    }
}
