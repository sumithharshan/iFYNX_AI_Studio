// @vitest-environment jsdom
import { expect, it } from "vitest";
import JSZip from "jszip";
import { fileTextContext, parseFiles } from "../lib/file-utils";

it("keeps binary content out of the text context and limits very long notes", async () => {
  const files = await parseFiles([
    new File(["a".repeat(16001)], "long.md"),
    new File(["a"], "image.png", { type: "image/png" }),
    new File(["unsupported"], "unknown.bin"),
  ]);
  expect(files[0].text).toHaveLength(16000);
  expect(files[0].warning).toBeTruthy();
  expect(files[1].dataUrl).toBe("data:image/png;base64,YQ==");
  expect(files[2].warning).toMatch(/Unsupported file type/);
  expect(fileTextContext(files)).toBe("\n\n[File: long.md]\n" + "a".repeat(16000));
});

it("extracts supported ZIP entries while ignoring binary entries and reporting broken archives", async () => {
  const zip = new JSZip();
  zip.file("notes/brief.txt", "Build the form");
  zip.file("other.bin", "ignored");
  const buffer = await zip.generateAsync({ type: "arraybuffer" });
  const [archive, broken] = await parseFiles([
    new File([buffer], "brief.zip"), new File(["invalid"], "bad.zip"),
  ]);
  expect(archive.text).toBe("--- File: notes/brief.txt ---\nBuild the form");
  expect(broken.text).toBe("");
  expect(broken.warning).toMatch(/ZIP parsing failed/);
});
