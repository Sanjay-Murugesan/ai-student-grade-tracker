package com.studenttracker.backend.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class SubmissionFileStorageService {

    private static final long MAX_FILE_SIZE = 10L * 1024 * 1024;
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(".pdf", ".doc", ".docx", ".txt");
    private static final Pattern STORED_FILE_NAME = Pattern.compile(
            "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(pdf|doc|docx|txt)$"
    );

    private final Path uploadDirectory;

    public SubmissionFileStorageService(
            @Value("${app.upload.dir:${user.home}/.student-tracker/uploads}") String uploadDirectory) {
        this.uploadDirectory = Paths.get(uploadDirectory).toAbsolutePath().normalize();
    }

    public StoredSubmissionFile store(MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Choose a non-empty assignment file.");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new IllegalArgumentException("Assignment files must be 10 MB or smaller.");
        }

        String originalFileName = safeOriginalFileName(file.getOriginalFilename());
        String extension = getExtension(originalFileName);
        if (!ALLOWED_EXTENSIONS.contains(extension)) {
            throw new IllegalArgumentException("Allowed file types are PDF, DOC, DOCX, and TXT.");
        }

        String storedFileName = UUID.randomUUID() + extension;
        Path target = resolveStoredFile(storedFileName);
        Files.createDirectories(uploadDirectory);
        boolean created = false;
        try (OutputStream output = Files.newOutputStream(
                target, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)) {
            created = true;
            try (InputStream input = file.getInputStream()) {
                input.transferTo(output);
            }
        } catch (IOException exception) {
            if (created) {
                try {
                    Files.deleteIfExists(target);
                } catch (IOException cleanupException) {
                    exception.addSuppressed(cleanupException);
                }
            }
            throw exception;
        }

        return new StoredSubmissionFile(storedFileName, originalFileName);
    }

    public Path resolveStoredFile(String storedFileName) throws IOException {
        if (storedFileName == null || !STORED_FILE_NAME.matcher(storedFileName).matches()) {
            throw new IOException("Invalid stored submission file reference.");
        }

        Path resolved = uploadDirectory.resolve(storedFileName).normalize();
        if (!resolved.startsWith(uploadDirectory)) {
            throw new IOException("Invalid stored submission file reference.");
        }
        return resolved;
    }

    public void delete(String storedFileName) throws IOException {
        Files.deleteIfExists(resolveStoredFile(storedFileName));
    }

    private String safeOriginalFileName(String fileName) {
        if (fileName == null || fileName.isBlank()) {
            throw new IllegalArgumentException("The selected file has no name.");
        }

        String normalized = fileName.replace('\\', '/');
        String safeName = normalized.substring(normalized.lastIndexOf('/') + 1).trim();
        if (safeName.isBlank() || safeName.length() > 255) {
            throw new IllegalArgumentException("The file name must be 1 to 255 characters.");
        }
        return safeName;
    }

    private String getExtension(String fileName) {
        int dot = fileName.lastIndexOf('.');
        return dot < 0 ? "" : fileName.substring(dot).toLowerCase(Locale.ROOT);
    }

    public record StoredSubmissionFile(String storedFileName, String originalFileName) {
    }
}
