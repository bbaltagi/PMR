/**
 * Quick-filter rule for PMR spots, shared by the app and the tests.
 */

/**
 * Filters PMR spots by the active quick-filter key ('all' | 'wide' | 'multi' | 'compliant').
 * Keeps input order; 'all' and unknown keys return the input array as is.
 */
export function filterSpots(spots, filterKey) {
  switch (filterKey) {
    case 'wide':
      return spots.filter((s) => s.isWide);
    case 'multi':
      return spots.filter((s) => s.places >= 2);
    case 'compliant':
      return spots.filter((s) => s.isCompliant);
    default:
      return spots;
  }
}
