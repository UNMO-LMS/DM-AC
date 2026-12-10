import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from "typeorm";

@Entity("visitor_logbook_entries")
export class VisitorLogbookEntry {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "visitor_name", length: 150 })
  visitorName!: string;

  @Column({ length: 200, nullable: true })
  company!: string | null;

  @Column({ name: "reason_for_visit", type: "text", nullable: true })
  reasonForVisit!: string | null;

  @Column({ name: "time_in", type: "datetime" })
  timeIn!: Date;

  @Column({ name: "time_out", type: "datetime", nullable: true })
  timeOut!: Date | null;

  @Column({ name: "meeting_with", length: 150, nullable: true })
  meetingWith!: string | null;

  @Column({ name: "signature_data", type: "longtext", nullable: true })
  signatureData!: string | null;

  @Column({ name: "visit_date", type: "date" })
  visitDate!: string;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}
