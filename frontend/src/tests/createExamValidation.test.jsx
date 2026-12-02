import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminCreateExam from "../pages/AdminCreateExam";
import { AuthContext } from "../context/AuthContext";
import { ThemeProvider } from "../context/ThemeContext";
import API from "../services/api";

vi.mock("../services/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}));

vi.mock("../context/ToastContext", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

function renderCreateExam() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <AuthContext.Provider
          value={{
            user: { _id: "p1", name: "Proctor", role: "proctor", approved: true },
            setUser: vi.fn(),
          }}
        >
          <AdminCreateExam />
        </AuthContext.Provider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe("AdminCreateExam validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    API.get.mockResolvedValue({ data: [] });
    API.post.mockResolvedValue({ data: { _id: "ex1" } });
  });

  it("blocks out-of-range violation limits (0 or 11) with inline error and submits valid exam", async () => {
    renderCreateExam();

    const titleInput = await screen.findByPlaceholderText(/JavaScript Fundamentals/i);
    fireEvent.change(titleInput, { target: { value: "Midterm Exam" } });

    const limitInput = screen.getByDisplayValue("3");
    fireEvent.change(limitInput, { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: /publish exam/i }));
    expect(
      await screen.findByText(/Violation limit must be between 1 and 10/i)
    ).toBeInTheDocument();
    expect(API.post).not.toHaveBeenCalled();

    fireEvent.change(limitInput, { target: { value: "11" } });
    fireEvent.click(screen.getByRole("button", { name: /publish exam/i }));

    expect(
      await screen.findByText(/Violation limit must be between 1 and 10/i)
    ).toBeInTheDocument();
    expect(API.post).not.toHaveBeenCalled();

    // Fix limit to 6 and fill question
    fireEvent.change(limitInput, { target: { value: "6" } });
    fireEvent.change(screen.getByPlaceholderText("Question text"), {
      target: { value: "What is 1+1?" },
    });
    fireEvent.change(screen.getByPlaceholderText("Option 1"), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByPlaceholderText("Option 2"), {
      target: { value: "3" },
    });
    const correctSelect = screen.getByDisplayValue(/Select correct option/i);
    fireEvent.change(correctSelect, { target: { value: "2" } });

    fireEvent.click(screen.getByRole("button", { name: /publish exam/i }));

    await waitFor(() => {
      expect(API.post).toHaveBeenCalledWith(
        "/exams",
        expect.objectContaining({
          title: "Midterm Exam",
          maxViolations: 6,
        })
      );
    });
  });
});
