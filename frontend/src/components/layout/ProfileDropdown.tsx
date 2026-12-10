import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, User as UserIcon, LogOut, Repeat } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { notifyAuthLogout } from "../../lib/profileSync";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";

export const ProfileDropdown: React.FC = () => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { user, loading } = useCurrentUser();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    try {
      await api.post("/api/auth/logout", {});
    } catch (err) {
      console.error(err);
    } finally {
      notifyAuthLogout();
      navigate("/login", { replace: true });
    }
  };

  const handleProfileClick = () => {
    setIsProfileOpen(false);
    navigate("/profile");
  };

  const handleSwitchToMachinist = () => {
    setIsProfileOpen(false);
    navigate("/machinist-portal/dashboard");
  };

  const avatarSrc = user?.profileImage || user?.avatarUrl || null;

  return (
    <div className={`relative ${isProfileOpen ? "z-[10050]" : "z-30"}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsProfileOpen(!isProfileOpen)}
        className="flex items-center space-x-2.5 p-1 rounded-full hover:bg-gray-50 transition-colors duration-200 focus:outline-none"
      >
        <EmployeeAvatar
          name={user?.fullName || "User"}
          avatarUrl={avatarSrc}
          avatarPresetId={user?.avatarPresetId || null}
          size="sm"
          pending={loading && !user}
        />
        <ChevronDown className={`h-[18px] w-[18px] text-gray-400 transition-transform duration-200 ${isProfileOpen ? 'rotate-180' : ''}`} strokeWidth={2.5} />
      </button>

      {/* Dropdown Menu */}
      {isProfileOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-2xl border border-gray-100 py-1 origin-top-right animate-in fade-in zoom-in-95 duration-200 z-[10050]">
          <div className="px-4 py-3 border-b border-gray-100">
            <p className="text-sm font-bold text-gray-900">{user?.fullName || 'John Doe'}</p>
            <p className="text-xs font-medium text-gray-500 truncate">{user?.email || 'admin@mrpsystem.com'}</p>
          </div>
          <div className="py-1">
            <button type="button" onClick={handleProfileClick} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center">
              <UserIcon className="w-4 h-4 mr-2 text-gray-400" />
              Profile
            </button>
            {user?.alsoMachinistApproved && (user?.role === "admin" || user?.role === "director" || user?.role === "machinist") && (
              <button
                type="button"
                onClick={handleSwitchToMachinist}
                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center"
              >
                <Repeat className="w-4 h-4 mr-2 text-gray-400" />
                Switch to Machinist
              </button>
            )}
          </div>
          <div className="py-1 border-t border-gray-100">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center font-medium"
            >
              <LogOut className="w-4 h-4 mr-2 text-red-500" />
              Logout
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
