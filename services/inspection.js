export function matchesInspectionFilters(row, filters = {}) {
  return Object.entries(filters).every(([key, value]) => row[key] === value);
}

export function findDailyInspection(rows, driver, vehicle, date) {
  if (!driver || !vehicle || !date) return undefined;
  return rows.find((row) => matchesInspectionFilters(row, {
    driver, vehicle, inspection_date: date,
  }));
}
