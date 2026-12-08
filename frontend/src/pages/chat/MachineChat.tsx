import React, { useEffect } from "react";
import { useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { MachinistLayout } from "../../components/machinist/MachinistLayout";
import { ChatShell } from "../../components/chat/ChatShell";
import { useChat } from "../../contexts/ChatContext";
import { useCurrentUser } from "../../hooks/useCurrentUser";

export const MachineChat: React.FC<{ machinistPortal?: boolean }> = ({ machinistPortal }) => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { selectConversation } = useChat();
  const { user, loading: userLoading } = useCurrentUser();
  const roomId = searchParams.get("roomId");

  const isMachinistRoute = location.pathname.startsWith("/machinist-portal");
  const isMachinistView = Boolean(machinistPortal || isMachinistRoute || user?.role === "machinist");
  const targetPath = isMachinistView ? "/machinist-portal/chat" : "/chat";

  useEffect(() => {
    if (roomId && roomId !== "null" && roomId !== "undefined") {
      selectConversation(roomId);
      navigate(targetPath, { replace: true });
    }
  }, [roomId, selectConversation, navigate, targetPath]);

  if (userLoading && !machinistPortal && !isMachinistRoute) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <Loader2 className="w-8 h-8 text-[#A00000] animate-spin" />
      </div>
    );
  }

  const LayoutComponent = isMachinistView ? MachinistLayout : DashboardLayout;

  return (
    <LayoutComponent
      title={isMachinistView ? "Chat" : undefined}
      subtitle={isMachinistView ? "Team messaging & shop-floor discussions" : undefined}
      {...(!isMachinistView ? { disableScroll: true } : {})}
    >
      <div className="bg-[#F7F7F8] h-[calc(100vh-76px)] p-3 md:p-4 flex flex-col min-h-0 overflow-hidden flex-1">
        <ChatShell mode="full" />
      </div>
    </LayoutComponent>
  );
};


