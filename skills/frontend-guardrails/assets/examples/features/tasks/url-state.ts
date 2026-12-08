import { parseAsInteger, parseAsStringLiteral } from 'nuqs'

const STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const

/** Shareable list state lives in the URL: ?status=DONE&page=2 */
export const taskListParsers = {
  status: parseAsStringLiteral(STATUSES),
  page: parseAsInteger.withDefault(0),
}
