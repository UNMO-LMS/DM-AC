import React, { useCallback, useMemo, useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { setSidebarOpen, resetSidebarMotion } from './sidebarMotion';
import { Link, useLocation } from 'react-router-dom';
import { teamOpsService } from '../../api/teamOpsService';
import { prefetchCalendar } from '../../lib/calendarCache';
import { employeeService } from '../../api/employeeService';
import {
  LayoutTemplate,
  ShoppingCart,
  Package,
  PlugZap,
  FileSignature,
  User,
  Calendar,
  BadgeCheck,
  Boxes,
  MessageSquare,
  Clock,
  ChevronRight,
  ChevronDown,
  X,
  Plus,
  Users,
  FileText,
  Briefcase,
  Truck,
  TrendingUp,
  ClipboardList,
  Tags,
  Network,
  Map,
  UsersRound,
  Headphones,
  Sparkles,
  SlidersHorizontal,
  Mail,
  Pin,
  PinOff,
} from 'lucide-react';

import siLogo from '../../assets/si-logo.png';
import siLogoCollapsed from '../../assets/si-logo-collapsed.png';
import sidebarElement from '../../assets/sidebar-element.png';
import ampracoreLogo from '../../assets/ampra-white.png';
import { useCurrentUser, type CurrentUser, type CurrentUserRole } from '../../hooks/useCurrentUser';
import { EmployeeAvatar } from '../shared/EmployeeAvatar';
import { ProfileDropdown } from './ProfileDropdown';
import { useChatOptional } from '../../contexts/ChatContext';
import { MorphingCreateMenu } from '../ui/morphing-create-menu';

interface MenuItem {
  title: string;
  icon: React.ElementType;
  url?: string;
  isReactRoute?: boolean;
  isSupportTrigger?: boolean;
  hasDropdown?: boolean;
  separatorAfter?: boolean;
  /** If set, item is only shown for these roles. */
  roles?: CurrentUserRole[];
  /** Collapsed sidebar tooltip (defaults to title). */
  navTitle?: string;
  badge?: number | string;
  /** Sirf "Show All" button ke liye. */
  onShowAll?: () => void;
  submenu?: {
    title: string;
    url?: string;
    isReactRoute?: boolean;
    icon?: React.ElementType;
    roles?: CurrentUserRole[];
    badge?: number | string;
    subsubmenu?: {
      title: string;
      url: string;
      isReactRoute?: boolean;
      icon?: React.ElementType;
      roles?: CurrentUserRole[];
    }[];
  }[];
}

const KIOSK_ROLES: CurrentUserRole[] = ["admin", "director"];

const menuData: MenuItem[] = [
  {
    title: 'Quick Navigation',
    icon: Plus,
    hasDropdown: true,
    submenu: [
      { title: 'Vendor', url: '/vendors/add', isReactRoute: true, icon: Truck },
      { title: 'Customer', url: '/customers/add', isReactRoute: true, icon: Users },
      { title: 'Quotation', url: '/quotations/add', isReactRoute: true, icon: FileText },
      { title: 'Sales Order', url: '/sales-orders/add', isReactRoute: true, icon: ShoppingCart },
      { title: 'Purchase Order', url: '/purchase-orders/add', isReactRoute: true, icon: ClipboardList },
      { title: 'Contract Review', url: '/contracts/add', isReactRoute: true, icon: FileSignature },
      { title: 'Item', url: '/items?create=1', isReactRoute: true, icon: Boxes },
      { title: 'Inventory', url: '/inventory?create=1', isReactRoute: true, icon: Package },
      { title: 'Inspection', url: '/quality-control/create', isReactRoute: true, icon: BadgeCheck },
      { title: 'Event', url: '/calendar?create=true', isReactRoute: true, icon: Calendar },
    ],
  },
  {
    title: 'Dashboard',
    icon: LayoutTemplate,
    url: '/dashboard',
    isReactRoute: true,
  },
  {
    title: 'Sales',
    icon: ShoppingCart,
    hasDropdown: true,
    submenu: [
      {
        title: 'Customers',
        icon: Users,
        subsubmenu: [
          { title: 'Add Customer', url: '/customers/add', isReactRoute: true, icon: Plus },
          { title: 'All Customers', url: '/customers/', isReactRoute: true, icon: Users },
        ],
      },
      {
        title: 'Quotation',
        icon: FileText,
        subsubmenu: [
          { title: 'Create Quotation', url: '/quotations/add', isReactRoute: true, icon: Plus },
          { title: 'All Quotations', url: '/quotations/', isReactRoute: true, icon: FileText },
        ],
      },
      {
        title: 'Estimation',
        icon: FileText,
        url: '/estimation/',
        isReactRoute: true,
      },
      {
        title: 'Sales Order',
        icon: ShoppingCart,
        subsubmenu: [
          { title: 'Create Sales Order', url: '/sales-orders/add', isReactRoute: true, icon: Plus },
          { title: 'Create Stock Job', url: '/jobs/create-stock', isReactRoute: true, icon: Plus },
          { title: 'All Sales Orders', url: '/sales-orders/', isReactRoute: true, icon: FileText },
          { title: 'Invoices', url: '/invoices/', isReactRoute: true, icon: FileText },
        ],
      },
    ],
  },
  {
    title: 'Supply',
    icon: Package,
    hasDropdown: true,
    submenu: [
      {
        title: 'Vendors',
        icon: Users,
        subsubmenu: [
          { title: 'Add Vendor', url: '/vendors/add', isReactRoute: true, icon: Plus },
          { title: 'All Vendors', url: '/vendors/', isReactRoute: true, icon: Users },
        ],
      },
      {
        title: 'Purchase Order',
        icon: ClipboardList,
        subsubmenu: [
          { title: 'Create Purchase Order', url: '/purchase-orders/add', isReactRoute: true, icon: Plus },
          { title: 'All Purchase Orders', url: '/purchase-orders/', isReactRoute: true, icon: FileText },
        ],
      },
      {
        title: 'RFQs',
        icon: FileText,
        subsubmenu: [
          { title: 'Create RFQ', url: '/rfqs/add', isReactRoute: true, icon: Plus },
          { title: 'All RFQs', url: '/rfqs', isReactRoute: true, icon: FileText },
        ],
      },
      { title: 'Goods Received', url: '/goods-received', isReactRoute: true, icon: Truck },
      { title: 'Purchase Planning', url: '/purchase-planning', isReactRoute: true, icon: TrendingUp },
    ],
  },
  {
    title: 'Contract',
    icon: FileSignature,
    hasDropdown: true,
    submenu: [
      { title: 'Add contract', url: '/contracts/add', isReactRoute: true, icon: Plus },
      { title: 'All contracts', url: '/contracts', isReactRoute: true, icon: FileText },
    ],
  },
  {
    title: 'Jobs',
    icon: User,
    hasDropdown: true,
    submenu: [
      { title: 'Jobs', url: '/jobs', isReactRoute: true, icon: Briefcase },
      { title: 'Scheduling', url: '/scheduling', isReactRoute: true, icon: Calendar, roles: KIOSK_ROLES },
    ],
  },
  {
    title: 'Calendar',
    icon: Calendar,
    url: '/calendar',
    isReactRoute: true,
  },
  {
    title: 'Quality Control',
    icon: BadgeCheck,
    hasDropdown: true,
    submenu: [
      { title: 'Dashboard', url: '/quality-control', isReactRoute: true, icon: LayoutTemplate },
      { title: 'Create Inspection', url: '/quality-control/create', isReactRoute: true, icon: Plus },
      { title: 'Quality Reports', url: '/quality-control/reports', isReactRoute: true, icon: FileText },
    ],
  },
  {
    title: "Integrations",
    icon: PlugZap,
    url: "/integrations",
    isReactRoute: true,
  },
  {
    title: "Workflow Tags",
    icon: Tags,
    url: "/settings/tags",
    isReactRoute: true,
    roles: KIOSK_ROLES,
  },
  {
    title: "AI Chat Logs",
    icon: Sparkles,
    url: "/admin/ai-chat-logs",
    isReactRoute: true,
    roles: KIOSK_ROLES,
  },
  {
    title: 'Items & Inventory',
    icon: Boxes,
    hasDropdown: true,
    submenu: [
      { title: 'Item List', url: '/items', isReactRoute: true, icon: FileText },
      { title: 'Inventory 1', url: '/inventory', isReactRoute: true, icon: Package },
      { title: 'Inventory 2', url: '/inventory-v2', isReactRoute: true, icon: Package },
    ],
  },
  {
    title: 'Chat',
    icon: MessageSquare,
    url: '/chat',
    isReactRoute: true,
  },
  {
    title: 'Employees',
    icon: User,
    hasDropdown: true,
    submenu: [
      { title: 'Directory', url: '/employees', isReactRoute: true, icon: Users },
      { title: 'Teams & Approvals', url: '/team', isReactRoute: true, icon: UsersRound },
      { title: 'Attendance', url: '/employees/attendance', isReactRoute: true, icon: ClipboardList },
      { title: 'Hierarchy', url: '/employees/hierarchy', isReactRoute: true, icon: Network },
    ],
  },
  {
    title: 'Director Roadmap',
    icon: Map,
    url: '/director/roadmap',
    isReactRoute: true,
    roles: ['director'] as CurrentUserRole[],
  },
  {
    title: 'Clock-In',
    icon: Clock,
    url: '/clock-in',
    isReactRoute: true,
    roles: KIOSK_ROLES,
  },
  {
    title: 'Setup',
    icon: SlidersHorizontal,
    url: '/settings/setup',
    isReactRoute: true,
    roles: KIOSK_ROLES,
    navTitle: 'Machine Setup and PDF Setup',
  },
  {
    title: 'Support & Help',
    icon: Headphones,
    url: '#support',
    isSupportTrigger: true,
  }
];

function roleAllowed(roles: CurrentUserRole[] | undefined, role: CurrentUserRole | undefined) {
  if (!roles || roles.length === 0) return true;
  if (!role) return false;
  return roles.includes(role);
}

/** Submenus that expand on click inside the flyout instead of a hover flyout to the right. */
const CLICK_EXPAND_SUBMENU_TITLES = new Set<string>();

function isClickExpandSubmenu(title: string) {
  return CLICK_EXPAND_SUBMENU_TITLES.has(title);
}

function filterMenuForRole(items: MenuItem[], role: CurrentUserRole | undefined): MenuItem[] {
  return items
    .filter((item) => roleAllowed(item.roles, role))
    .map((item) => {
      if (!item.submenu) return item;
      const submenu = item.submenu
        .filter((sub) => roleAllowed(sub.roles, role))
        .map((sub) => {
          if (!sub.subsubmenu) return sub;
          return {
            ...sub,
            subsubmenu: sub.subsubmenu.filter((ss) => roleAllowed(ss.roles, role)),
          };
        })
        .filter((sub) => !sub.subsubmenu || sub.subsubmenu.length > 0 || !!sub.url);
      return { ...item, submenu };
    })
    .filter((item) => !item.hasDropdown || (item.submenu && item.submenu.length > 0));
}

/** Current page is menu item (ya us ke kisi submenu) ke andar hai? */
function isMenuItemActive(item: MenuItem, pathname: string): boolean {
  if (item.title === 'Quick Navigation') return false;
  const urls = [
    item.url,
    ...(item.submenu ?? []).flatMap((sub) => [sub.url, ...(sub.subsubmenu ?? []).map((ss) => ss.url)]),
  ];
  return urls.some((url) => {
    if (!url || url.startsWith('#')) return false;
    const base = url.split('?')[0].replace(/\/+$/, '');
    return pathname === base || pathname.startsWith(`${base}/`);
  });
}

// Har page apna Sidebar mount karta hai, is liye pichli position yahan yaad rakhte hain (slide ke liye).
let lastIndicatorTop: number | null = null;

const PRIMARY_MENU = ['Dashboard', 'Sales', 'Supply', 'Contract', 'Jobs', 'Calendar', 'Quality Control', 'Items & Inventory', 'Clock-In'];

// Page badalne par yaad rehta hai; refresh par dobara false ho jata hai.
let showAllMemory = false;

const MenuItemNode = React.memo(function MenuItemNode({ item, isSidebarHovered, pendingCount = 0, isActive = false }: { item: MenuItem; isSidebarHovered: boolean; pendingCount?: number; isActive?: boolean }) {
  const [isItemHovered, setIsItemHovered] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [clickExpandedSubs, setClickExpandedSubs] = useState<Record<string, boolean>>({});
  const itemRef = useRef<HTMLDivElement>(null);

  const toggleClickSub = (subTitle: string) => {
    setClickExpandedSubs((prev) => ({ ...prev, [subTitle]: !prev[subTitle] }));
  };

  const handleMouseEnter = () => {
    if (item.url === '/calendar') prefetchCalendar();
    setIsItemHovered(true);
    if (item.submenu && itemRef.current) {
      setRect(itemRef.current.getBoundingClientRect());
    }
  };

  const handleMouseLeave = () => {
    setIsItemHovered(false);
  };

  const Icon = item.icon;
  const chatCtx = useChatOptional();
  const chatUnreadCount = chatCtx?.totalUnreadCount || 0;
  const isChatTarget = item.title === 'Chat' || item.url === '/chat';
  const isApprovalTarget = item.title === 'Approvals' || item.title === 'Teams & Approvals' || item.url === '/team?tab=approvals' || item.url === '/team' || item.submenu?.some((sub) => sub.title === 'Approvals' || sub.title === 'Teams & Approvals' || sub.url === '/team?tab=approvals' || sub.url === '/team' || sub.subsubmenu?.some((subsub) => subsub.url === '/team?tab=approvals'));
  const showCollapsedDot = (!isSidebarHovered && isApprovalTarget && pendingCount > 0) || (!isSidebarHovered && isChatTarget && chatUnreadCount > 0);

  const content = (
    <div
      className={`sb-content flex items-center w-full px-4 py-2 text-[15px] font-medium text-white overflow-hidden transition-[background-color,box-shadow] duration-200 cursor-pointer border border-transparent
        ${isItemHovered
          ? 'rounded-l-[7px] rounded-r-[32px]'
          : isActive
            ? 'bg-white/10 rounded-l-[7px] rounded-r-[32px]'
            : 'rounded-l-[7px] rounded-r-[32px] hover:bg-white/5'}
      `}
    >
      <div className="relative flex items-center justify-center w-6 h-6 flex-shrink-0">
        <Icon className="w-5 h-5" />
        {showCollapsedDot ? (
          <span
            className={`absolute -top-0.5 -right-0.5 sb-dot h-2.5 w-2.5 rounded-full border shadow-md animate-pulse ${isChatTarget
                ? 'bg-[#10B981] border-black'
                : 'bg-gradient-to-br from-[#ff7a7a] via-[#ff2a2a] to-[#a00000] border-white/70 shadow-[0_0_8px_rgba(255,42,42,0.75)]'
              }`}
          />
        ) : null}
      </div>

      <div className="sb-fade flex items-center flex-1 min-w-0">
          <span className="ml-4 whitespace-nowrap flex-1 text-left tracking-wide">{item.title}</span>
          {isChatTarget && chatUnreadCount > 0 && (
            <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#10B981] px-1.5 text-[10px] font-bold text-white shadow-sm shrink-0">
              {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
            </span>
          )}
          {isApprovalTarget && pendingCount > 0 && (
            <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#ff7a7a] via-[#ff2a2a] to-[#a00000] px-1.5 text-[10px] font-bold text-white shadow-[0_0_10px_rgba(255,42,42,0.35)] ring-1 ring-white/20 shrink-0">
              {pendingCount > 99 ? '99+' : pendingCount}
            </span>
          )}
          {item.hasDropdown && (
            <ChevronRight className="w-4 h-4 text-white/70" />
          )}
      </div>
    </div>
  );

  return (
    <>
      <div
        className="sb-item relative px-4"
        ref={itemRef}
        data-active={isActive ? 'true' : undefined}
        aria-current={isActive ? 'page' : undefined}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {item.isSupportTrigger ? (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('mrp:open-support'))}
            className="block w-full text-left cursor-pointer"
          >
            {content}
          </button>
        ) : item.url ? (
          item.isReactRoute ? (
            <Link to={item.url} className="block w-full" title={item.navTitle || item.title}>{content}</Link>
          ) : (
            <Link to={`/legacy?url=${encodeURIComponent(item.url)}`} className="block w-full" title={item.navTitle || item.title}>{content}</Link>
          )
        ) : (
          <div className="w-full">{content}</div>
        )}

        {/* Flyout Submenu Dropdown (portaled so it isn't trapped under the sticky footer z-index) */}
        {item.submenu && isItemHovered && rect && createPortal(
          <div
            className="fixed z-[500] bg-[#0a0000] border border-[#ff2a2a]/30 rounded-xl py-2 shadow-[0_0_12px_rgba(255,42,42,0.18)] flex flex-col gap-1 text-white before:content-[''] before:absolute before:-left-8 before:top-0 before:bottom-0 before:w-8"
            style={{
              left: 'var(--sb-fly)',
              top: rect.top,
              minWidth: '220px'
            }}
          >
            {item.submenu.map((sub, idx) => {
              const SubIcon = sub.icon;
              const isPendingSubmenu = sub.title === 'Approvals' || sub.title === 'Teams & Approvals' || sub.url === '/team?tab=approvals' || sub.url === '/team';
              const clickExpand = Boolean(sub.subsubmenu && isClickExpandSubmenu(sub.title));
              const isClickOpen = clickExpand && !!clickExpandedSubs[sub.title];

              const SubContent = ({ chevron }: { chevron?: 'right' | 'down' }) => (
                <div className="flex items-center justify-between px-4 py-2.5 text-[14px] hover:bg-[#ff2a2a]/20 transition-colors cursor-pointer w-full group/item">
                  <div className="flex items-center w-full min-w-0">
                    {SubIcon && <SubIcon className="w-3.5 h-3.5 mr-2 text-white/70 flex-shrink-0" />}
                    <span className="whitespace-nowrap truncate">{sub.title}</span>
                    {isPendingSubmenu && pendingCount > 0 ? (
                      <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#ff7a7a] via-[#ff2a2a] to-[#a00000] px-1.5 text-[10px] font-bold text-white shadow-[0_0_10px_rgba(255,42,42,0.35)] ring-1 ring-white/20 shrink-0">
                        {pendingCount > 99 ? '99+' : pendingCount}
                      </span>
                    ) : null}
                  </div>
                  {sub.subsubmenu && (
                    chevron === 'down' ? (
                      <ChevronDown className="w-4 h-4 text-white/50 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-white/50 shrink-0" />
                    )
                  )}
                </div>
              );

              const subsubLinks = sub.subsubmenu?.map((subsub, subidx) => {
                const Icon = subsub.icon;
                const SubSubContent = () => (
                  <div className="flex items-center px-4 py-2.5 text-[13px] hover:bg-[#ff2a2a]/20 transition-colors">
                    {Icon && <Icon className="w-3.5 h-3.5 mr-2 text-white/70 flex-shrink-0" />}
                    <span className="whitespace-nowrap truncate">{subsub.title}</span>
                  </div>
                );
                return subsub.isReactRoute ? (
                  <Link key={subidx} to={subsub.url} className="block w-full">
                    <SubSubContent />
                  </Link>
                ) : (
                  <Link key={subidx} to={`/legacy?url=${encodeURIComponent(subsub.url)}`} className="block w-full">
                    <SubSubContent />
                  </Link>
                );
              });

              return (
                <div key={idx} className={`relative w-full ${clickExpand ? '' : 'group/sub'}`}>
                  {sub.url && !sub.subsubmenu ? (
                    sub.isReactRoute ? (
                      <Link to={sub.url} className="block w-full"><SubContent /></Link>
                    ) : (
                      <Link to={`/legacy?url=${encodeURIComponent(sub.url)}`} className="block w-full"><SubContent /></Link>
                    )
                  ) : clickExpand ? (
                    <button
                      type="button"
                      className="block w-full text-left"
                      onClick={() => toggleClickSub(sub.title)}
                    >
                      <SubContent chevron={isClickOpen ? 'down' : 'right'} />
                    </button>
                  ) : (
                    <div className="w-full"><SubContent /></div>
                  )}

                  {sub.subsubmenu && clickExpand && isClickOpen && (
                    <div className="flex flex-col gap-0.5 ml-3 pl-2 border-l border-white/15 mr-1">
                      {subsubLinks}
                    </div>
                  )}

                  {sub.subsubmenu && !clickExpand && (
                    <div className="absolute left-full top-0 z-[510] hidden group-hover/sub:flex flex-col gap-1 bg-[#0a0000] border border-[#ff2a2a]/30 rounded-xl py-2 shadow-[0_0_20px_rgba(255,42,42,0.2)] min-w-[200px] -ml-1">
                      {subsubLinks}
                    </div>
                  )}
                </div>
              );
            })}
          </div>,
          document.body
        )}
      </div>
    </>
  );
});

function SidebarProfileButton({
  user,
  labelClassName = '',
  onClick,
}: {
  user: CurrentUser | null;
  labelClassName?: string;
  onClick?: () => void;
}) {
  const { pathname } = useLocation();
  const isActive = pathname === '/profile';
  const name = user?.fullName || 'User';

  return (
    <ProfileDropdown
      onNavigate={onClick}
      renderTrigger={({ isOpen, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          title={name}
          aria-label="Open profile menu"
          aria-haspopup="menu"
          aria-expanded={isOpen}
          className={`flex w-full cursor-pointer items-center overflow-hidden rounded-full p-2 transition-colors hover:bg-white/10 ${isActive || isOpen ? 'bg-white/10' : ''}`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center">
            <EmployeeAvatar
              name={name}
              avatarUrl={user?.profileImage || user?.avatarUrl || null}
              avatarPresetId={user?.avatarPresetId || null}
              size="sm"
              pending={!user}
            />
          </span>
          <span className={`ml-3 flex min-w-0 flex-1 flex-col text-left ${labelClassName}`}>
            <span className="truncate text-[14px] font-semibold leading-tight text-white">{name}</span>
            <span className="truncate text-[12px] capitalize leading-tight text-white/60">{user?.role || 'Profile'}</span>
          </span>
          <ChevronDown
            className={`mr-1 h-4 w-4 shrink-0 text-white/60 transition-transform duration-200 ${isOpen ? '' : 'rotate-180'} ${labelClassName}`}
          />
        </button>
      )}
    />
  );
}

function MobileSidebarDrawer({
  isOpen,
  onClose,
  visibleMenu,
  pendingCount = 0,
  user,
}: {
  user: CurrentUser | null;
  isOpen: boolean;
  onClose: () => void;
  visibleMenu: MenuItem[];
  pendingCount?: number;
}) {
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({});
  const chatCtx = useChatOptional();
  const chatUnreadCount = chatCtx?.totalUnreadCount || 0;

  const toggleSubmenu = (title: string) => {
    setExpandedMenus((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  if (!isOpen) return null;

  return (
    <div className="lg:hidden fixed inset-0 z-[99999] flex" role="dialog" aria-modal="true">
      {/* Backdrop Blur Overlay */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-md animate-in fade-in duration-300"
        onClick={onClose}
      />

      {/* Slide-over Drawer */}
      <aside className="relative z-10 w-[300px] max-w-[85vw] h-full bg-black text-white flex flex-col border-r border-[#ff2a2a]/20 shadow-[10px_0_40px_rgba(255,0,0,0.3)] animate-in slide-in-from-left duration-300 overflow-hidden">
        {/* Mobile Header Logo & Close Button */}
        <div className="p-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <img src={siLogo} alt="Strategic Innovations" className="h-9 w-auto object-contain" />
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-white rounded-full transition-colors bg-white/5 border border-white/10"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Nav List */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5 custom-scrollbar">
          {visibleMenu.map((item, idx) => {
            if (item.onShowAll) {
              return (
                <button
                  key="show-all"
                  type="button"
                  onClick={item.onShowAll}
                  className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-[15px] font-semibold text-white/70 hover:bg-white/10"
                >
                  <ChevronDown className="w-5 h-5 shrink-0" />
                  Show All
                </button>
              );
            }
            const Icon = item.icon;
            const hasSub = item.submenu && item.submenu.length > 0;
            const isExpanded = !!expandedMenus[item.title];
            const isApprovalTarget = item.title === 'Approvals' || item.title === 'Teams & Approvals' || item.url === '/team?tab=approvals' || item.url === '/team' || item.submenu?.some((sub) => sub.title === 'Approvals' || sub.title === 'Teams & Approvals' || sub.url === '/team?tab=approvals' || sub.url === '/team' || sub.subsubmenu?.some((subsub) => subsub.url === '/team?tab=approvals'));
            const isChatTarget = item.title === 'Chat' || item.url === '/chat';
            const showPendingBadge = isApprovalTarget && pendingCount > 0;
            const showChatBadge = isChatTarget && chatUnreadCount > 0;
            const badgeValue = pendingCount > 99 ? '99+' : pendingCount;

            return (
              <div key={idx} className="w-full">
                {hasSub ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleSubmenu(item.title)}
                      className="flex items-center justify-between w-full px-4 py-3 text-[15px] font-semibold text-white rounded-xl bg-white/5 hover:bg-[#A00000]/60 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-5 h-5 text-[#A00000] shrink-0" />
                        <span className="tracking-wide">{item.title}</span>
                      </div>
                      {showPendingBadge ? (
                        <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#ff7a7a] via-[#ff2a2a] to-[#a00000] px-1.5 text-[10px] font-bold text-white shadow-[0_0_10px_rgba(255,42,42,0.35)] ring-1 ring-white/20">
                          {badgeValue}
                        </span>
                      ) : null}
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-white/70" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-white/70" />
                      )}
                    </button>

                    {/* Accordion Submenu Links */}
                    {isExpanded && (
                      <div className="ml-4 mt-1.5 pl-3 border-l border-white/15 space-y-1">
                        {item.submenu!.map((sub, subIdx) => {
                          const SubIcon = sub.icon;
                          const hasSubSub = sub.subsubmenu && sub.subsubmenu.length > 0;

                          if (hasSubSub) {
                            const subKey = `${item.title}::${sub.title}`;
                            const clickExpand = isClickExpandSubmenu(sub.title);
                            const isSubOpen = clickExpand ? !!expandedMenus[subKey] : true;

                            if (clickExpand) {
                              return (
                                <div key={subIdx} className="space-y-1 py-1">
                                  <button
                                    type="button"
                                    onClick={() => toggleSubmenu(subKey)}
                                    className="flex items-center justify-between w-full text-[12px] font-bold text-gray-400 uppercase tracking-wider px-3 py-2 rounded-lg hover:bg-white/5 transition-colors"
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      {SubIcon && <SubIcon className="w-3.5 h-3.5 shrink-0" />}
                                      <span className="truncate normal-case text-[13px] text-gray-200">{sub.title}</span>
                                    </span>
                                    {isSubOpen ? (
                                      <ChevronDown className="w-4 h-4 text-white/70 shrink-0" />
                                    ) : (
                                      <ChevronRight className="w-4 h-4 text-white/70 shrink-0" />
                                    )}
                                  </button>
                                  {isSubOpen && (
                                    <div className="pl-3 space-y-1 border-l border-white/15 ml-3">
                                      {sub.subsubmenu!.map((subsub, ssIdx) => {
                                        const SubSubIcon = subsub.icon;
                                        const linkContent = (
                                          <div className="flex items-center gap-2.5 px-3 py-2 text-[13px] text-gray-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors">
                                            {SubSubIcon && <SubSubIcon className="w-3.5 h-3.5 text-[#A00000]" />}
                                            <span>{subsub.title}</span>
                                          </div>
                                        );
                                        return subsub.isReactRoute ? (
                                          <Link key={ssIdx} to={subsub.url} onClick={onClose} className="block w-full">
                                            {linkContent}
                                          </Link>
                                        ) : (
                                          <Link key={ssIdx} to={`/legacy?url=${encodeURIComponent(subsub.url)}`} className="block w-full">
                                            {linkContent}
                                          </Link>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            }

                            return (
                              <div key={subIdx} className="space-y-1 py-1">
                                <div className="text-[12px] font-bold text-gray-400 uppercase tracking-wider px-3 py-1 flex items-center gap-2">
                                  {SubIcon && <SubIcon className="w-3.5 h-3.5" />}
                                  {sub.title}
                                </div>
                                <div className="pl-3 space-y-1">
                                  {sub.subsubmenu!.map((subsub, ssIdx) => {
                                    const SubSubIcon = subsub.icon;
                                    const linkContent = (
                                      <div className="flex items-center gap-2.5 px-3 py-2 text-[13px] text-gray-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors">
                                        {SubSubIcon && <SubSubIcon className="w-3.5 h-3.5 text-[#A00000]" />}
                                        <span>{subsub.title}</span>
                                      </div>
                                    );
                                    return subsub.isReactRoute ? (
                                      <Link key={ssIdx} to={subsub.url} onClick={onClose} className="block w-full">
                                        {linkContent}
                                      </Link>
                                    ) : (
                                      <Link key={ssIdx} to={`/legacy?url=${encodeURIComponent(subsub.url)}`} onClick={onClose} className="block w-full">
                                        {linkContent}
                                      </Link>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          }

                          const isPendingSubmenu = sub.title === 'Approvals' || sub.title === 'Teams & Approvals' || sub.url === '/team?tab=approvals' || sub.url === '/team';
                          const linkContent = (
                            <div className="flex items-center gap-2.5 px-3 py-2 text-[14px] text-gray-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors">
                              {SubIcon && <SubIcon className="w-4 h-4 text-[#A00000]" />}
                              <span>{sub.title}</span>
                              {isPendingSubmenu && pendingCount > 0 ? (
                                <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#ff7a7a] via-[#ff2a2a] to-[#a00000] px-1.5 text-[10px] font-bold text-white shadow-[0_0_10px_rgba(255,42,42,0.35)] ring-1 ring-white/20 shrink-0">
                                  {pendingCount > 99 ? '99+' : pendingCount}
                                </span>
                              ) : null}
                            </div>
                          );

                          return sub.url ? (
                            sub.isReactRoute ? (
                              <Link key={subIdx} to={sub.url} onClick={onClose} className="block w-full">
                                {linkContent}
                              </Link>
                            ) : (
                              <Link key={subIdx} to={`/legacy?url=${encodeURIComponent(sub.url)}`} onClick={onClose} className="block w-full">
                                {linkContent}
                              </Link>
                            )
                          ) : (
                            <div key={subIdx}>{linkContent}</div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : item.url ? (
                  item.isReactRoute ? (
                    <Link
                      to={item.url}
                      onClick={onClose}
                      className="flex items-center gap-3 px-4 py-3 text-[15px] font-semibold text-white rounded-xl hover:bg-[#A00000]/60 transition-colors"
                    >
                      <Icon className="w-5 h-5 text-[#A00000] shrink-0" />
                      <span className="tracking-wide">{item.title}</span>
                      {showPendingBadge ? (
                        <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#ff7a7a] via-[#ff2a2a] to-[#a00000] px-1.5 text-[10px] font-bold text-white shadow-[0_0_10px_rgba(255,42,42,0.35)] ring-1 ring-white/20">
                          {badgeValue}
                        </span>
                      ) : showChatBadge ? (
                        <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#10B981] px-1.5 text-[10px] font-bold text-white shadow-sm shrink-0">
                          {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                        </span>
                      ) : null}
                    </Link>
                  ) : (
                    <Link
                      to={`/legacy?url=${encodeURIComponent(item.url)}`}
                      onClick={onClose}
                      className="flex items-center gap-3 px-4 py-3 text-[15px] font-semibold text-white rounded-xl hover:bg-[#A00000]/60 transition-colors"
                    >
                      <Icon className="w-5 h-5 text-[#A00000] shrink-0" />
                      <span className="tracking-wide">{item.title}</span>
                    </Link>
                  )
                ) : (
                  <div className="flex items-center gap-3 px-4 py-3 text-[15px] font-semibold text-white rounded-xl">
                    <Icon className="w-5 h-5 text-[#A00000] shrink-0" />
                    <span className="tracking-wide">{item.title}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="shrink-0 border-t border-white/10 px-3 py-2">
          <SidebarProfileButton user={user} onClick={onClose} />
        </div>

        {/* Footer Brand Logo */}
        <div className="p-4 border-t border-white/10 bg-white/5 shrink-0 flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-[11px] text-gray-400 font-medium tracking-wide">Powered by</span>
            <img src={ampracoreLogo} alt="Ampracore" className="h-5 w-auto object-contain object-left mt-0.5" />
          </div>
        </div>
      </aside>
    </div>
  );
}

interface SidebarProps {
  onHoverStateChange?: (isHovered: boolean) => void;
}

const SB_PIN_KEY = 'mrp:sidebar-pinned';

function readSidebarPinned(): boolean {
  try {
    return window.localStorage.getItem(SB_PIN_KEY) === '1';
  } catch {
    return false;
  }
}

const SidebarBase: React.FC<SidebarProps> = () => {
  // Hover ab React state nahi hai: sirf <html data-sidebar> badalta hai (sidebarMotion.ts).
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);
  const [isPinned, setIsPinned] = useState(readSidebarPinned);
  const pinnedRef = useRef(isPinned);

  const togglePinned = () => {
    const next = !pinnedRef.current;
    pinnedRef.current = next;
    setIsPinned(next);
    try {
      window.localStorage.setItem(SB_PIN_KEY, next ? '1' : '0');
    } catch {
      /* storage band ho to sirf is page tak pin rahega */
    }
    if (next) setSidebarOpen(true);
  };

  // CSS (index.css) animates width/opacity from <html data-sidebar="open|closed">,
  // so the layout can follow the sidebar without any React re-render.
  const applySidebarOpen = useCallback((open: boolean) => {
    setSidebarOpen(open);
  }, []);

  // Hover-intent: open almost at once, close after a short delay (no edge flicker).
  const scheduleSidebarOpen = useCallback((open: boolean) => {
    if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
    if (!open && pinnedRef.current) return;
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      applySidebarOpen(open);
    }, open ? 30 : 80);
  }, [applySidebarOpen]);

  React.useLayoutEffect(() => {
    document.documentElement.dataset.sidebar = pinnedRef.current ? 'open' : 'closed';
    return () => {
      if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
      resetSidebarMotion();
    };
  }, []);

  // Decode images once up front so the first hover does not decode mid-animation.
  useEffect(() => {
    [siLogo, siLogoCollapsed, sidebarElement].forEach((src) => {
      const img = new Image();
      img.src = src;
      void img.decode?.().catch(() => undefined);
    });
  }, []);
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
  const { user } = useCurrentUser();
  const visibleMenu = useMemo(() => {
    const items = filterMenuForRole(menuData, user?.role);
    if (!user?.canManageEmailNotifications) return items;
    const emailItem: MenuItem = {
      title: "Email Settings",
      icon: Mail,
      url: "/settings/email-notifications",
      isReactRoute: true,
    };
    const setupAt = items.findIndex((item) => item.url === "/settings/setup");
    if (setupAt < 0) return [...items, emailItem];
    return [...items.slice(0, setupAt), emailItem, ...items.slice(setupAt)];
  }, [user?.role, user?.canManageEmailNotifications]);

  const location = useLocation();
  const activePath =
    location.pathname === '/legacy'
      ? (new URLSearchParams(location.search).get('url') ?? '').split('?')[0]
      : location.pathname;
  const sbIndicatorRef = useRef<HTMLSpanElement>(null);
  const [sbShowAll, setSbShowAll] = useState(showAllMemory);
  const sbMenu = useMemo(() => {
    const primary = PRIMARY_MENU.flatMap((title) => visibleMenu.filter((m) => m.title === title));
    const rest = visibleMenu.filter((m) => m.title !== 'Quick Navigation' && !PRIMARY_MENU.includes(m.title));
    const quick = visibleMenu.filter((m) => m.title === 'Quick Navigation');
    if (sbShowAll) return [...quick, ...primary, ...rest];
    const showAllItem: MenuItem = {
      title: 'Show All',
      icon: ChevronDown,
      onShowAll: () => {
        showAllMemory = true;
        setSbShowAll(true);
      },
    };
    return [...quick, ...primary, showAllItem];
  }, [visibleMenu, sbShowAll]);
  const sbLiquidRef = useRef<HTMLSpanElement>(null);
  const sbLiquidAnim = useRef<Animation | null>(null);

  const moveLiquid = (event: React.MouseEvent<HTMLElement>) => {
    const pill = sbLiquidRef.current;
    const item = (event.target as Element).closest<HTMLElement>('.sb-item');
    const content = item?.querySelector<HTMLElement>('.sb-content, .sb-item > * > div');
    if (!pill || !item || !content) return;
    const top = item.offsetTop + content.offsetTop;
    const height = content.offsetHeight;
    const visible = pill.style.opacity === '1';
    if (visible && pill.style.top === `${top}px`) return;

    // Animation ke beech me ho to wahi se aage chale
    const fromTop = pill.offsetTop;
    const fromHeight = pill.offsetHeight;
    sbLiquidAnim.current?.cancel();
    pill.style.top = `${top}px`;
    pill.style.height = `${height}px`;
    pill.style.opacity = '1';

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!visible || reduced || !pill.animate) return;
    const distance = top - fromTop;
    const stretch = Math.min(Math.abs(distance) * 0.6, 56);
    const squash = Math.sign(distance) * 2;
    sbLiquidAnim.current = pill.animate(
      [
        { top: `${fromTop}px`, height: `${fromHeight}px` },
        { top: `${fromTop + distance * 0.55 - stretch / 2}px`, height: `${height + stretch}px`, offset: 0.45 },
        { top: `${top + squash}px`, height: `${height - 4}px`, offset: 0.78 },
        { top: `${top}px`, height: `${height}px` },
      ],
      { duration: 160, easing: 'ease-out' },
    );
  };

  const hideLiquid = () => {
    if (sbLiquidRef.current) sbLiquidRef.current.style.opacity = '0';
  };

  React.useLayoutEffect(() => {
    const bar = sbIndicatorRef.current;
    if (!bar) return;
    const item = bar.parentElement?.querySelector<HTMLElement>('[data-active="true"]');
    if (!item) {
      bar.style.opacity = '0';
      return;
    }
    const top = item.offsetTop + (item.offsetHeight - bar.offsetHeight) / 2;
    const from = lastIndicatorTop;
    lastIndicatorTop = top;
    bar.style.opacity = '1';
    bar.style.transform = `translateY(${top}px)`;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (from === null || from === top || reduced || !bar.animate) return;
    bar.animate(
      [{ transform: `translateY(${from}px)` }, { transform: `translateY(${top}px)` }],
      { duration: 240, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' },
    );
  }, [activePath, sbMenu]);

  useEffect(() => {
    let isActive = true;

    const refreshPendingApprovals = async () => {
      if (!user?.id) {
        setPendingApprovalCount(0);
        return;
      }

      try {
        const [opsRes, empList] = await Promise.all([
          teamOpsService.getApprovals().catch(() => ({
            pending: [],
            pendingOvertime: [],
            pendingMachines: [],
            pendingToolResolutions: [],
            pendingProfileChanges: [],
            pendingOperationTimes: [],
          })),
          employeeService.getAll().catch(() => []),
        ]);
        if (!isActive) return;
        const leavePending = opsRes.pending?.length || 0;
        const overtimePending = opsRes.pendingOvertime?.length || 0;
        const machinePending = opsRes.pendingMachines?.length || 0;
        const timeAdjustPending = opsRes.pendingOperationTimes?.length || 0;
        const toolResolutionPending = opsRes.pendingToolResolutions?.length || 0;
        const profileChangePending = opsRes.pendingProfileChanges?.length || 0;
        const pendingEmployees = empList.filter((e: any) => e.approvalStatus === "pending").length;
        const totalPending =
          leavePending +
          overtimePending +
          machinePending +
          timeAdjustPending +
          toolResolutionPending +
          profileChangePending +
          pendingEmployees;
        setPendingApprovalCount(totalPending);
      } catch {
        if (isActive) {
          setPendingApprovalCount(0);
        }
      }
    };

    void refreshPendingApprovals();

    const handleRefresh = () => {
      void refreshPendingApprovals();
    };

    window.addEventListener('approval-pending-count:update', handleRefresh);
    const intervalId = window.setInterval(handleRefresh, 30000);

    return () => {
      isActive = false;
      window.removeEventListener('approval-pending-count:update', handleRefresh);
      window.clearInterval(intervalId);
    };
  }, [user?.id]);


  useEffect(() => {
    const handleOpenMobile = () => setIsMobileOpen(true);
    window.addEventListener("mrp:open-mobile-sidebar", handleOpenMobile);
    return () => window.removeEventListener("mrp:open-mobile-sidebar", handleOpenMobile);
  }, []);

  const isFullScreen = typeof document !== "undefined" && !!document.fullscreenElement;
  if (isFullScreen) return null;

  return (
    <>
      {/* Mobile Menu Drawer */}
      <MobileSidebarDrawer
        isOpen={isMobileOpen}
        onClose={() => setIsMobileOpen(false)}
        visibleMenu={sbMenu}
        pendingCount={pendingApprovalCount}
        user={user}
      />

      <div className="sb-glow hidden lg:block" aria-hidden="true" />
      <aside
        className="sb-aside hidden lg:flex fixed left-0 top-0 h-screen bg-black text-white z-[400] flex-col border-r border-[#ff2a2a]/20 overflow-hidden"
        onMouseEnter={() => scheduleSidebarOpen(true)}
        onMouseLeave={() => scheduleSidebarOpen(false)}
      >
        <div className={`sb-inner flex-1 flex flex-col min-h-0 overflow-y-auto overflow-x-hidden relative sb-scroll custom-scrollbar`}>

          {/* Header Logo Area */}
          <div className="pt-3 pb-2 px-4 flex items-center justify-between relative">
            <button
              type="button"
              onClick={togglePinned}
              aria-pressed={isPinned}
              aria-label={isPinned ? 'Unpin sidebar' : 'Pin sidebar'}
              title={isPinned ? 'Unpin sidebar' : 'Pin sidebar'}
              className={`sb-fade absolute right-3 top-5 z-20 flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/10 ${isPinned ? 'bg-white/10 text-white' : 'text-white/60'}`}
            >
              {isPinned ? <Pin className="h-4 w-4" /> : <PinOff className="h-4 w-4" />}
            </button>
            <div className="relative flex items-center justify-center flex-1 h-10">
              <div className="sb-fade-inv absolute inset-y-0 -left-4 w-[80px] flex items-center justify-center">
                <img src={siLogoCollapsed} alt="SI" className="h-10 w-auto object-contain" />
              </div>
              <img src={siLogo} alt="Strategic Innovations" className="sb-fade h-10 w-auto object-contain" />
            </div>
          </div>

          <div className="sb-item px-8 mb-2">
            <div className="h-px bg-white/10 w-full" />
          </div>

          {/* Menu Items */}
          <nav className="relative flex-1 pb-2 flex flex-col z-10" onMouseOver={moveLiquid} onMouseLeave={hideLiquid}>
            <span
              ref={sbLiquidRef}
              aria-hidden="true"
              style={{ width: 'calc(var(--sidebar-w) - 32px)' }}
              className="pointer-events-none absolute left-4 top-0 h-0 rounded-l-[7px] rounded-r-[32px] bg-[#A0000080] opacity-0 shadow-[inset_2px_8px_18px_0px_#FF1111] transition-opacity duration-75"
            />
            <span
              ref={sbIndicatorRef}
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 h-5 w-[3px] rounded-r-full bg-white opacity-0"
            />
            <MorphingCreateMenu items={visibleMenu.find((m) => m.title === 'Quick Navigation')?.submenu ?? []} allowedUrls={visibleMenu.flatMap((m) => [m.url, ...(m.submenu ?? []).flatMap((s) => [s.url, ...(s.subsubmenu ?? []).map((ss) => ss.url)])]).filter((u): u is string => !!u)} />
            {sbMenu.map((item, idx) => {
              if (item.title === 'Quick Navigation') return null;
              if (item.onShowAll) {
                return (
                  <div key="show-all" className="sb-item relative px-4">
                    <button
                      type="button"
                      onClick={item.onShowAll}
                      title="Show All"
                      className="sb-content flex w-full items-center rounded-l-[7px] rounded-r-[32px] border border-transparent px-4 py-2 text-[15px] font-medium text-white/70"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center">
                        <ChevronDown className="h-5 w-5" />
                      </span>
                      <span className="sb-fade ml-4 whitespace-nowrap tracking-wide">Show All</span>
                    </button>
                  </div>
                );
              }
              const isPendingTarget = item.title === 'Approvals' || item.title === 'Teams & Approvals' || item.url === '/team?tab=approvals' || item.url === '/team' || item.submenu?.some((sub) => sub.title === 'Approvals' || sub.title === 'Teams & Approvals' || sub.url === '/team?tab=approvals' || sub.url === '/team' || sub.subsubmenu?.some((subsub) => subsub.url === '/team?tab=approvals'));
              return (
                <MenuItemNode key={idx} item={item} isSidebarHovered={false} pendingCount={isPendingTarget ? pendingApprovalCount : 0} isActive={isMenuItemActive(item, activePath)} />
              );
            })}
          </nav>

          {/* Footer */}
          <div
              className="sb-fade mt-auto shrink-0 sticky bottom-0 z-20 bg-black flex items-end justify-center py-2"
              style={{
                backgroundImage: `url(${sidebarElement})`,
                backgroundSize: 'cover',
                backgroundPosition: 'bottom center',
                backgroundRepeat: 'no-repeat'
              }}
            >
              {/* Gradient overlay to blend the background nicely into black at the top */}
              <div className="absolute inset-0 bg-gradient-to-b from-black via-black/40 to-transparent pointer-events-none" />

              <div className="relative z-10 bg-white/10 border border-white/20 rounded-full px-4 py-1.5 flex items-center justify-center shadow-lg w-[85%] max-w-[240px]">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] text-gray-300 font-medium leading-none tracking-wide">Powered by</span>
                  <img src={ampracoreLogo} alt="Ampracore" className="h-5 w-auto object-contain object-left" />
                </div>
              </div>
            </div>
        </div>

        {/* Profile button: collapsed mein sirf avatar, open mein naam + role */}
        <div className="sb-item shrink-0 border-t border-white/10 px-4 py-2">
          <SidebarProfileButton user={user} labelClassName="sb-fade" />
        </div>
      </aside>
    </>
  );
};

// React.memo: parent re-render se Sidebar dobara render nahi hota (props hain hi nahi).
export const Sidebar = React.memo(SidebarBase);
