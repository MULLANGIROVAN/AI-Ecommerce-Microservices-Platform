package com.rovan.searchservice.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.rovan.searchservice.config.SearchProperties;
import com.rovan.searchservice.dto.ProductDocument;
import com.rovan.searchservice.dto.SearchPageResponse;
import com.rovan.searchservice.service.ProductSearchService;
import com.rovan.searchservice.service.ProductSyncService;

@ExtendWith(MockitoExtension.class)
class SearchControllerTest {

    @Mock
    private ProductSearchService searchService;

    @Mock
    private ProductSyncService syncService;

    private SearchController controller;

    private final SearchProperties properties = new SearchProperties(
            "http://es:9200", "", "http://product:8082", "secret-token", 100, 3000, 5000);

    @BeforeEach
    void setUp() {
        controller = new SearchController(searchService, syncService, properties);
    }

    @Test
    void searchProductsDelegatesParams() {
        when(searchService.search(eq("q"), eq("cat"), eq(1.0), eq(9.0), eq(true),
                eq("price"), eq("desc"), eq(0), eq(10)))
                .thenReturn(new SearchPageResponse(List.of(), 0, 10, 0, 0));

        SearchPageResponse res = controller.searchProducts(
                "q", "cat", 1.0, 9.0, true, "price", "desc", 0, 10);
        assertNotNull(res);
        verify(searchService).search("q", "cat", 1.0, 9.0, true,
                "price", "desc", 0, 10);
    }

    @Test
    void getProductReturns404WhenMissing() {
        when(searchService.getById(7L)).thenReturn(null);
        ResponseEntity<ProductDocument> res = controller.getProduct(7L);
        assertEquals(HttpStatus.NOT_FOUND, res.getStatusCode());
        assertNull(res.getBody());
    }

    @Test
    void getProductReturns200WhenFound() {
        ProductDocument doc = new ProductDocument(7L, "X", "d", 1.0, "c", "i", 1);
        when(searchService.getById(7L)).thenReturn(doc);
        ResponseEntity<ProductDocument> res = controller.getProduct(7L);
        assertEquals(HttpStatus.OK, res.getStatusCode());
        assertEquals(doc, res.getBody());
    }

    @Test
    void syncRejectsMissingToken() {
        ResponseEntity<?> res = controller.syncIndex(null, false);
        assertEquals(HttpStatus.UNAUTHORIZED, res.getStatusCode());
    }

    @Test
    void syncRejectsWrongToken() {
        ResponseEntity<?> res = controller.syncIndex("wrong", false);
        assertEquals(HttpStatus.UNAUTHORIZED, res.getStatusCode());
    }

    @Test
    void syncAcceptsCorrectToken() {
        when(syncService.syncAll(false))
                .thenReturn(new ProductSyncService.SyncResult(5, 1, 5));
        ResponseEntity<?> res = controller.syncIndex("secret-token", false);
        assertEquals(HttpStatus.OK, res.getStatusCode());
        assertNotNull(res.getBody());
    }

    @Test
    void syncFailsClosedWhenTokenUnconfigured() {
        SearchProperties noToken = new SearchProperties(
                "http://es", "", "http://p", "", 100, 3000, 5000);
        SearchController c = new SearchController(searchService, syncService, noToken);
        ResponseEntity<?> res = c.syncIndex("", false);
        assertEquals(HttpStatus.UNAUTHORIZED, res.getStatusCode());
    }

    @Test
    void healthReportsDegradedWhenEsDown() {
        when(searchService.isHealthy()).thenReturn(false);
        ResponseEntity<java.util.Map<String, Object>> res = controller.health(null);
        assertEquals(503, res.getStatusCode().value());
        assertEquals("DEGRADED", res.getBody().get("status"));
        assertEquals("DOWN", res.getBody().get("elasticsearch"));
    }

    @Test
    void healthReportsUpWhenEsReachable() {
        when(searchService.isHealthy()).thenReturn(true);
        ResponseEntity<java.util.Map<String, Object>> res = controller.health(null);
        assertEquals(200, res.getStatusCode().value());
        assertEquals("UP", res.getBody().get("elasticsearch"));
    }
}
