import "dotenv/config";
import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { Machine } from "../entity/Machine";
import { MachineShift } from "../entity/MachineShift";

async function seed24hMachines() {
    try {
        console.log("Initializing database connection...");
        await AppDataSource.initialize();
        console.log("✅ Database connected");

        const machineRepo = AppDataSource.getRepository(Machine);
        const shiftRepo = AppDataSource.getRepository(MachineShift);

        const newMachines = [
            { name: "Milling", code: "MILL", machineType: "Milling" },
            { name: "Debur", code: "DEB", machineType: "Deburring" },
            { name: "Inspection", code: "INSP", machineType: "Inspection" },
            { name: "Dispatch", code: "DISP", machineType: "Dispatch" }
        ];

        const daysOfWeek = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

        for (const mData of newMachines) {
            let machine = await machineRepo.findOne({ where: { name: mData.name } });

            if (!machine) {
                machine = machineRepo.create({
                    name: mData.name,
                    code: mData.code,
                    machineType: mData.machineType,
                    isActive: true,
                    status: "active"
                });
                await machineRepo.save(machine);
                console.log(`+ Added Machine: ${machine.name}`);

                // Create 24/7 shifts
                for (const day of daysOfWeek) {
                    const shift = shiftRepo.create({
                        machine: machine,
                        shiftName: "24 Hours Shift",
                        dayOfWeek: day,
                        startTime: "00:00:00",
                        endTime: "23:59:59",
                        isActive: true
                    });
                    await shiftRepo.save(shift);
                }
                console.log(`  └ Generated ${daysOfWeek.length} 24h shift records for ${machine.name}`);
            } else {
                console.log(`- Skipped (exists): ${machine.name}`);
            }
        }

        console.log("\n✅ 24hr Machine seeding completed successfully.");
        process.exit(0);
    } catch (error) {
        console.error("\n❌ Error during machine seeding:", error);
        process.exit(1);
    }
}

seed24hMachines();
