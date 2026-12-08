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
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <Loader2 className="w-8 h-8 text-[#A00000] animate-spin" />
      </div>
    );
  }

  return (
    <CalendarView overrideAssignedUserId={String(userId)} isMachinistPortalView={true} />
  );
};
