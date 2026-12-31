import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Col, Empty, Flex, Input, Progress, Row, Skeleton, Typography } from 'antd';
import { CheckCircleOutlined, CommentOutlined, InfoCircleOutlined, ReloadOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/authContext';
import { getErrorMessage } from '../../services/api';
import { doctorKeys } from '../../services/doctors';
import { reviewKeys, reviewsApi } from '../../services/reviews';
import { formatDate } from '../../utils/format';
import DoctorAvatar from '../common/DoctorAvatar';
import RatingStars from './RatingStars';
import StarRatingInput from './StarRatingInput';
import './public.css';

const EMPTY_SUMMARY = { averageRating: 0, reviewCount: 0, reviews: [] };
const LEVELS = [5, 4, 3, 2, 1];

// Avatar initials from "Jane D." style names returned by the API.
const reviewer = (name = '') => {
  const [firstName = '', lastName = ''] = name.split(' ');
  return { firstName, lastName };
};

/**
 * Real patient reviews for a doctor: average + list for everyone, and a review form for a
 * signed-in patient who completed an appointment with this doctor and has not reviewed yet.
 */
export default function DoctorReviews({ doctorId }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { isAuthenticated, role } = useAuth();
  const isPatient = isAuthenticated && role === 'patient';

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [formError, setFormError] = useState('');
  const [posted, setPosted] = useState(false);

  const summaryQuery = useQuery({
    queryKey: reviewKeys.doctor(doctorId),
    queryFn: () => reviewsApi.forDoctor(doctorId),
    enabled: !!doctorId,
  });
  const eligibilityQuery = useQuery({
    queryKey: reviewKeys.eligibility(doctorId),
    queryFn: () => reviewsApi.eligibility(doctorId),
    enabled: !!doctorId && isPatient,
  });

  const summary = summaryQuery.data ?? EMPTY_SUMMARY;
  const reviews = useMemo(() => summary.reviews ?? [], [summary.reviews]);
  const eligibility = isPatient && eligibilityQuery.isSuccess ? eligibilityQuery.data : null;

  const distribution = useMemo(() => {
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    reviews.forEach((r) => { counts[r.rating] = (counts[r.rating] || 0) + 1; });
    return counts;
  }, [reviews]);

  const submit = useMutation({
    mutationFn: reviewsApi.submit,
    onSuccess: () => {
      setPosted(true);
      setRating(0);
      setComment('');
      message.success(t('public.reviews.thanks'));
      queryClient.setQueryData(reviewKeys.eligibility(doctorId), (prev) =>
        prev ? { ...prev, canReview: false, alreadyReviewed: true } : prev
      );
      queryClient.invalidateQueries({ queryKey: reviewKeys.doctor(doctorId) });
      // The doctor's average shows on the profile header and in the doctor lists too.
      queryClient.invalidateQueries({ queryKey: doctorKeys.all });
    },
    onError: (err) => setFormError(getErrorMessage(err, t('public.reviews.submitFailed'))),
  });

  const onSubmit = (e) => {
    e.preventDefault();
    setFormError('');
    if (rating < 1) {
      setFormError(t('public.reviews.ratingRequired'));
      return;
    }
    submit.mutate({ doctorId: Number(doctorId), rating, comment });
  };

  const count = summary.reviewCount || 0;

  return (
    <Card className="surface-card" variant="borderless" id="reviews">
      <Flex justify="space-between" align="center" wrap gap={12} style={{ marginBottom: 20 }}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          <CommentOutlined style={{ color: 'var(--app-primary)' }} /> {t('public.reviews.title')}
        </Typography.Title>
        <RatingStars rating={summary.averageRating} count={count} size={16} />
      </Flex>

      {summaryQuery.isLoading ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : (
        <>
          {summaryQuery.isError && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              title={t('public.reviews.loadFailed')}
              action={
                <Button size="small" icon={<ReloadOutlined />} onClick={() => summaryQuery.refetch()}>
                  {t('common.actions.retry')}
                </Button>
              }
            />
          )}

          {count > 0 && (
            <Row gutter={[24, 16]} align="middle" style={{ marginBottom: 20 }}>
              <Col xs={24} sm={8}>
                <Flex vertical align="center" gap={6}>
                  <span className="pub-rating-big text-ltr">{Number(summary.averageRating).toFixed(1)}</span>
                  <RatingStars rating={summary.averageRating} count={count} showCount={false} size={16} />
                  <Typography.Text type="secondary">{t('public.reviews.basedOn', { count })}</Typography.Text>
                </Flex>
              </Col>
              <Col xs={24} sm={16}>
                <Flex vertical gap={6}>
                  {LEVELS.map((level) => (
                    <div key={level} className="pub-rating-bar">
                      <span className="text-ltr">{level} ★</span>
                      <Progress
                        percent={Math.round((distribution[level] / count) * 100)}
                        showInfo={false}
                        size="small"
                        strokeColor="#f59e0b"
                        aria-label={t('public.reviews.levelLabel', { count: distribution[level], level })}
                      />
                      <span className="text-ltr">{distribution[level]}</span>
                    </div>
                  ))}
                </Flex>
              </Col>
            </Row>
          )}

          {isPatient && eligibility?.canReview && (
            <form onSubmit={onSubmit} className="pub-note" style={{ display: 'block', marginBottom: 20 }}>
              <Typography.Text strong style={{ display: 'block', marginBottom: 6, color: 'var(--app-text)' }}>
                {t('public.reviews.share')}
              </Typography.Text>
              <StarRatingInput value={rating} onChange={(v) => { setRating(v); setFormError(''); }} disabled={submit.isPending} />
              <Input.TextArea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={1000}
                showCount
                rows={3}
                placeholder={t('public.reviews.commentPlaceholder')}
                aria-label={t('public.reviews.commentLabel')}
                style={{ margin: '10px 0 22px' }}
              />
              {formError && <Alert type="error" showIcon title={formError} style={{ marginBottom: 12 }} />}
              <Button type="primary" htmlType="submit" loading={submit.isPending}>
                {submit.isPending ? t('public.reviews.submitting') : t('public.reviews.submit')}
              </Button>
            </form>
          )}

          {posted && (
            <Alert type="success" showIcon icon={<CheckCircleOutlined />} title={t('public.reviews.thanks')} style={{ marginBottom: 16 }} />
          )}

          {isPatient && eligibility && !eligibility.canReview && !posted && (
            <Alert
              type="info"
              showIcon
              icon={<InfoCircleOutlined />}
              style={{ marginBottom: 16 }}
              title={eligibility.alreadyReviewed ? t('public.reviews.alreadyReviewed') : t('public.reviews.notEligible')}
            />
          )}

          {reviews.length === 0 ? (
            !summaryQuery.isError && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('public.reviews.empty')} />
          ) : (
            <Flex vertical gap={12}>
              {reviews.map((r) => (
                <div key={r.id} className="pub-review">
                  <Flex justify="space-between" align="flex-start" gap={12}>
                    <Flex align="center" gap={12} style={{ minWidth: 0 }}>
                      <DoctorAvatar person={reviewer(r.patientName)} size={40} />
                      <div style={{ minWidth: 0 }}>
                        <Typography.Text strong style={{ display: 'block' }}>{r.patientName}</Typography.Text>
                        <RatingStars rating={r.rating} count={1} showCount={false} size={13} />
                      </div>
                    </Flex>
                    <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{formatDate(r.createdAt)}</Typography.Text>
                  </Flex>
                  {r.comment && <Typography.Paragraph className="pub-review__comment">{r.comment}</Typography.Paragraph>}
                </div>
              ))}
            </Flex>
          )}
        </>
      )}
    </Card>
  );
}
