import { PageSkeleton } from "@/components/ui/PageSkeleton";
import React from "react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { EmployeeDetailView } from "../../components/employees/EmployeeDetailView";
import { useCurrentUser } from "../../hooks/useCurrentUser";

export const ProfilePage: React.FC = () => {
  const { user, loading, error } = useCurrentUser();

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  if (error || !user) {
    return (
      <DashboardLayout hideHeader>
        <div className="p-8 text-center text-red-600">{error || "Not signed in"}</div>
      </DashboardLayout>
    );
  }

  return (
    <EmployeeDetailView
      employeeId={user.id}
      viewerRole={user.role}
      viewerUserId={user.id}
      isSelf
    />
  );
};
