import notificationSiIcon from "../../assets/notification.svg";

type Props = {
  size?: "sm" | "md";
  className?: string;
};

/** Red circle with SI mark from Figma (Clients social media 2). */
export function NotificationBrandIcon({ size = "md", className = "" }: Props) {
  const circle = size === "sm" ? "size-[18px]" : "size-[22px]";
  const img = size === "sm" ? "w-2 h-2.5" : "w-2 h-2.5";
  return (
    <div
      className={`${circle} rounded-full bg-[#A00000] flex items-center justify-center shrink-0 ${className}`}
      aria-hidden
    >
      <img src={notificationSiIcon} alt="" className={`${img} object-contain object-bottom`} />
    </div>
  );
}
