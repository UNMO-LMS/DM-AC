import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("status_transition_rules")
export class StatusTransitionRule {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "entity_type", type: "varchar", length: 50 })
  entityType!: string;

  @Column({ name: "from_status", type: "varchar", length: 50 })
  fromStatus!: string;

  @Column({ name: "to_status", type: "varchar", length: 50 })
  toStatus!: string;

  /** fields_non_empty | has_line_items | has_attachment | has_section_complete */
  @Column({ name: "completion_strategy_key", type: "varchar", length: 80 })
  completionStrategyKey!: string;

  /** JSON config, e.g. { "sectionKey": "timeline_commercial_terms" } */
  @Column({ name: "strategy_config", type: "text", nullable: true })
  strategyConfig!: string | null;

  /** Comma-separated tag ids to notify */
  @Column({ name: "notify_tag_ids", type: "varchar", length: 255, nullable: true })
  notifyTagIds!: string | null;

  @Column({ name: "email_template_key", type: "varchar", length: 100, nullable: true })
  emailTemplateKey!: string | null;

  @Column({ name: "notification_message", type: "varchar", length: 500, nullable: true })
  notificationMessage!: string | null;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}
