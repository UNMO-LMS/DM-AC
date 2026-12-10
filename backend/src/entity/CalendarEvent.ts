import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn
} from "typeorm";

@Entity({ name: "calendar_events" })
export class CalendarEvent {
  @PrimaryGeneratedColumn()
  id: number;

  // NEW — Event Type
  @Column({
    type: "enum",
    enum: ["event", "task", "appointment", "absence"],
    default: "event"
  })
  type: string;

  @Column()
  title: string;

  @Column({ type: "text", nullable: true })
  description: string;

  // For normal events and appointments
  @Column({ type: "date", nullable: true })
  date: string;

  @Column({ type: "time", nullable: true })
  startTime: string;

  @Column({ type: "time", nullable: true })
  endTime: string;

  // Task-specific
  @Column({ type: "datetime", nullable: true })
  deadline: Date;

  // Absence-specific
  @Column({ type: "date", nullable: true })
  startDate: string;

  @Column({ type: "date", nullable: true })
  endDate: string;

  @Column({
    type: "enum",
    enum: ["sickness", "paid_leave", "other"],
    nullable: true
  })
  leaveType: string;

  // Recurrence
  @Column({
    type: "enum",
    enum: ["none", "daily", "weekly", "monthly", "yearly"],
    default: "none"
  })
  repeat: string;

  // Guests for events
  @Column({ type: "json", nullable: true })
  guests: number[];

  @Column({ type: "varchar", length: 255, nullable: true })
  location: string;

  @Column({ type: "varchar", length: 255, nullable: true })
  videoLink: string;

  @Column({ type: "json", nullable: true })
  attachments: string[];

  @Column({
    type: "enum",
    enum: ["low", "medium", "urgent"],
    default: "low"
  })
  priority: string;

  @Column({ type: "int", nullable: true })
  assignedTo: number;

  @Column({ type: "int", nullable: true })
  createdBy: number;

  @Column({ type: "tinyint", width: 1, default: 0 })
  isFullDay: number;

  @Column({ type: "int", default: 60 })
  notifyBeforeMinutes: number;

  @Column({ type: "tinyint", width: 1, default: 0 })
  notificationSent: number;

  @Column({ type: "tinyint", width: 1, default: 0 })
  isCompleted: number;

  @Column({ type: "datetime", nullable: true })
  completedAt: Date;

  @Column({ type: "varchar", length: 20, nullable: true })
  statusOverride: string;

  @CreateDateColumn({ type: "datetime" })
  createdAt: Date;

  @UpdateDateColumn({ type: "datetime" })
  updatedAt: Date;
}
