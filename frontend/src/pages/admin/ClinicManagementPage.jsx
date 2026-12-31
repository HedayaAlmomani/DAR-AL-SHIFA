import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, App, Badge, Button, Card, Checkbox, Col, DatePicker, Descriptions, Drawer, Flex, Form, Input, InputNumber, Modal,
  Row, Segmented, Select, Skeleton, Space, Tag, Timeline, Typography,
} from 'antd';
import { BankOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import DataView from '../../components/admin/DataView';
import { MetaList } from '../../components/admin/PersonCell';
import { useAdminAccess, useIsMobile } from '../../components/admin/adminUtils';
import { applyServerFieldErrors } from '../../components/auth/authUtils';
import { cityLabel } from '../../components/public/cities';
import {
  CLINIC_STATUS_COLORS, STAGE_COLORS, formatJod, planPrice, usePlanText,
} from '../../components/subscription/subscriptionUtils';
import { platformApi, subscriptionKeys, subscriptionsApi } from '../../services/subscriptions';
import { getErrorMessage } from '../../services/api';
import { useLanguage } from '../../hooks/useLanguage';
import { formatDate, formatDateTime } from '../../utils/format';
import '../../components/admin/admin.css';

const PAYMENT_METHODS = ['BANK_TRANSFER', 'CLIQ', 'CASH', 'CARD', 'OTHER'];
const EXPIRING_DAYS = 14;

// Which list a clinic belongs to for the filter tabs.
const FILTERS = {
  all: () => true,
  pending: (c) => c.status === 'PENDING',
  requests: (c) => !!c.subscription?.request,
  trial: (c) => c.access.stage === 'TRIAL',
  expiring: (c) => ['TRIAL', 'ACTIVE'].includes(c.access.stage) && c.access.endsAt && c.access.daysLeft <= EXPIRING_DAYS,
  ended: (c) => ['GRACE', 'EXPIRED', 'LAPSED', 'NONE'].includes(c.access.stage) || c.status === 'SUSPENDED',
};

function useInvalidateClinics() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
}

const cycleLabel = (t, cycle) => t(cycle === 'YEARLY' ? 'admin.subscription.yearly' : 'admin.subscription.monthly');

// Record a payment and start or extend the paid period.
function ActivateModal({ open, clinic, plans, onClose, onDone }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const text = usePlanText();
  const invalidate = useInvalidateClinics();
  const [form] = Form.useForm();
  const sub = clinic.subscription;
  const planCode = Form.useWatch('planCode', form);
  const cycle = Form.useWatch('billingCycle', form);
  const plan = plans.find((p) => p.code === planCode);
  const renewing = sub?.status === 'ACTIVE';
  // When the paid period starts, as the server works it out: after the current
  // period or the free trial if either is still running, otherwise today.
  const [openedAt] = useState(() => Date.now());
  const periodRunning = renewing && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > openedAt;
  const trialLeft = sub?.status === 'TRIALING' && sub.trialEndsAt && new Date(sub.trialEndsAt) > openedAt;

  const initialPlan = sub?.request?.plan ?? sub?.plan;
  const initialCycle = sub?.request?.billingCycle ?? sub?.billingCycle ?? 'MONTHLY';
  const initialPrice = initialPlan ? planPrice(initialPlan, initialCycle) : null;

  const activate = useMutation({
    mutationFn: (body) => platformApi.activate(clinic.id, body),
    onSuccess: (data) => {
      message.success(t(renewing ? 'admin.clinics.renewed' : 'admin.clinics.activated', { date: formatDate(data.clinic.subscription.currentPeriodEnd) }));
      if (data.overLimit) message.warning(t('admin.clinics.overLimit'));
      invalidate();
      onDone?.(data.clinic);
      onClose();
    },
    onError: (error) => applyServerFieldErrors(form, error, ['planCode', 'billingCycle', 'doctorLimit', 'amount', 'paymentMethod', 'paymentRef']),
  });

  const onPlanOrCycle = (changed, all) => {
    if (!('planCode' in changed) && !('billingCycle' in changed)) return;
    const p = plans.find((x) => x.code === all.planCode);
    const fils = p ? planPrice(p, all.billingCycle) : null;
    form.setFieldsValue({ amount: fils == null ? null : fils / 1000 });
  };

  return (
    <Modal
      open={open}
      title={t(renewing ? 'admin.clinics.renewTitle' : 'admin.clinics.activateTitle', { name: text.clinicName(clinic) })}
      okText={t(renewing ? 'admin.clinics.renew' : 'admin.clinics.activate')}
      cancelText={t('common.actions.cancel')}
      onOk={() => form.submit()}
      onCancel={onClose}
      confirmLoading={activate.isPending}
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary">
        {periodRunning
          ? t('admin.clinics.renewIntro', { date: formatDate(sub.currentPeriodEnd) })
          : trialLeft
            ? t('admin.clinics.activateAfterTrialIntro', { date: formatDate(sub.trialEndsAt) })
            : t('admin.clinics.activateIntro')}
      </Typography.Paragraph>
      <Form
        form={form}
        layout="vertical"
        requiredMark="optional"
        initialValues={{
          planCode: initialPlan?.code,
          billingCycle: initialCycle,
          doctorLimit: sub?.doctorLimit ?? null,
          amount: initialPrice == null ? null : initialPrice / 1000,
          paymentMethod: 'BANK_TRANSFER',
          paymentRef: '',
        }}
        onValuesChange={onPlanOrCycle}
        onFinish={(v) =>
          activate.mutate({
            planCode: v.planCode,
            billingCycle: v.billingCycle,
            ...(plan?.maxDoctors == null && { doctorLimit: v.doctorLimit ?? null }),
            amount: v.amount ?? null,
            paymentMethod: v.paymentMethod || null,
            paymentRef: v.paymentRef?.trim() || null,
          })
        }
      >
        <Row gutter={12}>
          <Col xs={24} sm={14}>
            <Form.Item name="planCode" label={t('admin.subscription.plan')} rules={[{ required: true, message: t('admin.subscription.choosePlan') }]}>
              <Select options={plans.map((p) => ({ value: p.code, label: text.name(p) }))} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={10}>
            <Form.Item name="billingCycle" label={t('admin.subscription.billingCycle')}>
              <Segmented options={[{ value: 'MONTHLY', label: t('admin.subscription.monthly') }, { value: 'YEARLY', label: t('admin.subscription.yearly') }]} />
            </Form.Item>
          </Col>
        </Row>
        {plan && plan.maxDoctors == null && (
          <Form.Item name="doctorLimit" label={t('admin.clinics.doctorLimit')} extra={t('admin.clinics.customLimitHint')}>
            <InputNumber min={1} max={1000} precision={0} style={{ width: '100%' }} />
          </Form.Item>
        )}
        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item name="amount" label={t('admin.clinics.amount')}>
              <InputNumber min={0} max={1000000} precision={3} style={{ width: '100%' }} suffix={t('admin.plans.currency')} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="paymentMethod" label={t('admin.clinics.method')}>
              <Select allowClear options={PAYMENT_METHODS.map((m) => ({ value: m, label: t(`admin.subscription.methods.${m}`) }))} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="paymentRef" label={t('admin.clinics.reference')} rules={[{ max: 100 }]}>
          <Input maxLength={100} dir="ltr" placeholder={t('admin.clinics.referencePlaceholder')} />
        </Form.Item>
        {plan && (
          <Typography.Text type="secondary">
            {t('admin.clinics.periodPreview', { cycle: cycleLabel(t, cycle) })}
          </Typography.Text>
        )}
      </Form>
      {activate.isError && !activate.error?.response?.data?.errors?.length && (
        <Alert type="error" showIcon style={{ marginTop: 12 }} title={getErrorMessage(activate.error)} />
      )}
    </Modal>
  );
}

// Change the plan, doctor limit, cycle or end dates without recording a payment.
function EditSubscriptionModal({ open, clinic, plans, onClose, onDone }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const text = usePlanText();
  const invalidate = useInvalidateClinics();
  const [form] = Form.useForm();
  const sub = clinic.subscription;
  const trialing = sub.status === 'TRIALING';
  const noEnd = Form.useWatch('noEnd', form);

  const save = useMutation({
    mutationFn: (body) => platformApi.updateSubscription(clinic.id, body),
    onSuccess: (data) => {
      message.success(t('admin.clinics.subscriptionSaved'));
      if (data.overLimit) message.warning(t('admin.clinics.overLimit'));
      invalidate();
      onDone?.(data.clinic);
      onClose();
    },
    onError: (error) => applyServerFieldErrors(form, error, ['planCode', 'doctorLimit', 'billingCycle', 'trialEndsAt', 'currentPeriodEnd']),
  });

  const onFinish = (v) => {
    const body = { planCode: v.planCode, doctorLimit: v.doctorLimit ?? null, billingCycle: v.billingCycle };
    if (trialing && v.trialEndsAt) body.trialEndsAt = v.trialEndsAt.endOf('day').toISOString();
    if (!trialing) body.currentPeriodEnd = v.noEnd || !v.currentPeriodEnd ? null : v.currentPeriodEnd.endOf('day').toISOString();
    save.mutate(body);
  };

  return (
    <Modal
      open={open}
      title={t('admin.clinics.editTitle', { name: text.clinicName(clinic) })}
      okText={t('admin.plans.save')}
      cancelText={t('common.actions.cancel')}
      onOk={() => form.submit()}
      onCancel={onClose}
      confirmLoading={save.isPending}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark="optional"
        initialValues={{
          planCode: sub.plan.code,
          doctorLimit: sub.doctorLimit,
          billingCycle: sub.billingCycle,
          trialEndsAt: sub.trialEndsAt ? dayjs(sub.trialEndsAt) : null,
          currentPeriodEnd: sub.currentPeriodEnd ? dayjs(sub.currentPeriodEnd) : null,
          noEnd: !trialing && !sub.currentPeriodEnd,
        }}
        onFinish={onFinish}
      >
        <Row gutter={12}>
          <Col xs={24} sm={14}>
            <Form.Item name="planCode" label={t('admin.subscription.plan')}>
              <Select options={plans.map((p) => ({ value: p.code, label: text.name(p) }))} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={10}>
            <Form.Item name="billingCycle" label={t('admin.subscription.billingCycle')}>
              <Segmented options={[{ value: 'MONTHLY', label: t('admin.subscription.monthly') }, { value: 'YEARLY', label: t('admin.subscription.yearly') }]} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="doctorLimit" label={t('admin.clinics.doctorLimit')} extra={t('admin.clinics.doctorLimitHint')}>
          <InputNumber min={1} max={1000} precision={0} style={{ width: '100%' }} />
        </Form.Item>
        {trialing ? (
          <Form.Item name="trialEndsAt" label={t('admin.clinics.trialEndsAt')} rules={[{ required: true, message: t('admin.clinics.dateRequired') }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
        ) : (
          <>
            <Form.Item name="noEnd" valuePropName="checked" style={{ marginBottom: 8 }}>
              <Checkbox>{t('admin.clinics.noEnd')}</Checkbox>
            </Form.Item>
            {!noEnd && (
              <Form.Item name="currentPeriodEnd" label={t('admin.clinics.periodEnd')} rules={[{ required: true, message: t('admin.clinics.dateRequired') }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            )}
          </>
        )}
      </Form>
      {save.isError && !save.error?.response?.data?.errors?.length && (
        <Alert type="error" showIcon title={getErrorMessage(save.error)} />
      )}
    </Modal>
  );
}

function ClinicDrawer({ clinicId, open, onClose, plans }) {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const { language, isRTL } = useLanguage();
  const isMobile = useIsMobile();
  const text = usePlanText();
  const invalidate = useInvalidateClinics();
  const [dialog, setDialog] = useState({ kind: null, session: 0 });

  const query = useQuery({
    queryKey: subscriptionKeys.clinic(clinicId),
    queryFn: () => platformApi.clinic(clinicId),
    enabled: open && !!clinicId,
  });
  const clinic = query.data?.clinic;

  const setStatus = useMutation({
    mutationFn: (status) => platformApi.setClinicStatus(clinicId, status),
    onSuccess: (data, status) => {
      message.success(t(status === 'SUSPENDED' ? 'admin.clinics.suspended' : 'admin.clinics.approved', { name: data.clinic.name }));
      invalidate();
    },
    onError: (error) => message.error(getErrorMessage(error)),
  });

  const confirmSuspend = () =>
    modal.confirm({
      title: t('admin.clinics.confirmSuspend', { name: text.clinicName(clinic) }),
      content: t('admin.clinics.confirmSuspendText'),
      okText: t('admin.clinics.suspend'),
      okButtonProps: { danger: true },
      cancelText: t('common.actions.cancel'),
      onOk: () => setStatus.mutateAsync('SUSPENDED').catch(() => {}),
    });

  const openDialog = (kind) => setDialog((d) => ({ kind, session: d.session + 1 }));
  const closeDialog = () => setDialog((d) => ({ ...d, kind: null }));

  let body = <Skeleton active />;
  if (query.isError) body = <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  if (clinic) {
    const sub = clinic.subscription;
    const { access, seats } = clinic;
    body = (
      <Flex vertical gap={16}>
        <Flex gap={6} wrap>
          <Tag color={CLINIC_STATUS_COLORS[clinic.status]} variant="filled">{t(`admin.subscription.clinicStatus.${clinic.status}`)}</Tag>
          <Tag color={STAGE_COLORS[access.stage]} variant="filled">{t(`admin.subscription.stages.${access.stage}`)}</Tag>
          {sub && <Tag variant="filled">{cycleLabel(t, sub.billingCycle)}</Tag>}
        </Flex>

        {sub?.request && (
          <Alert
            type="info"
            showIcon
            title={t('admin.clinics.requestTitle', { plan: text.name(sub.request.plan), cycle: cycleLabel(t, sub.request.billingCycle) })}
            description={
              <>
                {formatDateTime(sub.request.requestedAt)}
                {sub.request.note && <div dir="auto">“{sub.request.note}”</div>}
              </>
            }
          />
        )}

        <Space wrap>
          {clinic.status === 'PENDING' && (
            <Button type="primary" onClick={() => setStatus.mutate('ACTIVE')} loading={setStatus.isPending}>{t('admin.clinics.approve')}</Button>
          )}
          <Button type={clinic.status === 'PENDING' ? 'default' : 'primary'} onClick={() => openDialog('activate')}>
            {sub?.status === 'ACTIVE' ? t('admin.clinics.renew') : t('admin.clinics.activate')}
          </Button>
          {sub && <Button onClick={() => openDialog('edit')}>{t('admin.clinics.editSubscription')}</Button>}
          {clinic.status === 'SUSPENDED' ? (
            <Button onClick={() => setStatus.mutate('ACTIVE')} loading={setStatus.isPending}>{t('admin.clinics.reactivate')}</Button>
          ) : (
            <Button danger onClick={confirmSuspend}>{t('admin.clinics.suspend')}</Button>
          )}
        </Space>

        <Descriptions
          column={1}
          size="small"
          bordered
          items={[
            { key: 'plan', label: t('admin.subscription.plan'), children: sub ? text.name(sub.plan) : t('admin.subscription.noPlan') },
            {
              key: 'doctors',
              label: t('admin.subscription.doctors'),
              children: seats.limit == null ? t('admin.subscription.seatsUnlimited', { used: seats.used }) : t('admin.subscription.seatsOf', { used: seats.used, limit: seats.limit }),
            },
            sub?.status === 'TRIALING'
              ? { key: 'trial', label: t('admin.clinics.trialEndsAt'), children: formatDate(sub.trialEndsAt) }
              : { key: 'period', label: t('admin.clinics.periodEnd'), children: sub?.currentPeriodEnd ? formatDate(sub.currentPeriodEnd) : t('admin.subscription.noEndDate') },
            { key: 'city', label: t('admin.clinics.city'), children: cityLabel(t, clinic.city) },
            { key: 'phone', label: t('admin.clinics.phone'), children: clinic.phone ? <span className="text-ltr">{clinic.phone}</span> : '—' },
            { key: 'email', label: t('admin.clinics.email'), children: clinic.email ? <span className="text-ltr">{clinic.email}</span> : '—' },
            {
              key: 'admins',
              label: t('admin.clinics.admins'),
              children: clinic.admins.length
                ? clinic.admins.map((a) => <div key={a.id}>{a.firstName} {a.lastName} · <span className="text-ltr">{a.email}</span></div>)
                : '—',
            },
            { key: 'registered', label: t('admin.clinics.registered'), children: formatDate(clinic.createdAt) },
          ]}
        />

        <div>
          <Typography.Title level={5}>{t('admin.subscription.historyTitle')}</Typography.Title>
          {clinic.events.length ? (
            <Timeline
              items={clinic.events.map((e) => ({
                key: e.id,
                content: (
                  <>
                    <Typography.Text strong>{t(`admin.subscription.events.${e.type}`, { defaultValue: e.type })}</Typography.Text>{' '}
                    <Typography.Text type="secondary">· {formatDateTime(e.createdAt)}</Typography.Text>
                    {e.amountFils != null && (
                      <div>
                        {t('admin.subscription.paid', { amount: formatJod(e.amountFils, t) })}
                        {e.paymentMethod && ` · ${t(`admin.subscription.methods.${e.paymentMethod}`)}`}
                        {e.paymentRef && <> · <span className="text-ltr">{e.paymentRef}</span></>}
                      </div>
                    )}
                    {e.actorName && <div><Typography.Text type="secondary" className="text-ltr">{e.actorName}</Typography.Text></div>}
                    {language === 'en' && e.details && <div><Typography.Text type="secondary">{e.details}</Typography.Text></div>}
                  </>
                ),
              }))}
            />
          ) : (
            <Typography.Text type="secondary">{t('admin.subscription.noHistory')}</Typography.Text>
          )}
        </div>

        {dialog.kind === 'activate' && (
          <ActivateModal key={dialog.session} open clinic={clinic} plans={plans} onClose={closeDialog} />
        )}
        {dialog.kind === 'edit' && sub && (
          <EditSubscriptionModal key={dialog.session} open clinic={clinic} plans={plans} onClose={closeDialog} />
        )}
      </Flex>
    );
  }

  return (
    <Drawer open={open} onClose={onClose} placement={isRTL ? 'left' : 'right'} size={isMobile ? '100%' : 560} title={clinic ? text.clinicName(clinic) : t('admin.clinics.title')} destroyOnHidden>
      {body}
    </Drawer>
  );
}

export default function ClinicManagementPage() {
  const { t } = useTranslation();
  const access = useAdminAccess();
  const text = usePlanText();
  const allowed = !access.known || access.isSuperAdmin;
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);

  const query = useQuery({ queryKey: subscriptionKeys.clinics(), queryFn: platformApi.clinics, enabled: allowed });
  const plansQuery = useQuery({ queryKey: subscriptionKeys.platformPlans(), queryFn: platformApi.plans, enabled: allowed });
  // Fall back to the public list if the full one is not loaded yet.
  const publicPlans = useQuery({ queryKey: subscriptionKeys.plans(), queryFn: subscriptionsApi.plans, enabled: allowed && plansQuery.isError });
  const plans = plansQuery.data?.plans ?? publicPlans.data?.plans ?? [];
  const clinics = useMemo(() => query.data?.clinics ?? [], [query.data]);

  const counts = useMemo(
    () => Object.fromEntries(Object.entries(FILTERS).map(([k, fn]) => [k, clinics.filter(fn).length])),
    [clinics]
  );
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clinics.filter(FILTERS[filter]).filter((c) =>
      !q || [c.name, c.nameAr, c.city, cityLabel(t, c.city), c.slug].some((v) => v && v.toLowerCase().includes(q))
    );
  }, [clinics, filter, search, t]);

  if (!allowed) return <Alert type="info" showIcon title={t('admin.plans.platformOnly')} />;

  const nameCell = (c) => (
    <Flex vertical>
      <Typography.Link strong onClick={() => setSelected(c.id)}>{text.clinicName(c)}</Typography.Link>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>{cityLabel(t, c.city)}</Typography.Text>
    </Flex>
  );
  const statusTags = (c) => (
    <Flex gap={4} wrap>
      <Tag color={CLINIC_STATUS_COLORS[c.status]} variant="filled" style={{ marginInlineEnd: 0 }}>{t(`admin.subscription.clinicStatus.${c.status}`)}</Tag>
      <Tag color={STAGE_COLORS[c.access.stage]} variant="filled" style={{ marginInlineEnd: 0 }}>{t(`admin.subscription.stages.${c.access.stage}`)}</Tag>
      {c.subscription?.request && <Tag color="purple" variant="filled" style={{ marginInlineEnd: 0 }}>{t('admin.clinics.requested')}</Tag>}
    </Flex>
  );
  const ends = (c) => (c.access.endsAt ? formatDate(c.access.endsAt) : t('admin.subscription.noEndDate'));
  const seatsText = (c) => (c.seats.limit == null ? `${c.seats.used} / ∞` : `${c.seats.used} / ${c.seats.limit}`);

  const columns = [
    { title: t('admin.clinics.columns.clinic'), dataIndex: 'name', render: (_, c) => nameCell(c), sorter: (a, b) => a.name.localeCompare(b.name) },
    { title: t('admin.clinics.columns.plan'), key: 'plan', render: (_, c) => (c.subscription ? text.name(c.subscription.plan) : '—') },
    { title: t('admin.clinics.columns.status'), key: 'status', render: (_, c) => statusTags(c) },
    { title: t('admin.clinics.columns.ends'), key: 'ends', render: (_, c) => ends(c), sorter: (a, b) => new Date(a.access.endsAt ?? 8.64e15) - new Date(b.access.endsAt ?? 8.64e15) },
    { title: t('admin.clinics.columns.doctors'), key: 'doctors', width: 110, render: (_, c) => seatsText(c) },
    { title: t('admin.common.actions'), key: 'actions', width: 110, render: (_, c) => <Button size="small" onClick={() => setSelected(c.id)}>{t('admin.clinics.manage')}</Button> },
  ];

  const renderCard = (c) => (
    <>
      <Flex justify="space-between" align="start" gap={8}>{nameCell(c)}</Flex>
      <div style={{ marginTop: 8 }}>{statusTags(c)}</div>
      <MetaList
        items={[
          { key: 'plan', label: t('admin.clinics.columns.plan'), value: c.subscription ? text.name(c.subscription.plan) : '—' },
          { key: 'ends', label: t('admin.clinics.columns.ends'), value: ends(c) },
          { key: 'doctors', label: t('admin.clinics.columns.doctors'), value: seatsText(c) },
        ]}
      />
      <Button style={{ marginTop: 12 }} block onClick={() => setSelected(c.id)}>{t('admin.clinics.manage')}</Button>
    </>
  );

  return (
    <div>
      <PageHeader
        icon={<BankOutlined />}
        title={t('admin.clinics.title')}
        subtitle={t('admin.clinics.subtitle')}
        extra={<Button icon={<ReloadOutlined spin={query.isFetching} />} onClick={() => query.refetch()}>{t('common.actions.refresh')}</Button>}
      />
      <Card className="surface-card">
        <Flex gap={12} wrap justify="space-between" style={{ marginBottom: 16 }}>
          <Segmented
            value={filter}
            onChange={setFilter}
            options={Object.keys(FILTERS).map((k) => ({
              value: k,
              label: (
                <Flex align="center" gap={6}>
                  {t(`admin.clinics.filters.${k}`)}
                  <Badge count={counts[k]} showZero={k === 'all'} color={k === 'pending' || k === 'requests' ? 'gold' : 'gray'} size="small" />
                </Flex>
              ),
            }))}
            aria-label={t('admin.clinics.filterLabel')}
          />
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={t('admin.clinics.searchPlaceholder')}
            aria-label={t('admin.clinics.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 300 }}
          />
        </Flex>
        {query.error && !clinics.length ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} title={t('admin.clinics.loadError')} />
        ) : (
          <DataView
            columns={columns}
            data={rows}
            loading={query.isLoading}
            renderCard={renderCard}
            emptyText={t('admin.clinics.empty')}
            resetKey={`${filter}|${search}`}
            ariaLabel={t('admin.clinics.title')}
          />
        )}
      </Card>
      <ClinicDrawer clinicId={selected} open={selected != null} plans={plans} onClose={() => setSelected(null)} />
    </div>
  );
}
