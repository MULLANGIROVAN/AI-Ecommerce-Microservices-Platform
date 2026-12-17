package com.rovan.searchservice.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import com.rovan.searchservice.config.SearchProperties;
import com.rovan.searchservice.dto.ProductPageDto;
import com.rovan.searchservice.exception.SearchUnavailableException;

import com.sun.net.httpserver.HttpServer;

class ProductClientTest {

    private HttpServer server;

    private void startServer(String jsonResponse, int status) throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/products", exchange -> {
            byte[] body = jsonResponse.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, body.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(body);
            }
        });
        server.start();
    }

    @AfterEach
    void tearDown() {
        if (server != null) {
            server.stop(0);
        }
    }

    private ProductClient clientFor(int port) {
        SearchProperties props = new SearchProperties(
                "http://localhost:9200", "", "http://127.0.0.1:" + port,
                "tok", 100, 2000, 2000);
        return new ProductClient(props);
    }

    @Test
    void fetchPageParsesProductServicePage() throws Exception {
        String json = """
                {"content":[{"id":1,"name":"Phone","description":"d",
                "price":199.99,"category":"electronics","imageUrl":"http://i",
                "stockQuantity":5}],
                "number":0,"size":100,"totalElements":1,"totalPages":1,
                "first":true,"last":true,"empty":false}
                """;
        startServer(json, 200);
        int port = server.getAddress().getPort();

        ProductPageDto page = clientFor(port).fetchPage(0, 100);

        assertEquals(1, page.content().size());
        assertEquals(1L, page.content().get(0).id());
        assertEquals("Phone", page.content().get(0).name());
        assertEquals(1, page.totalPages());
    }

    @Test
    void fetchPagePropagatesQueryParams() throws Exception {
        String json = """
                {"content":[],"number":0,"size":100,"totalElements":0,
                "totalPages":0,"first":true,"last":true,"empty":true}
                """;
        final String[] seenQuery = new String[1];
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/products", exchange -> {
            seenQuery[0] = exchange.getRequestURI().getQuery();
            byte[] body = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(body);
            }
        });
        server.start();

        clientFor(server.getAddress().getPort()).fetchPage(2, 50);

        org.junit.jupiter.api.Assertions.assertTrue(
                seenQuery[0].contains("page=2") && seenQuery[0].contains("size=50"),
                "expected page/size params, got: " + seenQuery[0]);
    }

    @Test
    void fetchPageThrowsOnConnectionRefused() {
        // Nothing listening on this port.
        ProductClient client = clientFor(1);
        assertThrows(SearchUnavailableException.class, () -> client.fetchPage(0, 100));
    }

    @Test
    void fetchPageThrowsOnServerError() throws Exception {
        startServer("{\"message\":\"boom\"}", 500);
        ProductClient client = clientFor(server.getAddress().getPort());
        assertThrows(SearchUnavailableException.class, () -> client.fetchPage(0, 100));
    }
}
