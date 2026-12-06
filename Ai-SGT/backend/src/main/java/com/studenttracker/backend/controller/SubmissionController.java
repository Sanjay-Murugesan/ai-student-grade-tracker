package com.studenttracker.backend.controller;

import com.studenttracker.backend.entity.Submission;
import com.studenttracker.backend.entity.Student;
import com.studenttracker.backend.entity.User;
import com.studenttracker.backend.entity.UserRole;
import com.studenttracker.backend.service.StudentService;
import com.studenttracker.backend.service.SubmissionFileStorageService;
import com.studenttracker.backend.service.SubmissionService;
import com.studenttracker.backend.service.UserService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1/submissions")
@CrossOrigin("*")
public class SubmissionController {

    private static final Logger logger = LoggerFactory.getLogger(SubmissionController.class);

    private final SubmissionService submissionService;
    private final StudentService studentService;
    private final UserService userService;
    private final SubmissionFileStorageService fileStorageService;

    public SubmissionController(
            SubmissionService submissionService,
            StudentService studentService,
            UserService userService,
            SubmissionFileStorageService fileStorageService) {

        this.submissionService = submissionService;
        this.studentService = studentService;
        this.userService = userService;
        this.fileStorageService = fileStorageService;
    }

    // Student creates submission
    @PostMapping
    public ResponseEntity<?> createSubmission(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Submission submission) {

        Optional<User> user = userService.getUserFromAuthorizationHeader(authorization);

        if (user.isEmpty()) {
            return unauthorized();
        }

        if (user.get().getRole() == UserRole.STUDENT &&
                !ownsStudent(user.get(), submission.getStudentId())) {
            return forbidden("Students can only submit their own assignments");
        }

        try {
            Submission createdSubmission = submissionService.createSubmission(submission);
            return ResponseEntity.ok(createdSubmission);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadSubmission(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestParam("studentId") Long studentId,
            @RequestParam("assignmentId") Long assignmentId,
            @RequestParam("file") MultipartFile file) {

        Optional<User> user = userService.getUserFromAuthorizationHeader(authorization);
        if (user.isEmpty()) {
            return unauthorized();
        }
        if (user.get().getRole() != UserRole.STUDENT) {
            return forbidden("Only students can upload assignment files");
        }
        if (!ownsStudent(user.get(), studentId)) {
            return forbidden("Students can only submit their own assignments");
        }
        if (submissionService.getSubmissionByStudentAndAssignment(studentId, assignmentId).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Student already submitted this assignment"));
        }

        SubmissionFileStorageService.StoredSubmissionFile storedFile = null;
        try {
            storedFile = fileStorageService.store(file);
            Submission submission = new Submission();
            submission.setStudentId(studentId);
            submission.setAssignmentId(assignmentId);
            submission.setFilePath(storedFile.storedFileName());
            submission.setOriginalFileName(storedFile.originalFileName());
            submission.setStatus("SUBMITTED");
            return ResponseEntity.ok(submissionService.createSubmission(submission));
        } catch (IllegalArgumentException exception) {
            cleanupUpload(storedFile, exception);
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        } catch (IllegalStateException exception) {
            cleanupUpload(storedFile, exception);
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", exception.getMessage()));
        } catch (IOException exception) {
            cleanupUpload(storedFile, exception);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Could not store the assignment file."));
        } catch (RuntimeException exception) {
            cleanupUpload(storedFile, exception);
            throw exception;
        }
    }

    // Get submission by ID
    @GetMapping("/{id}")
    public ResponseEntity<?> getSubmissionById(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long id) {

        Optional<User> user = userService.getUserFromAuthorizationHeader(authorization);

        if (user.isEmpty()) {
            return unauthorized();
        }

        Optional<Submission> submission = submissionService.getSubmissionById(id);

        if (submission.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Submission not found"));
        }

        if (user.get().getRole() == UserRole.STUDENT &&
                !ownsStudent(user.get(), submission.get().getStudentId())) {
            return forbidden("Students can only view their own submissions");
        }

        return ResponseEntity.ok(submission.get());
    }

    @GetMapping("/{id}/file")
    public ResponseEntity<?> getSubmissionFile(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long id) {

        Optional<User> user = userService.getUserFromAuthorizationHeader(authorization);
        if (user.isEmpty()) {
            return unauthorized();
        }
        if (user.get().getRole() != UserRole.INSTRUCTOR) {
            return forbidden("Only teachers can view submitted files");
        }

        Optional<Submission> submission = submissionService.getSubmissionById(id);
        if (submission.isEmpty()
                || submission.get().getFilePath() == null
                || submission.get().getOriginalFileName() == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Submission file not found"));
        }

        try {
            Path filePath = fileStorageService.resolveStoredFile(submission.get().getFilePath());
            if (!Files.isRegularFile(filePath)) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of("message", "Submission file not found"));
            }

            String fileName = submission.get().getOriginalFileName();
            MediaType contentType = MediaTypeFactory.getMediaType(fileName)
                    .orElse(MediaType.APPLICATION_OCTET_STREAM);
            String lowerFileName = fileName.toLowerCase(Locale.ROOT);
            boolean previewable = lowerFileName.endsWith(".pdf")
                    || lowerFileName.endsWith(".txt");
            ContentDisposition disposition = (previewable
                    ? ContentDisposition.inline()
                    : ContentDisposition.attachment())
                    .filename(fileName, StandardCharsets.UTF_8)
                    .build();

            return ResponseEntity.ok()
                    .contentType(contentType)
                    .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                    .header("X-Content-Type-Options", "nosniff")
                    .body((Resource) new FileSystemResource(filePath));
        } catch (IOException exception) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Submission file not found"));
        }
    }

    // Instructor gets all submissions
    @GetMapping
    public ResponseEntity<?> getAllSubmissions(
            @RequestHeader(value = "Authorization", required = false) String authorization) {

        Optional<User> user = userService.getUserFromAuthorizationHeader(authorization);

        if (user.isEmpty()) {
            return unauthorized();
        }

        if (user.get().getRole() != UserRole.INSTRUCTOR) {
            return forbidden("Only teachers can view all submissions");
        }

        List<Submission> submissions = submissionService.getAllSubmissions();

        return ResponseEntity.ok(submissions);
    }

    // Get submissions by student ID
    @GetMapping("/student/{studentId}")
    public ResponseEntity<?> getSubmissionsByStudent(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long studentId) {

        Optional<User> user = userService.getUserFromAuthorizationHeader(authorization);

        if (user.isEmpty()) {
            return unauthorized();
        }

        if (user.get().getRole() == UserRole.STUDENT &&
                !ownsStudent(user.get(), studentId)) {
            return forbidden("Students can only view their own submissions");
        }

        List<Submission> submissions = submissionService.getSubmissionsByStudentId(studentId);

        return ResponseEntity.ok(submissions);
    }

    // Instructor gets all submissions for one assignment
    @GetMapping("/assignment/{assignmentId}")
    public ResponseEntity<?> getSubmissionsByAssignment(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long assignmentId) {

        Optional<User> user = userService.getUserFromAuthorizationHeader(authorization);

        if (user.isEmpty()) {
            return unauthorized();
        }

        if (user.get().getRole() != UserRole.INSTRUCTOR) {
            return forbidden("Only teachers can view assignment submissions");
        }

        List<Submission> submissions = submissionService.getSubmissionsByAssignmentId(assignmentId);

        return ResponseEntity.ok(submissions);
    }

    // Get one student's submission for one assignment
    @GetMapping("/student/{studentId}/assignment/{assignmentId}")
    public ResponseEntity<?> getSubmissionByStudentAndAssignment(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long studentId,
            @PathVariable Long assignmentId) {

        Optional<User> user = userService.getUserFromAuthorizationHeader(authorization);

        if (user.isEmpty()) {
            return unauthorized();
        }

        if (user.get().getRole() == UserRole.STUDENT &&
                !ownsStudent(user.get(), studentId)) {
            return forbidden("Students can only view their own submissions");
        }

        Optional<Submission> submission =
                submissionService.getSubmissionByStudentAndAssignment(studentId, assignmentId);

        if (submission.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Submission not found"));
        }

        return ResponseEntity.ok(submission.get());
    }

    // Update submission
    @PutMapping("/{id}")
    public ResponseEntity<?> updateSubmission(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long id,
            @RequestBody Submission submissionDetails) {

        Optional<User> user = userService.getUserFromAuthorizationHeader(authorization);

        if (user.isEmpty()) {
            return unauthorized();
        }

        Optional<Submission> existing = submissionService.getSubmissionById(id);

        if (existing.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Submission not found"));
        }

        if (user.get().getRole() == UserRole.STUDENT &&
                !ownsStudent(user.get(), existing.get().getStudentId())) {
            return forbidden("Students can only update their own submissions");
        }

        // Student should not update marks/status
        if (user.get().getRole() == UserRole.STUDENT) {
            submissionDetails.setMarks(null);
            submissionDetails.setStatus("SUBMITTED");
        }

        try {
            Submission updatedSubmission = submissionService.updateSubmission(id, submissionDetails);
            return ResponseEntity.ok(updatedSubmission);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // Instructor grades submission
    @PutMapping("/{id}/grade")
    public ResponseEntity<?> gradeSubmission(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long id,
            @RequestBody Map<String, Double> body) {

        Optional<User> user = userService.getUserFromAuthorizationHeader(authorization);

        if (user.isEmpty()) {
            return unauthorized();
        }

        if (user.get().getRole() != UserRole.INSTRUCTOR) {
            return forbidden("Only teachers can grade submissions");
        }

        Double marks = body.get("marks");

        if (marks == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Marks are required"));
        }

        try {
            Submission gradedSubmission = submissionService.gradeSubmission(id, marks);
            return ResponseEntity.ok(gradedSubmission);
        } catch (RuntimeException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", e.getMessage()));
        }
    }

    // Instructor deletes submission
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteSubmission(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable Long id) {

        Optional<User> user = userService.getUserFromAuthorizationHeader(authorization);

        if (user.isEmpty()) {
            return unauthorized();
        }

        Optional<Submission> existing = submissionService.getSubmissionById(id);

        if (existing.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Submission not found"));
        }

        if (user.get().getRole() != UserRole.INSTRUCTOR
                && (user.get().getRole() != UserRole.STUDENT
                || !ownsStudent(user.get(), existing.get().getStudentId()))) {
            return forbidden("Students can only remove their own submissions");
        }

        submissionService.deleteSubmission(id);

        if (existing.get().getFilePath() != null) {
            try {
                fileStorageService.delete(existing.get().getFilePath());
            } catch (IOException exception) {
                logger.error("Submission was deleted but its stored file could not be removed", exception);
                return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                        .body(Map.of("message", "Submission deleted, but its file could not be removed."));
            }
        }

        return ResponseEntity.noContent().build();
    }

    // Check whether logged-in user owns this student profile
    private boolean ownsStudent(User user, Long studentId) {
        Optional<Student> student = studentService.getByUserId(user.getId());
        return student.isPresent() && student.get().getStudentId().equals(studentId);
    }

    private void cleanupUpload(
            SubmissionFileStorageService.StoredSubmissionFile storedFile,
            Exception failure) {
        if (storedFile == null) {
            return;
        }
        try {
            fileStorageService.delete(storedFile.storedFileName());
        } catch (IOException cleanupException) {
            failure.addSuppressed(cleanupException);
            logger.error("Could not remove an unassociated uploaded file", cleanupException);
        }
    }

    private ResponseEntity<Map<String, String>> unauthorized() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("message", "Login required"));
    }

    private ResponseEntity<Map<String, String>> forbidden(String message) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("message", message));
    }
}