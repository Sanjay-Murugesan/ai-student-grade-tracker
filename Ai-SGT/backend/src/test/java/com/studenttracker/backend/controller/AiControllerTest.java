package com.studenttracker.backend.controller;

import com.studenttracker.backend.entity.Student;
import com.studenttracker.backend.entity.User;
import com.studenttracker.backend.entity.UserRole;
import com.studenttracker.backend.service.AiService;
import com.studenttracker.backend.service.AttendanceService;
import com.studenttracker.backend.service.GradeService;
import com.studenttracker.backend.service.StudentService;
import com.studenttracker.backend.service.SubmissionService;
import com.studenttracker.backend.service.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AiControllerTest {

    @Mock
    private GradeService gradeService;

    @Mock
    private AiService aiService;

    @Mock
    private AttendanceService attendanceService;

    @Mock
    private SubmissionService submissionService;

    @Mock
    private StudentService studentService;

    @Mock
    private UserService userService;

    private AiController aiController;

    @BeforeEach
    void setUp() {
        aiController = new AiController(
                gradeService,
                aiService,
                attendanceService,
                submissionService,
                studentService,
                userService);
    }

    @Test
    void rejectsUnauthenticatedPredictionAndInsightRequests() {
        assertEquals(HttpStatus.UNAUTHORIZED, aiController.predict(null, 16L).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, aiController.insights(null, 16L).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, aiController.getSaved(null, 16L).getStatusCode());
        assertEquals(
                HttpStatus.UNAUTHORIZED,
                aiController.predictFromPayload(null, Map.of("studentId", 16)).getStatusCode());

        verifyNoInteractions(gradeService, aiService, attendanceService, submissionService, studentService);
    }

    @Test
    void studentsCannotReadOrPredictForAnotherStudent() {
        User user = user(41L, UserRole.STUDENT);
        when(userService.getUserFromAuthorizationHeader("Bearer student-token"))
                .thenReturn(Optional.of(user));
        when(studentService.getByUserId(41L)).thenReturn(Optional.of(student(16L)));

        assertEquals(
                HttpStatus.FORBIDDEN,
                aiController.predict("Bearer student-token", 17L).getStatusCode());
        assertEquals(
                HttpStatus.FORBIDDEN,
                aiController.insights("Bearer student-token", 17L).getStatusCode());
        assertEquals(
                HttpStatus.FORBIDDEN,
                aiController.getSaved("Bearer student-token", 17L).getStatusCode());
        assertEquals(
                HttpStatus.FORBIDDEN,
                aiController.predictFromPayload(
                        "Bearer student-token",
                        Map.of("studentId", 17, "previousMarks", List.of(80)))
                        .getStatusCode());

        verifyNoInteractions(gradeService, aiService, attendanceService, submissionService);
    }

    @Test
    void studentsCanViewTheirOwnInsightsAndInstructorsCanViewAnyStudent() {
        User studentUser = user(41L, UserRole.STUDENT);
        when(userService.getUserFromAuthorizationHeader("Bearer student-token"))
                .thenReturn(Optional.of(studentUser));
        when(studentService.getByUserId(41L)).thenReturn(Optional.of(student(16L)));
        when(gradeService.getByStudent(16L)).thenReturn(List.of());
        when(attendanceService.getByStudent(16L)).thenReturn(List.of());
        when(submissionService.getSubmissionsByStudentId(16L)).thenReturn(List.of());

        ResponseEntity<?> ownInsights = aiController.insights("Bearer student-token", 16L);

        assertEquals(HttpStatus.OK, ownInsights.getStatusCode());

        User instructor = user(52L, UserRole.INSTRUCTOR);
        when(userService.getUserFromAuthorizationHeader("Bearer instructor-token"))
                .thenReturn(Optional.of(instructor));
        when(gradeService.getByStudent(99L)).thenReturn(List.of());
        when(attendanceService.getByStudent(99L)).thenReturn(List.of());
        when(submissionService.getSubmissionsByStudentId(99L)).thenReturn(List.of());

        ResponseEntity<?> studentInsights = aiController.insights("Bearer instructor-token", 99L);

        assertEquals(HttpStatus.OK, studentInsights.getStatusCode());
        verify(studentService).getByUserId(41L);
    }

    @Test
    void rejectsInvalidStudentIdsInPayload() {
        when(userService.getUserFromAuthorizationHeader("Bearer instructor-token"))
                .thenReturn(Optional.of(user(52L, UserRole.INSTRUCTOR)));

        ResponseEntity<?> response = aiController.predictFromPayload(
                "Bearer instructor-token",
                Map.of("studentId", "not-a-number"));

        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        verifyNoInteractions(gradeService, aiService, attendanceService, submissionService, studentService);
    }

    private User user(Long userId, UserRole role) {
        User user = new User();
        user.setId(userId);
        user.setRole(role);
        return user;
    }

    private Student student(Long studentId) {
        Student student = new Student();
        student.setStudentId(studentId);
        return student;
    }
}
