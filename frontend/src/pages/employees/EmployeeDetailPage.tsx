import { useParams } from "react-router-dom";
import { EmployeeDetailView } from "../../components/employees/EmployeeDetailView";
import { useCurrentUser } from "../../hooks/useCurrentUser";

export function EmployeeDetailPage() {
  const { id } = useParams();
  const { user, loading } = useCurrentUser();

  if (loading || !user) return null;

  return <EmployeeDetailView employeeId={id!} viewerRole={user.role} viewerUserId={user.id} />;
}

