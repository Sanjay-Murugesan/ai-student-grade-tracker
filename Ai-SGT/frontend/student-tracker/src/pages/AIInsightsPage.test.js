import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import * as api from "../services/api";
import AIInsightsPage from "./AIInsightsPage";

jest.mock("../services/api");

describe("AIInsightsPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("shows grade and attendance context without rerunning the score prediction", async () => {
    api.getStudents.mockResolvedValue({
      data: [{ studentId: 16, name: "Aarav Sharma" }],
    });
    api.getGradesByStudent.mockResolvedValue({
      data: [
        { marks: 60, score: 60, gradedAt: "2026-01-01" },
        { marks: 80, score: 80, gradedAt: "2026-02-01" },
      ],
    });
    api.getAiInsights.mockResolvedValue({
      data: {
        averageMarks: 70,
        averageAttendance: 68,
        insights: ["Attendance below safe level."],
      },
    });

    render(
      <MemoryRouter>
        <AuthContext.Provider value={{ user: { id: 13, role: "INSTRUCTOR" } }}>
          <AIInsightsPage />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await screen.findByRole("option", { name: "Aarav Sharma (ID 16)" });
    fireEvent.change(screen.getByLabelText("Student"), {
      target: { value: "16" },
    });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Load grade insights" })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole("button", { name: "Load grade insights" }));

    expect(await screen.findByText("70.0%")).toBeInTheDocument();
    expect(screen.getByText("68.0%")).toBeInTheDocument();
    expect(screen.getByText("Recent grades are trending upward, which is a positive sign.")).toBeInTheDocument();
    expect(screen.getByText("Attendance below safe level.")).toBeInTheDocument();
    expect(screen.queryByText("Prediction summary")).not.toBeInTheDocument();
    expect(api.getAiPrediction).not.toHaveBeenCalled();
    await waitFor(() => expect(api.getAiInsights).toHaveBeenCalledWith("16"));
  });
});
