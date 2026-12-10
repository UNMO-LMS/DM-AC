import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Machine } from "../entity/Machine";

async function seedMachines() {
    try {
        console.log("Initializing database connection...");
        await AppDataSource.initialize();
        console.log("✅ Database connected");

        const repo = AppDataSource.getRepository(Machine);

        const machinesData = [
            { name: 'XD38 Sliding Head', code: 'XD38', machineType: 'Sliding Head' },
            { name: 'XP26 Sliding Head', code: 'XP26', machineType: 'Sliding Head' },
            { name: 'AZ-400A EDM Machine', code: 'AZ400A', machineType: 'EDM' },
            { name: 'GA-43SAL EDM Machine', code: 'GA43SAL', machineType: 'EDM' },
            { name: 'ONA AD35 EDM Machine', code: 'ONAAD35', machineType: 'EDM' }
        ];

        console.log("Checking and seeding machines...");

        for (const mData of machinesData) {
            const existing = await repo.findOne({ where: { code: mData.code } });

            if (!existing) {
                const machine = repo.create(mData);
                await repo.save(machine);
                console.log(`+ Added: ${mData.name}`);
            } else {
                console.log(`- Skipped (exists): ${mData.name}`);
            }
        }

        console.log("\n✅ Machine seeding completed successfully.");
        process.exit(0);
    } catch (error) {
        console.error("\n❌ Error during machine seeding:", error);
        process.exit(1);
    }
}

seedMachines();
