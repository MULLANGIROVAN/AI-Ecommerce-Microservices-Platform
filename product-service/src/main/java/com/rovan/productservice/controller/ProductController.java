package com.rovan.productservice.controller;

import com.rovan.productservice.dto.ProductRequest;
import com.rovan.productservice.dto.ProductResponse;
import com.rovan.productservice.service.ProductService;

import jakarta.validation.Valid;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/products")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    // Create a product
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProductResponse createProduct(
            @Valid @RequestBody ProductRequest request) {

        return productService.createProduct(request);
    }

    // Get all products with pagination and sorting
    @GetMapping
    public Page<ProductResponse> getAllProducts(
            @PageableDefault(
                    size = 10,
                    sort = "id",
                    direction = Sort.Direction.ASC
            ) Pageable pageable) {

        return productService.getAllProducts(pageable);
    }

    // Search products by name
    @GetMapping("/search")
    public List<ProductResponse> searchProducts(
            @RequestParam String name) {

        return productService.searchProductsByName(name);
    }

    // Get products by category
    @GetMapping("/category/{category}")
    public List<ProductResponse> getProductsByCategory(
            @PathVariable String category) {

        return productService.getProductsByCategory(category);
    }

    // Get a product by ID
    @GetMapping("/{id}")
    public ProductResponse getProductById(
            @PathVariable Long id) {

        return productService.getProductById(id);
    }

    // Update a product
    @PutMapping("/{id}")
    public ProductResponse updateProduct(
            @PathVariable Long id,
            @Valid @RequestBody ProductRequest request) {

        return productService.updateProduct(id, request);
    }

    // Update stock quantity
    @PatchMapping("/{id}/stock")
    public ProductResponse updateStock(
            @PathVariable Long id,
            @RequestParam Integer quantity) {

        return productService.updateStock(id, quantity);
    }

    // Reserve stock for an order (called by order-service with the
    // customer's JWT; any authenticated role may reserve for purchase)
    @PostMapping("/{id}/reserve")
    public ProductResponse reserveStock(
            @PathVariable Long id,
            @RequestParam Integer quantity) {

        return productService.reserveStock(id, quantity);
    }

    // Release previously reserved stock (order cancellation)
    @PostMapping("/{id}/release")
    public ProductResponse releaseStock(
            @PathVariable Long id,
            @RequestParam Integer quantity) {

        return productService.releaseStock(id, quantity);
    }

    // Delete a product
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteProduct(@PathVariable Long id) {

        productService.deleteProduct(id);
    }
}

