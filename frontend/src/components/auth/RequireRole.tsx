import React from "react";
import { Navigate } from "react-router-dom";
import { DashboardLayout } from "../layout/DashboardLayout";
import { useCurrentUser, type CurrentUserRole } from "../../hooks/useCurrentUser";
import { PageSkeleton } from "../ui/Skeleton";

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
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  if (!user || !roles.includes(user.role)) {
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
};
