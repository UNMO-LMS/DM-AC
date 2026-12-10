import { Entity, PrimaryColumn, ManyToOne, JoinColumn } from "typeorm";
import { Vendor } from "./Vendor";
import { Tag } from "./Tag";

@Entity("vendor_tag_assignments")
export class VendorTagAssignment {
  @PrimaryColumn({ name: "vendor_id", type: "int" })
  vendorId!: number;

  @PrimaryColumn({ name: "tag_id", type: "int" })
  tagId!: number;

  @ManyToOne(() => Vendor, { onDelete: "CASCADE" })
  @JoinColumn({ name: "vendor_id" })
  vendor!: Vendor;

  @ManyToOne(() => Tag, { onDelete: "CASCADE" })
  @JoinColumn({ name: "tag_id" })
  tag!: Tag;
}
