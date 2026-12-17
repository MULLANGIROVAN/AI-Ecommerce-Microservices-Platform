package com.rovan.searchservice.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.function.Function;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.rovan.searchservice.dto.ProductDocument;
import com.rovan.searchservice.dto.SearchPageResponse;
import com.rovan.searchservice.exception.SearchUnavailableException;
import com.rovan.searchservice.service.ProductIndexRepository.SearchCriteria;

import co.elastic.clients.elasticsearch.ElasticsearchClient;
import co.elastic.clients.elasticsearch.core.GetResponse;
import co.elastic.clients.elasticsearch.core.SearchResponse;
import co.elastic.clients.elasticsearch.core.search.Hit;
import co.elastic.clients.elasticsearch.core.search.TotalHits;
import co.elastic.clients.elasticsearch.core.search.TotalHitsRelation;

@ExtendWith(MockitoExtension.class)
class ProductIndexRepositoryTest {

    @Mock
    private ElasticsearchClient client;

    private ProductIndexRepository repository;

    @BeforeEach
    void setUp() {
        repository = new ProductIndexRepository(client);
    }

    private ProductDocument doc(long id, String name) {
        return new ProductDocument(id, name, "desc", 10.0, "cat", "img", 2);
    }

    private SearchResponse<ProductDocument> searchResponse(
            List<Hit<ProductDocument>> hits, long total) {
        return SearchResponse.of(b -> b
                .took(1)
                .timedOut(false)
                .shards(s -> s.total(1).successful(1).failed(0))
                .hits(h -> h
                        .total(TotalHits.of(t -> t.value(total).relation(TotalHitsRelation.Eq)))
                        .hits(hits)));
    }

    @Test
    void searchMapsHitsAndPagination() throws Exception {
        ProductDocument d1 = doc(1, "Phone");
        ProductDocument d2 = doc(2, "Laptop");
        when(client.search(any(co.elastic.clients.elasticsearch.core.SearchRequest.class), eq(ProductDocument.class)))
                .thenAnswer(inv -> searchResponse(List.of(
                        Hit.of(h -> h.id("1").index("products").source(d1)),
                        Hit.of(h -> h.id("2").index("products").source(d2))), 42));

        SearchPageResponse res = repository.searchPage(new SearchCriteria(
                "phone", null, null, null, null, "relevance", "asc", 0, 10));

        assertEquals(2, res.content().size());
        assertEquals("Phone", res.content().get(0).getName());
        assertEquals(42, res.totalElements());
        assertEquals(5, res.totalPages()); // ceil(42/10)
        assertEquals(0, res.page());
        assertEquals(10, res.size());
    }

    @Test
    void searchBuildsQueryWithoutError() throws Exception {
        // Full criteria — proves the bool/filter/sort query constructs.
        when(client.search(any(co.elastic.clients.elasticsearch.core.SearchRequest.class), eq(ProductDocument.class)))
                .thenAnswer(inv -> searchResponse(List.of(), 0));

        repository.searchPage(new SearchCriteria(
                "wireless earbuds", "audio", 10.0, 99.9, true,
                "price", "desc", 1, 20));
        // Reaching here without exception = query built successfully.
    }

    @Test
    void searchWrapsEsFailureAsUnavailable() throws Exception {
        when(client.search(any(co.elastic.clients.elasticsearch.core.SearchRequest.class), eq(ProductDocument.class)))
                .thenThrow(new IOException("connection refused"));

        assertThrows(SearchUnavailableException.class, () ->
                repository.searchPage(new SearchCriteria(
                        null, null, null, null, null, "relevance", "asc", 0, 10)));
    }

    @Test
    void getByIdReturnsSourceWhenFound() throws Exception {
        ProductDocument d = doc(5, "Mouse");
        when(client.get(any(Function.class), eq(ProductDocument.class)))
                .thenAnswer(inv -> GetResponse.of(g -> g
                        .found(true).id("5").index("products").source(d)));

        assertEquals(d, repository.getDocument(5L));
    }

    @Test
    void getByIdReturnsNullWhenMissing() throws Exception {
        when(client.get(any(Function.class), eq(ProductDocument.class)))
                .thenAnswer(inv -> GetResponse.of(g -> g
                        .found(false).id("9").index("products")));

        assertEquals(null, repository.getDocument(9L));
    }

    @Test
    void listIndexedIdsCollectsDocumentIds() throws Exception {
        when(client.search(any(Function.class), eq(ProductDocument.class)))
                .thenAnswer(inv -> searchResponse(List.of(
                        Hit.of(h -> h.id("1").index("products")),
                        Hit.of(h -> h.id("2").index("products")),
                        Hit.of(h -> h.id("not-a-number").index("products"))), 3));

        Set<Long> ids = repository.listIdsSafe();
        assertEquals(Set.of(1L, 2L), ids);
    }

    @Test
    void pingReturnsFalseOnFailure() throws Exception {
        when(client.ping()).thenThrow(new RuntimeException("down"));
        assertFalse(repository.ping());
    }
}
