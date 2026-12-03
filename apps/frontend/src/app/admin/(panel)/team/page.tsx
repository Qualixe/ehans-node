import { TEAM_PERIODS, type TeamBoard, type TeamPeriod } from '@ehans/shared';
import type { Metadata } from 'next';
import { TeamBoardScreen } from '@/components/admin/panel/team-board';
import { adminApi } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Team activity' };

/** Agent ranking for a period, the last 3 months' winners and lifetime performance. */
export default async function TeamRoute({ searchParams }: PageProps<'/admin/team'>) {
  const sp = await searchParams;
  const period = (TEAM_PERIODS as readonly string[]).includes(String(sp.period))
    ? (sp.period as TeamPeriod)
    : 'today';
  return <TeamBoardScreen data={await adminApi<TeamBoard>(`/ops/team?period=${period}`)} />;
}
