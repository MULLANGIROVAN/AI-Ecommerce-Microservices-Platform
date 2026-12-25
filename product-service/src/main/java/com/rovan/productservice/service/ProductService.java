package com.rovan.productservice.service;

import com.rovan.productservice.dto.ProductRequest;
import com.rovan.productservice.dto.ProductResponse;
import com.rovan.productservice.entity.Product;
import com.rovan.productservice.exception.InsufficientStockException;
import com.rovan.productservice.exception.ResourceNotFoundException;
import com.rovan.productservice.repository.ProductRepository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class ProductService {


    private final ProductRepository productRepository;

    public ProductService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    public ProductResponse createProduct(ProductRequest request) {
        Product product = new Product();

        product.setName(request.getName());
        product.setDescription(request.getDescription());
        product.setPrice(request.getPrice());
        product.setStockQuantity(request.getStockQuantity());
        product.setCategory(request.getCategory());
        product.setImageUrl(request.getImageUrl());

        Product savedProduct = productRepository.save(product);

        return mapToResponse(savedProduct);
    }

    public Page<ProductResponse> getAllProducts(Pageable pageable) {
        return productRepository.findAll(pageable)
                .map(this::mapToResponse);
    }

    public List<ProductResponse> getAllProducts() {
        return productRepository.findAll()
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    public ProductResponse getProductById(Long id) {
        Product product = findProductById(id);
        return mapToResponse(product);
    }

    public ProductResponse updateProduct(Long id, ProductRequest request) {
        Product existingProduct = findProductById(id);

        existingProduct.setName(request.getName());
        existingProduct.setDescription(request.getDescription());
        existingProduct.setPrice(request.getPrice());
        existingProduct.setStockQuantity(request.getStockQuantity());
        existingProduct.setCategory(request.getCategory());
        existingProduct.setImageUrl(request.getImageUrl());

        Product savedProduct = productRepository.save(existingProduct);

        return mapToResponse(savedProduct);
    }

    public void deleteProduct(Long id) {
        Product product = findProductById(id);
        productRepository.delete(product);
    }

    public List<ProductResponse> searchProductsByName(String name) {
        return productRepository.findByNameContainingIgnoreCase(name)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    public List<ProductResponse> getProductsByCategory(String category) {
        return productRepository.findByCategoryIgnoreCase(category)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    // Admin absolute-set: overwrites stockQuantity unconditionally, so it
    // can clobber units currently reserved by in-flight orders. Intended
    // for catalog correction, not for decrementing stock — order flows
    // must use reserve/release instead.
    public ProductResponse updateStock(Long id, Integer quantity) {
        if (quantity == null || quantity < 0) {
            throw new IllegalArgumentException(
                    "Stock quantity cannot be negative"
            );
        }

        Product product = findProductById(id);
        product.setStockQuantity(quantity);

        Product savedProduct = productRepository.save(product);

        return mapToResponse(savedProduct);
    }

    // Atomically reserve stock for an order. Returns the updated product.
    @Transactional
    public ProductResponse reserveStock(Long id, Integer quantity) {
        validateQuantity(quantity);
        findProductById(id); // 404 if product doesn't exist

        int updated = productRepository.decrementStock(id, quantity);
        if (updated == 0) {
            throw new InsufficientStockException(
                    "Insufficient stock for product id: " + id);
        }

        return mapToResponse(findProductById(id));
    }

    // Release previously reserved stock (e.g. on order cancellation).
    @Transactional
    public ProductResponse releaseStock(Long id, Integer quantity) {
        validateQuantity(quantity);
        findProductById(id);

        productRepository.incrementStock(id, quantity);

        return mapToResponse(findProductById(id));
    }

    private void validateQuantity(Integer quantity) {
        if (quantity == null || quantity <= 0) {
            throw new IllegalArgumentException(
                    "Quantity must be a positive integer");
        }
    }

    private Product findProductById(Long id) {
        return productRepository.findById(id)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Product not found with id: " + id
                        )
                );
    }

    private ProductResponse mapToResponse(Product product) {
        return new ProductResponse(
                product.getId(),
                product.getName(),
                product.getDescription(),
                product.getPrice(),
                product.getCategory(),
                product.getImageUrl(),
                product.getStockQuantity(),
                product.getRatingAvg(),
                product.getRatingCount()
        );
    }


}
