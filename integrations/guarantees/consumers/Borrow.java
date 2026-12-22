import java.math.BigInteger;
import org.leanbridge.owned_aggregates.*;

public class Borrow {
    public static void main(String[] args) throws ReflectiveOperationException {
        var method = Api.class.getMethod("transferTicket", Value.class);
        assert method.getParameters()[0].getName().equals(args[0]);
        try (var ticket = Api.newTicket(BigInteger.valueOf(42), "window");
             var alias = ticket.share();
             var view = Api.retainTicket(ticket);
             var independent = view.retain()) {
            failure(1, () -> Api.mixedTicket(view, ticket));
            assert Api.serial(view.get()).intValueExact() == 42;
            try (var moved = Api.transferTicket(ticket)) {
                assert ticket.isClosed() && alias.isClosed() && view.isClosed();
                assert moved.get().sameIdentity(independent.get());
                failure(4, view::get);
            }
            assert Api.serial(independent.get()).intValueExact() == 42;
        }
        try (var ticket = Api.newTicket(BigInteger.ONE, "close");
             var shared = ticket.share();
             var view = Api.retainTicket(ticket)) {
            ticket.close();
            assert Api.serial(view.get()).intValueExact() == 1;
            shared.close();
            failure(4, view::get);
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
