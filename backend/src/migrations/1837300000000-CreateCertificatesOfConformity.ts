import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateCertificatesOfConformity1837300000000 implements MigrationInterface {
  name = "CreateCertificatesOfConformity1837300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.hasTable("certificates_of_conformity");
    if (exists) return;
    await queryRunner.query(`
      CREATE TABLE certificates_of_conformity (
        id INT NOT NULL AUTO_INCREMENT,
        sales_order_id INT NOT NULL,
        despatch_note_id INT NOT NULL,
        invoice_id INT NULL,
        coc_number VARCHAR(100) NOT NULL,
        customer_name VARCHAR(255) NULL,
        customer_po VARCHAR(255) NULL,
        po_line_no VARCHAR(255) NULL,
        lines_json TEXT NULL,
        deviation_ref VARCHAR(255) NULL,
        deviation_description TEXT NULL,
        material_certification TINYINT(1) NOT NULL DEFAULT 0,
        treatment_cocs TINYINT(1) NOT NULL DEFAULT 0,
        material_allocation TINYINT(1) NOT NULL DEFAULT 0,
        part_identification TINYINT(1) NOT NULL DEFAULT 0,
        inspection_report TINYINT(1) NOT NULL DEFAULT 0,
        testing TINYINT(1) NOT NULL DEFAULT 0,
        qc_role VARCHAR(100) NOT NULL DEFAULT 'Quality Manager',
        qc_name VARCHAR(255) NULL,
        qc_date DATE NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'issued',
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        UNIQUE KEY UQ_COC_DESPATCH_NOTE (despatch_note_id),
        KEY IDX_COC_SALES_ORDER (sales_order_id)
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("certificates_of_conformity")) {
      await queryRunner.query(`DROP TABLE certificates_of_conformity`);
    }
  }
}
