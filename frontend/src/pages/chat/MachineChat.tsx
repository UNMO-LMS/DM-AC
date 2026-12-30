import React, { useEffect } from "react";
import { useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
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
        <Loader2 className="w-8 h-8 text-[var(--tc-primary)] animate-spin" />
      </div>
    );
  }

  const LayoutComponent = isMachinistView ? MachinistLayout : DashboardLayout;

  return (
    <LayoutComponent
      title={isMachinistView ? "Chat" : undefined}
      subtitle={isMachinistView ? "Team messaging & shop-floor discussions" : undefined}
      {...(!isMachinistView ? { disableScroll: true, hideHeader: true } : {})}
    >
      <div
        className={
          isMachinistView
            ? "bg-[var(--tc-chip)] h-[calc(100vh-76px)] p-3 md:p-4 flex flex-col min-h-0 overflow-hidden flex-1"
            : "bg-white h-[100dvh] flex flex-col min-h-0 overflow-hidden flex-1"
        }
      >
        {!isMachinistView && (
          <div className="h-[55px] flex items-center justify-between gap-3 px-4 bg-white border-b border-[var(--tc-divider)] shrink-0">
            <div>
              <h1 className="m-0 text-[17px] leading-[22px] font-bold tracking-[-0.35px] text-[var(--tc-heading)]">Team Chat</h1>
              <p className="m-0 mt-px text-[10.5px] leading-[14px] text-[var(--tc-muted)]">
                Team messaging & shop-floor discussions
              </p>
            </div>
            <NotificationBellButton className="[&>button]:!w-[34px] [&>button]:!h-[34px] [&>button]:!rounded-[9px] [&>button]:!border-[var(--tc-divider)] [&>button]:!text-[var(--tc-muted)] [&>button>svg]:!w-[17px] [&>button>svg]:!h-[17px] [&>button>span]:!bg-[var(--tc-primary)] [&>button>span]:!text-[9px]" />
          </div>
        )}
        <div className={isMachinistView ? "flex-1 min-h-0 flex flex-col" : "flex-1 min-h-0 flex flex-col"}>
          <ChatShell mode="full" />
        </div>
      </div>
    </LayoutComponent>
  );
};


