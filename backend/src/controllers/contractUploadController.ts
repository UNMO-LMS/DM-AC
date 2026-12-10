import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Contract } from "../entity/Contract";

/**
 * Uploads files and updates the Contract 'attachments' column in DB
 */
export const uploadContractFiles = async (req: Request, res: Response) => {
    try {
        const { contractId } = req.body;
        const files = req.files as Express.Multer.File[];

        if (!contractId) {
            return res.status(400).json({ ok: false, message: "Contract ID missing" });
        }

        // If no files were actually uploaded, just return
        if (!files || files.length === 0) {
            return res.json({ ok: true, message: "No new files to save" });
        }

        // 1. Find the Contract
        const contractRepo = AppDataSource.getRepository(Contract);
        const contract = await contractRepo.findOneBy({ id: Number(contractId) });

        if (!contract) {
            return res.status(404).json({ ok: false, message: "Contract not found" });
        }

        // 2. Get existing attachments safely
        let existingAttachments: string[] = [];

        // Handle different ways TypeORM might return the JSON column
        if (Array.isArray(contract.attachments)) {
            existingAttachments = contract.attachments;
        } else if (typeof contract.attachments === 'string') {
            try {
                existingAttachments = JSON.parse(contract.attachments);
            } catch (e) {
                existingAttachments = [];
            }
        }

        // 3. Append new filenames
        // Note: If using 'originalname' in multer config, change f.filename to f.originalname
        const newFilenames = files.map((f) => f.filename || f.originalname);

        const updatedList = [...existingAttachments, ...newFilenames];

        // 4. Save back to Database
        contract.attachments = updatedList;
        await contractRepo.save(contract);

        console.log(`Updated Contract ${contractId} attachments:`, updatedList);

        return res.json({
            ok: true,
            message: "Files uploaded and DB updated",
            attachments: updatedList
        });

    } catch (error) {
        console.error("Upload error:", error);
        return res.status(500).json({ ok: false, message: "Server upload error" });
    }
};