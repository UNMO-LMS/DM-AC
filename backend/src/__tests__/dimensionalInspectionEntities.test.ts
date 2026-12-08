import "reflect-metadata";
import { getMetadataArgsStorage } from "typeorm";
import { CreateJobDimensionalInspectionTables1930000000000 } from "../migrations/1930000000000-CreateJobDimensionalInspectionTables";
import { JobDimensionalPlan } from "../entity/JobDimensionalPlan";
import { JobDimensionalPlanVersion, DIMENSIONAL_DRAFT_SLOT } from "../entity/JobDimensionalPlanVersion";
import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";
import { JobDimensionalClickRegion } from "../entity/JobDimensionalClickRegion";
import { JobDimensionalExtractionRun } from "../entity/JobDimensionalExtractionRun";

function tableName(entity: Function): string {
  return getMetadataArgsStorage().tables.find((t) => t.target === entity)?.name ?? "";
}

function columnProps(entity: Function, prop: string) {
  return getMetadataArgsStorage().columns.find((c) => c.target === entity && c.propertyName === prop);
}

function entityUniques(entity: Function): string[][] {
  return getMetadataArgsStorage()
    .uniques.filter((u) => u.target === entity)
    .map((u) => {
      const cols = u.columns;
      const list = Array.isArray(cols) ? cols : [];
      return list.slice().sort();
    });
}

describe("Dimensional Inspection — entity decorator metadata", () => {
  it("job_dimensional_plans: one plan per job (unique sales_order_item_job_id)", () => {
    expect(tableName(JobDimensionalPlan)).toBe("job_dimensional_plans");
    expect(columnProps(JobDimensionalPlan, "salesOrderItemJobId")?.options.unique).toBe(true);
  });

  it("job_dimensional_plan_versions: monotonic version_no + one draft per plan", () => {
    expect(tableName(JobDimensionalPlanVersion)).toBe("job_dimensional_plan_versions");
    expect(entityUniques(JobDimensionalPlanVersion)).toEqual(
      expect.arrayContaining([
        ["planId", "versionNo"],
        ["draftSlot", "planId"],
      ])
    );
    expect(DIMENSIONAL_DRAFT_SLOT).toBe("DRAFT");
    expect(columnProps(JobDimensionalPlanVersion, "units")?.options.nullable).toBe(true);
    expect(columnProps(JobDimensionalPlanVersion, "units")?.options.default).toBeUndefined();
  });

  it("job_dimensional_plan_rows: integer ref, unique per version", () => {
    expect(tableName(JobDimensionalPlanRow)).toBe("job_dimensional_plan_rows");
    expect(columnProps(JobDimensionalPlanRow, "ref")?.options.type).toBe("int");
    expect(entityUniques(JobDimensionalPlanRow)).toEqual(
      expect.arrayContaining([["planVersionId", "ref"]])
    );
  });

  it("job_dimensional_click_regions: PDF user-space rect columns", () => {
    expect(tableName(JobDimensionalClickRegion)).toBe("job_dimensional_click_regions");
    expect(columnProps(JobDimensionalClickRegion, "rectX")).toBeDefined();
    expect(columnProps(JobDimensionalClickRegion, "page")).toBeDefined();
  });

  it("job_dimensional_extraction_runs: async status + extraction mode", () => {
    expect(tableName(JobDimensionalExtractionRun)).toBe("job_dimensional_extraction_runs");
    expect(columnProps(JobDimensionalExtractionRun, "status")?.options.enum).toEqual(
      expect.arrayContaining(["pending", "running", "completed", "failed"])
    );
    expect(columnProps(JobDimensionalExtractionRun, "mode")?.options.enum).toEqual(
      expect.arrayContaining(["text_layer", "ocr_whole", "click_ocr"])
    );
  });
});

describe("Dimensional Inspection — migration SQL contract", () => {
  const migration = new CreateJobDimensionalInspectionTables1930000000000();

  it("declares expected migration name", () => {
    expect(migration.name).toBe("CreateJobDimensionalInspectionTables1930000000000");
  });

  it("down() drops tables in child-first order", async () => {
    const queries: string[] = [];
    const runner = {
      hasTable: async (name: string) =>
        [
          "job_dimensional_extraction_runs",
          "job_dimensional_click_regions",
          "job_dimensional_plan_rows",
          "job_dimensional_plan_versions",
          "job_dimensional_plans",
        ].includes(name),
      query: async (sql: string) => {
        queries.push(sql.trim());
      },
    };
    await migration.down(runner as any);
    expect(queries[0]).toMatch(/job_dimensional_extraction_runs/i);
    expect(queries[queries.length - 1]).toMatch(/job_dimensional_plans/i);
  });

  it("up() is idempotent when plans table already exists", async () => {
    const runner = {
      hasTable: async () => true,
      query: jest.fn(),
    };
    await migration.up(runner as any);
    expect(runner.query).not.toHaveBeenCalled();
  });
});
