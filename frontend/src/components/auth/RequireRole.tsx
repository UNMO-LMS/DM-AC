import React from "react";
import { Navigate } from "react-router-dom";
import { DashboardLayout } from "../layout/DashboardLayout";
import { useCurrentUser, type CurrentUserRole } from "../../hooks/useCurrentUser";

interface Props {
  roles: CurrentUserRole[];
  children: React.ReactNode;
  /** Where to send users who lack the role (default dashboard). */
  fallback?: string;
}

/**
 * Client-side gate for kiosk / privileged pages. API still enforces the real boundary;
 * this stops accountants/machinists from landing on a broken empty shell.
 */
export const RequireRole: React.FC<Props> = ({ roles, children, fallback = "/dashboard" }) => {
  const { user, loading } = useCurrentUser();

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (!user || !roles.includes(user.role)) {
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
};
