package com.studenttracker.backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.studenttracker.backend.entity.User;
import com.studenttracker.backend.entity.UserRole;
import com.studenttracker.backend.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.env.Environment;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private Environment environment;

    @Test
    void signsAndVerifiesTokensUsingConfiguredSecret() {
        when(environment.getActiveProfiles()).thenReturn(new String[0]);
        User user = new User();
        user.setId(5L);
        user.setUsername("student");
        user.setEmail("student@example.test");
        user.setRole(UserRole.STUDENT);
        when(userRepository.findById(5L)).thenReturn(Optional.of(user));

        UserService userService = new UserService(
                userRepository,
                new ObjectMapper(),
                environment,
                "test-secret-with-more-than-thirty-two-characters");

        String token = userService.generateToken(user);

        assertEquals(Optional.of(user), userService.verifyToken(token));
    }

    @Test
    void refusesTheLocalTokenSecretInProduction() {
        when(environment.getActiveProfiles()).thenReturn(new String[] {"prod"});

        assertThrows(IllegalStateException.class, () -> new UserService(
                userRepository,
                new ObjectMapper(),
                environment,
                "ai-sgt-local-development-secret-change-before-production"));
    }

    @Test
    void refusesShortTokenSecrets() {
        assertThrows(IllegalStateException.class, () -> new UserService(
                userRepository,
                new ObjectMapper(),
                environment,
                "too-short"));
    }
}
