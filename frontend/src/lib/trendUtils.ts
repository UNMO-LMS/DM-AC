export function calculateTrendData<T>(
  items: T[], 
  dateField: keyof T, 
  valueSelector: (item: T) => number = () => 1,
  filterCondition?: (item: T) => boolean
) {
  const now = new Date();
  const trend = [];
  let thisMonthVal = 0;
  let lastMonthVal = 0;

  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const nextMonth = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    
    const val = items.filter(item => {
      if (filterCondition && !filterCondition(item)) return false;
      const dateVal = item[dateField];
      if (!dateVal) return false;
      const t = new Date(dateVal as unknown as string | number);
      return t >= d && t < nextMonth;
    }).reduce((sum, item) => sum + valueSelector(item), 0);
    
    trend.push({ value: val });
    if (i === 0) thisMonthVal = val;
    if (i === 1) lastMonthVal = val;
  }

  let pct = 0;
  if (lastMonthVal === 0) {
    pct = thisMonthVal > 0 ? 100 : 0;
  } else {
    pct = Math.round(((thisMonthVal - lastMonthVal) / lastMonthVal) * 100);
  }

  const percentage = pct === 0 ? "0%" : pct > 0 ? `+${pct}%` : `${pct}%`;

  return {
    sparklineData: trend,
    percentage
  };
}
