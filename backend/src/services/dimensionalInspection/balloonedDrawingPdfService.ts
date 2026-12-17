import fs from "fs";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { AppDataSource } from "../../config/data-source";
import { JobDimensionalPlan } from "../../entity/JobDimensionalPlan";
import { JobDimensionalPlanRow } from "../../entity/JobDimensionalPlanRow";
import { JobDimensionalPlanVersion } from "../../entity/JobDimensionalPlanVersion";
import {
  LEADER_MIN_GAP_PT,
  leaderRimStart,
  leaderTipOnMeasurementBlock,
  resolveLeaderMeasurementBlock,
  resolveMeasurementBlockFromMeta,
  shouldShowLeader,
} from "../../shared/balloonLeaderGeometry";
import { DimensionalInspectionError } from "./dimensionalInspectionErrors";
import { resolveVersionPdfOnDisk } from "./dimensionalExtractionService";
import { enrichVersionMeasurementBlocks } from "./measurementBlockEnrichment";
import {
  asBalloonCircle,
  resolveDisplayBalloonCircle,
  shouldWhiteoutPrintedBalloon,
  type BalloonCircle,
} from "./balloonPlacement";

const STROKE = rgb(0.42, 0, 0); // #6B0000
const FILL = rgb(1, 1, 1);
const WHITE = rgb(1, 1, 1);

function drawWhiteout(page: PDFPage, circle: BalloonCircle) {
  page.drawCircle({
    x: circle.centerX,
    y: circle.centerY,
    size: circle.radius + 2,
    color: WHITE,
  });
}

function drawBalloon(
  page: PDFPage,
  circle: BalloonCircle,
  label: string,
  tip: { x: number; y: number } | null,
  font: PDFFont
) {
  if (tip && shouldShowLeader(circle, tip, LEADER_MIN_GAP_PT)) {
    const start = leaderRimStart(circle, tip);
    page.drawLine({
      start: { x: start.x, y: start.y },
      end: { x: tip.x, y: tip.y },
      thickness: 1.2,
      color: STROKE,
    });
    page.drawCircle({
      x: tip.x,
      y: tip.y,
      size: 2.5,
      color: STROKE,
    });
  }
  page.drawCircle({
    x: circle.centerX,
    y: circle.centerY,
    size: circle.radius,
    color: FILL,
    borderColor: STROKE,
    borderWidth: 2,
  });
  const fontSize = Math.max(8, Math.min(14, circle.radius * 0.95));
  const tw = font.widthOfTextAtSize(label, fontSize);
  page.drawText(label, {
    x: circle.centerX - tw / 2,
    y: circle.centerY - fontSize * 0.35,
    size: fontSize,
    font,
    color: STROKE,
  });
}

/**
 * Stamp balloons onto the source engineering drawing so the download matches the Ballooning overlay
 * (measurement-block leaders, user-moved positions, whiteout of printed circles).
 */
export async function buildBalloonedDrawingPdf(jobId: number, versionId: number): Promise<{
  buffer: Buffer;
  filename: string;
}> {
  const plan = await AppDataSource.getRepository(JobDimensionalPlan).findOne({
    where: { salesOrderItemJobId: jobId },
  });
  if (!plan) throw new DimensionalInspectionError("Dimensional plan not found for this job", 404);

  const version = await AppDataSource.getRepository(JobDimensionalPlanVersion).findOne({
    where: { id: versionId, planId: plan.id },
  });
  if (!version) throw new DimensionalInspectionError("Plan version not found", 404);

  const pdfPath = await resolveVersionPdfOnDisk(jobId, version);
  if (!fs.existsSync(pdfPath)) {
    throw new DimensionalInspectionError("Drawing PDF not found", 404, "DRAWING_NOT_FOUND");
  }

  let rows = await AppDataSource.getRepository(JobDimensionalPlanRow).find({
    where: { planVersionId: version.id },
    order: { sortIndex: "ASC", ref: "ASC" },
  });
  try {
    rows = await enrichVersionMeasurementBlocks(version, jobId, rows);
  } catch {
    // Fall through with stored meta.
  }

  const bytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const pageIndex = Math.max(0, Math.min(doc.getPageCount() - 1, (version.drawingPage || 1) - 1));
  const page = doc.getPage(pageIndex);

  for (const row of rows) {
    const meta = { ...((row.extractionMetaJson ?? {}) as Record<string, unknown>) };
    delete meta.leaderTipPdf;
    const circle = resolveDisplayBalloonCircle(meta);
    if (!circle) continue;

    if (shouldWhiteoutPrintedBalloon(meta, row.ref)) {
      const printed = asBalloonCircle(meta.balloonCirclePrinted);
      if (printed) drawWhiteout(page, printed);
    }

    const block =
      resolveLeaderMeasurementBlock(meta) || resolveMeasurementBlockFromMeta(meta);
    const tip = block
      ? leaderTipOnMeasurementBlock(circle.centerX, circle.centerY, block)
      : null;
    drawBalloon(page, circle, String(row.ref), tip, font);
  }

  const out = await doc.save();
  const base = `ballooned-v${version.versionNo}-job-${jobId}.pdf`;
  return { buffer: Buffer.from(out), filename: base };
}
