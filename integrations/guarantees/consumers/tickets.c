/* Compile against either installed ticket package, using only its public header. */
#include <assert.h>
#include <stdio.h>
#include "owned_aggregates.h"

typedef owned_aggregates_session Session;
typedef owned_aggregates_result Owner;
typedef owned_aggregates_ticket_t Ticket;

static void ok(owned_aggregates_status status) {
    assert(status == OWNED_AGGREGATES_OK);
}

static void invalid(owned_aggregates_status status) {
    assert(status == OWNED_AGGREGATES_INVALID_ARGUMENT);
}

static void release(Owner **owner) {
    ok(owned_aggregates_result_release(owner));
    assert(!*owner);
}

static Ticket create(Session *session, unsigned value, Owner **owner) {
    Ticket ticket = NULL;
    mpz_t serial;
    mpz_init_set_ui(serial, value);
    owned_aggregates_scalar_string_t label = {"test", 4};
    ok(owned_aggregates_new_ticket_check(session, serial, label));
    ok(owned_aggregates_new_ticket(session, serial, label, &ticket, owner));
    mpz_clear(serial);
    return ticket;
}

static void serial(Session *session, Ticket ticket, unsigned expected) {
    Owner *owner = NULL;
    mpz_srcptr value = NULL;
    ok(owned_aggregates_serial_check(session, ticket));
    ok(owned_aggregates_serial(session, ticket, &value, &owner));
    assert(mpz_cmp_ui(value, expected) == 0);
    release(&owner);
}

static owned_aggregates_status fail(void *context, Session *session,
        const owned_aggregates_bundle_t *input, owned_aggregates_bundle_t *out, Owner **owner) {
    ++*(int *)context;
    assert(out && !*owner);
    serial(session, input->primary, 42);
    return OWNED_AGGREGATES_CALLBACK_FAILED;
}

static void nested(Session *session, Ticket ticket) {
    mpz_t number;
    mpz_init_set_si(number, -17);
    uint8_t bytes[] = {0, 255};
    Ticket items[] = {ticket, ticket};
    owned_aggregates_bundle_spare_t spare = {true, ticket};
    owned_aggregates_bundle_peers_t peers = {items, 2};
    owned_aggregates_bundle_history_t history = {items, 1};
    owned_aggregates_payload_t payload = {number, {bytes, 2}};
    owned_aggregates_bundle_t input = {ticket, &spare, &peers, &history, &payload};
    owned_aggregates_bundle_t copy = {0}, out = {0};
    Owner *anchor = NULL, *result = NULL;
    ok(owned_aggregates_bundle_t_copy(session, &input, &copy, &anchor));
#ifndef BORROW
    /* Repeating a ticket inside one array is legal. Moving one owner twice is not. */
    Ticket primary = NULL;
    Owner *primary_owner = NULL;
    ok(owned_aggregates_ticket_t_retain(session, ticket, &primary, &primary_owner));
    invalid(owned_aggregates_bundle_check(session, copy.primary, anchor, copy.spare,
        copy.peers, anchor, copy.history, copy.payload));
    owned_aggregates_payload_t malformed = {NULL, {bytes, 2}};
    invalid(owned_aggregates_bundle_check(session, primary, primary_owner, copy.spare,
        copy.peers, anchor, copy.history, &malformed));
    ok(owned_aggregates_bundle_check(session, primary, primary_owner, copy.spare,
        copy.peers, anchor, copy.history, copy.payload));
    serial(session, primary, 42);
    release(&primary_owner);
#endif
    bytes[1] = 0;
    mpz_clear(number);
    assert(copy.payload->bytes.data[1] == 255 && mpz_cmp_si(copy.payload->count, -17) == 0);
    ok(owned_aggregates_echo_record_check(session, &copy, anchor));
    int calls = 0;
    owned_aggregates_callback_record_argument1_t_host host = {.call = fail, .context = &calls};
    invalid(owned_aggregates_callback_record_check(session, &copy, anchor, NULL));
    ok(owned_aggregates_callback_record_check(session, &copy, anchor, &host));
    assert(calls == 0);
#ifdef BORROW
    owned_aggregates_status status = owned_aggregates_callback_record(
        session, &copy, anchor, &host, &out, &result);
    assert(anchor);
    serial(session, copy.primary, 42);
    release(&anchor);
#else
    owned_aggregates_status status = owned_aggregates_callback_record(
        session, &copy, &anchor, &host, &out, &result);
    assert(!anchor);
#endif
    assert(status == OWNED_AGGREGATES_CALLBACK_FAILED && calls == 1 && !result && !out.primary);
    serial(session, ticket, 42);
}

int main(void) {
    Session *session = NULL, *other = NULL;
    ok(owned_aggregates_session_open(&session));
    ok(owned_aggregates_session_open(&other));
    Owner *a = NULL, *b = NULL, *independent = NULL, *result = NULL;
    Ticket first = create(session, 42, &a), second = create(session, 99, &b);
    Ticket retained = NULL, out = NULL;
    ok(owned_aggregates_ticket_t_retain(session, first, &retained, &independent));
    invalid(owned_aggregates_retain_ticket_check(other, first, a));
    invalid(owned_aggregates_retain_ticket_check(session, first, b));
    invalid(owned_aggregates_retain_ticket_check(session, first, (Owner *)(uintptr_t)1));
    invalid(owned_aggregates_serial_check(session, (Ticket)(uintptr_t)1));
    for (int i = 0; i < 100; ++i)
        ok(owned_aggregates_retain_ticket_check(session, first, a));
    serial(session, first, 42);
    nested(session, first);
    Owner *saved = a;
#ifdef BORROW
    Ticket view = NULL, child = NULL;
    Owner *view_owner = NULL, *child_owner = NULL;
    ok(owned_aggregates_retain_ticket(session, first, a, &view, &view_owner));
    ok(owned_aggregates_retain_ticket_check(session, view, view_owner));
    ok(owned_aggregates_retain_ticket(session, view, view_owner, &child, &child_owner));
    invalid(owned_aggregates_transfer_ticket_check(session, child, child_owner));
    invalid(owned_aggregates_mixed_ticket_check(session, view, view_owner, first, a));
    ok(owned_aggregates_mixed_ticket_check(session, first, a, second, b));
    serial(session, second, 99);
    ok(owned_aggregates_mixed_ticket(session, first, a, second, &b, &out, &result));
    assert(!b && a == saved);
    serial(session, out, 99);
    serial(session, child, 42);
    release(&a);
    Ticket expired[] = {view, child, out};
    for (int i = 0; i < 3; ++i) {
        owned_aggregates_status status = owned_aggregates_serial_check(session, expired[i]);
        assert(status == OWNED_AGGREGATES_CLOSED || status == OWNED_AGGREGATES_INVALID_ARGUMENT);
    }
    release(&child_owner);
    release(&view_owner);
#else
    invalid(owned_aggregates_retain_ticket(session, first, &b, &out, &result));
    assert(!out && !result && a == saved);
    serial(session, second, 99);
    ok(owned_aggregates_retain_ticket(session, first, &a, &out, &result));
    assert(!a);
    serial(session, out, 42);
    release(&b);
#endif
    invalid(owned_aggregates_retain_ticket_check(session, first, saved));
    release(&result);
    serial(session, retained, 42);
    release(&independent);
    ok(owned_aggregates_session_close(&session));
    invalid(owned_aggregates_serial_check(session, first));
    ok(owned_aggregates_session_close(&other));
    puts("Owner checks passed");
    return 0;
}
