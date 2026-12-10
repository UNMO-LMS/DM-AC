import React from "react";
import type { ProfileRole } from "../../types/profile.types";

const STYLES: Record<ProfileRole, string> = {
  director: "bg-[#EDE9FE] text-[#6D28D9]",
  admin: "bg-[#DBEAFE] text-[#1D4ED8]",
  accountant: "bg-[#D1FAE5] text-[#047857]",
  machinist: "bg-[#FEF3C7] text-[#B45309]",
};

const LABELS: Record<ProfileRole, string> = {
  director: "Director",
  admin: "Admin",
  accountant: "Accountant",
  machinist: "Machinist",
};

interface Props {
  role: ProfileRole;
}

export const ProfileRolePill: React.FC<Props> = ({ role }) => (
  <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${STYLES[role]}`}>
    {LABELS[role]}
  </span>
);
