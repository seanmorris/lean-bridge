"""A local checkout service using the installed wheel. The browser sends no prices."""
import sqlite3

import lean_discount as api


def credit(db, order_id, request_id, item_id, target):
    """Record one credit, returning only the NEW amount posted by this call."""
    with db:
        db.execute("BEGIN IMMEDIATE")
        key = (order_id, request_id)
        existing = db.execute(
            "SELECT item, target FROM credits WHERE sale = ? AND request = ?", key
        ).fetchone()
        if existing is not None:
            if existing != (item_id, target):
                raise ValueError("Request ID reused with different inputs")
            return 0

        # A real service also checks the caller's rights and the physical return.
        currency, discount = db.execute(
            "SELECT currency, coupon FROM sales WHERE id = ?", (order_id,)
        ).fetchone()
        rows = db.execute(
            "SELECT item, price, quantity, eligible, returned FROM items "
            "WHERE sale = ? ORDER BY item", (order_id,)
        ).fetchall()
        items = [api.Item(i, int(p), q, bool(e)) for i, p, q, e, _ in rows]
        order = api.Order(currency, items, int(discount))
        allocation = api.allocate_discount(order)
        if isinstance(allocation, api.Err):
            raise ValueError(allocation.value)
        previous = {i: count for i, _, _, _, count in rows}.get(item_id, 0)
        request = api.ReturnRequest(item_id, previous, target)
        result = api.calculate_refund(order, allocation.value, request)
        if isinstance(result, api.Err):
            raise ValueError(result.value)
        db.execute(
            "UPDATE items SET returned = ? WHERE sale = ? AND item = ?",
            (result.value.returned, order_id, item_id),
        )
        db.execute(
            "INSERT INTO credits VALUES (?, ?, ?, ?, ?)",
            (*key, item_id, target, str(result.value.amount)),
        )
        return result.value.amount


if __name__ == "__main__":
    # The mixed cart from the storefront. Text columns preserve arbitrary-size amounts.
    db = sqlite3.connect(":memory:")
    db.executescript("""
        CREATE TABLE sales(id INTEGER PRIMARY KEY, currency TEXT, coupon TEXT);
        CREATE TABLE items(sale INTEGER, item INTEGER, price TEXT, quantity INTEGER,
                           eligible INTEGER, returned INTEGER, PRIMARY KEY(sale, item));
        CREATE TABLE credits(sale INTEGER, request TEXT, item INTEGER, target INTEGER,
                             amount TEXT, PRIMARY KEY(sale, request));
        INSERT INTO sales VALUES (1, 'USD', '1000');
        INSERT INTO items VALUES (1, 0, '1299', 2, 1, 0), (1, 1, '875', 1, 1, 0),
                                 (1, 2, '499', 1, 0, 0);
    """)
    for key, count in [("first", 1), ("first", 1), ("retry", 1), ("second", 2)]:
        print(credit(db, 1, key, 0, count))
    for key, count in [("first", 2), ("excess", 3)]:
        try:
            credit(db, 1, key, 0, count)
        except ValueError:
            continue
        raise RuntimeError("Accepted a conflicting or excessive request")
    if db.execute("SELECT amount FROM credits ORDER BY rowid").fetchall() != [
        ("924",), ("0",), ("925",)
    ]:
        raise RuntimeError("Credit history mismatch")
    db.close()
