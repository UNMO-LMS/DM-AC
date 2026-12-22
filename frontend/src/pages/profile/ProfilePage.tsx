import React from "react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { EmployeeDetailView } from "../../components/employees/EmployeeDetailView";
import { useCurrentUser } from "../../hooks/useCurrentUser";

export const ProfilePage: React.FC = () => {
  const { user, loading, error } = useCurrentUser();

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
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
