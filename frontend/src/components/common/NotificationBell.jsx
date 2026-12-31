import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Empty, Flex, Popover, Spin, Typography } from 'antd';
import { BellOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { notificationsApi } from '../../services/notifications';
import { formatDateTime } from '../../utils/format';

const PAGE_SIZE = 10;
const BASE_POLL = 30000;
const MAX_POLL = 300000;
const KEY = ['notifications'];

// Some backend notifications carry links to paths that are not app routes.
const LINK_ALIASES = {
  '/billing': '/patient/billing',
  '/patient/appointments': '/my-appointments',
};

// Unread count + paginated list of the signed-in user's notifications (any role).
// Polls every 30s and backs off exponentially while requests keep failing.
export default function NotificationBell() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const query = useInfiniteQuery({
    queryKey: KEY,
    queryFn: ({ pageParam }) => notificationsApi.list({ page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last?.pagination?.hasMore ? pages.length + 1 : undefined),
    refetchInterval: (q) => {
      const failures = q.state.fetchFailureCount;
      return failures ? Math.min(BASE_POLL * 2 ** failures, MAX_POLL) : BASE_POLL;
    },
    retry: false,
  });

  const pages = query.data?.pages ?? [];
  const notifications = pages.flatMap((p) => p?.notifications ?? []);
  const unreadCount = pages[0]?.unreadCount ?? 0;

  const setAll = (updater) =>
    queryClient.setQueryData(KEY, (data) =>
      data ? { ...data, pages: data.pages.map((p, i) => updater(p, i)) } : data
    );

  const markAll = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () =>
      setAll((p) => ({ ...p, unreadCount: 0, notifications: (p.notifications ?? []).map((n) => ({ ...n, isRead: true })) })),
  });

  const openNotification = (n) => {
    if (!n.isRead) {
      notificationsApi.markRead(n.id).catch(() => {});
      setAll((p, i) => ({
        ...p,
        unreadCount: i === 0 ? Math.max(0, (p.unreadCount ?? 0) - 1) : p.unreadCount,
        notifications: (p.notifications ?? []).map((x) => (x.id === n.id ? { ...x, isRead: true } : x)),
      }));
    }
    setOpen(false);
    if (n.link) navigate(LINK_ALIASES[n.link] || n.link);
  };

  const content = (
    <div className="notif-panel">
      <Flex justify="space-between" align="center" className="notif-panel__header">
        <Typography.Text strong>{t('common.notifications.title')}</Typography.Text>
        {unreadCount > 0 && (
          <Button type="link" size="small" onClick={() => markAll.mutate()} loading={markAll.isPending}>
            {t('common.notifications.markAllRead')}
          </Button>
        )}
      </Flex>
      <div className="notif-panel__list">
        {query.isLoading ? (
          <Flex justify="center" style={{ padding: 24 }}><Spin /></Flex>
        ) : notifications.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('common.notifications.empty')} />
        ) : (
          notifications.map((n) => (
            <button
              type="button"
              key={n.id}
              className={`notif-item${n.isRead ? '' : ' notif-item--unread'}`}
              onClick={() => openNotification(n)}
            >
              <span className="notif-item__dot" />
              <span className="notif-item__body">
                <span className="notif-item__title">{n.title}</span>
                <span className="notif-item__message">{n.message}</span>
                <span className="notif-item__time">{formatDateTime(n.createdAt)}</span>
              </span>
            </button>
          ))
        )}
        {query.hasNextPage && (
          <Button type="link" block onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>
            {t('common.notifications.loadMore')}
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) query.refetch();
      }}
      placement="bottomRight"
      arrow={false}
      styles={{ container: { padding: 0 } }}
    >
      <Badge count={unreadCount} overflowCount={9} size="small" offset={[-4, 4]}>
        <Button type="text" shape="circle" icon={<BellOutlined style={{ fontSize: 18 }} />} aria-label={t('common.notifications.title')} />
      </Badge>
    </Popover>
  );
}
