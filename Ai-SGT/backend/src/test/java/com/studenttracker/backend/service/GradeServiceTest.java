package com.studenttracker.backend.service;

import com.studenttracker.backend.entity.Grade;
import com.studenttracker.backend.repository.CourseRepository;
import com.studenttracker.backend.repository.GradeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GradeServiceTest {

    @Mock
    private GradeRepository gradeRepository;

    @Mock
    private CourseRepository courseRepository;

    private GradeService gradeService;

    @BeforeEach
    void setUp() {
        gradeService = new GradeService(gradeRepository, courseRepository);
    }

    @Test
    void calculatesFinalMarksAsSumOfComponentsAndGradePoints() {
        when(gradeRepository.save(any(Grade.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Grade grade = new Grade();
        grade.setStudentId(16L);
        grade.setInternalMarks(24.0);
        grade.setSemesterMarks(45.0);
        grade.setAssignmentMarks(20.0);

        Grade saved = gradeService.save(grade);

        assertEquals(89.0, saved.getMarks(), 0.001);
        assertEquals(89.0, saved.getScore(), 0.001);
        assertEquals("A+", saved.getGrade());
        assertEquals(9.0, saved.getGradePoints(), 0.001);
    }

    @Test
    void rejectsMarksAboveTheirComponentMaximums() {
        Grade grade = new Grade();
        grade.setInternalMarks(31.0);
        grade.setSemesterMarks(50.0);
        grade.setAssignmentMarks(20.0);

        assertThrows(ResponseStatusException.class, () -> gradeService.save(grade));

        grade.setInternalMarks(30.0);
        grade.setSemesterMarks(51.0);
        assertThrows(ResponseStatusException.class, () -> gradeService.save(grade));

        grade.setSemesterMarks(50.0);
        grade.setAssignmentMarks(21.0);
        assertThrows(ResponseStatusException.class, () -> gradeService.save(grade));
    }
}
