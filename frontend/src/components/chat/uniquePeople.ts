/** The room API can return the same member more than once; show each person once. */
export function uniquePeople<T extends { userId: number }>(list: T[]): T[] {
  return [...new Map(list.map((p) => [p.userId, p])).values()];
}
