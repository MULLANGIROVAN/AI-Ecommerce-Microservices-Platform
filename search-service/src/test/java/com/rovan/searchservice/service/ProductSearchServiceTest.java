package com.rovan.searchservice.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.rovan.searchservice.dto.ProductDocument;
import com.rovan.searchservice.dto.SearchPageResponse;
import com.rovan.searchservice.service.ProductIndexRepository.SearchCriteria;
import com.rovan.searchservice.service.ProductIndexRepository.SearchResult;

@ExtendWith(MockitoExtension.class)
class ProductSearchServiceTest {

    @Mock
    private ProductIndexRepository indexRepository;

    private ProductSearchService service;

    @BeforeEach
    void setUp() {
        service = new ProductSearchService(indexRepository);
    }

    private SearchResult resultOf(List<ProductDocument> docs, long total) {
        return new SearchResult(docs, 0, 10, total, 1);
    }

    @Test
    void searchPassesCriteriaToRepository() {
        when(indexRepository.searchPage(any(SearchCriteria.class)))
                .thenReturn(new SearchPageResponse(List.of(), 0, 10, 0, 0));

        service.search("laptop", "electronics", 100.0, 500.0, true,
                "price", "desc", 0, 10);

        org.mockito.ArgumentCaptor<SearchCriteria> captor =
                org.mockito.ArgumentCaptor.forClass(SearchCriteria.class);
        verify(indexRepository).searchPage(captor.capture());
        SearchCriteria c = captor.getValue();
        assertEquals("laptop", c.q());
        assertEquals("electronics", c.category());
        assertEquals(100.0, c.minPrice());
        assertEquals(500.0, c.maxPrice());
        assertEquals(true, c.inStock());
        assertEquals("price", c.sortBy());
        assertEquals("desc", c.sortDirection());
        assertEquals(0, c.page());
        assertEquals(10, c.size());
    }

    @Test
    void searchDefaultsToRelevanceAndAsc() {
        when(indexRepository.searchPage(any(SearchCriteria.class)))
                .thenReturn(new SearchPageResponse(List.of(), 2, 5, 0, 0));

        service.search(null, null, null, null, null, null, null, 2, 5);

        org.mockito.ArgumentCaptor<SearchCriteria> captor =
                org.mockito.ArgumentCaptor.forClass(SearchCriteria.class);
        verify(indexRepository).searchPage(captor.capture());
        assertEquals("relevance", captor.getValue().sortBy());
        assertEquals("asc", captor.getValue().sortDirection());
    }

    @Test
    void emptyResultsReturnEmptyPage() {
        when(indexRepository.searchPage(any(SearchCriteria.class)))
                .thenReturn(new SearchPageResponse(List.of(), 0, 10, 0, 0));
        SearchPageResponse res = service.search("nothing", null, null, null,
                null, null, null, 0, 10);
        assertEquals(0, res.totalElements());
        assertEquals(0, res.content().size());
    }

    @Test
    void rejectsNegativePage() {
        assertThrows(IllegalArgumentException.class,
                () -> service.search(null, null, null, null, null, null, null, -1, 10));
    }

    @Test
    void rejectsOversizedPage() {
        assertThrows(IllegalArgumentException.class,
                () -> service.search(null, null, null, null, null, null, null, 0, 101));
        assertThrows(IllegalArgumentException.class,
                () -> service.search(null, null, null, null, null, null, null, 0, 0));
    }

    @Test
    void rejectsPaginationBeyondResultWindow() {
        // from+size must stay within ES max_result_window (10000).
        assertThrows(IllegalArgumentException.class,
                () -> service.search(null, null, null, null, null, null, null, 101, 100));
        // Boundary: page 99 * 100 + 100 = 10000 — still allowed.
        service.search(null, null, null, null, null, null, null, 99, 100);
    }

    @Test
    void rejectsInvertedPriceRange() {
        assertThrows(IllegalArgumentException.class,
                () -> service.search(null, null, 500.0, 100.0, null, null, null, 0, 10));
    }

    @Test
    void rejectsNegativePrice() {
        assertThrows(IllegalArgumentException.class,
                () -> service.search(null, null, -5.0, null, null, null, null, 0, 10));
    }

    @Test
    void rejectsInvalidSortField() {
        assertThrows(IllegalArgumentException.class,
                () -> service.search(null, null, null, null, null, "price;drop", null, 0, 10));
    }

    @Test
    void rejectsInvalidSortDirection() {
        assertThrows(IllegalArgumentException.class,
                () -> service.search(null, null, null, null, null, null, "sideways", 0, 10));
    }

    @Test
    void getByIdReturnsDocumentOrNull() {
        ProductDocument doc = new ProductDocument(1L, "Phone", "desc", 199.0,
                "electronics", "http://img", 5);
        when(indexRepository.getDocument(1L)).thenReturn(doc);
        when(indexRepository.getDocument(99L)).thenReturn(null);

        assertEquals(doc, service.getById(1L));
        assertEquals(null, service.getById(99L));
    }
}
