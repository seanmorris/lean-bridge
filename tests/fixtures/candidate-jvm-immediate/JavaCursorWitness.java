import org.leanbridge.dials.Api;
import org.leanbridge.dials.CheckedStepError;

public final class JavaCursorWitness {
    public static void main(String[] args) throws Exception {
        InstalledCursor.main(args);
        System.out.println("Java:" + args[0] + ":" + Api.counts() + ":" + Api.closedTickets());
        if (args[0].equals("shutdown")) return;
        try (var cursor = Api.checked(1)) {
            System.out.println("item:" + cursor.next());
            try { cursor.next(); throw new AssertionError("missing step error"); }
            catch (CheckedStepError e) {
                System.out.println(e.declaration() + ":" + e.payload() + ":exhausted=" + !cursor.hasNext());
            }
        }
    }
}
