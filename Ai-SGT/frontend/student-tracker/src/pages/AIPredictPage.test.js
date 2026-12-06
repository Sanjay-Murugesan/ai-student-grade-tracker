import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import * as api from "../services/api";
import AIPredictPage from "./AIPredictPage";

jest.mock("../services/api");

describe("AIPredictPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("lets instructors choose a student by name before running a prediction", async () => {
    api.getStudents.mockResolvedValue({
      data: [{ studentId: 16, name: "Aarav Sharma" }],
    });
    api.getAiPrediction.mockResolvedValue({
      data: { predictedScore: 84, risk: "Low", suggestion: "Keep it up." },
    });

    render(
      <MemoryRouter>
        <AuthContext.Provider value={{ user: { id: 13, role: "INSTRUCTOR" } }}>
          <AIPredictPage />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await screen.findByRole("option", { name: "Aarav Sharma (ID 16)" });
    fireEvent.change(screen.getByLabelText("Student"), {
      target: { value: "16" },
    });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Generate prediction" })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole("button", { name: "Generate prediction" }));

    await waitFor(() => expect(api.getAiPrediction).toHaveBeenCalledWith("16"));
    expect(await screen.findByText("84%")).toBeInTheDocument();
  });
});
