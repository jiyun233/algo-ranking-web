import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Loader2 } from 'lucide-react';

import { statsApi } from '../api';
import { toErrorMessage } from '../api/http';
import { PageHeader } from '../components/page-header';
import { useLiveData } from '../hooks/useLiveData';
import type { DashboardStats } from '../types';
import { formatDate } from '../utils/format';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const STAT_ITEMS: { key: keyof Omit<DashboardStats, 'recentContests'>; label: string; hint: string }[] =
  [
    { key: 'contestants', label: '选手总数', hint: '已录入的选手' },
    { key: 'contests', label: '比赛总数', hint: '已创建的比赛' },
    { key: 'contestTypes', label: '比赛类型', hint: '牛客 / C / A 等分类' },
    { key: 'results', label: '成绩记录', hint: '比赛与选手的参赛记录' },
  ];

const QUICK_ACTIONS = [
  {
    to: '/admin/contestants',
    title: '录入选手',
    desc: '支持单个或批量添加选手',
  },
  {
    to: '/admin/contests?tab=types',
    title: '管理比赛类型',
    desc: '维护牛客、C、A 等分类',
  },
  {
    to: '/admin/contests?tab=contests',
    title: '创建比赛',
    desc: '选择类型，并为比赛添加参赛选手',
  },
  {
    to: '/admin/scores',
    title: '录入成绩',
    desc: '按比赛批量填写选手加分',
  },
];

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      setStats(await statsApi.get());
      setError(null);
    } catch (err) {
      if (silent) return;
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveData(() => {
    void load(true);
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="管理概览"
        description="集中查看选手、比赛与成绩的整体情况，并从快捷入口进入各管理模块。"
      >
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          {loading ? <Loader2 className="animate-spin" /> : null}
          {loading ? '刷新中…' : '刷新数据'}
        </Button>
      </PageHeader>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>{error}</span>
            <Button variant="ghost" size="sm" onClick={() => setError(null)}>
              关闭
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STAT_ITEMS.map((item) => (
          <Card key={item.key} className="gap-1 py-5">
            <CardHeader className="px-5">
              <CardDescription className="text-xs font-medium">{item.label}</CardDescription>
              <CardTitle className="text-3xl tabular-nums">
                {loading || !stats ? '—' : stats[item.key]}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground px-5 text-xs">{item.hint}</CardContent>
          </Card>
        ))}
      </div>

      <Card className="gap-4 py-5">
        <CardHeader className="px-5">
          <CardTitle className="text-base">快捷操作</CardTitle>
          <CardDescription>
            按顺序完成「加选手 → 建类型 → 建比赛 → 录成绩」的完整流程。
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 px-5 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_ACTIONS.map((action, index) => (
            <Link
              key={action.to}
              to={action.to}
              className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-3 rounded-lg border p-4 transition-colors focus-visible:ring-[3px] focus-visible:outline-none"
            >
              <span className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                {index + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{action.title}</span>
                <span className="text-muted-foreground block text-xs">{action.desc}</span>
              </span>
            </Link>
          ))}
        </CardContent>
      </Card>

      <Card className="gap-4 py-5">
        <CardHeader className="px-5">
          <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
            最近比赛
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/contests">
                前往比赛管理
                <ArrowRight />
              </Link>
            </Button>
          </CardTitle>
          <CardDescription>最新创建的 5 场比赛。</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">类型</TableHead>
                  <TableHead>比赛</TableHead>
                  <TableHead className="text-right">参赛人数</TableHead>
                  <TableHead className="pr-5 text-right">创建时间</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-muted-foreground h-28 text-center">
                      正在加载数据…
                    </TableCell>
                  </TableRow>
                ) : !stats || stats.recentContests.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-muted-foreground h-28 text-center">
                      还没有比赛，前往「比赛管理」创建第一场比赛。
                    </TableCell>
                  </TableRow>
                ) : (
                  stats.recentContests.map((contest) => (
                    <TableRow key={contest.id}>
                      <TableCell className="pl-5">
                        {contest.typeName ? (
                          <Badge variant="secondary">{contest.typeName}</Badge>
                        ) : (
                          <Badge variant="outline" className="text-muted-foreground">
                            未分类
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-medium">{contest.name}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {contest.participantCount}
                      </TableCell>
                      <TableCell className="text-muted-foreground pr-5 text-right tabular-nums">
                        {formatDate(contest.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
