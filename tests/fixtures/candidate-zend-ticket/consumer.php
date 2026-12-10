<?php
declare(strict_types=1);

use Brick\Math\BigInteger;
use LeanTariffQuotes\Ticket;
use function LeanTariffQuotes\{exchange_ticket, new_ticket, ticket_serial, with_recovery};

function expectTicket(bool $ok, string $message): void {
    if (!$ok) throw new LogicException($message);
}

expectTicket(PHP_INT_SIZE === 4 && PHP_MAJOR_VERSION === 8 && PHP_MINOR_VERSION === 4, 'expected wasm32 PHP 8.4');
$seen = [];
$marker = new DomainException('declined exchange');
foreach ([['0', '42'], ['71', '4294967295']] as [$serial, $answer]) {
    $input = new_ticket(BigInteger::of($serial));
    $reply = new_ticket(BigInteger::of($answer));
    $fallback = new_ticket(BigInteger::of('800'));
    try {
        $hits = 0;
        $exchange = static function (Ticket $ticket) use ($serial, $reply, &$hits): Ticket {
            ++$hits;
            expectTicket((string) ticket_serial($ticket) === $serial, 'wrong borrowed Ticket');
            return $reply;
        };
        $result = exchange_ticket($input, with_recovery($exchange, $fallback));
        expectTicket($hits === 1 && (string) $result === $answer, 'did not consume the returned Ticket');
        try {
            exchange_ticket($input, with_recovery(static function (Ticket $ticket) use ($serial, $marker): Ticket {
                expectTicket((string) ticket_serial($ticket) === $serial, 'wrong exception-path Ticket');
                throw $marker;
            }, $fallback));
            throw new LogicException('exchange swallowed the application exception');
        } catch (DomainException $observed) {
            expectTicket($observed === $marker, 'exception identity changed');
        }
        $again = exchange_ticket($input, with_recovery($exchange, $fallback));
        expectTicket($hits === 2 && (string) $again === $answer, 'exchange failed after a rejection');
        expectTicket((string) ticket_serial($input) === $serial && (string) ticket_serial($fallback) === '800', 'input or fallback changed');
        $seen[] = [$serial, (string) $result, (string) $again];
    } finally {
        $reply->close();
        $fallback->close();
        $input->close();
    }
}
echo json_encode($seen, JSON_THROW_ON_ERROR);
