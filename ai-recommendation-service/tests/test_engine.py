from app.engine import (
    COUNTED_ORDER_STATUSES,
    OrderRecord,
    ProductInfo,
    PurchasedItem,
    content_similarity,
    order_product_counts,
    rank_frequently_bought_together,
    rank_personalized,
    rank_similar,
    rank_trending,
    tokenize,
    trending_fallback,
)


def p(pid, name="", desc="", category=None, stock=None):
    return ProductInfo(id=pid, name=name, description=desc,
                       category=category, stock_quantity=stock)


# ---------- tokenize / similarity ----------

def test_tokenize_lowercases_and_drops_stopwords():
    assert tokenize("The Best Phone!") == {"best", "phone"}
    assert tokenize(None) == set()
    assert tokenize("") == set()


def test_content_similarity_same_category_bonus():
    a = p(1, "wireless earbuds", "bluetooth audio", "electronics")
    b = p(2, "bluetooth speaker", "wireless audio device", "electronics")
    c = p(3, "gardening gloves", "cotton work gloves", "home")
    assert content_similarity(a, b) > content_similarity(a, c)
    # identical text + same category caps at 1.0
    assert content_similarity(a, p(9, "wireless earbuds",
                                   "bluetooth audio", "electronics")) == 1.0


def test_content_similarity_unrelated_is_low():
    a = p(1, "espresso machine", "coffee brewer", "appliances")
    b = p(2, "yoga mat", "exercise fitness", "sports")
    assert content_similarity(a, b) < 0.2


# ---------- similar ----------

def test_rank_similar_excludes_target_and_orders_by_score():
    target = p(1, "running shoes", "mens running", "sports")
    catalog = [
        target,
        p(2, "running socks", "sports socks", "sports"),
        p(3, "kitchen knife", "chef blade", "kitchen"),
    ]
    ranked = rank_similar(target, catalog, 10)
    ids = [x[0].id for x in ranked]
    assert 1 not in ids
    assert ids[0] == 2  # closer text + same category
    assert all(s > 0 for _, s, _ in ranked)


def test_rank_similar_empty_when_nothing_matches():
    target = p(1, "zzqx unique", None, None)
    ranked = rank_similar(target, [p(2, "abc", "def")], 10)
    assert ranked == []


def test_rank_similar_respects_limit():
    target = p(1, "phone", "mobile", "electronics")
    catalog = [target] + [p(i, f"phone accessory {i}", "mobile", "electronics")
                          for i in range(2, 15)]
    assert len(rank_similar(target, catalog, 5)) == 5


# ---------- personalized ----------

def test_rank_personalized_excludes_purchased_and_scores():
    catalog = [
        p(1, "laptop", "computer", "electronics"),
        p(2, "laptop stand", "computer accessory", "electronics"),
        p(3, "coffee mug", "drinkware", "home"),
    ]
    purchased = [
        PurchasedItem(product_id=1, name="laptop",
                      product=p(1, "laptop", "computer", "electronics")),
    ]
    ranked = rank_personalized(catalog, purchased, 10)
    ids = [x[0].id for x in ranked]
    assert 1 not in ids  # already bought
    assert ids[0] == 2


def test_rank_personalized_empty_history_returns_empty():
    assert rank_personalized([p(1, "x")], [], 10) == []


def test_rank_personalized_quantity_weighting():
    catalog = [p(2, "phone case", "mobile cover", "electronics"),
               p(3, "phone charger", "mobile power", "electronics")]
    base = [PurchasedItem(product_id=1, name="smartphone",
                          quantity=1, product=p(1, "smartphone", "mobile", "electronics"))]
    heavy = [PurchasedItem(product_id=1, name="smartphone",
                           quantity=10, product=p(1, "smartphone", "mobile", "electronics"))]
    r_base = rank_personalized(catalog, base, 10)
    r_heavy = rank_personalized(catalog, heavy, 10)
    assert r_base and r_heavy
    # heavier purchase history should not lower scores
    assert r_heavy[0][1] >= r_base[0][1]


# ---------- trending ----------

def _order(oid, status, items):
    return OrderRecord(id=oid, status=status, items=tuple(items))


def test_order_product_counts_only_counted_statuses():
    orders = [
        _order("1", "DELIVERED", [(1, 2), (2, 1)]),
        _order("2", "CANCELLED", [(3, 5)]),
        _order("3", "PAYMENT_FAILED", [(4, 9)]),
        _order("4", "CONFIRMED", [(1, 1)]),
    ]
    counts = order_product_counts(orders)
    assert counts[1] == 3   # 2 + 1, quantity-weighted
    assert counts[2] == 1
    assert 3 not in counts  # cancelled excluded
    assert 4 not in counts  # failed payment excluded
    assert "CANCELLED" not in COUNTED_ORDER_STATUSES


def test_rank_trending_normalizes_scores():
    catalog = [p(1, "a"), p(2, "b"), p(3, "c")]
    orders = [_order("1", "DELIVERED", [(1, 4), (2, 2)]),
              _order("2", "SHIPPED", [(1, 4)])]
    ranked = rank_trending(catalog, orders, 10)
    assert ranked[0][0].id == 1 and ranked[0][1] == 1.0
    assert ranked[1][0].id == 2 and abs(ranked[1][1] - 0.25) < 1e-9


def test_rank_trending_empty_orders_returns_empty():
    assert rank_trending([p(1)], [], 10) == []
    assert rank_trending([p(1)], [_order("1", "CANCELLED", [(1, 1)])], 10) == []


def test_trending_fallback_orders_by_stock():
    catalog = [p(1, stock=5), p(2, stock=50), p(3, stock=10)]
    fb = trending_fallback(catalog, 2)
    assert [x[0].id for x in fb] == [2, 3]
    assert fb[0][2] == "fallback-stock-proxy"


# ---------- frequently bought together ----------

def test_rank_fbt_cooccurrence_scoring():
    catalog = [p(1), p(2), p(3)]
    orders = [
        _order("1", "DELIVERED", [(1, 1), (2, 1), (3, 1)]),
        _order("2", "DELIVERED", [(1, 1), (2, 2)]),
        _order("3", "DELIVERED", [(1, 1), (3, 1)]),
        _order("4", "CANCELLED", [(1, 1), (2, 9)]),  # excluded
        _order("5", "DELIVERED", [(9, 1)]),          # target absent
    ]
    ranked = rank_frequently_bought_together(orders, 1, catalog, 10)
    by_id = {x[0].id: x for x in ranked}
    # target in 3 counted orders; product2 co-occurs in 2 (qty 1+2=3 → 3/3=1.0),
    # product3 in 2 orders qty 1+1=2 → 2/3
    assert by_id[2][1] == 1.0
    assert abs(by_id[3][1] - 2 / 3) < 1e-9
    assert 1 not in by_id  # never recommends the target itself


def test_rank_fbt_no_orders_with_target_returns_empty():
    orders = [_order("1", "DELIVERED", [(2, 1)])]
    assert rank_frequently_bought_together(orders, 1, [p(1), p(2)], 10) == []
