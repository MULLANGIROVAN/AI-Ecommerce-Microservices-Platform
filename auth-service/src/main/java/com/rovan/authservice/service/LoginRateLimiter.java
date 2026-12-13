package com.rovan.authservice.service;

import com.rovan.authservice.exception.TooManyRequestsException;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

// In-memory brute-force protection for login: after MAX_FAILURES failed
// attempts for an email, further logins are rejected for LOCK_DURATION.
// A successful login or an expired lock resets the counter.
// NOTE: per-instance state — in a multi-instance deployment this should
// move to Redis; for single-instance dev it is sufficient.
@Component
public class LoginRateLimiter {

    private static final int MAX_FAILURES = 5;
    private static final Duration LOCK_DURATION = Duration.ofMinutes(15);

    private record AttemptState(int failures, Instant lockedUntil) {
    }

    private final ConcurrentHashMap<String, AttemptState> attempts = new ConcurrentHashMap<>();

    public void checkAllowed(String email) {
        AttemptState state = attempts.get(email);
        if (state == null || state.lockedUntil() == null) {
            return;
        }
        if (Instant.now().isBefore(state.lockedUntil())) {
            throw new TooManyRequestsException(
                    "Too many failed login attempts. Try again later.");
        }
        // Lock expired: reset so the user gets a fresh set of attempts.
        attempts.remove(email, state);
    }

    public void onFailure(String email) {
        attempts.compute(email, (key, state) -> {
            int failures = (state == null) ? 1 : state.failures() + 1;
            Instant lockedUntil = failures >= MAX_FAILURES
                    ? Instant.now().plus(LOCK_DURATION)
                    : null;
            return new AttemptState(failures, lockedUntil);
        });
    }

    public void onSuccess(String email) {
        attempts.remove(email);
    }
}
