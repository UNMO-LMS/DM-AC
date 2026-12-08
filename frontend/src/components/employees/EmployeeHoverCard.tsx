import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { api } from "../../lib/api";

export type EmployeeHoverPerson = {
  id?: number | string | null;
  name: string;
  jobTitle?: string | null;
  department?: string | null;
  status?: "active" | "inactive" | "on_leave" | string;
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
};

type TaskPreview = { id: string; label: string; entityType: string };

interface Props {
  employee: EmployeeHoverPerson;
  children: React.ReactNode | ((display: EmployeeHoverPerson) => React.ReactNode);
  className?: string;
}

export function EmployeeHoverCard({ employee, children, className = "inline-block w-full" }: Props) {
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [taskCount, setTaskCount] = useState<number | null>(null);
  const [tasks, setTasks] = useState<TaskPreview[]>([]);
  const [enriched, setEnriched] = useState<Partial<EmployeeHoverPerson>>({});
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();

  const show = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      if (anchorRef.current) {
        const rect = anchorRef.current.getBoundingClientRect();
        const width = 264;
        const estimatedHeight = 250;
        const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
        let top = rect.bottom + 8;
        if (top + estimatedHeight > window.innerHeight) {
          top = Math.max(8, rect.top - estimatedHeight - 8);
        }
        setPos({ top, left });
      }
      setVisible(true);
    }, 100);
  };

  const hide = (delayMs = 250) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setVisible(false), delayMs);
  };

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const load = async () => {
      try {
        const id = employee.id != null && employee.id !== "" ? Number(employee.id) : NaN;
        const path =
          !Number.isNaN(id) && id > 0
            ? `/api/employees/${id}/hover`
            : `/api/employees/hover?name=${encodeURIComponent(employee.name)}`;
        const res = await api.get<{
          ok: boolean;
          employee?: EmployeeHoverPerson & {
            assignedTaskCount?: number;
            assignedTasksPreview?: TaskPreview[];
          };
        }>(path);
        const body = res.data;
        if (cancelled || !body?.ok || !body.employee) return;
        setEnriched({
          id: body.employee.id ?? employee.id,
          jobTitle: body.employee.jobTitle,
          department: body.employee.department,
          avatarUrl: body.employee.avatarUrl,
          avatarPresetId: body.employee.avatarPresetId,
          status: body.employee.status,
        });
        setTaskCount(body.employee.assignedTaskCount ?? 0);
        setTasks(body.employee.assignedTasksPreview || []);
      } catch {
        if (!cancelled) {
          setTaskCount(0);
          setTasks([]);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [visible, employee.id, employee.name]);

  const display = { ...employee, ...enriched };
  const triggerDisplay = employee; // keep trigger stable — avoid avatar flash when hover API returns
  const profileId = display.id;

  return (
    <div
      ref={anchorRef}
      className={className || "relative inline-flex max-w-full"}
      onMouseEnter={show}
      onMouseLeave={(e) => {
        const next = e.relatedTarget as Node | null;
        if (next && cardRef.current && cardRef.current.contains(next)) return;
        hide(250);
      }}
    >
      {typeof children === "function" ? children(triggerDisplay) : children}
      {visible &&
        pos &&
        createPortal(
          <div
            ref={cardRef}
            className="fixed z-[9999] w-64 bg-white rounded-[16px] shadow-lg border border-gray-200 p-4"
            style={{ top: pos.top, left: pos.left }}
            onMouseEnter={show}
            onMouseLeave={(e) => {
              const next = e.relatedTarget as Node | null;
              if (next && anchorRef.current && anchorRef.current.contains(next)) return;
              hide(250);
            }}
          >
            <div className="flex items-center gap-3 mb-3">
              <EmployeeAvatar
                avatarUrl={display.avatarUrl}
                avatarPresetId={display.avatarPresetId}
                name={display.name}
                size="md"
              />
              <div className="min-w-0">
                <p className="font-semibold truncate">{display.name}</p>
                <p className="text-sm text-gray-500 truncate">{display.jobTitle || "—"}</p>
              </div>
            </div>

            <p className="text-sm text-gray-500 mb-3">{display.department || "—"}</p>

            <div className="border-t border-gray-100 mt-1 pt-3">
              <p className="text-xs font-medium text-gray-500 mb-2">
                Assigned tasks ({taskCount ?? "…"})
              </p>
              {tasks.length === 0 && taskCount !== null ? (
                <p className="text-xs text-gray-400">No open assignments</p>
              ) : (
                tasks.map((task) => (
                  <p key={task.id} className="text-xs text-gray-600 truncate mb-1">
                    {task.label}
                  </p>
                ))
              )}
            </div>

            {profileId != null && profileId !== "" && (
              <button
                type="button"
                onClick={() => navigate(`/employees/${profileId}`)}
                className="text-sm text-[#A00000] font-semibold mt-3"
              >
                View Profile →
              </button>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
