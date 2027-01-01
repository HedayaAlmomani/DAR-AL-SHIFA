import { useMemo } from 'react';
import { Alert, Button, Card, Empty, Flex, Progress, Rate, Skeleton, Typography } from 'antd';
import { StarFilled } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import { getErrorMessage } from '../../services/api';
import { useDayFormat } from './useDayFormat';

const STAR_COLOR = '#f59e0b';

// Read-only panel on the doctor's own dashboard: real average rating, review count and recent reviews.
export default function DoctorRatingPanel({ doctorId, size }) {
  const { t } = useTranslation();
  const { format } = useDayFormat();
  const query = useQuery({
    queryKey: doctorPortalKeys.reviews(doctorId),
    queryFn: () => doctorPortalApi.reviews(doctorId),
    enabled: !!doctorId,
  });

  const data = query.data || {};
  const reviews = useMemo(() => data.reviews || [], [data.reviews]);
  const reviewCount = data.reviewCount ?? reviews.length;
  const average = Number(data.averageRating) || 0;

  // Star distribution from the reviews themselves (5 down to 1).
  const distribution = useMemo(
    () =>
      [5, 4, 3, 2, 1].map((stars) => {
        const count = reviews.filter((r) => Math.round(Number(r.rating)) === stars).length;
        return { stars, count, percent: reviews.length ? Math.round((count / reviews.length) * 100) : 0 };
      }),
    [reviews]
  );

  return (
    <Card size={size} className="surface-card doctor-rating" style={{ height: '100%' }} title={t('doctor.rating.title')}>
      {query.isError ? (
        <Alert
          type="warning"
          showIcon
          title={t('doctor.rating.loadError')}
          description={getErrorMessage(query.error)}
          action={<Button size="small" onClick={() => query.refetch()}>{t('common.actions.retry')}</Button>}
        />
      ) : (
        <>
          <Flex align="center" gap={20} wrap style={{ marginBottom: 18 }}>
            <div style={{ textAlign: 'center', minWidth: 96 }}>
              <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.1 }} data-testid="rating-average">
                {reviewCount > 0 ? average.toFixed(1) : '—'}
              </div>
              <Rate disabled allowHalf value={average} style={{ fontSize: 14, color: STAR_COLOR }} />
              <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
                {t('doctor.rating.average')}
              </Typography.Text>
            </div>
            <div style={{ flex: 1, minWidth: 160 }}>
              {distribution.map((row) => (
                <Flex key={row.stars} align="center" gap={8} style={{ fontSize: 12 }}>
                  <span style={{ width: 22, display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                    {row.stars}
                    <StarFilled style={{ color: STAR_COLOR, fontSize: 10 }} />
                  </span>
                  <Progress
                    percent={row.percent}
                    showInfo={false}
                    size="small"
                    strokeColor={STAR_COLOR}
                    style={{ flex: 1, margin: 0 }}
                    aria-label={t('doctor.rating.starsRow', { count: row.stars })}
                  />
                  <Typography.Text type="secondary" style={{ width: 24, textAlign: 'end' }}>{row.count}</Typography.Text>
                </Flex>
              ))}
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t('doctor.rating.totalReviews', { count: reviewCount })}
              </Typography.Text>
            </div>
          </Flex>

          {query.isLoading ? (
            <Skeleton active paragraph={{ rows: 3 }} />
          ) : reviews.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('doctor.rating.empty')} />
          ) : (
            <Flex vertical gap={10} style={{ maxHeight: 300, overflowY: 'auto', paddingInlineEnd: 4 }}>
              {reviews.slice(0, 10).map((r) => (
                <div
                  key={r.id}
                  style={{ border: '1px solid var(--app-border)', borderRadius: 12, padding: '10px 12px' }}
                >
                  <Flex justify="space-between" align="center" gap={8} wrap>
                    <Typography.Text strong><bdi>{r.patientName}</bdi></Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>{format(r.createdAt)}</Typography.Text>
                  </Flex>
                  <Rate disabled allowHalf value={Number(r.rating) || 0} style={{ fontSize: 12, color: STAR_COLOR }} />
                  {r.comment && (
                    <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0', fontSize: 13 }}>
                      <bdi>{r.comment}</bdi>
                    </Typography.Paragraph>
                  )}
                </div>
              ))}
            </Flex>
          )}
        </>
      )}
    </Card>
  );
}
