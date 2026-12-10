import type { NotificationItemLike } from "../../lib/notificationPresentation";
import {
  formatNotificationTimeAgo,
  getNotificationMessageParts,
  getNotificationPill,
  notificationPillClassName,
} from "../../lib/notificationPresentation";
import { NotificationBrandIcon } from "./NotificationBrandIcon";

type Props = {
  notif: NotificationItemLike;
  onClick?: () => void;
  /** Tighter vertical padding in header dropdown */
  compact?: boolean;
  className?: string;
};

export function NotificationRow({ notif, onClick, compact = false, className = "" }: Props) {
  const pill = getNotificationPill(notif);
  const { primaryHtml, secondary } = getNotificationMessageParts(notif);
  const timeAgo = formatNotificationTimeAgo(notif.createdAt);
  const unread = !notif.isRead;

  const body = (
    <>
      <div className="flex items-center justify-between gap-3 w-full">
        <div className="flex items-center gap-2 min-w-0">
          <NotificationBrandIcon size="md" />
          <span
            className={`inline-flex items-center px-[9px] py-[3px] rounded-md border text-[11px] font-semibold leading-[16.5px] whitespace-nowrap ${notificationPillClassName(
              pill.variant
            )}`}
          >
            {pill.label}
          </span>
        </div>
        {timeAgo ? (
          <span className="text-[12px] leading-4 text-[#94a3b8] shrink-0">{timeAgo}</span>
        ) : null}
      </div>
      <div className={`flex flex-col gap-1.5 w-full ${compact ? "pl-[14px]" : "pl-[14px] mt-2"}`}>
        <div
          className={`text-[12px] leading-[19.5px] text-[#0f172a] [&_strong]:font-medium [&_b]:font-medium ${
            unread ? "font-medium" : "font-normal"
          }`}
          dangerouslySetInnerHTML={{ __html: primaryHtml }}
        />
        {secondary ? (
          <p className="text-[12px] leading-[18px] text-[#64748b]">{secondary}</p>
        ) : null}
      </div>
    </>
  );

  const padding = compact ? "px-5 py-5" : "px-5 py-5";
  const unreadBg = unread ? "bg-[rgba(254,242,242,0.35)]" : "bg-white";

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full text-left border-b border-[#f1f5f9] last:border-b-0 ${padding} ${unreadBg} hover:bg-[#f8fafc] transition-colors flex flex-col gap-2 ${className}`}
      >
        {body}
      </button>
    );
  }

  return (
    <div
      className={`border-b border-[#f1f5f9] last:border-b-0 ${padding} ${unreadBg} flex flex-col gap-2 ${className}`}
    >
      {body}
    </div>
  );
}
