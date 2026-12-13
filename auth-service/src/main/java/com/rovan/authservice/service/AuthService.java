package com.rovan.authservice.service;

import com.rovan.authservice.dto.LoginRequest;
import com.rovan.authservice.dto.RegisterRequest;
import com.rovan.authservice.entity.AuthUser;
import com.rovan.authservice.exception.EmailAlreadyExistsException;
import com.rovan.authservice.exception.InvalidCredentialsException;
import com.rovan.authservice.repository.AuthUserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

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

    public void register(RegisterRequest request) {

        if (authUserRepository.existsByEmail(request.getEmail())) {
            throw new EmailAlreadyExistsException("Email already registered");
        }

        String encodedPassword =
                passwordEncoder.encode(request.getPassword());

        AuthUser user = new AuthUser(
                request.getEmail(),
                encodedPassword,
                "USER"
        );

        authUserRepository.save(user);
    }

    public String login(LoginRequest request) {

        String rateLimitKey = request.getEmail().toLowerCase();
        loginRateLimiter.checkAllowed(rateLimitKey);

        try {
            AuthUser user = authUserRepository
                    .findByEmail(request.getEmail())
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