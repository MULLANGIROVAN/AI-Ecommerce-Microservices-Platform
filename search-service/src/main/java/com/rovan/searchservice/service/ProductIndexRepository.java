package com.rovan.searchservice.service;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import jakarta.annotation.PostConstruct;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Repository;

import com.rovan.searchservice.dto.ProductDocument;
import com.rovan.searchservice.dto.SearchPageResponse;
import com.rovan.searchservice.exception.SearchUnavailableException;

import co.elastic.clients.elasticsearch.ElasticsearchClient;
import co.elastic.clients.elasticsearch._types.ElasticsearchException;
import co.elastic.clients.elasticsearch._types.SortOrder;
import co.elastic.clients.elasticsearch._types.mapping.Property;
import co.elastic.clients.elasticsearch._types.query_dsl.MultiMatchQuery;
import co.elastic.clients.elasticsearch._types.query_dsl.Operator;
import co.elastic.clients.elasticsearch._types.query_dsl.Query;
import co.elastic.clients.elasticsearch._types.query_dsl.TextQueryType;
import co.elastic.clients.elasticsearch.core.BulkRequest;
import co.elastic.clients.elasticsearch.core.BulkResponse;
import co.elastic.clients.elasticsearch.core.GetResponse;
import co.elastic.clients.elasticsearch.core.IndexRequest;
import co.elastic.clients.elasticsearch.core.SearchRequest;
import co.elastic.clients.elasticsearch.core.SearchResponse;
import co.elastic.clients.elasticsearch._types.FieldValue;
import co.elastic.clients.elasticsearch.indices.CreateIndexRequest;

@Repository
public class ProductIndexRepository {

    private static final Logger log = LoggerFactory.getLogger(ProductIndexRepository.class);

    public static final String INDEX_NAME = "products";

    private final ElasticsearchClient client;

    public ProductIndexRepository(ElasticsearchClient client) {
        this.client = client;
    }

    @PostConstruct
    public void initializeIndex() {
        // Best-effort: the service must still boot when Elasticsearch is
        // down — search endpoints will return 503 until it recovers.
        try {
            ensureIndex();
        } catch (Exception e) {
            log.warn("Elasticsearch index initialization deferred ({}). "
                    + "Search will return 503 until Elasticsearch is reachable.",
                    e.getMessage());
        }
    }

    // ---------- index lifecycle ----------

    public void ensureIndex() throws IOException {
        boolean exists = client.indices()
                .exists(e -> e.index(INDEX_NAME))
                .value();
        if (exists) {
            return;
        }
        try {
            client.indices().create(CreateIndexRequest.of(c -> c
                    .index(INDEX_NAME)
                    .settings(s -> s
                            .numberOfShards("1")
                            .numberOfReplicas("0"))
                    .mappings(m -> m.properties(Map.of(
                            "id", Property.of(p -> p.long_(l -> l)),
                            "name", Property.of(p -> p.text(t -> t
                                    .fields(Map.of("keyword", Property.of(k -> k
                                            .keyword(kw -> kw.ignoreAbove(256))))))),
                            "description", Property.of(p -> p.text(t -> t)),
                            "price", Property.of(p -> p.double_(d -> d)),
                            "category", Property.of(p -> p.keyword(k -> k)),
                            "imageUrl", Property.of(p -> p.keyword(k -> k.index(false))),
                            "stockQuantity", Property.of(p -> p.integer(i -> i))
                    )))));
        } catch (ElasticsearchException e) {
            // Another instance may have created the index concurrently —
            // resource_already_exists is the desired end state.
            if (e.status() == 400 && e.getMessage() != null
                    && e.getMessage().contains("resource_already_exists_exception")) {
                log.info("Index '{}' was created concurrently", INDEX_NAME);
                return;
            }
            throw e;
        }
    }

    public boolean ping() {
        try {
            return client.ping().value();
        } catch (Exception e) {
            return false;
        }
    }

    // ---------- document operations ----------

    /** Upsert — the document _id is the product id, so re-indexing the same
     * product overwrites rather than duplicates. */
    public void indexDocument(ProductDocument doc) throws IOException {
        client.index(IndexRequest.of(i -> i
                .index(INDEX_NAME)
                .id(String.valueOf(doc.getId()))
                .document(doc)));
    }

    public void deleteById(Long id) throws IOException {
        client.delete(d -> d.index(INDEX_NAME).id(String.valueOf(id)));
    }

    public ProductDocument getById(Long id) throws IOException {
        try {
            GetResponse<ProductDocument> response = client.get(g -> g
                    .index(INDEX_NAME)
                    .id(String.valueOf(id)), ProductDocument.class);
            return response.found() ? response.source() : null;
        } catch (ElasticsearchException e) {
            if (e.status() == 404) {
                return null;
            }
            throw e;
        }
    }

    /** Bulk upsert for sync. Uses update-with-upsert so partial docs merge
     * safely; in practice we always send the full document. */
    public BulkResponse bulkIndex(List<ProductDocument> docs) throws IOException {
        BulkRequest.Builder bulk = new BulkRequest.Builder();
        for (ProductDocument doc : docs) {
            bulk.operations(op -> op
                    .update(u -> u
                            .index(INDEX_NAME)
                            .id(String.valueOf(doc.getId()))
                            .action(a -> a
                                    .doc(doc)
                                    .docAsUpsert(true)
                                    .upsert(doc))
                            .retryOnConflict(3)));
        }
        return client.bulk(bulk.build());
    }

    /** All indexed product ids — used by sync to find stale documents.
     * Paginates with search_after so catalogs larger than 10k are fully
     * enumerated (a single size(10000) search would silently truncate). */
    public Set<Long> listIndexedIds() throws IOException {
        Set<Long> ids = new HashSet<>();
        List<FieldValue> searchAfter = null;
        int pageSize = 1000;
        while (true) {
            final List<FieldValue> after = searchAfter;
            SearchResponse<ProductDocument> response = client.search(s -> {
                s.index(INDEX_NAME)
                        .size(pageSize)
                        .source(src -> src.filter(f -> f.excludes("*")))
                        .query(q -> q.matchAll(m -> m))
                        .sort(so -> so.field(f -> f.field("id").order(SortOrder.Asc)));
                if (after != null) {
                    s.searchAfter(after);
                }
                return s;
            }, ProductDocument.class);

            var hits = response.hits().hits();
            if (hits.isEmpty()) {
                break;
            }
            for (var hit : hits) {
                if (hit.id() != null) {
                    try {
                        ids.add(Long.valueOf(hit.id()));
                    } catch (NumberFormatException ignored) {
                        // non-numeric doc id — not ours, skip
                    }
                }
            }
            if (hits.size() < pageSize) {
                break;
            }
            searchAfter = hits.get(hits.size() - 1).sort();
            if (searchAfter == null || searchAfter.isEmpty()) {
                break;
            }
        }
        return ids;
    }

    // ---------- search ----------

    public SearchResult search(SearchCriteria criteria) throws IOException {
        SearchRequest request = buildSearchRequest(criteria);
        SearchResponse<ProductDocument> response =
                client.search(request, ProductDocument.class);

        List<ProductDocument> content = new ArrayList<>();
        for (var hit : response.hits().hits()) {
            if (hit.source() != null) {
                content.add(hit.source());
            }
        }
        long total = response.hits().total() != null
                ? response.hits().total().value()
                : content.size();
        int totalPages = criteria.size() > 0
                ? (int) Math.ceil((double) total / criteria.size())
                : 0;
        return new SearchResult(content, criteria.page(), criteria.size(), total, totalPages);
    }

    private SearchRequest buildSearchRequest(SearchCriteria c) {
        Query query = buildQuery(c);
        return SearchRequest.of(s -> {
            s.index(INDEX_NAME)
                    .from(c.page() * c.size())
                    .size(c.size())
                    .query(query);
            applySort(s, c);
            return s;
        });
    }

    private Query buildQuery(SearchCriteria c) {
        Query textQuery;
        if (c.q() != null && !c.q().isBlank()) {
            textQuery = Query.of(q -> q.multiMatch(MultiMatchQuery.of(m -> m
                    .query(c.q())
                    .fields("name^2", "description")
                    .type(TextQueryType.BestFields)
                    .fuzziness("AUTO")
                    .operator(Operator.Or))));
        } else {
            textQuery = Query.of(q -> q.matchAll(ma -> ma));
        }

        // Filters (non-scoring) for exact-match facets.
        List<Query> filters = new ArrayList<>();
        if (c.category() != null && !c.category().isBlank()) {
            filters.add(Query.of(q -> q.term(t -> t
                    .field("category")
                    .value(FieldValue.of(c.category())))));
        }
        if (c.minPrice() != null || c.maxPrice() != null) {
            filters.add(Query.of(q -> q.range(r -> r
                    .number(n -> {
                        if (c.minPrice() != null) n.gte(c.minPrice());
                        if (c.maxPrice() != null) n.lte(c.maxPrice());
                        return n.field("price");
                    }))));
        }
        if (c.inStock() != null) {
            Query inStockQuery = Query.of(q -> q.range(r -> r
                    .number(n -> n.gt(0.0).field("stockQuantity"))));
            if (Boolean.TRUE.equals(c.inStock())) {
                filters.add(inStockQuery);
            } else {
                // must_not gt 0 also matches docs where stockQuantity is absent.
                filters.add(Query.of(q -> q.bool(b -> b.mustNot(inStockQuery))));
            }
        }

        if (filters.isEmpty()) {
            return textQuery;
        }
        return Query.of(q -> q.bool(b -> {
            b.must(textQuery);
            for (Query f : filters) {
                b.filter(f);
            }
            return b;
        }));
    }

    private void applySort(SearchRequest.Builder s, SearchCriteria c) {
        String sortBy = c.sortBy() == null ? "relevance" : c.sortBy();
        SortOrder order = "desc".equalsIgnoreCase(c.sortDirection())
                ? SortOrder.Desc : SortOrder.Asc;

        switch (sortBy) {
            case "price" -> s.sort(so -> so.field(f -> f.field("price").order(order)));
            case "name" -> s.sort(so -> so.field(f -> f.field("name.keyword").order(order)));
            case "newest" -> s.sort(so -> so.field(f -> f.field("id").order(SortOrder.Desc)));
            default -> { /* relevance: _score desc (default) */ }
        }
    }

    /** Wraps IOException/ElasticsearchException into a 503-mappable error. */
    public SearchPageResponse searchPage(SearchCriteria c) {
        try {
            SearchResult r = search(c);
            return new SearchPageResponse(r.content(), r.page(), r.size(),
                    r.totalElements(), r.totalPages());
        } catch (IOException | ElasticsearchException e) {
            throw new SearchUnavailableException("Search index unavailable", e);
        }
    }

    public ProductDocument getDocument(Long id) {
        try {
            return getById(id);
        } catch (IOException | ElasticsearchException e) {
            throw new SearchUnavailableException("Search index unavailable", e);
        }
    }

    public Set<Long> listIdsSafe() {
        try {
            return listIndexedIds();
        } catch (IOException | ElasticsearchException e) {
            throw new SearchUnavailableException("Search index unavailable", e);
        }
    }

    /** Bulk upsert; returns the number of documents Elasticsearch confirmed.
     * ES bulk is partial-success by design — item-level failures still return
     * HTTP 200, so errors() must be checked explicitly or failures are silent. */
    public int indexAllSafe(List<ProductDocument> docs) {
        try {
            BulkResponse response = bulkIndex(docs);
            if (response.errors()) {
                long failed = response.items().stream()
                        .filter(i -> i.error() != null)
                        .count();
                log.error("Bulk index partially failed: {} of {} documents rejected",
                        failed, docs.size());
                throw new SearchUnavailableException(
                        "Elasticsearch rejected " + failed + " of " + docs.size()
                                + " documents during indexing");
            }
            return docs.size();
        } catch (IOException | ElasticsearchException e) {
            throw new SearchUnavailableException("Search index unavailable", e);
        }
    }

    public void deleteSafe(Long id) {
        try {
            deleteById(id);
        } catch (IOException | ElasticsearchException e) {
            // 404 on delete is fine — product already gone from index.
            if (e instanceof ElasticsearchException es && es.status() == 404) {
                return;
            }
            throw new SearchUnavailableException("Search index unavailable", e);
        }
    }

    public record SearchCriteria(
            String q,
            String category,
            Double minPrice,
            Double maxPrice,
            Boolean inStock,
            String sortBy,
            String sortDirection,
            int page,
            int size
    ) {
    }

    public record SearchResult(
            List<ProductDocument> content,
            int page,
            int size,
            long totalElements,
            int totalPages
    ) {
    }
}
