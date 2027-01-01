import { PageSkeleton } from "@/components/ui/PageSkeleton";
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { CalendarView } from "../calendar/CalendarView";

export const MachinistCalendar: React.FC = () => {
  const navigate = useNavigate();
  const [authChecked, setAuthChecked] = useState(false);
  const [userId, setUserId] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const role = data?.user?.role;
        if (!data?.ok || !(role === "machinist" || data.user?.alsoMachinistApproved || role === "admin" || role === "director")) {
          navigate("/machinist-portal");
        } else {
          setUserId(data.user.id);
          setAuthChecked(true);
        }
      })
      .catch(() => navigate("/machinist-portal"));
  }, [navigate]);

  if (!authChecked || !userId) {
    return (
      <PageSkeleton />
    );
  }

  return (
    <CalendarView overrideAssignedUserId={String(userId)} isMachinistPortalView={true} />
  );
};
