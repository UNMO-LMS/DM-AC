/**
 * Job Details → Dimensional tab (plan / extract / finalize).
 * Gate the tab and all client calls on this list; APIs also enforce director/admin.
 */
export const JOB_DIMENSIONAL_ALLOWED_ROLES = ["director", "admin"] as const;

export type JobDimensionalRole = (typeof JOB_DIMENSIONAL_ALLOWED_ROLES)[number];

export function canAccessJobDimensional(role: string | null | undefined): boolean {
  return role != null && (JOB_DIMENSIONAL_ALLOWED_ROLES as readonly string[]).includes(role);
}
