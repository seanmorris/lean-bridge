import java.math.BigInteger;
import org.leanbridge.owned_aggregates.*;

public class Transfer {
    public static void main(String[] args) throws ReflectiveOperationException {
        var method = Api.class.getMethod("retainTicket", Ticket.class);
        assert method.getParameters()[0].getName().equals(args[0]);
        try (var ticket = Api.newTicket(BigInteger.valueOf(42), "window");
             var independent = ticket.retain()) {
            failure(1, () -> Api.bundle(ticket, Option.none(), new Ticket[]{ticket},
                    new Ticket[0], new Payload(BigInteger.ZERO, new byte[0])));
            assert Api.serial(ticket).intValueExact() == 42;
            try (var moved = Api.retainTicket(ticket)) {
                assert ticket.isClosed() && moved.sameIdentity(independent);
                failure(4, () -> Api.serial(ticket));
            }
            assert Api.serial(independent).intValueExact() == 42;
            independent.close();
            failure(4, () -> Api.serial(independent));
        }
        System.out.println("rejected=1 expired=4 retained=42");
    }

    private static void failure(int status, Runnable call) {
        try {
            call.run();
            throw new AssertionError("Expected status " + status);
        } catch (LeanBridgeException error) {
            assert error.status() == status;
        }
    }
}
