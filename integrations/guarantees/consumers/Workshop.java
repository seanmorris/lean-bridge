import java.util.Arrays;
import org.leanbridge.workshop.Api;

public class Workshop {
    public static final class Meter {
        private long level;
        public Meter(long value) { level = value; }
        public long read() { return level; }
        public long getLevel() { return level; }
        public void setLevel(long value) { level = value; }
        public Meter identity() { return this; }
    }

    static void names(String method, String... expected) {
        var found = Arrays.stream(Api.Bound.class.getDeclaredMethods())
            .filter(m -> m.getName().equals(method)).findFirst().orElseThrow();
        assert Arrays.equals(expected, Arrays.stream(found.getParameters())
            .map(p -> p.getName()).toArray(String[]::new));
    }

    public static void main(String[] args) throws Exception {
        names("update", "box", "value");
        names("relay", "box", "visit");
        Meter meter = new Meter(21);
        try (var api = Api.bindHosts(Meter.class)) {
            assert api.update(meter, 34) == 34;
            assert api.relay(meter, x -> x).join() == meter;
            assert api.identity(meter) == meter;
        }
        System.out.println("level=" + meter.read() + " same=" + (meter.identity() == meter));
    }
}
