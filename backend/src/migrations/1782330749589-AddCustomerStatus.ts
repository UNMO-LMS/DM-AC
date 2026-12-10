import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * No-op migration.
 *
 * The original auto-generated version was a full schema reconciliation that
 * mirrored 1782324246575 (re-adding the same FKs/columns it had dropped and
 * flipping column types like text -> json). Running it would be destructive
 * and is unnecessary: the only genuinely new column (`customers.company`) is
 * handled by 1782324246575-AddCompanyToCustomer. This entry is kept so the
 * migration history stays consistent.
 */
export class AddCustomerStatus1782330749589 implements MigrationInterface {
    name = 'AddCustomerStatus1782330749589'

    public async up(_queryRunner: QueryRunner): Promise<void> {
        // Intentionally left blank — superseded by 1782324246575.
    }

    public async down(_queryRunner: QueryRunner): Promise<void> {
        // Intentionally left blank.
    }
}
