
import { AppDataSource } from './src/data-source';
import { JobScheduleAssignment } from './src/entity/JobScheduleAssignment';

async function fix() {
  await AppDataSource.initialize();
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  const assignments = await repo.find({ where: { job: { id: 120 } } });
  
  for (const a of assignments) {
    if (a.notes) {
      try {
        const meta = JSON.parse(a.notes);
        if (meta._toolBreakageBlock) {
          meta._toolBreakageBlock.brokenQuantity = 50;
          meta._toolBreakageBlock.toolName = 'Material Shortage';
          meta._toolBreakageBlock.shortageItems = [
            { componentItemId: 7, componentName: 'button', quantity: 50 },
            { componentItemId: 6, componentName: 'Capacitor', quantity: 10 }
          ];
          a.notes = JSON.stringify(meta);
          await repo.save(a);
          console.log('Fixed assignment', a.id);
        }
      } catch(e) {}
    }
  }
  process.exit(0);
}
fix();

