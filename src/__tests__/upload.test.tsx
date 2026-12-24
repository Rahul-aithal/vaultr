import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import userEvent from "@testing-library/user-event";
import UploadPage from "@/app/dashboard/upload/page";

const mockStartUpload = vi.fn();
const mockCompleteUpload = vi.fn();
const mockFetch = vi.fn();

vi.mock("@/app/dashboard/upload/actions", () => ({
  startUpload: (...args: unknown[]) => mockStartUpload(...args),
  completeUpload: (...args: unknown[]) => mockCompleteUpload(...args),
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

describe("UploadPage", () => {
  beforeEach(() => {
    mockStartUpload.mockReset().mockResolvedValue({ link: "a-link", uploadUrl: "https://storage.test/a" });
    mockCompleteUpload.mockReset().mockResolvedValue(undefined);
    mockFetch.mockReset().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", mockFetch);
  });

  it("renders the upload dropzone", () => {
    render(<UploadPage />);
    expect(screen.getByText(/drop your file here/i)).toBeInTheDocument();
  });

  it("renders all form fields", () => {
    render(<UploadPage />);
    expect(screen.getByPlaceholderText(/project brief/i)).toBeInTheDocument();
    expect(screen.getByRole("spinbutton")).toBeInTheDocument(); // max downloads number input
  });

  it("renders both toggle switches", () => {
    render(<UploadPage />);
    expect(screen.getByText("Enable link")).toBeInTheDocument();
    expect(screen.getByText("Allow unknown users")).toBeInTheDocument();
  });

  it("shows selected file name after file is chosen", async () => {
    render(<UploadPage />);

    const file = new File(["hello"], "report.pdf", { type: "application/pdf" });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;

    await userEvent.upload(input, file);

    await waitFor(() => {
      expect(screen.getByText("report.pdf")).toBeInTheDocument();
    });
  });

  it("shows loading state while uploading", async () => {
    mockStartUpload.mockImplementation(() => new Promise(() => {}));
    render(<UploadPage />);

    const nameInput = screen.getByPlaceholderText(/project brief/i);
    const expiresInput = document.querySelector('input[type="datetime-local"]') as HTMLInputElement;
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["hello"], "report.pdf", { type: "application/pdf" });
    await userEvent.upload(fileInput, file);
    
    await userEvent.clear(nameInput);
    // await userEvent.type(nameInput, "My Report");
    
    fireEvent.change(expiresInput, { target: { value: "2025-12-31T23:59" } });
    
    fireEvent.submit(
      screen.getByRole("button", { name: /upload file/i }).closest("form")!
    );
    await waitFor(() => {
      expect(screen.getByText(/uploading/i)).toBeInTheDocument();
    });
  });

  it("sends the file to storage, then saves its settings", async () => {
    render(<UploadPage />);

    const nameInput = screen.getByPlaceholderText(/project brief/i);
    const expiresInput = document.querySelector('input[type="datetime-local"]') as HTMLInputElement;
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["hello"], "report.pdf", { type: "application/pdf" });

    await userEvent.upload(fileInput, file);
    await userEvent.type(nameInput, "My Report");
    fireEvent.change(expiresInput, { target: { value: "2025-12-31T23:59" } });

    fireEvent.submit(screen.getByRole("button", { name: /upload file/i }).closest("form")!);

    await waitFor(() => {
      expect(mockCompleteUpload).toHaveBeenCalledTimes(1);
    });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://storage.test/a",
      expect.objectContaining({ method: "PUT", body: file }),
    );
    expect(mockCompleteUpload.mock.calls[0][0]).toMatchObject({
      link: "a-link",
      enabled: true,
      allowUnknown: true,
      maxDownloads: 10,
      expiresAt: new Date("2025-12-31T23:59").toISOString(),
    });
  });

  it("does not save a record when storage rejects the file", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 403 });
    render(<UploadPage />);
    const expiresInput = document.querySelector('input[type="datetime-local"]') as HTMLInputElement;
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(fileInput, new File(["hello"], "report.pdf"));
    fireEvent.change(expiresInput, { target: { value: "2025-12-31T23:59" } });
    fireEvent.submit(screen.getByRole("button", { name: /upload file/i }).closest("form")!);

    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: /upload file/i })).toBeEnabled());
    expect(mockCompleteUpload).not.toHaveBeenCalled();
  });

  it("back link points to /dashboard", () => {
    render(<UploadPage />);
    expect(screen.getByRole("link", { name: "" }).closest("a")).toHaveAttribute("href", "/dashboard");
  });
});