import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { AppDataSource } from "../config/data-source";
import { Contract } from "../entity/Contract";
import { getUploadsRoot } from "../utils/uploadsPath";

const router = Router();

// Configure file storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const { contractNo } = req.body;

    if (!contractNo) {
      return cb(new Error("contractNo is required for upload"), "");
    }

    const uploadPath = path.join(getUploadsRoot(), "contracts", contractNo);

    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },

  filename: function (req, file, cb) {
    const { contractNo } = req.body;
    // Clean the filename
    const fileName = file.originalname.replace(/\s+/g, "_");
    cb(null, fileName);
  },
});

const MAX_UPLOAD_MB = Number(process.env.UPLOAD_MAX_MB || 200);
const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
});

router.post("/", upload.array("attachments"), async (req: any, res) => {
  try {
    const { contractId } = req.body;
    const contractRepo = AppDataSource.getRepository(Contract);

    const contract = await contractRepo.findOne({
      where: { id: parseInt(contractId) },
    });

    if (!contract) {
      return res.status(404).json({ ok: false, message: "Contract not found" });
    }

    // Get the list of new filenames
    const newFileNames = req.files.map((file: any) => file.filename);

    // --- ROBUST ATTACHMENT FIX ---
    let existingFiles: string[] = [];
    if (Array.isArray(contract.attachments)) {
      existingFiles = contract.attachments;
    } else if (typeof contract.attachments === 'string') {
      // If DB returns a string '["file1.pdf"]', parse it
      try {
        existingFiles = JSON.parse(contract.attachments);
      } catch (e) {
        existingFiles = []; // Fallback
      }
    }
    // --- END FIX ---

    // Combine old and new file lists and save as JSON
    contract.attachments = [...existingFiles, ...newFileNames];
    await contractRepo.save(contract);

    res.json({ ok: true, files: contract.attachments });
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ ok: false, message: "Upload failed" });
  }
});

router.delete("/:contractId/:filename", async (req, res) => {
  try {
    const { contractId, filename } = req.params;
    const contractRepo = AppDataSource.getRepository(Contract);

    const contract = await contractRepo.findOne({
      where: { id: parseInt(contractId) },
    });

    if (!contract) {
      return res.status(404).json({ ok: false, message: "Contract not found" });
    }

    let existingFiles: string[] = [];
    if (Array.isArray(contract.attachments)) {
      existingFiles = contract.attachments;
    } else if (typeof contract.attachments === 'string') {
      try {
        existingFiles = JSON.parse(contract.attachments);
      } catch (e) {
        existingFiles = [];
      }
    }

    // Remove file from array
    const updatedFiles = existingFiles.filter(f => f !== filename);
    contract.attachments = updatedFiles;
    await contractRepo.save(contract);

    // Delete from disk
    const filePath = path.join(getUploadsRoot(), "contracts",
      contract.contractNo,
      filename
    );

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    res.json({ ok: true, files: contract.attachments });
  } catch (err) {
    console.error("Delete error:", err);
    res.status(500).json({ ok: false, message: "Delete failed" });
  }
});

export default router;