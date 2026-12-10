import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddInvoiceXeroPaymentFields1813000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = "invoices";
    if (!(await queryRunner.hasTable(table))) return;

    const cols: Array<{ name: string; column: TableColumn }> = [
      {
        name: "xero_payment_date",
        column: new TableColumn({ name: "xero_payment_date", type: "date", isNullable: true }),
      },
      {
        name: "xero_payment_amount",
        column: new TableColumn({
          name: "xero_payment_amount",
          type: "decimal",
          precision: 14,
          scale: 2,
          isNullable: true,
        }),
      },
      {
        name: "xero_payment_reference",
        column: new TableColumn({
          name: "xero_payment_reference",
          type: "varchar",
          length: "255",
          isNullable: true,
        }),
      },
      {
        name: "xero_payment_account",
        column: new TableColumn({
          name: "xero_payment_account",
          type: "varchar",
          length: "255",
          isNullable: true,
        }),
      },
    ];

    for (const { name, column } of cols) {
      const has = await queryRunner.hasColumn(table, name);
      if (!has) await queryRunner.addColumn(table, column);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = "invoices";
    if (!(await queryRunner.hasTable(table))) return;
    for (const name of [
      "xero_payment_date",
      "xero_payment_amount",
      "xero_payment_reference",
      "xero_payment_account",
    ]) {
      if (await queryRunner.hasColumn(table, name)) {
        await queryRunner.dropColumn(table, name);
      }
    }
  }
}
