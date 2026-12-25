// @vitest-environment jsdom
import JSZip from "jszip";
import { afterEach, expect, it, vi } from "vitest";
import { parseFiles } from "../lib/file-utils";

const pdf = vi.hoisted(() => ({ getDocument: vi.fn(), GlobalWorkerOptions: { workerSrc: "" } }));
vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => pdf);

afterEach(() => {
  vi.resetAllMocks();
});

const documentFile = () => new File(["sample"], "brief.PDF");

it("extracts PDF pages in order and ignores non-text items", async () => {
  const getPage = async (page: number) => ({
    getTextContent: async () => ({ items: [{ str: "Page" }, {}, null, { str: String(page) }] }),
  });
  pdf.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 2, getPage }) });
  const [file] = await parseFiles([documentFile()]);
  expect(file.text).toBe("--- Page 1 ---\nPage 1\n\n--- Page 2 ---\nPage 2");
  expect(file.warning).toBeUndefined();
  expect(pdf.getDocument.mock.calls[0][0].data.byteLength).toBe(6);
});

it("limits PDF page reads and text size and reports both limits", async () => {
  const getPage = vi.fn(async () => ({
    getTextContent: async () => ({ items: [{ str: "a".repeat(700) }] }),
  }));
  pdf.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 30, getPage }) });
  const [file] = await parseFiles([documentFile()]);
  expect(getPage).toHaveBeenCalledTimes(25);
  expect(file.text).toHaveLength(16000);
  expect(file.warning).toMatch(/first 25 pages.*trimmed/);
});

it("reports empty or unreadable documents without losing other attachments", async () => {
  pdf.getDocument.mockReturnValueOnce({ promise: Promise.resolve({ numPages: 0 }) });
  const [empty] = await parseFiles([documentFile()]);
  expect(empty.warning).toContain("could not be extracted");

  pdf.getDocument.mockImplementationOnce(() => { throw new Error("Invalid PDF"); });
  const [broken, notes] = await parseFiles([documentFile(), new File(["notes"], "draft.txt")]);
  expect(broken).toMatchObject({ text: "", warning: "PDF parsing failed: Invalid PDF" });
  expect(notes.text).toBe("notes");
});

it("warns when ZIP entries have no supported text or exceed the context limit", async () => {
  const zip = new JSZip();
  zip.file("logo.png", "binary");
  const archive = async () => new File([await zip.generateAsync({ type: "arraybuffer" })], "bundle.zip");
  const [empty] = await parseFiles([await archive()]);
  expect(empty.warning).toContain("No readable text");
  zip.file("report.csv", "row\n".repeat(5000));
  const [large] = await parseFiles([await archive()]);
  expect(large.text).toHaveLength(16000);
  expect(large.warning).toMatch(/trimmed/);
});
