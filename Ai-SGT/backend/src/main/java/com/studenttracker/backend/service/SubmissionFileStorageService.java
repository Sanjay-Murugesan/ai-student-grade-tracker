package com.studenttracker.backend.service;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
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
    private S3Client s3Client;
    private String storageMode = "local";
    private String r2Endpoint;
    private String r2Region;
    private String r2Bucket;
    private String r2AccessKey;
    private String r2SecretKey;

    public SubmissionFileStorageService(
            @Value("${app.upload.dir:${user.home}/.student-tracker/uploads}") String uploadDirectory) {
        this.uploadDirectory = Paths.get(uploadDirectory).toAbsolutePath().normalize();
    }

    @Value("${app.upload.storage:local}")
    public void setStorageMode(String storageMode) {
        this.storageMode = storageMode;
    }

    @Value("${app.upload.r2.endpoint:}")
    public void setR2Endpoint(String r2Endpoint) {
        this.r2Endpoint = r2Endpoint;
    }

    @Value("${app.upload.r2.region:auto}")
    public void setR2Region(String r2Region) {
        this.r2Region = r2Region;
    }

    @Value("${app.upload.r2.bucket:}")
    public void setR2Bucket(String r2Bucket) {
        this.r2Bucket = r2Bucket;
    }

    @Value("${app.upload.r2.access-key:}")
    public void setR2AccessKey(String r2AccessKey) {
        this.r2AccessKey = r2AccessKey;
    }

    @Value("${app.upload.r2.secret-key:}")
    public void setR2SecretKey(String r2SecretKey) {
        this.r2SecretKey = r2SecretKey;
    }

    @PostConstruct
    void initializeRemoteStorage() {
        if ("local".equalsIgnoreCase(storageMode)) {
            return;
        }
        if (!"r2".equalsIgnoreCase(storageMode)) {
            throw new IllegalStateException("APP_UPLOAD_STORAGE must be 'local' or 'r2'");
        }
        if (isBlank(r2Endpoint) || isBlank(r2Region) || isBlank(r2Bucket)
                || isBlank(r2AccessKey) || isBlank(r2SecretKey)) {
            throw new IllegalStateException("Cloudflare R2 configuration is incomplete");
        }

        s3Client = S3Client.builder()
                .endpointOverride(URI.create(r2Endpoint))
                .region(Region.of(r2Region))
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(r2AccessKey, r2SecretKey)))
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
                .build();
    }

    @PreDestroy
    void closeRemoteStorage() {
        if (s3Client != null) {
            s3Client.close();
        }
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
        if (s3Client != null) {
            try (InputStream input = file.getInputStream()) {
                s3Client.putObject(
                        PutObjectRequest.builder()
                                .bucket(r2Bucket)
                                .key(storedFileName)
                                .contentType(file.getContentType() == null
                                        ? "application/octet-stream"
                                        : file.getContentType())
                                .build(),
                        RequestBody.fromInputStream(input, file.getSize()));
            } catch (SdkException exception) {
                throw new IOException("Could not store the assignment file in object storage.", exception);
            }
            return new StoredSubmissionFile(storedFileName, originalFileName);
        }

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

    public Resource load(String storedFileName) throws IOException {
        validateStoredFileName(storedFileName);
        if (s3Client != null) {
            try {
                return new InputStreamResource(s3Client.getObject(
                        GetObjectRequest.builder()
                                .bucket(r2Bucket)
                                .key(storedFileName)
                                .build()));
            } catch (SdkException exception) {
                if (exception instanceof S3Exception s3Exception
                        && s3Exception.statusCode() == 404) {
                    throw new NoSuchFileException(storedFileName);
                }
                throw new IOException("Could not read the assignment file from object storage.", exception);
            }
        }

        Path filePath = resolveStoredFile(storedFileName);
        if (!Files.isRegularFile(filePath)) {
            throw new NoSuchFileException(storedFileName);
        }
        return new FileSystemResource(filePath);
    }

    public Path resolveStoredFile(String storedFileName) throws IOException {
        validateStoredFileName(storedFileName);

        Path resolved = uploadDirectory.resolve(storedFileName).normalize();
        if (!resolved.startsWith(uploadDirectory)) {
            throw new IOException("Invalid stored submission file reference.");
        }
        return resolved;
    }

    public void delete(String storedFileName) throws IOException {
        validateStoredFileName(storedFileName);
        if (s3Client != null) {
            try {
                s3Client.deleteObject(DeleteObjectRequest.builder()
                        .bucket(r2Bucket)
                        .key(storedFileName)
                        .build());
            } catch (SdkException exception) {
                throw new IOException("Could not delete the assignment file from object storage.", exception);
            }
            return;
        }
        Files.deleteIfExists(resolveStoredFile(storedFileName));
    }

    private void validateStoredFileName(String storedFileName) throws IOException {
        if (storedFileName == null || !STORED_FILE_NAME.matcher(storedFileName).matches()) {
            throw new IOException("Invalid stored submission file reference.");
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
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
