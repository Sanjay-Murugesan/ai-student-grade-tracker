package com.studenttracker.backend.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SubmissionFileStorageServiceTest {

    @TempDir
    Path tempDirectory;

    @Test
    void storesUploadedFileUsingGeneratedNameAndKeepsSafeOriginalName() throws IOException {
        SubmissionFileStorageService storage = new SubmissionFileStorageService(tempDirectory.toString());
        MockMultipartFile upload = new MockMultipartFile(
                "file",
                "..\\private\\Assignment.PDF",
                "application/pdf",
                "sample pdf".getBytes(StandardCharsets.UTF_8)
        );

        SubmissionFileStorageService.StoredSubmissionFile stored = storage.store(upload);

        assertEquals("Assignment.PDF", stored.originalFileName());
        assertTrue(storage.resolveStoredFile(stored.storedFileName()).startsWith(tempDirectory));
        assertEquals(
                "sample pdf",
                Files.readString(storage.resolveStoredFile(stored.storedFileName()))
        );
        try (var input = storage.load(stored.storedFileName()).getInputStream()) {
            assertEquals("sample pdf", new String(input.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    @Test
    void rejectsUnsupportedFilesAndUnsafeStoredPaths() {
        SubmissionFileStorageService storage = new SubmissionFileStorageService(tempDirectory.toString());
        MockMultipartFile upload = new MockMultipartFile(
                "file",
                "script.exe",
                "application/octet-stream",
                new byte[] {1}
        );

        assertThrows(IllegalArgumentException.class, () -> storage.store(upload));
        assertThrows(IOException.class, () -> storage.resolveStoredFile("..\\secret.pdf"));
    }
}
