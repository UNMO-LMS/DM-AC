/** Dummy chat content. Edit this file to change what the demo shows. `0` is the signed-in user. */
export const DEMO_PEOPLE = [
  { userId: 9001, fullName: "John Miller", role: "operator", online: true },
  { userId: 9002, fullName: "Emaan Hiba", role: "purchasing", online: true },
  { userId: 9003, fullName: "Fahad Mughal", role: "supervisor", online: false },
  { userId: 9004, fullName: "Sarah Khan", role: "quality", online: false },
];

export interface DemoLine {
  from: number;
  /** Minutes before now. */
  ago: number;
  text?: string;
  file?: "pdf" | "voice";
  fileName?: string;
  /** Index of the quoted line in the same room. */
  replyTo?: number;
  reaction?: string;
  deleted?: boolean;
}

export interface DemoRoomSeed {
  /** Set for groups, omitted for direct chats. */
  name?: string;
  members: number[];
  unread: number;
  lines: DemoLine[];
}

const DAY = 1440;

export const DEMO_ROOMS: DemoRoomSeed[] = [
  {
    members: [9001],
    unread: 0,
    lines: [
      { from: 9001, ago: 46, text: "Morning! Please send the DNM5700 Tolerance pdf." },
      { from: 0, ago: 44, text: "Yes, just got it. Attaching Rev 4.", file: "pdf", fileName: "DNM5700_Tolerance_Rev4.pdf" },
      { from: 9001, ago: 42, file: "voice" },
      { from: 0, ago: 39, text: "Let me know.", replyTo: 2 },
      { from: 9001, ago: 38, text: "Will do, first part comes off the bed in 15 mins.", reaction: "👍" },
      { from: 0, ago: 37, deleted: true },
    ],
  },
  {
    members: [9002],
    unread: 2,
    lines: [
      { from: 0, ago: 80, text: "Any update on PO-4492?" },
      { from: 9002, ago: 57, text: "Vendor shipped it this morning." },
      { from: 9002, ago: 55, text: "PO-4492 packing slip is attached", file: "pdf", fileName: "PO-4492_Packing_Slip.pdf" },
    ],
  },
  {
    members: [9003],
    unread: 0,
    lines: [
      { from: 9003, ago: DAY + 30, text: "Shift handover notes sent" },
      { from: 0, ago: DAY + 25, text: "Received, thanks. I will check before the morning shift.", reaction: "🙏" },
    ],
  },
  {
    members: [9004],
    unread: 1,
    lines: [{ from: 9004, ago: DAY + 90, text: "CMM calibration report signed" }],
  },
  {
    name: "Job #501 - Doosan DNM5700",
    members: [9001, 9003, 9004],
    unread: 3,
    lines: [
      { from: 9003, ago: 30, text: "Fahad Mughal created this group." },
      { from: 0, ago: 27, text: "Setup sheet is ready. Who is running the first article?" },
      { from: 9001, ago: 21, text: "I am. Loading the fixture now.", replyTo: 1 },
      { from: 9004, ago: 12, text: "Send me the first part for CMM check.", reaction: "👍" },
      { from: 9003, ago: 6, text: "@All please log your hours before shift end." },
    ],
  },
  {
    name: "Quality Team",
    members: [9004, 9002],
    unread: 0,
    lines: [
      { from: 9004, ago: DAY * 2, text: "Two parts from lot 17 are out of tolerance." },
      { from: 9002, ago: DAY * 2 - 20, text: "I will raise it with the material vendor." },
      { from: 0, ago: DAY * 2 - 35, text: "Hold the lot until we get the report." },
    ],
  },
];

export const DEMO_REPLIES = ["Got it, thanks.", "Okay, checking now.", "Done. Please verify.", "Will update you in 10 minutes."];
