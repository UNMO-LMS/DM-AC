import React from "react";
import { useLocation } from "react-router-dom";
import { isEmbedMode } from "../../lib/embedMode";
import { ChatProvider } from "../../contexts/ChatContext";
import { ChatFloatingWidget } from "./ChatFloatingWidget";
import { AiAssistantWidget } from "../ai/AiAssistantWidget";

const AUTH_ROUTES = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/kiosk",
  "/vendor-nda",
];

export const ChatAppWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const isAuthPage = AUTH_ROUTES.some((r) => location.pathname.startsWith(r));

  if (isAuthPage) return <>{children}</>;

  return (
    <ChatProvider>
      {children}
      {!isEmbedMode() && <ChatFloatingWidget />}
      {!isEmbedMode() && <AiAssistantWidget />}
    </ChatProvider>
  );
};
