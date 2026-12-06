import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AuthContext } from "../context/AuthContext";
import * as api from "../services/api";
import AssignmentsPage from "./AssignmentsPage";

jest.mock("../services/api");

describe("AssignmentsPage submission upload", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.getAssignments.mockResolvedValue({
      data: [{ assignmentId: 11, title: "Test assignment", maxMarks: 100 }],
    });
    api.getStudentByUserId.mockResolvedValue({
      data: { studentId: 4, name: "Test Student" },
    });
    api.getSubmissionsByStudent.mockResolvedValue({ data: [] });
  });

  test("opens an upload dialog and submits the selected file with the student and assignment IDs", async () => {
    const uploadedSubmission = {
      submissionId: 22,
      studentId: 4,
      assignmentId: 11,
      filePath: "generated.pdf",
      originalFileName: "answer.pdf",
      status: "SUBMITTED",
    };
    api.submitAssignment.mockResolvedValue({ data: uploadedSubmission });

    render(
      <AuthContext.Provider value={{ user: { id: 8, role: "STUDENT" } }}>
        <AssignmentsPage />
      </AuthContext.Provider>
    );

    fireEvent.click(await screen.findByTitle("Submit"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    const file = new File(["assignment contents"], "answer.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Assignment file"), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload and Submit" }));

    await waitFor(() => expect(api.submitAssignment).toHaveBeenCalledTimes(1));
    const formData = api.submitAssignment.mock.calls[0][0];
    expect(formData.get("studentId")).toBe("4");
    expect(formData.get("assignmentId")).toBe("11");
    expect(formData.get("file")).toBe(file);
    expect(await screen.findByText("✅ Submitted")).toBeInTheDocument();
  });

  test("lets a student delete their submission and submit a replacement", async () => {
    api.getSubmissionsByStudent.mockResolvedValue({
      data: [{
        submissionId: 22,
        studentId: 4,
        assignmentId: 11,
        filePath: "generated.pdf",
        originalFileName: "wrong-answer.pdf",
        status: "SUBMITTED",
      }],
    });
    api.deleteSubmission.mockResolvedValue({ status: 204 });
    jest.spyOn(window, "confirm").mockReturnValue(true);

    render(
      <AuthContext.Provider value={{ user: { id: 8, role: "STUDENT" } }}>
        <AssignmentsPage />
      </AuthContext.Provider>
    );

    fireEvent.click(await screen.findByTitle("Delete submission"));

    await waitFor(() => {
      expect(api.deleteSubmission).toHaveBeenCalledWith(22);
    });
    expect(await screen.findByTitle("Submit")).toBeInTheDocument();
  });
});
