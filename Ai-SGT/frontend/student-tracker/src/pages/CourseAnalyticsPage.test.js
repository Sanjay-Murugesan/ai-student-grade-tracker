import { render, screen, waitFor } from "@testing-library/react";
import { AuthContext } from "../context/AuthContext";
import * as api from "../services/api";
import CourseAnalyticsPage from "./CourseAnalyticsPage";

jest.mock("../services/api");

describe("CourseAnalyticsPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("matches instructor courses by instructor profile and summarizes linked grades", async () => {
    api.getCourses.mockResolvedValue({
      data: [
        { courseId: 1, courseName: "Test Data Semester", instructorId: 3 },
        { courseId: 2, courseName: "Another Course", instructorId: 4 },
      ],
    });
    api.getAssignments.mockResolvedValue({
      data: Array.from({ length: 5 }, (_, index) => ({
        assignmentId: index + 11,
        courseId: 1,
      })),
    });
    api.getGrades.mockResolvedValue({
      data: Array.from({ length: 25 }, (_, index) => ({
        ...(index === 24
          ? { courseId: 1 }
          : { assignmentId: (index % 5) + 11 }),
        score: [89.8, 83.8, 68.4, 93.4, 58.4][index % 5],
      })),
    });
    api.getInstructorByUserId.mockResolvedValue({
      data: { instructorId: 3, userId: 13 },
    });

    render(
      <AuthContext.Provider value={{ user: { id: 13, role: "INSTRUCTOR" } }}>
        <CourseAnalyticsPage />
      </AuthContext.Provider>
    );

    expect(await screen.findByText("Test Data Semester")).toBeInTheDocument();
    expect(screen.queryByText("Another Course")).not.toBeInTheDocument();
    expect(api.getInstructorByUserId).toHaveBeenCalledWith(13);

    await waitFor(() => {
      expect(screen.getByText("25")).toBeInTheDocument();
      expect(screen.getByText(/Avg\s*78\.8/)).toBeInTheDocument();
      expect(screen.getByText("Average final mark").previousElementSibling).toHaveTextContent("78.8");
    });
  });
});
