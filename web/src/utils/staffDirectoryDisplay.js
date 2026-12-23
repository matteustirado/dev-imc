export function staffDirectoryDisplay(staff) {
  if (!staff || !staff.directory) return staff;
  const { name, position, sector } = staff.directory;
  return {
    ...staff,
    name: name || staff.name,
    position: position || staff.position,
    sector: sector || staff.sector
  };
}
