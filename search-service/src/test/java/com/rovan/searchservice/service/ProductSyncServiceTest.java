package com.rovan.searchservice.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.rovan.searchservice.config.SearchProperties;
import com.rovan.searchservice.dto.ProductDocument;
import com.rovan.searchservice.dto.ProductPageDto;
import com.rovan.searchservice.exception.SearchUnavailableException;
import com.rovan.searchservice.exception.SyncInProgressException;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

@ExtendWith(MockitoExtension.class)
class ProductSyncServiceTest {

    @Mock
    private ProductClient productClient;

    @Mock
    private ProductIndexRepository indexRepository;

    private ProductSyncService service;

    private final SearchProperties properties = new SearchProperties(
            "http://es:9200", "", "http://product:8082", "tok", 100, 3000, 5000);

    @BeforeEach
    void setUp() {
        service = new ProductSyncService(productClient, indexRepository, properties);
        lenient().when(indexRepository.indexAllSafe(anyList()))
                .thenAnswer(inv -> ((List<?>) inv.getArgument(0)).size());
    }

    private ProductPageDto.ProductDto dto(long id, String name) {
        return new ProductPageDto.ProductDto(id, name, "desc",
                new BigDecimal("99.99"), "cat", "http://img", 3);
    }

    private ProductPageDto page(List<ProductPageDto.ProductDto> content,
                                int number, int totalPages, long total) {
        return new ProductPageDto(content, number, 100, total, totalPages);
    }

    @Test
    void syncIndexesAllPagesAndDeletesStale() {
        when(productClient.fetchPage(0, 100))
                .thenReturn(page(List.of(dto(1, "A"), dto(2, "B")), 0, 2, 3));
        when(productClient.fetchPage(1, 100))
                .thenReturn(page(List.of(dto(3, "C")), 1, 2, 3));
        when(indexRepository.listIdsSafe()).thenReturn(Set.of(1L, 2L, 3L, 99L));

        ProductSyncService.SyncResult result = service.syncAll();

        assertEquals(3, result.indexed());
        assertEquals(1, result.deleted()); // id 99 no longer upstream
        assertEquals(3, result.totalProducts());
        verify(indexRepository).indexAllSafe(anyList());
        verify(indexRepository).deleteSafe(99L);
        verify(indexRepository, never()).deleteSafe(1L);
    }

    @Test
    void syncIsIdempotentAcrossRuns() {
        // Second run: same upstream data, index already has exactly those ids.
        when(productClient.fetchPage(0, 100))
                .thenReturn(page(List.of(dto(1, "A")), 0, 1, 1));
        when(indexRepository.listIdsSafe()).thenReturn(Set.of(1L));

        ProductSyncService.SyncResult result = service.syncAll();
        assertEquals(1, result.indexed());
        assertEquals(0, result.deleted());
        verify(indexRepository, never()).deleteSafe(any());
    }

    @Test
    void syncHandlesProductUpdates() {
        // Product 1 updated upstream (new price) — upsert overwrites same _id.
        when(productClient.fetchPage(0, 100))
                .thenReturn(page(List.of(
                        new ProductPageDto.ProductDto(1L, "A v2", "new desc",
                                new BigDecimal("149.00"), "cat", "http://img2", 7)), 0, 1, 1));
        when(indexRepository.listIdsSafe()).thenReturn(Set.of(1L));

        service.syncAll();
        verify(indexRepository).indexAllSafe(anyList());
        verify(indexRepository, never()).deleteSafe(any());
    }

    @Test
    void syncHandlesEmptyCatalog() {
        when(productClient.fetchPage(0, 100))
                .thenReturn(page(List.of(), 0, 0, 0));
        when(indexRepository.listIdsSafe()).thenReturn(Set.of(5L, 6L));

        // Empty upstream + non-empty index requires explicit force.
        ProductSyncService.SyncResult guarded = service.syncAll();
        assertEquals(0, guarded.deleted());
        verify(indexRepository, never()).deleteSafe(any());

        ProductSyncService.SyncResult result = service.syncAll(true);
        assertEquals(0, result.indexed());
        assertEquals(2, result.deleted()); // everything upstream gone
    }

    @Test
    void emptyUpstreamDoesNotWipeIndexWithoutForce() {
        when(productClient.fetchPage(0, 100))
                .thenReturn(page(List.of(), 0, 0, 0));
        when(indexRepository.listIdsSafe()).thenReturn(Set.of(5L, 6L));

        ProductSyncService.SyncResult result = service.syncAll();
        assertEquals(0, result.indexed());
        assertEquals(0, result.deleted());
        verify(indexRepository, never()).deleteSafe(any());
    }

    @Test
    void syncSkipsNullAndDuplicateIds() {
        when(productClient.fetchPage(0, 100))
                .thenReturn(page(List.of(
                        dto(1, "A"),
                        new ProductPageDto.ProductDto(null, "no-id", "", null, "c", "", 0),
                        dto(1, "A-dup")), 0, 1, 3));
        when(indexRepository.listIdsSafe()).thenReturn(Set.of(1L));

        ProductSyncService.SyncResult result = service.syncAll();
        assertEquals(1, result.indexed()); // null id skipped, dup id deduped
    }

    @Test
    void syncAbortsWhenCatalogChangesMidFetch() {
        // totalElements differs between first and last page → pages may have
        // shifted; syncing on incomplete seenIds could delete valid docs.
        when(productClient.fetchPage(0, 100))
                .thenReturn(page(List.of(dto(1, "A")), 0, 2, 3));
        when(productClient.fetchPage(1, 100))
                .thenReturn(page(List.of(dto(2, "B")), 1, 2, 4));

        assertThrows(SearchUnavailableException.class, () -> service.syncAll());
        verify(indexRepository, never()).indexAllSafe(anyList());
        verify(indexRepository, never()).listIdsSafe();
    }

    @Test
    void syncPropagatesProductServiceFailure() {
        when(productClient.fetchPage(0, 100))
                .thenThrow(new SearchUnavailableException("down", new RuntimeException()));
        assertThrows(SearchUnavailableException.class, () -> service.syncAll());
    }

    @Test
    void concurrentSyncIsRejected() throws Exception {
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        when(productClient.fetchPage(0, 100)).thenAnswer(inv -> {
            entered.countDown();
            release.await(5, TimeUnit.SECONDS);
            return page(List.of(), 0, 0, 0);
        });
        when(indexRepository.listIdsSafe()).thenReturn(Set.of());

        Thread first = new Thread(() -> service.syncAll());
        first.start();
        assertTrue(entered.await(5, TimeUnit.SECONDS));

        // Second sync while the first holds the lock must be rejected.
        assertThrows(SyncInProgressException.class, () -> service.syncAll());

        release.countDown();
        first.join(5000);
    }

    @Test
    void syncPropagatesIndexFailure() {
        when(productClient.fetchPage(0, 100))
                .thenReturn(page(List.of(dto(1, "A")), 0, 1, 1));
        org.mockito.Mockito.doThrow(new SearchUnavailableException("es down", new RuntimeException()))
                .when(indexRepository).indexAllSafe(anyList());
        assertThrows(SearchUnavailableException.class, () -> service.syncAll());
    }
}
