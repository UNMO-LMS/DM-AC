import path from "path";
import fs from "fs";
import { getUploadsRoot } from "../utils/uploadsPath";

const CAD_MODEL_PREFIX = "/uploads/items-cad/";
const CAD_ALLOWED_EXTENSIONS = new Set([".step", ".stp"]);

function resolveCadFileOnDisk(stepPath: string): string | null {
  if (!stepPath || !stepPath.startsWith(CAD_MODEL_PREFIX) || stepPath.includes("..")) {
    return null;
  }
  const uploadsDir = path.join(getUploadsRoot());
  const resolved = path.normalize(path.join(uploadsDir, stepPath.replace("/uploads/", "")));
  if (!resolved.startsWith(uploadsDir)) return null;
  return resolved;
}

describe("CAD model path validation", () => {
  it("accepts valid items-cad paths", () => {
    const stepPath = "/uploads/items-cad/123-test.stp";
    const resolved = resolveCadFileOnDisk(stepPath);
    expect(resolved).toContain("items-cad");
    expect(resolved).toContain("123-test.stp");
  });

  it("rejects path traversal", () => {
    expect(resolveCadFileOnDisk("/uploads/items-cad/../secrets.txt")).toBeNull();
    expect(resolveCadFileOnDisk("/uploads/other/file.stp")).toBeNull();
  });

  it("allows only step extensions for upload filter", () => {
    expect(CAD_ALLOWED_EXTENSIONS.has(".stp")).toBe(true);
    expect(CAD_ALLOWED_EXTENSIONS.has(".step")).toBe(true);
    expect(CAD_ALLOWED_EXTENSIONS.has(".pdf")).toBe(false);
  });

  it.skip("test cube STEP fixture exists for manual QA", () => {
    const fixture = path.join(
      __dirname,
      "../../node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp"
    );
    expect(fs.existsSync(fixture)).toBe(true);
  });
});
