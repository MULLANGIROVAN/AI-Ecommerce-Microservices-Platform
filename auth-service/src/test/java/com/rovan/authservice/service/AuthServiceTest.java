package com.rovan.authservice.service;

import com.rovan.authservice.dto.LoginRequest;
import com.rovan.authservice.dto.RegisterRequest;
import com.rovan.authservice.entity.AuthUser;
import com.rovan.authservice.exception.EmailAlreadyExistsException;
import com.rovan.authservice.exception.InvalidCredentialsException;
import com.rovan.authservice.exception.TooManyRequestsException;
import com.rovan.authservice.repository.AuthUserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class AuthServiceTest {

    private final Map<String, AuthUser> usersByEmail = new HashMap<>();
    private AuthUserRepository repository;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        repository = (AuthUserRepository) Proxy.newProxyInstance(
                AuthUserRepository.class.getClassLoader(),
                new Class<?>[]{AuthUserRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByEmail" -> Optional.ofNullable(usersByEmail.get((String) args[0]));
                    case "existsByEmail" -> usersByEmail.containsKey((String) args[0]);
                    case "save" -> {
                        AuthUser user = (AuthUser) args[0];
                        usersByEmail.put(user.getEmail(), user);
                        yield user;
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                });

        PasswordEncoder encoder = new PasswordEncoder() {
            @Override
            public String encode(CharSequence rawPassword) {
                return "encoded:" + rawPassword;
            }

            @Override
            public boolean matches(CharSequence rawPassword, String encodedPassword) {
                return ("encoded:" + rawPassword).equals(encodedPassword);
            }
        };

        JwtService jwtService = new JwtService() {
            @Override
            public String generateToken(String email, String role) {
                return "token-for:" + email + ":" + role;
            }
        };

        authService = new AuthService(repository, encoder, jwtService, new LoginRateLimiter());
    }

    private RegisterRequest registerRequest(String email, String password) {
        RegisterRequest request = new RegisterRequest();
        request.setEmail(email);
        request.setPassword(password);
        return request;
    }

    private LoginRequest loginRequest(String email, String password) {
        LoginRequest request = new LoginRequest();
        request.setEmail(email);
        request.setPassword(password);
        return request;
    }

    @Test
    void registerSavesUserWithEncodedPasswordAndUserRole() {
        authService.register(registerRequest("alice@example.com", "password123"));

        AuthUser saved = usersByEmail.get("alice@example.com");
        assertNotNull(saved);
        assertEquals("encoded:password123", saved.getPassword());
        assertEquals("USER", saved.getRole());
    }

    @Test
    void registerDuplicateEmailThrows() {
        authService.register(registerRequest("alice@example.com", "password123"));

        assertThrows(EmailAlreadyExistsException.class,
                () -> authService.register(registerRequest("alice@example.com", "otherpass1")));
    }

    @Test
    void loginReturnsTokenForValidCredentials() {
        authService.register(registerRequest("alice@example.com", "password123"));

        String token = authService.login(loginRequest("alice@example.com", "password123"));

        assertEquals("token-for:alice@example.com:USER", token);
    }

    @Test
    void loginWithWrongPasswordThrows() {
        authService.register(registerRequest("alice@example.com", "password123"));

        assertThrows(InvalidCredentialsException.class,
                () -> authService.login(loginRequest("alice@example.com", "wrongpassword")));
    }

    @Test
    void loginWithUnknownEmailThrows() {
        assertThrows(InvalidCredentialsException.class,
                () -> authService.login(loginRequest("ghost@example.com", "password123")));
    }

    @Test
    void loginLockedAfterRepeatedFailures() {
        authService.register(registerRequest("alice@example.com", "password123"));

        for (int i = 0; i < 5; i++) {
            assertThrows(InvalidCredentialsException.class,
                    () -> authService.login(loginRequest("alice@example.com", "wrongpassword")));
        }

        // Even the CORRECT password is now rejected while locked.
        assertThrows(TooManyRequestsException.class,
                () -> authService.login(loginRequest("alice@example.com", "password123")));
    }

    @Test
    void successfulLoginResetsFailureCounter() {
        authService.register(registerRequest("alice@example.com", "password123"));

        for (int i = 0; i < 4; i++) {
            assertThrows(InvalidCredentialsException.class,
                    () -> authService.login(loginRequest("alice@example.com", "wrongpassword")));
        }

        // Success clears the counter — next failure starts from 1 again.
        assertDoesNotThrow(
                () -> authService.login(loginRequest("alice@example.com", "password123")));

        for (int i = 0; i < 4; i++) {
            assertThrows(InvalidCredentialsException.class,
                    () -> authService.login(loginRequest("alice@example.com", "wrongpassword")));
        }
        // Still not locked (only 4 consecutive failures).
        assertDoesNotThrow(
                () -> authService.login(loginRequest("alice@example.com", "password123")));
    }
}
