import "reflect-metadata";
import fs from "fs";
import path from "path";
import express from "express";
import request from "supertest";
import jobRoutes from "../routes/jobRoutes";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobDimensionalPlan } from "../entity/JobDimensionalPlan";
import { JobDimensionalPlanVersion } from "../entity/JobDimensionalPlanVersion";
import { User } from "../entity/User";
import { attachUserRole } from "../middlewares/requireRole";
import { getUploadsRoot } from "../utils/uploadsPath";
import { assertDimensionalIntegrationDatabaseAllowed } from "./helpers/dimensionalIntegrationDbGuard";
import {
  createDimensionalIntegrationTestJob,
  removeDimensionalIntegrationTestJob,
  type DimensionalIntegrationFixture,
} from "./helpers/dimensionalIntegrationTestJob";

const runApi = process.env.DIMENSIONAL_API_INTEGRATION === "1";

function mockDirectorAuth(req: any, _res: any, next: () => void) {
  req.userId = (global as any).__dimTestUserId;
  next();
}

(runApi ? describe : describe.skip)(
  "Dimensional Inspection API lifecycle (DIMENSIONAL_API_INTEGRATION=1)",
  () => {
    let app: express.Application;
    let jobId: number;
    let directorUserId: number;
    let fixture: DimensionalIntegrationFixture;

    beforeAll(async () => {
      assertDimensionalIntegrationDatabaseAllowed();
      if (!AppDataSource.isInitialized) await AppDataSource.initialize();

      fixture = await createDimensionalIntegrationTestJob();
      jobId = fixture.jobId;

      let director = await AppDataSource.getRepository(User).findOne({
        where: { role: "director" },
      });
      if (!director) {
        director = await AppDataSource.getRepository(User).findOne({ where: {} });
      }
      if (!director) throw new Error("Need a user in DB");
      directorUserId = director.id;
      (global as any).__dimTestUserId = directorUserId;

      app = express();
      app.use(express.json());
      app.use("/api/jobs", mockDirectorAuth, attachUserRole, jobRoutes);
    });

    afterAll(async () => {
      if (fixture) await removeDimensionalIntegrationTestJob(fixture);
      if (AppDataSource.isInitialized) await AppDataSource.destroy();
    });

    const base = () => `/api/jobs/${jobId}/dimensional-inspection`;

    it("GET summary lazily creates plan container", async () => {
      const res = await request(app).get(base()).expect(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.data.plan.salesOrderItemJobId).toBe(jobId);
      expect(res.body.data.draft).toBeNull();
    });

    it("POST version creates draft with draft_slot implied via service", async () => {
      const res = await request(app)
        .post(`${base()}/versions`)
        .send({ drawingPage: 1, units: null })
        .expect(201);
      expect(res.body.data.status).toBe("draft");
      (global as any).__dimVersionId = res.body.data.id;
    });

    it("rejects client drawingFilePath on POST and PATCH", async () => {
      await request(app)
        .post(`${base()}/versions`)
        .send({ drawingFilePath: "/etc/passwd" })
        .expect(400);
      const versionId = (global as any).__dimVersionId;
      await request(app)
        .patch(`${base()}/versions/${versionId}`)
        .send({ drawingFilePath: "/etc/passwd" })
        .expect(400);
    });

    it("rejects malicious drawingAttachmentRef path on PATCH", async () => {
      const versionId = (global as any).__dimVersionId;
      const res = await request(app)
        .patch(`${base()}/versions/${versionId}`)
        .send({
          drawingAttachmentRef: {
            source: "item_file",
            path: "/uploads/items and inventory/../../etc/passwd",
          },
        })
        .expect(400);
      expect(res.body.code).toBe("INVALID_ATTACHMENT_PATH");
    });

    it("second draft returns 409", async () => {
      await request(app).post(`${base()}/versions`).send({}).expect(409);
    });

    it("POST row and PUT reorder renumbers refs contiguously", async () => {
      const versionId = (global as any).__dimVersionId;
      await request(app)
        .post(`${base()}/versions/${versionId}/rows`)
        .send({ dimensionText: "A", userEdited: true })
        .expect(201);
      await request(app)
        .post(`${base()}/versions/${versionId}/rows`)
        .send({ dimensionText: "B" })
        .expect(201);

      const detail = await request(app).get(`${base()}/versions/${versionId}`).expect(200);
      expect(detail.body.data.rows.map((r: any) => r.ref)).toEqual([1, 2]);

      const rows = detail.body.data.rows;
      const swapped = [
        { ...rows[1], sortIndex: 0, userEdited: true },
        { ...rows[0], sortIndex: 1, userEdited: true },
        ...rows.slice(2),
      ];
      const put = await request(app).put(`${base()}/versions/${versionId}/rows`).send({ rows: swapped }).expect(200);
      expect(put.body.data.rows[0].dimensionText).toBe("B");
      expect(put.body.data.rows.map((r: any) => r.ref)).toEqual([1, 2]);
      expect(put.body.data.rows[0].locked).toBe(true);
      expect(put.body.data.rows[0].confidence).toBe("manual");
    });

    it("DELETE row renumbers remaining refs", async () => {
      const versionId = (global as any).__dimVersionId;
      const detail = await request(app).get(`${base()}/versions/${versionId}`);
      const firstRowId = detail.body.data.rows[0].id;
      const del = await request(app)
        .delete(`${base()}/versions/${versionId}/rows/${firstRowId}`)
        .expect(200);
      const refs = del.body.data.rows.map((r: any) => r.ref);
      expect(refs).toEqual(refs.map((_: unknown, i: number) => i + 1));
    });

    it("finalize requires units", async () => {
      const versionId = (global as any).__dimVersionId;
      await request(app).post(`${base()}/versions/${versionId}/finalize`).expect(400);
      await request(app).patch(`${base()}/versions/${versionId}`).send({ units: "IN" }).expect(200);
      const fin = await request(app).post(`${base()}/versions/${versionId}/finalize`).expect(200);
      expect(fin.body.data.status).toBe("final");
    });

    it("PATCH final version returns 409", async () => {
      const versionId = (global as any).__dimVersionId;
      await request(app).patch(`${base()}/versions/${versionId}`).send({ units: "MM" }).expect(409);
    });

    it("row mutations on finalized version return 409", async () => {
      const versionId = (global as any).__dimVersionId;
      const detail = await request(app).get(`${base()}/versions/${versionId}`).expect(200);
      expect(detail.body.data.status).toBe("final");
      const rowId = detail.body.data.rows[0]?.id;
      await request(app).post(`${base()}/versions/${versionId}/rows`).send({ dimensionText: "X" }).expect(409);
      await request(app)
        .put(`${base()}/versions/${versionId}/rows`)
        .send({ rows: detail.body.data.rows })
        .expect(409);
      if (rowId) {
        await request(app).delete(`${base()}/versions/${versionId}/rows/${rowId}`).expect(409);
      }
      await request(app).post(`${base()}/versions/${versionId}/finalize`).expect(409);
    });

    it("machinist role gets 403 on read and write", async () => {
      const machinist = await AppDataSource.getRepository(User).findOne({ where: { role: "machinist" } });
      if (!machinist) return;
      (global as any).__dimTestUserId = machinist.id;
      await request(app).get(base()).expect(403);
      await request(app).post(`${base()}/versions`).send({}).expect(403);
      (global as any).__dimTestUserId = directorUserId;
    });

    it("allows new draft after finalize", async () => {
      const res = await request(app).post(`${base()}/versions`).send({ units: null }).expect(201);
      expect(res.body.data.status).toBe("draft");
      (global as any).__dimVersion2Id = res.body.data.id;
    });

    it("async POST /extract returns 202 + runId, polls to completed, preserves locked rows, and serves 300 DPI raster", async () => {
      const vectorFixture = "/Users/prom2/Downloads/TEST-TUBE-001_vector.pdf";
      if (!fs.existsSync(vectorFixture)) return;

      const versionId = (global as any).__dimVersion2Id;
      const uploadsDir = path.join(getUploadsRoot(), "items and inventory");
      fs.mkdirSync(uploadsDir, { recursive: true });
      const copiedPdf = path.join(uploadsDir, "__test_dim_extract_vector.pdf");
      fs.copyFileSync(vectorFixture, copiedPdf);

      try {
        await AppDataSource.getRepository(JobDimensionalPlanVersion).update(
          { id: versionId },
          { drawingFilePath: "/uploads/items and inventory/__test_dim_extract_vector.pdf" }
        );

        // 1) Start async extraction -> 202 + runId
        const startRes = await request(app)
          .post(`${base()}/versions/${versionId}/extract`)
          .expect(202);
        expect(startRes.body.ok).toBe(true);
        const runId = startRes.body.runId;
        expect(typeof runId).toBe("number");

        // 2) Poll run until completed
        let runStatus = startRes.body.data.status;
        let runData = startRes.body.data;
        for (let i = 0; i < 40 && (runStatus === "pending" || runStatus === "running"); i++) {
          await new Promise((r) => setTimeout(r, 150));
          const poll = await request(app)
            .get(`${base()}/versions/${versionId}/extraction-runs/${runId}`)
            .expect(200);
          runData = poll.body.data;
          runStatus = runData.status;
        }
        expect(runStatus).toBe("completed");
        expect(runData.mode).toBe("text_layer");

        // 3) Verify version now has 5 extracted rows and units seeded to IN
        const detail1 = await request(app).get(`${base()}/versions/${versionId}`).expect(200);
        expect(detail1.body.data.units).toBe("IN");
        expect(detail1.body.data.rows).toHaveLength(5);

        // 4) User-edit row for 2.280 (sets locked=true, min/max=2.275/2.285)
        const rows1 = detail1.body.data.rows as any[];
        const editedRows = rows1.map((r, idx) =>
          r.dimensionText === "2.280"
            ? { ...r, sortIndex: idx, minValue: "2.275", maxValue: "2.285", userEdited: true }
            : { ...r, sortIndex: idx }
        );
        await request(app)
          .put(`${base()}/versions/${versionId}/rows`)
          .send({ rows: editedRows })
          .expect(200);

        // 5) Re-extract -> locked 2.280 row must keep min/max 2.275/2.285 and locked=true
        const reStart = await request(app)
          .post(`${base()}/versions/${versionId}/extract`)
          .expect(202);
        const run2Id = reStart.body.runId;
        let run2Status = reStart.body.data.status;
        for (let i = 0; i < 40 && (run2Status === "pending" || run2Status === "running"); i++) {
          await new Promise((r) => setTimeout(r, 150));
          const poll2 = await request(app)
            .get(`${base()}/versions/${versionId}/extraction-runs/${run2Id}`)
            .expect(200);
          run2Status = poll2.body.data.status;
        }
        expect(run2Status).toBe("completed");

        const detail2 = await request(app).get(`${base()}/versions/${versionId}`).expect(200);
        const lockedRow = (detail2.body.data.rows as any[]).find((r) => r.dimensionText === "2.280");
        expect(lockedRow).toBeDefined();
        expect(lockedRow.locked).toBe(true);
        expect(Number(lockedRow.minValue)).toBeCloseTo(2.275, 5);
        expect(Number(lockedRow.maxValue)).toBeCloseTo(2.285, 5);

        // 6) GET /raster returns 300 DPI PNG
        const rasterRes = await request(app)
          .get(`${base()}/versions/${versionId}/raster`)
          .expect(200);
        expect(rasterRes.headers["content-type"]).toContain("image/png");
        expect(rasterRes.headers["x-raster-dpi"]).toBe("300");
      } finally {
        try {
          fs.unlinkSync(copiedPdf);
        } catch {
          /* ignore */
        }
      }
    });
  }
);
