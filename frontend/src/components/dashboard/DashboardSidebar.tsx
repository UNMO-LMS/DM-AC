import React from "react";
import { useNavigate } from "react-router-dom";
import { ShoppingCart, UserPlus, FileEdit, ShoppingBag, FileText, Trash2, ChevronUp, ChevronDown } from "lucide-react";

export interface TodayStatItem {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  iconBg: string;
  iconColor: string;
}

export interface ActivityItem {
  id: string | number;
  action: string;
  company: string;
  time: string;
  type?: string;
  customerId?: number;
  /** In-app route to open when the row is clicked (e.g. /vendors/edit/3). */
  href?: string;
  /** Callback action when clicked (e.g. open preview modal directly). */
  onClick?: () => void;
}

export interface TopEntityItem {
  id: string | number;
  name: string;
  subtitle: string;
  value: string | number;
  subvalue: string;
  rankChange?: number;
  /** In-app route to open when the row is clicked (e.g. /vendors/edit/3). */
  href?: string;
}

export interface DashboardSidebarProps {
  todayStats: TodayStatItem[];
  recentActivity: ActivityItem[];
  topEntitiesTitle: string;
  topEntities: TopEntityItem[];
  /** When true, the Expiring/Top Entities card is hidden entirely if the list is empty. */
  hideTopEntitiesWhenEmpty?: boolean;
  /** Inside insights drawer: tighter spacing, no sticky column width, scroll handled by parent. */
  embedInDrawer?: boolean;
  className?: string;
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  todayStats = [],
  recentActivity = [],
  topEntitiesTitle,
  topEntities = [],
  hideTopEntitiesWhenEmpty = false,
  embedInDrawer = false,
  className = "",
}) => {
  const cardMotion = embedInDrawer
    ? "transition-colors duration-200"
    : "hover:shadow-lg hover:-translate-y-1 hover:border-gray-400 transition-all duration-300 ease-out";
  const navigate = useNavigate();

  const getActivityIcon = (type: string, action: string) => {
    const actionLower = action.toLowerCase();
    if (actionLower.includes('delete') || actionLower.includes('remove')) return <Trash2 className="w-5 h-5 text-red-600" />;
    if (type === 'order' || actionLower.includes('order')) return <ShoppingCart className="w-5 h-5 text-blue-600" />;
    if ((type === 'customer' || type === 'vendor') && actionLower.includes('new')) return <UserPlus className="w-5 h-5 text-green-600" />;
    if (actionLower.includes('edit') || actionLower.includes('update')) return <FileEdit className="w-5 h-5 text-amber-600" />;
    if (actionLower.includes('receive')) return <ShoppingBag className="w-5 h-5 text-purple-600" />;
    return <FileText className="w-5 h-5 text-gray-600" />;
  };

  const getActivityIconBg = (type: string, action: string) => {
    const actionLower = action.toLowerCase();
    if (actionLower.includes('delete') || actionLower.includes('remove')) return 'bg-red-50';
    if (type === 'order' || actionLower.includes('order')) return 'bg-blue-50';
    if ((type === 'customer' || type === 'vendor') && actionLower.includes('new')) return 'bg-green-50';
    if (actionLower.includes('edit') || actionLower.includes('update')) return 'bg-amber-50';
    if (actionLower.includes('receive')) return 'bg-purple-50';
    return 'bg-gray-100';
  };

  const getInitials = (name: string) => {
    if (!name) return "U";
    return name.split(" ").map(n => n[0]).join("").substring(0, 2).toUpperCase();
  };

  return (
    <div
      className={`box-border w-full min-w-0 max-w-full overflow-x-hidden shrink-0 ${
        embedInDrawer ? "space-y-4" : "space-y-6 xl:w-[300px] xl:max-w-[300px] xl:sticky xl:top-6 xl:self-start"
      } ${className}`}
    >
      <div className="space-y-2">
        {/* Date Pill */}
        <div className="flex items-center justify-center text-[15px] font-medium text-gray-600 px-4 py-2.5 bg-white border-2 border-gray-300 shadow-md rounded-full w-full">
          <span className="w-2.5 h-2.5 rounded-full bg-[#6EE7B7] mr-3"></span>
          {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
        </div>

        {/* Today Card */}
        <div className={`bg-white p-4 sm:p-5 rounded-2xl border-2 border-gray-300 shadow-md ${cardMotion}`}>
          <h3 className="text-[18px] font-bold text-gray-900 mb-3 tracking-tight">Today</h3>
          <div className="space-y-2.5 mt-2">
          {todayStats.map((stat, idx) => (
            <div key={idx} className="flex items-center justify-between">
              <div className="flex items-center space-x-3.5">
                <div className={`w-[36px] h-[36px] rounded-full ${stat.iconBg} ${stat.iconColor} flex items-center justify-center scale-90`}>
                  {stat.icon}
                </div>
                <span className={`${stat.iconColor} font-semibold text-[15px]`}>{stat.label}</span>
              </div>
              <span className={`${stat.iconColor} font-bold text-[18px]`}>{stat.value}</span>
            </div>
          ))}
          </div>
        </div>
      </div>

      {/* Recent Activity Card */}
      <div className={`bg-white p-4 sm:p-6 rounded-2xl border-2 border-gray-300 shadow-md ${cardMotion}`}>
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-[18px] font-bold text-gray-900 tracking-tight">Recent Activity</h3>
        </div>
        <div className="space-y-2">
          {recentActivity.slice(0, 5).map((activity, index) => {
            const href = activity.href;
            const clickable = !!activity.onClick || !!href;
            const handleClick = () => {
              if (activity.onClick) {
                activity.onClick();
              } else if (href) {
                if (href.startsWith("http://") || href.startsWith("https://")) {
                  window.open(href, "_blank", "noopener,noreferrer");
                } else {
                  navigate(href);
                }
              }
            };
            return (
              <div
                key={activity.id}
                onClick={clickable ? handleClick : undefined}
                onKeyDown={clickable ? (e) => { if (e.key === "Enter") handleClick(); } : undefined}
                role={clickable ? "button" : undefined}
                tabIndex={clickable ? 0 : undefined}
                style={{ animationDelay: `${index * 100}ms` }}
                className={`flex items-start space-x-4 relative animate-in slide-in-from-right-4 fade-in fill-mode-both ${clickable ? "cursor-pointer group hover:bg-gray-50 p-2 -mx-2 rounded-lg transition-colors" : ""}`}
              >
                <div className={`w-[36px] h-[36px] rounded-full shrink-0 flex items-center justify-center ${getActivityIconBg(activity.type || '', activity.action)}`}>
                  {getActivityIcon(activity.type || '', activity.action)}
                </div>
                <div className="flex-1 min-w-0 pt-0.5">
                  <p className={`text-[14px] font-semibold text-gray-900 truncate ${clickable ? "group-hover:text-[#A00000]" : ""}`}>
                    {activity.action}
                  </p>
                  <p className="text-[13px] text-gray-500 mt-0.5 truncate">{activity.company}</p>
                </div>
                <span className="text-[12px] text-gray-400 font-medium whitespace-nowrap pt-1">
                  {activity.time}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Top Entities Card — hidden when empty and hideTopEntitiesWhenEmpty=true */}
      {(!hideTopEntitiesWhenEmpty || topEntities.length > 0) && (
      <div className={`bg-white p-4 sm:p-6 rounded-2xl border-2 border-gray-300 shadow-md min-w-0 max-w-full overflow-hidden ${cardMotion}`}>
        <div className="flex items-center justify-between mb-4 min-w-0">
          <h3 className="text-[18px] font-bold text-gray-900 tracking-tight truncate pr-2">{topEntitiesTitle}</h3>
        </div>
        <div
          className={
            embedInDrawer
              ? "space-y-4"
              : "space-y-4 max-h-[min(24rem,55vh)] overflow-y-auto overflow-x-hidden overscroll-contain pr-1 -mr-1"
          }
        >
          {topEntities.map((entity) => {
            const clickable = !!entity.href;
            return (
            <div
              key={entity.id}
              onClick={clickable ? () => navigate(entity.href!) : undefined}
              onKeyDown={clickable ? (e) => { if (e.key === "Enter") navigate(entity.href!); } : undefined}
              role={clickable ? "button" : undefined}
              tabIndex={clickable ? 0 : undefined}
              className={`grid grid-cols-[minmax(0,1fr)_5.75rem] sm:grid-cols-[minmax(0,1fr)_6.25rem] gap-2 items-center group min-w-0 w-full max-w-full ${clickable ? "cursor-pointer" : ""}`}
            >
              <div className="flex items-center gap-2.5 min-w-0 overflow-hidden">
                <div className="w-9 h-9 rounded-full bg-gray-100 shrink-0 flex items-center justify-center text-gray-600 font-semibold text-sm">
                  {getInitials(entity.name)}
                </div>
                <div className="min-w-0 flex-1 overflow-hidden">
                  <p className="text-[14px] font-semibold text-gray-900 group-hover:text-[#A00000] transition-colors truncate" title={entity.name}>
                    {entity.name}
                  </p>
                  <p className="text-[12px] text-gray-500 truncate" title={entity.subtitle}>
                    {entity.subtitle}
                  </p>
                </div>
              </div>
              <div className="text-right min-w-0 overflow-hidden pl-0.5">
                <p className="text-[13px] font-bold text-gray-900 truncate tabular-nums" title={String(entity.value)}>
                  {entity.value}
                </p>
                <div className="flex items-center justify-end gap-1 mt-0.5 min-w-0 max-w-full">
                  {entity.subvalue && (
                    <p className="text-[11px] text-gray-500 truncate max-w-full" title={String(entity.subvalue)}>
                      {entity.subvalue}
                    </p>
                  )}
                  {typeof entity.rankChange === 'number' && (
                    <span className={`text-[12px] font-bold flex items-center gap-0.5 shrink-0 animate-in zoom-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both ${
                      entity.rankChange > 0 ? "text-[#059669]" : 
                      entity.rankChange < 0 ? "text-[#A00000]" : 
                      "text-gray-400"
                    }`}>
                      {entity.rankChange > 0 ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : entity.rankChange < 0 ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : null}
                      {entity.rankChange > 0 ? `+${entity.rankChange}` : entity.rankChange < 0 ? entity.rankChange : "0"}
                    </span>
                  )}
                </div>
              </div>
            </div>
            );
          })}
        </div>
      </div>
      )}
    </div>
  );
};
