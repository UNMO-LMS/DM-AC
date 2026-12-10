import path from 'path';
import fs from 'fs';
import { AppDataSource } from '../src/config/data-source';
import { Quotation } from '../src/entity/Quotation';
import { buildQuotationPdfData } from '../src/controllers/quotationController';
import { generateQuotationPDF } from '../src/utils/pdfGenerator';

const idArg = process.argv[2];
const id = idArg ? Number(idArg) : undefined;

async function main() {
    try {
        await AppDataSource.initialize();
        const repo = AppDataSource.getRepository(Quotation);
        let quotation = id ? await repo.findOne({ where: { id }, relations: ['customer', 'items', 'items.item'] }) : null;
        if (!quotation) {
            // fallback: pick the most recent quotation
            const rows = await repo.find({ relations: ['customer', 'items', 'items.item'], order: { id: 'DESC' }, take: 1 });
            quotation = rows && rows.length ? rows[0] : null;
            if (!quotation) {
                console.error('No quotations found in database');
                process.exit(2);
            }
            console.log('Falling back to latest quotation id:', quotation.id);
        }
        const data = buildQuotationPdfData(quotation as any);
        const buffer = await generateQuotationPDF(data as any);
        const outDir = path.resolve(__dirname, '..', 'output');
        if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
        const filename = path.join(outDir, `Quotation-QT-${String(id).padStart(5, '0')}.pdf`);
        fs.writeFileSync(filename, buffer);
        console.log('Wrote PDF to', filename);
        await AppDataSource.destroy();
    } catch (err) {
        console.error('Failed to generate PDF:', err);
        try { await AppDataSource.destroy(); } catch (e) { }
        process.exit(1);
    }
}

main();
