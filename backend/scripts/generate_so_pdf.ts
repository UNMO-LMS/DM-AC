import path from 'path';
import fs from 'fs';
import { AppDataSource } from '../src/config/data-source';
import { SalesOrder } from '../src/entity/SalesOrder';
import { buildSalesOrderPdfData } from '../src/controllers/salesOrderController';
import { generateSalesOrderPDF } from '../src/utils/pdfGenerator';

const idArg = process.argv[2] || '56';
const id = Number(idArg);

async function main() {
    try {
        await AppDataSource.initialize();
        const repo = AppDataSource.getRepository(SalesOrder);
        // Try to find by numeric id first, then by sales_order_number like 'SO-0056'
        let order = await repo.findOne({ where: { id }, relations: ['customer', 'items'] });
        if (!order) {
            const soNumber = `SO-${String(id).padStart(4, '0')}`;
            order = await repo.findOne({ where: { sales_order_number: soNumber }, relations: ['customer', 'items'] });
        }
        if (!order) {
            console.error('Sales order not found:', id);
            process.exit(2);
        }
        const data = await buildSalesOrderPdfData(order as any);
        const buffer = await generateSalesOrderPDF(data as any);
        const outDir = path.resolve(__dirname, '..', 'output');
        if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
        const filename = path.join(outDir, `SalesOrder-SO-${String(id).padStart(4, '0')}.pdf`);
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
