import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, App, Button, Card, Col, Descriptions, Flex, Form, Input, Modal, Progress, Result, Row, Segmented, Select,
  Skeleton, Tag, Timeline, Tooltip, Typography,
} from 'antd';
import { CrownOutlined, LinkOutlined, ReloadOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import PlanCard from '../../components/subscription/PlanCard';
import {
  CLINIC_STATUS_COLORS, STAGE_COLORS, doctorLimitLabel, formatJod, planPrice, usePlanText,
} from '../../components/subscription/subscriptionUtils';
import { useAdminAccess } from '../../components/admin/adminUtils';
import { subscriptionKeys, subscriptionsApi } from '../../services/subscriptions';
import { getErrorMessage } from '../../services/api';
import { useLanguage } from '../../hooks/useLanguage';
import { formatDate, formatDateTime } from '../../utils/format';
import '../../components/subscription/subscription.css';

// The dates line under the plan name, depending on the stage.
function termText(t, subscription, access) {
  const date = formatDate(access.endsAt);
  if (!access.endsAt) return t('admin.subscription.noEndDate');
  switch (access.stage) {
    case 'TRIAL':
      return t('admin.subscription.trialEnds', { date, count: access.daysLeft });
    case 'ACTIVE':
      return t('admin.subscription.renewsOn', { date, count: access.daysLeft });
    case 'GRACE':
      return t('admin.subscription.endedGrace', { date, graceDate: formatDate(access.graceEndsAt) });
    default:
      return subscription.status === 'TRIALING' ? t('admin.subscription.trialEnded', { date }) : t('admin.subscription.ended', { date });
  }
}

// Ask to activate, renew or change plan. Dar Al Shifa confirms the payment and activates it.
function RequestModal({ open, onClose, plans, initial, seatsUsed }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const text = usePlanText();
  const [form] = Form.useForm();
  const planCode = Form.useWatch('planCode', form);
  const cycle = Form.useWatch('billingCycle', form);
  const plan = plans.find((p) => p.code === planCode);
  const price = plan ? planPrice(plan, cycle) : null;

  const request = useMutation({
    mutationFn: (body) => subscriptionsApi.request(body),
    onSuccess: (data) => {
      queryClient.setQueryData(subscriptionKeys.mine(), data);
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.access() });
      message.success(t('admin.subscription.requestSent'));
      onClose();
    },
  });

  const options = plans.map((p) => {
    const tooSmall = p.maxDoctors != null && seatsUsed > p.maxDoctors;
    return { value: p.code, label: `${text.name(p)} · ${doctorLimitLabel(p.maxDoctors, t)}`, disabled: tooSmall };
  });

  return (
    <Modal
      open={open}
      title={t('admin.subscription.requestTitle')}
      okText={t('admin.subscription.sendRequest')}
      cancelText={t('common.actions.cancel')}
      onOk={() => form.submit()}
      onCancel={onClose}
      confirmLoading={request.isPending}
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary">{t('admin.subscription.requestIntro')}</Typography.Paragraph>
      <Form
        form={form}
        layout="vertical"
        initialValues={initial}
        onFinish={(v) => request.mutate({ planCode: v.planCode, billingCycle: v.billingCycle, note: v.note?.trim() || undefined })}
      >
        <Form.Item name="planCode" label={t('admin.subscription.plan')} rules={[{ required: true, message: t('admin.subscription.choosePlan') }]}>
          <Select options={options} />
        </Form.Item>
        <Form.Item name="billingCycle" label={t('admin.subscription.billingCycle')}>
          <Segmented
            options={[
              { value: 'MONTHLY', label: t('admin.subscription.monthly') },
              { value: 'YEARLY', label: t('admin.subscription.yearly') },
            ]}
          />
        </Form.Item>
        {plan && (
          <Alert
            type="info"
            style={{ marginBottom: 16 }}
            title={
              price == null
                ? t('admin.subscription.priceOnRequest')
                : t(cycle === 'YEARLY' ? 'admin.subscription.priceYearly' : 'admin.subscription.priceMonthly', { price: formatJod(price, t) })
            }
          />
        )}
        <Form.Item name="note" label={t('admin.subscription.note')} rules={[{ max: 500 }]}>
          <Input.TextArea rows={3} maxLength={500} placeholder={t('admin.subscription.notePlaceholder')} />
        </Form.Item>
      </Form>
      {request.isError && <Alert type="error" showIcon title={getErrorMessage(request.error)} />}
    </Modal>
  );
}

export default function SubscriptionPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { state } = useLocation();
  const queryClient = useQueryClient();
  const { language } = useLanguage();
  const access = useAdminAccess();
  const text = usePlanText();
  const platform = access.known && access.isSuperAdmin;
  const [cycle, setCycle] = useState(null);
  const [modal, setModal] = useState({ open: false, initial: null, session: 0 });

  const query = useQuery({ queryKey: subscriptionKeys.mine(), queryFn: subscriptionsApi.mine, enabled: !platform });
  const data = query.data;

  const refresh = (next) => {
    queryClient.setQueryData(subscriptionKeys.mine(), next);
    queryClient.invalidateQueries({ queryKey: subscriptionKeys.access() });
  };
  const switchPlan = useMutation({
    mutationFn: (planCode) => subscriptionsApi.changeTrialPlan(planCode),
    onSuccess: (next) => {
      refresh(next);
      message.success(t('admin.subscription.switched', { plan: text.name(next.subscription.plan) }));
    },
    onError: (error) => message.error(getErrorMessage(error, t('admin.subscription.switchFailed'))),
  });
  const withdraw = useMutation({
    mutationFn: () => subscriptionsApi.withdrawRequest(),
    onSuccess: (next) => {
      refresh(next);
      message.success(t('admin.subscription.withdrawn'));
    },
    onError: (error) => message.error(getErrorMessage(error)),
  });

  const joinUrl = data ? `${window.location.origin}${data.clinic.joinPath}` : '';
  const shownCycle = cycle ?? data?.subscription?.billingCycle ?? 'MONTHLY';

  const plans = useMemo(() => {
    if (!data) return [];
    const current = data.subscription?.plan;
    // A plan that is no longer offered still shows while the clinic is on it.
    return current && !data.plans.some((p) => p.id === current.id) ? [...data.plans, current] : data.plans;
  }, [data]);

  if (platform) {
    return (
      <Result
        icon={<CrownOutlined />}
        title={t('admin.subscription.platformTitle')}
        subTitle={t('admin.subscription.platformText')}
        extra={<Button type="primary" onClick={() => navigate('/admin/clinics')}>{t('admin.subscription.openClinics')}</Button>}
      />
    );
  }

  const header = (
    <PageHeader
      icon={<CrownOutlined />}
      title={t('admin.subscription.title')}
      subtitle={t('admin.subscription.subtitle')}
      extra={
        <Button icon={<ReloadOutlined spin={query.isFetching} />} onClick={() => query.refetch()}>
          {t('common.actions.refresh')}
        </Button>
      }
    />
  );

  if (query.isLoading) return <div>{header}<Card className="surface-card"><Skeleton active /></Card></div>;
  if (query.isError || !data) {
    return <div>{header}<ErrorState error={query.error} onRetry={() => query.refetch()} title={t('admin.subscription.loadError')} /></div>;
  }

  const { subscription, seats, events } = data;
  const stage = data.access;
  const inTrial = stage.stage === 'TRIAL';
  const currentPlan = subscription?.plan;
  const percent = seats.limit ? Math.min(100, Math.round((seats.used / seats.limit) * 100)) : 0;
  const openRequest = (planCode) =>
    setModal((m) => ({
      open: true,
      session: m.session + 1,
      initial: { planCode: planCode ?? currentPlan?.code, billingCycle: shownCycle, note: '' },
    }));

  const actionFor = (plan) => {
    const isCurrent = plan.id === currentPlan?.id;
    const tooSmall = plan.maxDoctors != null && seats.used > plan.maxDoctors;
    if (tooSmall) {
      return { label: t('admin.subscription.tooSmall', { count: seats.used }), disabled: true };
    }
    if (inTrial && !isCurrent) {
      return {
        label: t('admin.subscription.switchTo'),
        onClick: () => switchPlan.mutate(plan.code),
        loading: switchPlan.isPending && switchPlan.variables === plan.code,
      };
    }
    return {
      label: isCurrent ? (inTrial ? t('admin.subscription.activateThis') : t('admin.subscription.renewThis')) : t('admin.subscription.requestThis'),
      type: isCurrent ? 'primary' : 'default',
      onClick: () => openRequest(plan.code),
    };
  };

  return (
    <div>
      {header}

      {state?.welcome && (
        <Alert
          type="success"
          showIcon
          closable
          style={{ marginBottom: 16 }}
          title={t('admin.subscription.welcomeTitle')}
          description={t('admin.subscription.welcomeText', { count: data.trialDays })}
        />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card className="surface-card" style={{ height: '100%' }}>
            <Flex justify="space-between" align="start" gap={12} wrap>
              <div>
                <Typography.Text type="secondary">{t('admin.subscription.yourPlan')}</Typography.Text>
                <Typography.Title level={3} style={{ margin: '2px 0 6px' }}>
                  {currentPlan ? text.name(currentPlan) : t('admin.subscription.noPlan')}
                </Typography.Title>
                <Flex gap={6} wrap>
                  <Tag color={STAGE_COLORS[stage.stage]} variant="filled">{t(`admin.subscription.stages.${stage.stage}`)}</Tag>
                  <Tag color={CLINIC_STATUS_COLORS[data.clinic.status]} variant="filled">{t(`admin.subscription.clinicStatus.${data.clinic.status}`)}</Tag>
                  {subscription && <Tag variant="filled">{t(subscription.billingCycle === 'YEARLY' ? 'admin.subscription.yearly' : 'admin.subscription.monthly')}</Tag>}
                </Flex>
              </div>
              {!subscription?.request && (
                <Button type="primary" onClick={() => openRequest()}>
                  {inTrial ? t('admin.subscription.activate') : t('admin.subscription.renew')}
                </Button>
              )}
            </Flex>
            {subscription && <Typography.Paragraph style={{ margin: '14px 0 0' }}>{termText(t, subscription, stage)}</Typography.Paragraph>}

            {subscription?.request && (
              <Alert
                type="info"
                showIcon
                style={{ marginTop: 16 }}
                title={t('admin.subscription.requestPending', {
                  plan: text.name(subscription.request.plan),
                  cycle: t(subscription.request.billingCycle === 'YEARLY' ? 'admin.subscription.yearly' : 'admin.subscription.monthly'),
                })}
                description={t('admin.subscription.requestPendingText', { date: formatDate(subscription.request.requestedAt) })}
                action={
                  <Button size="small" onClick={() => withdraw.mutate()} loading={withdraw.isPending}>
                    {t('admin.subscription.withdraw')}
                  </Button>
                }
              />
            )}
          </Card>
        </Col>

        <Col xs={24} lg={10}>
          <Card className="surface-card" style={{ height: '100%' }}>
            <Typography.Text type="secondary">{t('admin.subscription.doctors')}</Typography.Text>
            <Typography.Title level={3} style={{ margin: '2px 0 8px' }}>
              {seats.limit == null
                ? t('admin.subscription.seatsUnlimited', { used: seats.used })
                : t('admin.subscription.seatsOf', { used: seats.used, limit: seats.limit })}
            </Typography.Title>
            {seats.limit != null && (
              <Progress
                percent={percent}
                showInfo={false}
                status={seats.used >= seats.limit ? 'exception' : 'normal'}
                aria-label={t('admin.subscription.doctors')}
              />
            )}
            <Typography.Paragraph type="secondary" style={{ margin: '8px 0 0' }}>
              {seats.limit == null
                ? t('admin.subscription.seatsUnlimitedHint')
                : seats.available === 0
                  ? t('admin.subscription.seatsFull')
                  : t('admin.subscription.seatsLeft', { count: seats.available })}
            </Typography.Paragraph>
          </Card>
        </Col>
      </Row>

      <Card className="surface-card" style={{ marginTop: 16 }} title={<><LinkOutlined /> {t('admin.subscription.inviteTitle')}</>}>
        <Typography.Paragraph type="secondary">{t('admin.subscription.inviteText')}</Typography.Paragraph>
        <Typography.Paragraph copyable={{ text: joinUrl, tooltips: [t('admin.subscription.copy'), t('admin.subscription.copied')] }} className="text-ltr" style={{ marginBottom: 0 }}>
          <Typography.Text code>{joinUrl}</Typography.Text>
        </Typography.Paragraph>
      </Card>

      <Card
        className="surface-card"
        style={{ marginTop: 16 }}
        title={t('admin.subscription.plansTitle')}
        extra={
          <Segmented
            value={shownCycle}
            onChange={setCycle}
            options={[
              { value: 'MONTHLY', label: t('admin.subscription.monthly') },
              { value: 'YEARLY', label: t('admin.subscription.yearly') },
            ]}
            aria-label={t('admin.subscription.billingCycle')}
          />
        }
      >
        <Typography.Paragraph type="secondary">
          {inTrial ? t('admin.subscription.plansTrialHint') : t('admin.subscription.plansHint')}
        </Typography.Paragraph>
        <div className="plan-grid">
          {plans.map((plan) => (
            <PlanCard key={plan.id} plan={plan} cycle={shownCycle} current={plan.id === currentPlan?.id} action={actionFor(plan)} />
          ))}
        </div>
      </Card>

      <Card className="surface-card" style={{ marginTop: 16 }} title={t('admin.subscription.historyTitle')}>
        {events.length ? (
          <Timeline
            items={events.map((e) => ({
              key: e.id,
              content: (
                <>
                  <Typography.Text strong>{t(`admin.subscription.events.${e.type}`, { defaultValue: e.type })}</Typography.Text>{' '}
                  <Typography.Text type="secondary">· {formatDateTime(e.createdAt)}</Typography.Text>
                  {e.amountFils != null && (
                    <div>
                      {t('admin.subscription.paid', { amount: formatJod(e.amountFils, t) })}
                      {e.paymentMethod && ` · ${t(`admin.subscription.methods.${e.paymentMethod}`)}`}
                    </div>
                  )}
                  {language === 'en' && e.details && <div><Typography.Text type="secondary">{e.details}</Typography.Text></div>}
                </>
              ),
            }))}
          />
        ) : (
          <Typography.Text type="secondary">{t('admin.subscription.noHistory')}</Typography.Text>
        )}
      </Card>

      <Card className="surface-card" style={{ marginTop: 16 }} size="small">
        <Descriptions
          size="small"
          column={{ xs: 1, sm: 2 }}
          items={[
            { key: 'clinic', label: t('admin.subscription.clinic'), children: text.clinicName(data.clinic) },
            { key: 'trial', label: t('admin.subscription.trialLength'), children: t('admin.subscription.days', { count: data.trialDays }) },
          ]}
        />
        <Tooltip title={t('admin.subscription.lifecycleHint')}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('admin.subscription.lifecycle')}</Typography.Text>
        </Tooltip>
      </Card>

      <RequestModal
        key={modal.session}
        open={modal.open}
        initial={modal.initial}
        plans={data.plans}
        seatsUsed={seats.used}
        onClose={() => setModal((m) => ({ ...m, open: false }))}
      />
    </div>
  );
}
