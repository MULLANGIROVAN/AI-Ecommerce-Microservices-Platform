package com.rovan.authservice.service;

import com.rovan.authservice.dto.LoginRequest;
import com.rovan.authservice.dto.RegisterRequest;
import com.rovan.authservice.entity.AuthUser;
import com.rovan.authservice.exception.EmailAlreadyExistsException;
import com.rovan.authservice.exception.InvalidCredentialsException;
import com.rovan.authservice.repository.AuthUserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.Locale;

@Service
public class AuthService {

    private final AuthUserRepository authUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginRateLimiter loginRateLimiter;

    public AuthService(AuthUserRepository authUserRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       LoginRateLimiter loginRateLimiter) {
        this.authUserRepository = authUserRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.loginRateLimiter = loginRateLimiter;
    }

    // Emails are stored and compared lowercase everywhere downstream
    // (JWT sub, order userEmail, notification dedup) — normalize once at
    // the boundary so "Alice@x.com" and "alice@x.com" are the same user.
    private static String normalizeEmail(String email) {
        return email == null ? null : email.trim().toLowerCase(Locale.ROOT);
    }

    public void register(RegisterRequest request) {

        String email = normalizeEmail(request.getEmail());

        if (authUserRepository.existsByEmail(email)) {
            throw new EmailAlreadyExistsException("Email already registered");
        }

        String encodedPassword =
                passwordEncoder.encode(request.getPassword());

        AuthUser user = new AuthUser(
                email,
                encodedPassword,
                "USER"
        );

        authUserRepository.save(user);
    }

    public String login(LoginRequest request) {

        String email = normalizeEmail(request.getEmail());
        String rateLimitKey = email;
        loginRateLimiter.checkAllowed(rateLimitKey);

        try {
            AuthUser user = authUserRepository
                    .findByEmail(email)
                    .orElseThrow(() ->
                            new InvalidCredentialsException("Invalid email or password"));

            if (!passwordEncoder.matches(
                    request.getPassword(),
                    user.getPassword())) {

                throw new InvalidCredentialsException("Invalid email or password");
            }

            String token = jwtService.generateToken(
                    user.getEmail(),
                    user.getRole()
            );
            loginRateLimiter.onSuccess(rateLimitKey);
            return token;
        } catch (InvalidCredentialsException e) {
            loginRateLimiter.onFailure(rateLimitKey);
            throw e;
        }
    }
}