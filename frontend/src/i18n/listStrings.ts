/** Strings shared by the pull-to-refresh lists. English only, as before. */
const en = { pullToRefresh: 'Pull to refresh' } as const;

export function getListStrings(): typeof en {
  return en;
}
