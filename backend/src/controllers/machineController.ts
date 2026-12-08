import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Machine } from "../entity/Machine";
import { MachineShift } from "../entity/MachineShift";
import { MachineMaintenance } from "../entity/MachineMaintenance";
import { MachineCostVariable } from "../entity/MachineCostVariable";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { UserMachine } from "../entity/UserMachine";
import { In } from "typeorm";
import { enrichMachinesWithVendorImages } from "../services/subcontractorMachineSync";
import { JobStatusNotificationService } from "../services/jobStatusNotificationService";
import {
  hasMachineActiveIssue,
  isMachineBroken,
  resolveMachineBreakdown,
} from "../services/machineBreakdownService";

const normalizeKeyValueArray = (value: any) => {
  if (!Array.isArray(value)) return null;
  const cleaned = value
    .map((entry) => {
      if (!entry) return null;
      const label = typeof entry.label === "string" ? entry.label.trim() : "";
      const val = typeof entry.value === "string" ? entry.value.trim() : "";
      if (!label && !val) return null;
      return { label, value: val };
    })
    .filter(Boolean);
  return cleaned.length ? cleaned : null;
};

const normalizeSectionPayload = (value: any) => {
  if (!Array.isArray(value)) return null;
  const hasSections = value.some(
    (entry) =>
      entry &&
      (Array.isArray(entry.items) ||
        Array.isArray(entry.rows) ||
        Array.isArray(entry.blocks))
  );
  if (!hasSections) {
    return normalizeKeyValueArray(value);
  }

  const normalizeBlocks = (blocks: any[]) =>
    (blocks || [])
      .map((block) => {
        if (!block || typeof block.type !== "string") return null;
        const type = block.type;
        if (type === "table") {
          const rows = (Array.isArray(block.rows) ? block.rows : []).map((row: any) => {
            if (Array.isArray(row?.cells)) {
              return { cells: row.cells.map((cell: any) => String(cell ?? "")) };
            }
            if (row && (row.label || row.value)) {
              return { cells: [String(row.label ?? ""), String(row.value ?? "")] };
            }
            return null;
          }).filter(Boolean);
          const columns = Number(block.columns) || 2;
          const boldColumns = Array.isArray(block.boldColumns) ? block.boldColumns : undefined;
          return { type, columns, boldColumns, rows };
        }
        if (type === "title" || type === "paragraph") {
          const text = typeof block.text === "string" ? block.text.trim() : "";
          if (!text) return null;
          const align =
            type === "title" && typeof block.align === "string"
              ? block.align.trim()
              : undefined;
          const bold = type === "title" ? Boolean(block.bold) : undefined;
          const column = typeof block.column === "string" ? block.column.trim() : undefined;
          return { type, text, align, bold, column };
        }
        if (type === "image") {
          const url = typeof block.url === "string" ? block.url.trim() : "";
          const caption = typeof block.caption === "string" ? block.caption.trim() : "";
          if (!url && !caption) return null;
          const column = typeof block.column === "string" ? block.column.trim() : undefined;
          return { type, url, caption, column };
        }
        if (type === "mediaRow") {
          const text = typeof block.text === "string" ? block.text.trim() : "";
          const imageUrl = typeof block.imageUrl === "string" ? block.imageUrl.trim() : "";
          const caption = typeof block.caption === "string" ? block.caption.trim() : "";
          const position = typeof block.position === "string" ? block.position.trim() : "right";
          if (!text && !imageUrl) return null;
          return { type, text, imageUrl, caption, position };
        }
        if (type === "imageRow") {
          const columns = Number(block.columns) === 3 ? 3 : 2;
          const images = Array.isArray(block.images)
            ? block.images.map((img: any) => ({
              url: typeof img?.url === "string" ? img.url.trim() : "",
              caption: typeof img?.caption === "string" ? img.caption.trim() : "",
            }))
            : [];
          if (!images.some((img: any) => img.url || img.caption)) return null;
          return { type, columns, images };
        }
        return null;
      })
      .filter(Boolean);

  const sections = value
    .map((section) => {
      if (!section) return null;
      const title = typeof section.title === "string" ? section.title.trim() : "";
      const layout = typeof section.layout === "string" ? section.layout.trim() : "single";
      const blocks = Array.isArray(section.blocks)
        ? normalizeBlocks(section.blocks)
        : [];
      const items = normalizeKeyValueArray(section.items || section.rows) || [];
      if (blocks.length > 0) {
        return { title, layout, blocks };
      }
      if (!title && items.length === 0) return null;
      return { title, layout, items };
    })
    .filter(Boolean);

  return sections.length ? sections : null;
};

const normalizeStringArray = (value: any) => {
  if (!Array.isArray(value)) return null;
  const cleaned = value
    .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
    .filter((entry) => entry);
  return cleaned.length ? cleaned : null;
};

function isAuthorizedAdminOrDirector(req: Request): boolean {
  const sessionUser = (req as any).session?.user;
  const authUser = (req as any).user;
  const userRole = (req as any).userRole || sessionUser?.role || authUser?.role;
  const normalized = String(userRole || "").trim().toLowerCase();
  return normalized === "admin" || normalized === "director";
}

function userCanBeAssignedToMachine(user: User): boolean {
  const role = String(user.role || "").toLowerCase();
  if (role === "machinist") return true;
  if ((role === "admin" || role === "director") && user.alsoMachinistApprovedAt) return true;
  return false;
}

export const machineController = {
  /** Public endpoint for signup / employee assignment — returns assignable machines. */
  async listForSignup(_req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(Machine);
      const machines = await repo
        .createQueryBuilder("m")
        .where("m.is_active = :active", { active: true })
        .andWhere("(m.status IS NULL OR LOWER(m.status) != :retired)", { retired: "retired" })
        .andWhere("(m.category IS NULL OR m.category IN (:...categories))", {
          categories: ["machine", "process"],
        })
        .andWhere("LOWER(COALESCE(m.category, '')) != 'subcontractor'")
        .andWhere("LOWER(COALESCE(m.machine_type, '')) NOT LIKE '%subcontractor%'")
        .andWhere("LOWER(COALESCE(m.name, '')) NOT LIKE '%subcontractor%'")
        .select(["m.id", "m.name", "m.machineType", "m.category"])
        .orderBy("m.name", "ASC")
        .getMany();
      return res.json({ ok: true, machines });
    } catch (err: any) {
      console.error("[Machines] listForSignup error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Get all machines with shifts and availability status
  async listAll(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(Machine);
      const costVarRepo = AppDataSource.getRepository(MachineCostVariable);
      const machines = await repo.find({
        relations: ["shifts"],
        order: { name: "ASC" },
      });

      const costVarsByMachine = await costVarRepo
        .createQueryBuilder("v")
        .select("v.machine_id", "machineId")
        .addSelect("SUM(v.price)", "total")
        .groupBy("v.machine_id")
        .getRawMany()
        .then((rows) => Object.fromEntries(rows.map((r) => [r.machineId, Math.round(Number(r.total || 0) * 100) / 100])));

      const operatorRows = await AppDataSource.getRepository(UserMachine)
        .createQueryBuilder("um")
        .innerJoin("um.user", "assignee")
        .innerJoin("um.machine", "resource")
        .select("resource.id", "machineId")
        .addSelect("assignee.id", "userId")
        .addSelect("assignee.fullName", "fullName")
        .getRawMany();
      const operatorsByMachine = new Map<number, Array<{ id: number; fullName: string }>>();
      for (const row of operatorRows) {
        const machineId = Number(row.machineId ?? row.machineid);
        const userId = Number(row.userId ?? row.userid);
        const fullName = String(row.fullName ?? row.fullname ?? "").trim();
        if (!machineId || !fullName) continue;
        const list = operatorsByMachine.get(machineId) || [];
        if (!list.some((op) => op.id === userId)) list.push({ id: userId, fullName });
        operatorsByMachine.set(machineId, list);
      }

      const now = new Date();
      const currentDay = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][now.getDay()];

      const machinesWithStatus = machines.map(machine => {
        // All machines operate 24 hours - no shift-based "Off Shift"
        // Status is computed from assignments by the scheduling frontend (Running/Paused/Available)
        let availabilityStatus = 'available';
        let availabilityText = 'Available';

        if (isMachineBroken(machine)) {
          availabilityStatus = 'broken';
          availabilityText = 'Machine Broken';
        } else if (hasMachineActiveIssue(machine)) {
          const sev = machine.activeBreakdown?.severity;
          availabilityStatus = 'issue';
          availabilityText =
            sev === 'quality' ? 'Quality Alert' : sev === 'critical' ? 'Machine Down' : 'Warning';
        } else if (machine.status === 'maintenance' || machine.status === 'retired' || !machine.isActive) {
          availabilityStatus = 'off';
          availabilityText = machine.status === 'maintenance' ? 'Maintenance' : 'Off';
        }

        // Working hours: 24 hours for all active machines
        const workingHours = machine.shifts?.length
          ? machine.shifts
            .filter(shift => shift.isActive && shift.dayOfWeek === currentDay)
            .map(shift => `${shift.startTime} - ${shift.endTime}`)
            .join(', ') || '24 hours'
          : '24 hours';

        return {
          ...machine,
          activeBreakdown: machine.activeBreakdown || null,
          availabilityStatus,
          availabilityText,
          workingHours,
          currentShift: null,
          hourlyCost: costVarsByMachine[machine.id] ?? 0,
          assignedOperators: operatorsByMachine.get(machine.id) || [],
        };
      });

      const enriched = await enrichMachinesWithVendorImages(machinesWithStatus);

      return res.json({ ok: true, machines: enriched });
    } catch (err: any) {
      console.error("[Machines] listAll error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Get machine by ID with relationships
  async getById(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const repo = AppDataSource.getRepository(Machine);

      const machine = await repo.findOne({
        where: { id: machineId },
        relations: ["shifts", "jobAssignments", "maintenanceRecords"],
      });

      if (!machine) {
        return res.status(404).json({ ok: false, message: "Machine not found" });
      }

      const costVarRepo = AppDataSource.getRepository(MachineCostVariable);
      const costVars = await costVarRepo.find({ where: { machineId }, order: { id: "ASC" } });
      const hourlyCost = costVars.reduce((sum, v) => sum + Number(v.price || 0), 0);
      const machineWithCost = { ...machine, costVariables: costVars, hourlyCost: Math.round(hourlyCost * 100) / 100 };

      return res.json({ ok: true, machine: machineWithCost });
    } catch (err: any) {
      console.error("[Machines] getById error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Create new machine
  async create(req: Request, res: Response) {
    try {
      const {
        name,
        code,
        machineType,
        status,
        capacityPerHour,
        setupTimeMinutes,
        description,
        location,
        isActive,
        imageUrl,
        galleryImages,
        specifications,
        characteristics,
        characteristicImages,
        category,
      } = req.body;

      if (!name || !code) {
        return res.status(400).json({ ok: false, message: "Name and code are required" });
      }

      const repo = AppDataSource.getRepository(Machine);

      // Check if code already exists
      const existing = await repo.findOne({ where: { code } });
      if (existing) {
        return res.status(400).json({ ok: false, message: "Machine code already exists" });
      }

      const normalizedCategory = ["machine", "process", "subcontractor"].includes(String(category || ""))
        ? String(category)
        : "machine";
      const normalizedStatus = String(status || "active").toLowerCase();
      // Shop-floor machines/processes created from Scheduling must be requestable by machinists.
      // Keep isActive true whenever status is active/maintenance (unless explicitly retired/inactive).
      let normalizedActive =
        isActive !== undefined ? Boolean(isActive) : true;
      if (normalizedCategory === "machine" || normalizedCategory === "process") {
        if (normalizedStatus === "retired" || normalizedStatus === "inactive") {
          normalizedActive = false;
        } else if (normalizedStatus === "active" || normalizedStatus === "maintenance") {
          normalizedActive = true;
        }
      }

      const machine = repo.create({
        name,
        code,
        machineType: normalizedCategory === "subcontractor" ? null : (machineType || null),
        category: normalizedCategory,
        status: status || "active",
        capacityPerHour: normalizedCategory === "subcontractor" ? null : (Number.isFinite(Number(capacityPerHour)) ? Number(capacityPerHour) : null),
        setupTimeMinutes: normalizedCategory === "subcontractor" ? 0 : (Number.isFinite(Number(setupTimeMinutes)) ? Number(setupTimeMinutes) : 0),
        description: description || null,
        location: location || null,
        isActive: normalizedActive,
        imageUrl: imageUrl || null,
        galleryImages: normalizeStringArray(galleryImages),
        specifications: normalizeSectionPayload(specifications),
        characteristics: normalizeSectionPayload(characteristics),
        characteristicImages: normalizeStringArray(characteristicImages),
      } as any);

      await repo.save(machine);

      return res.json({ ok: true, message: "Machine created successfully", machine });
    } catch (err: any) {
      console.error("[Machines] create error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Update machine
  async update(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const repo = AppDataSource.getRepository(Machine);

      const machine = await repo.findOne({ where: { id: machineId } });

      if (!machine) {
        return res.status(404).json({ ok: false, message: "Machine not found" });
      }

      const {
        name,
        code,
        machineType,
        status,
        capacityPerHour,
        setupTimeMinutes,
        description,
        location,
        isActive,
        imageUrl,
        galleryImages,
        specifications,
        characteristics,
        characteristicImages,
        category,
      } = req.body;

      // Check if code is being changed and if it already exists
      if (code && code !== machine.code) {
        const existing = await repo.findOne({ where: { code } });
        if (existing) {
          return res.status(400).json({ ok: false, message: "Machine code already exists" });
        }
        machine.code = code;
      }

      if (name !== undefined) machine.name = name;
      if (category !== undefined) machine.category = category;
      const currentCategory = machine.category || "machine";

      if (currentCategory === "subcontractor") {
        machine.machineType = null;
        machine.capacityPerHour = null;
        machine.setupTimeMinutes = 0;
      } else {
        if (machineType !== undefined) machine.machineType = machineType;
        if (capacityPerHour !== undefined) {
          machine.capacityPerHour = Number.isFinite(Number(capacityPerHour)) ? Number(capacityPerHour) : null;
        }
        if (setupTimeMinutes !== undefined) {
          machine.setupTimeMinutes = Number.isFinite(Number(setupTimeMinutes)) ? Number(setupTimeMinutes) : 0;
        }
      }

      if (
        status !== undefined &&
        status !== machine.status &&
        ["maintenance", "retired", "off"].includes(String(status).toLowerCase())
      ) {
        const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
        const activeCount = await assignmentRepo.count({
          where: {
            machine: { id: machineId },
            schedulingStatus: In(["running", "setup_ready", "paused"]),
          },
        });
        if (activeCount > 0) {
          return res.status(400).json({
            ok: false,
            message: `Cannot set machine to "${status}" while ${activeCount} job(s) are still active on it.`,
            details: `"${machine.name}" has running, setup, or paused work in the schedule.`,
            resolution:
              "Pause or complete the active job(s) on this machine first, then change the machine status.",
          });
        }
      }

      if (status !== undefined) machine.status = status;
      if (description !== undefined) machine.description = description;
      if (location !== undefined) machine.location = location;
      if (isActive !== undefined) machine.isActive = Boolean(isActive);

      // Keep shop-floor machines/processes requestable when marked Active/Maintenance
      const effectiveCategory = machine.category || "machine";
      const effectiveStatus = String(machine.status || "").toLowerCase();
      if (effectiveCategory === "machine" || effectiveCategory === "process") {
        if (effectiveStatus === "retired" || effectiveStatus === "inactive") {
          machine.isActive = false;
        } else if (
          (status !== undefined || isActive === undefined) &&
          (effectiveStatus === "active" || effectiveStatus === "maintenance")
        ) {
          machine.isActive = true;
        }
      }

      if (imageUrl !== undefined) machine.imageUrl = imageUrl;
      if (galleryImages !== undefined) machine.galleryImages = normalizeStringArray(galleryImages);
      if (specifications !== undefined) machine.specifications = normalizeSectionPayload(specifications) as any;
      if (characteristics !== undefined) machine.characteristics = normalizeSectionPayload(characteristics) as any;
      if (characteristicImages !== undefined) {
        machine.characteristicImages = normalizeStringArray(characteristicImages);
      }

      await repo.save(machine);

      if (
        machine.category === "machine" &&
        machine.workCategoryId &&
        (status !== undefined || isActive !== undefined) &&
        effectiveStatus === "active"
      ) {
        const { retryUnassignedCategoryOperations } = await import(
          "../services/schedulingCategoryBackfillService"
        );
        void retryUnassignedCategoryOperations(machine.workCategoryId).catch((err) =>
          console.warn("[Machines] category assignment retry failed:", err)
        );
      }

      return res.json({ ok: true, message: "Machine updated successfully", machine });
    } catch (err: any) {
      console.error("[Machines] update error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Upload or append machine images
  async addImage(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const repo = AppDataSource.getRepository(Machine);
      const machine = await repo.findOne({ where: { id: machineId } });
      if (!machine) {
        return res.status(404).json({ ok: false, message: "Machine not found" });
      }
      if (!req.file) {
        return res.status(400).json({ ok: false, message: "No file uploaded" });
      }

      const filePath = `/uploads/machines/${req.file.filename}`;
      const imageType = String(req.body.type || "gallery").toLowerCase();

      if (imageType === "main") {
        machine.imageUrl = filePath;
      } else if (imageType === "characteristic") {
        const current = machine.characteristicImages || [];
        machine.characteristicImages = [...current, filePath];
      } else {
        const current = machine.galleryImages || [];
        machine.galleryImages = [...current, filePath];
      }

      await repo.save(machine);
      return res.json({ ok: true, machine, filePath });
    } catch (err: any) {
      console.error("[Machines] addImage error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Remove machine images
  async removeImage(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const { url, type } = req.body || {};
      const repo = AppDataSource.getRepository(Machine);
      const machine = await repo.findOne({ where: { id: machineId } });
      if (!machine) {
        return res.status(404).json({ ok: false, message: "Machine not found" });
      }

      const targetUrl = typeof url === "string" ? url : "";
      const imageType = String(type || "gallery").toLowerCase();

      if (imageType === "main") {
        if (machine.imageUrl === targetUrl) {
          machine.imageUrl = null;
        }
      } else if (imageType === "characteristic") {
        machine.characteristicImages = (machine.characteristicImages || []).filter(
          (item) => item !== targetUrl
        );
      } else {
        machine.galleryImages = (machine.galleryImages || []).filter(
          (item) => item !== targetUrl
        );
      }

      await repo.save(machine);
      return res.json({ ok: true, machine });
    } catch (err: any) {
      console.error("[Machines] removeImage error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Delete machine
  async delete(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const repo = AppDataSource.getRepository(Machine);

      const machine = await repo.findOne({
        where: { id: machineId },
        relations: ["jobAssignments"],
      });

      if (!machine) {
        return res.status(404).json({ ok: false, message: "Machine not found" });
      }

      // Check if machine has active job assignments
      if (machine.jobAssignments && machine.jobAssignments.length > 0) {
        const activeAssignments = machine.jobAssignments.filter(
          (assignment) =>
            assignment.schedulingStatus !== "completed" && assignment.schedulingStatus !== "cancelled"
        );
        if (activeAssignments.length > 0) {
          return res.status(400).json({
            ok: false,
            message:
              "This machine is currently assigned to a job and cannot be deleted. Unassign or complete the job first.",
          });
        }
      }

      await repo.remove(machine);

      return res.json({ ok: true, message: "Machine deleted successfully" });
    } catch (err: any) {
      console.error("[Machines] delete error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Get machine shifts
  async getShifts(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const shiftRepo = AppDataSource.getRepository(MachineShift);

      const shifts = await shiftRepo.find({
        where: { machine: { id: machineId } },
        order: { dayOfWeek: "ASC", startTime: "ASC" },
      });

      return res.json({ ok: true, shifts });
    } catch (err: any) {
      console.error("[Machines] getShifts error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Create machine shift
  async createShift(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      let { shiftName, dayOfWeek, startTime, endTime, isActive } = req.body;

      if (!dayOfWeek || !startTime || !endTime) {
        return res.status(400).json({
          ok: false,
          message: "dayOfWeek, startTime, and endTime are required",
        });
      }

      if (!shiftName) {
        const formattedDay = dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1).toLowerCase();
        shiftName = `${formattedDay} Shift (${startTime} - ${endTime})`;
      }

      const machineRepo = AppDataSource.getRepository(Machine);
      const machine = await machineRepo.findOne({ where: { id: machineId } });

      if (!machine) {
        return res.status(404).json({ ok: false, message: "Machine not found" });
      }

      const shiftRepo = AppDataSource.getRepository(MachineShift);
      const shift = shiftRepo.create({
        machine,
        shiftName,
        dayOfWeek,
        startTime,
        endTime,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      });

      await shiftRepo.save(shift);

      return res.json({ ok: true, message: "Shift created successfully", shift });
    } catch (err: any) {
      console.error("[Machines] createShift error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Update machine shift
  async updateShift(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const shiftId = Number(req.params.shiftId);
      const { dayOfWeek, startTime, endTime, isActive, shiftName } = req.body;

      const shiftRepo = AppDataSource.getRepository(MachineShift);
      const shift = await shiftRepo.findOne({
        where: { id: shiftId, machine: { id: machineId } },
        relations: ["machine"],
      });

      if (!shift) {
        return res.status(404).json({ ok: false, message: "Shift not found" });
      }

      if (dayOfWeek !== undefined) shift.dayOfWeek = dayOfWeek;
      if (startTime !== undefined) shift.startTime = startTime;
      if (endTime !== undefined) shift.endTime = endTime;
      if (isActive !== undefined) shift.isActive = Boolean(isActive);

      if (shiftName) {
        shift.shiftName = shiftName;
      } else if (dayOfWeek || startTime || endTime) {
        const day = (shift.dayOfWeek || "monday").toString();
        const formattedDay = day.charAt(0).toUpperCase() + day.slice(1).toLowerCase();
        shift.shiftName = `${formattedDay} Shift (${shift.startTime} - ${shift.endTime})`;
      }

      await shiftRepo.save(shift);
      return res.json({ ok: true, message: "Shift updated successfully", shift });
    } catch (err: any) {
      console.error("[Machines] updateShift error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Delete machine shift
  async deleteShift(req: Request, res: Response) {
    try {
      const shiftId = Number(req.params.shiftId);
      const shiftRepo = AppDataSource.getRepository(MachineShift);

      const shift = await shiftRepo.findOne({ where: { id: shiftId } });

      if (!shift) {
        return res.status(404).json({ ok: false, message: "Shift not found" });
      }

      await shiftRepo.remove(shift);

      return res.json({ ok: true, message: "Shift deleted successfully" });
    } catch (err: any) {
      console.error("[Machines] deleteShift error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Get machine maintenance records
  async getMaintenance(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const maintenanceRepo = AppDataSource.getRepository(MachineMaintenance);

      const maintenanceRecords = await maintenanceRepo.find({
        where: { machine: { id: machineId } },
        order: { startDatetime: "DESC" },
      });

      return res.json({ ok: true, maintenanceRecords });
    } catch (err: any) {
      console.error("[Machines] getMaintenance error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Create maintenance record
  async createMaintenance(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const { maintenanceType, startDatetime, endDatetime, description, status } = req.body;

      if (!maintenanceType || !startDatetime || !endDatetime) {
        return res.status(400).json({
          ok: false,
          message: "maintenanceType, startDatetime, and endDatetime are required",
        });
      }

      const machineRepo = AppDataSource.getRepository(Machine);
      const machine = await machineRepo.findOne({ where: { id: machineId } });

      if (!machine) {
        return res.status(404).json({ ok: false, message: "Machine not found" });
      }

      const normalizedStatus =
        String(status || "scheduled").toLowerCase() === "completed" ? "completed" : "scheduled";

      const maintenanceRepo = AppDataSource.getRepository(MachineMaintenance);
      const maintenance = maintenanceRepo.create({
        machine,
        maintenanceType,
        startDatetime: new Date(startDatetime),
        endDatetime: new Date(endDatetime),
        description: description || null,
        status: normalizedStatus,
        completedAt: normalizedStatus === "completed" ? new Date() : null,
        createdBy: (req as any).userId || null,
      });

      await maintenanceRepo.save(maintenance);

      // Notify admins/directors and machine stakeholders that the machine is unavailable
      try {
        const recipientIds = await JobStatusNotificationService.getRecipientUserIds(machineId);
        if (recipientIds.length) {
          const startLabel = new Date(startDatetime).toLocaleString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
          const endLabel = new Date(endDatetime).toLocaleString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
          const notificationRepo = AppDataSource.getRepository(Notification);
          await notificationRepo.save(
            recipientIds.map((userId) =>
              notificationRepo.create({
                userId,
                type: "machine_maintenance",
                icon: "wrench",
                message: `${machine.name} is scheduled for maintenance (${startLabel} – ${endLabel}) and will not be available for jobs during this period.`,
                meta: {
                  machineId,
                  machineName: machine.name,
                  maintenanceId: maintenance.id,
                  startDatetime,
                  endDatetime,
                  action: "scheduled",
                },
                isRead: 0,
              })
            )
          );
        }
      } catch (notifyErr) {
        console.warn("[Machines] Failed to send maintenance notifications", notifyErr);
      }

      return res.json({ ok: true, message: "Maintenance record created successfully", maintenance });
    } catch (err: any) {
      console.error("[Machines] createMaintenance error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Update maintenance record
  async updateMaintenance(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const maintenanceId = Number(req.params.maintenanceId);
      const { maintenanceType, startDatetime, endDatetime, description, status } = req.body;

      const maintenanceRepo = AppDataSource.getRepository(MachineMaintenance);
      const maintenance = await maintenanceRepo.findOne({
        where: { id: maintenanceId, machine: { id: machineId } },
        relations: ["machine"],
      });

      if (!maintenance) {
        return res.status(404).json({ ok: false, message: "Maintenance record not found" });
      }

      if (maintenanceType !== undefined) maintenance.maintenanceType = maintenanceType;
      if (startDatetime !== undefined) maintenance.startDatetime = new Date(startDatetime);
      if (endDatetime !== undefined) maintenance.endDatetime = new Date(endDatetime);
      if (description !== undefined) maintenance.description = description;

      if (status !== undefined) {
        const next = String(status).toLowerCase();
        maintenance.status = next === "completed" ? "completed" : next === "cancelled" ? "cancelled" : "scheduled";
        if (maintenance.status === "completed" && !maintenance.completedAt) {
          maintenance.completedAt = new Date();
        }
        if (maintenance.status !== "completed") {
          maintenance.completedAt = null;
        }
      }

      await maintenanceRepo.save(maintenance);
      return res.json({ ok: true, message: "Maintenance record updated successfully", maintenance });
    } catch (err: any) {
      console.error("[Machines] updateMaintenance error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Delete maintenance record
  async deleteMaintenance(req: Request, res: Response) {
    try {
      const maintenanceId = Number(req.params.maintenanceId);
      const maintenanceRepo = AppDataSource.getRepository(MachineMaintenance);

      const maintenance = await maintenanceRepo.findOne({ where: { id: maintenanceId } });

      if (!maintenance) {
        return res.status(404).json({ ok: false, message: "Maintenance record not found" });
      }

      await maintenanceRepo.remove(maintenance);

      return res.json({ ok: true, message: "Maintenance record deleted successfully" });
    } catch (err: any) {
      console.error("[Machines] deleteMaintenance error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  // Cost Calculator: list variables and computed hourly cost
  async getCostVariables(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const repo = AppDataSource.getRepository(MachineCostVariable);
      const vars = await repo.find({ where: { machineId }, order: { id: "ASC" } });
      const total = vars.reduce((sum, v) => sum + Number(v.price || 0), 0);
      return res.json({
        ok: true,
        variables: vars.map((v) => ({ id: v.id, variableName: v.variableName, price: Number(v.price), notes: v.notes })),
        hourlyCost: Math.round(total * 100) / 100,
      });
    } catch (err: any) {
      console.error("[Machines] getCostVariables error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async addCostVariable(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const { variableName, price, notes } = req.body;
      const machineRepo = AppDataSource.getRepository(Machine);
      const machine = await machineRepo.findOne({ where: { id: machineId } });
      if (!machine) return res.status(404).json({ ok: false, message: "Machine not found" });

      const repo = AppDataSource.getRepository(MachineCostVariable);
      const variable = repo.create({
        machineId,
        variableName: variableName || "Cost",
        price: Number(price) || 0,
        notes: notes || null,
      });
      await repo.save(variable);
      return res.json({ ok: true, variable: { id: variable.id, variableName: variable.variableName, price: Number(variable.price), notes: variable.notes } });
    } catch (err: any) {
      console.error("[Machines] addCostVariable error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async updateCostVariable(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const varId = Number(req.params.varId);
      const { variableName, price, notes } = req.body;
      const repo = AppDataSource.getRepository(MachineCostVariable);
      const variable = await repo.findOne({ where: { id: varId, machineId } });
      if (!variable) return res.status(404).json({ ok: false, message: "Cost variable not found" });

      if (variableName !== undefined) variable.variableName = variableName;
      if (price !== undefined) variable.price = Number(price) || 0;
      if (notes !== undefined) variable.notes = notes || null;
      await repo.save(variable);
      return res.json({ ok: true, variable: { id: variable.id, variableName: variable.variableName, price: Number(variable.price), notes: variable.notes } });
    } catch (err: any) {
      console.error("[Machines] updateCostVariable error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async deleteCostVariable(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const varId = Number(req.params.varId);
      const repo = AppDataSource.getRepository(MachineCostVariable);
      const variable = await repo.findOne({ where: { id: varId, machineId } });
      if (!variable) return res.status(404).json({ ok: false, message: "Cost variable not found" });
      await repo.remove(variable);
      return res.json({ ok: true, message: "Cost variable deleted" });
    } catch (err: any) {
      console.error("[Machines] deleteCostVariable error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** List machinists directly assigned to this machine (UserMachine). */
  async getAssignedUsers(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const machineRepo = AppDataSource.getRepository(Machine);
      const machine = await machineRepo.findOne({ where: { id: machineId } });
      if (!machine) {
        return res.status(404).json({ ok: false, message: "Machine not found" });
      }

      const rows = await AppDataSource.getRepository(UserMachine).find({
        where: { machine: { id: machineId } },
        relations: ["user"],
        order: { id: "ASC" },
      });

      const users = rows
        .filter((um) => um.user?.id)
        .map((um) => ({
          id: um.user.id,
          fullName: um.user.fullName,
          role: um.user.role,
          alsoMachinistApproved: !!um.user.alsoMachinistApprovedAt,
        }));

      return res.json({ ok: true, users });
    } catch (err: any) {
      console.error("[Machines] getAssignedUsers error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Replace direct machine→operator assignments (when workflow tags are not used). */
  async setAssignedUsers(req: Request, res: Response) {
    try {
      if (!isAuthorizedAdminOrDirector(req)) {
        return res.status(403).json({
          ok: false,
          message: "Only Admin or Director can assign operators to a machine.",
        });
      }

      const machineId = Number(req.params.id);
      const { userIds } = req.body;
      const ids = Array.isArray(userIds)
        ? [...new Set(userIds.map((x: unknown) => Number(x)).filter((n: number) => Number.isFinite(n) && n > 0))]
        : [];

      const machineRepo = AppDataSource.getRepository(Machine);
      const machine = await machineRepo.findOne({ where: { id: machineId } });
      if (!machine) {
        return res.status(404).json({ ok: false, message: "Machine not found" });
      }

      if (machine.category === "subcontractor") {
        return res.status(400).json({ ok: false, message: "Cannot assign operators to a subcontractor" });
      }

      const userRepo = AppDataSource.getRepository(User);
      const umRepo = AppDataSource.getRepository(UserMachine);

      const eligibleUsers =
        ids.length > 0
          ? await userRepo.find({
              where: { id: In(ids) },
            })
          : [];

      const validIds = eligibleUsers.filter(userCanBeAssignedToMachine).map((u) => u.id);
      const skipped = ids.filter((id) => !validIds.includes(id));

      await umRepo.delete({ machine: { id: machineId } });

      for (const uid of validIds) {
        const user = eligibleUsers.find((u) => u.id === uid);
        if (!user) continue;
        await umRepo.save(umRepo.create({ machine, user }));
      }

      const rows = await umRepo.find({
        where: { machine: { id: machineId } },
        relations: ["user"],
        order: { id: "ASC" },
      });

      const users = rows
        .filter((um) => um.user?.id)
        .map((um) => ({
          id: um.user.id,
          fullName: um.user.fullName,
          role: um.user.role,
          alsoMachinistApproved: !!um.user.alsoMachinistApprovedAt,
        }));

      return res.json({
        ok: true,
        users,
        skippedUserIds: skipped,
        message:
          skipped.length > 0
            ? "Some users were skipped because they are not machinists or Admin & Machinist."
            : "Machine operators updated.",
      });
    } catch (err: any) {
      console.error("[Machines] setAssignedUsers error", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  /** Resolve shop-floor Machine Down — clears machine-level lock for all ops. */
  async resolveBreakdown(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.id);
      const userId = (req as any).user?.id || (req as any).userId;
      const { resolutionNotes } = req.body || {};

      if (!machineId) {
        return res.status(400).json({ ok: false, message: "Invalid machine id" });
      }

      const machine = await AppDataSource.getRepository(Machine).findOne({ where: { id: machineId } });
      if (!machine) {
        return res.status(404).json({ ok: false, message: "Machine not found" });
      }
      if (!hasMachineActiveIssue(machine)) {
        return res.status(400).json({ ok: false, message: "This machine has no open issue to resolve" });
      }

      const userRepo = AppDataSource.getRepository(User);
      const currentUser = userId ? await userRepo.findOne({ where: { id: userId } }) : null;
      const resolverName = currentUser?.fullName || "Admin / Director";

      const result = await resolveMachineBreakdown(machineId, {
        userId,
        resolverName,
        resolutionNotes,
      });

      try {
        await JobStatusNotificationService.broadcastJobStatusChange(
          { id: 0, machine: result.machine, schedulingStatus: "pending" } as any,
          "running",
          {
            message: `✅ Machine Break Resolved: "${(result.resolvedTitles || []).join(", ") || "Machine Down"}" on ${result.machine.name} by ${resolverName}. All operations unlocked.`,
            type: "machine_issue_resolved",
            icon: "✅",
          }
        );
      } catch {
        /* ignore broadcast errors */
      }

      return res.json({
        ok: true,
        message: "Machine break resolved — machine unlocked.",
        machine: {
          ...result.machine,
          activeBreakdown: null,
          availabilityStatus: "available",
          availabilityText: "Available",
        },
        resolved_titles: result.resolvedTitles,
        cleared_assignment_ids: result.clearedAssignmentIds,
      });
    } catch (err: any) {
      console.error("[Machines] resolveBreakdown error", err);
      return res.status(500).json({ ok: false, message: err.message || "Failed to resolve machine break" });
    }
  },
};

