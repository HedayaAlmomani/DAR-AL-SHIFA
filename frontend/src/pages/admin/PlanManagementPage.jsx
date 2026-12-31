import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Col, Flex, Form, Input, InputNumber, Modal, Row, Switch, Tag, Typography } from 'antd';
import { AppstoreOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import DataView from '../../components/admin/DataView';
import ActionButtons from '../../components/admin/ActionButtons';
import { MetaList } from '../../components/admin/PersonCell';
import { useAdminAccess } from '../../components/admin/adminUtils';
import { applyServerFieldErrors } from '../../components/auth/authUtils';
import { doctorLimitLabel, formatJod } from '../../components/subscription/subscriptionUtils';
import { platformApi, subscriptionKeys } from '../../services/subscriptions';
import { getErrorMessage } from '../../services/api';
import '../../components/admin/admin.css';

const FIELDS = ['code', 'name', 'nameAr', 'description', 'descriptionAr', 'maxDoctors', 'monthlyPrice', 'yearlyPrice', 'sortOrder'];
const CODE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const toJod = (fils) => (fils == null ? null : fils / 1000);

// Add / edit a plan. `plan` is null when adding; the code is fixed once created.
function PlanModal({ open, plan, onClose }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm();
  const editing = !!plan;

  const save = useMutation({
    mutationFn: (body) => (editing ? platformApi.updatePlan(plan.id, body) : platformApi.createPlan(body)),
    onSuccess: (data) => {
      message.success(t(editing ? 'admin.plans.saved' : 'admin.plans.created', { name: data.plan.name }));
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
      onClose();
    },
    onError: (error) => applyServerFieldErrors(form, error, FIELDS),
  });

  const initialValues = plan
    ? {
        ...plan,
        monthlyPrice: toJod(plan.monthlyPriceFils),
        yearlyPrice: toJod(plan.yearlyPriceFils),
      }
    : { isActive: true, sortOrder: 0, maxDoctors: null, monthlyPrice: null, yearlyPrice: null };

  const onFinish = (v) => {
    const body = {
      name: v.name.trim(),
      nameAr: v.nameAr?.trim() || null,
      description: v.description?.trim() || null,
      descriptionAr: v.descriptionAr?.trim() || null,
      maxDoctors: v.maxDoctors ?? null,
      monthlyPrice: v.monthlyPrice ?? null,
      yearlyPrice: v.yearlyPrice ?? null,
      isActive: v.isActive,
      sortOrder: v.sortOrder ?? 0,
    };
    if (!editing) body.code = v.code.trim().toLowerCase();
    save.mutate(body);
  };

  return (
    <Modal
      open={open}
      title={editing ? t('admin.plans.editTitle', { name: plan.name }) : t('admin.plans.addTitle')}
      okText={t('admin.plans.save')}
      cancelText={t('common.actions.cancel')}
      onOk={() => form.submit()}
      onCancel={onClose}
      confirmLoading={save.isPending}
      width={640}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" requiredMark="optional" initialValues={initialValues} onFinish={onFinish}>
        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="name"
              label={t('admin.plans.fields.name')}
              rules={[{ required: true, whitespace: true, message: t('admin.plans.validation.name') }, { min: 2, max: 60, message: t('admin.plans.validation.nameLength') }]}
            >
              <Input maxLength={60} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="nameAr" label={t('admin.plans.fields.nameAr')} rules={[{ max: 60 }]}>
              <Input dir="rtl" lang="ar" maxLength={60} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item
          name="code"
          label={t('admin.plans.fields.code')}
          extra={editing ? t('admin.plans.codeFixed') : t('admin.plans.codeHint')}
          rules={editing ? [] : [
            { required: true, message: t('admin.plans.validation.code') },
            { pattern: CODE_RE, message: t('admin.plans.validation.codeFormat') },
            { min: 2, max: 40, message: t('admin.plans.validation.codeFormat') },
          ]}
        >
          <Input disabled={editing} dir="ltr" maxLength={40} />
        </Form.Item>
        <Row gutter={12}>
          <Col xs={24} sm={8}>
            <Form.Item name="maxDoctors" label={t('admin.plans.fields.maxDoctors')} extra={t('admin.plans.maxDoctorsHint')}>
              <InputNumber min={1} max={1000} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={12} sm={8}>
            <Form.Item name="monthlyPrice" label={t('admin.plans.fields.monthlyPrice')} extra={t('admin.plans.priceHint')}>
              <InputNumber min={0} max={1000000} precision={3} style={{ width: '100%' }} suffix={t('admin.plans.currency')} />
            </Form.Item>
          </Col>
          <Col xs={12} sm={8}>
            <Form.Item name="yearlyPrice" label={t('admin.plans.fields.yearlyPrice')} extra={t('admin.plans.priceHint')}>
              <InputNumber min={0} max={1000000} precision={3} style={{ width: '100%' }} suffix={t('admin.plans.currency')} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="description" label={t('admin.plans.fields.description')} rules={[{ max: 300 }]}>
          <Input.TextArea rows={2} maxLength={300} />
        </Form.Item>
        <Form.Item name="descriptionAr" label={t('admin.plans.fields.descriptionAr')} rules={[{ max: 300 }]}>
          <Input.TextArea rows={2} maxLength={300} dir="rtl" lang="ar" />
        </Form.Item>
        <Row gutter={12}>
          <Col xs={12}>
            <Form.Item name="sortOrder" label={t('admin.plans.fields.sortOrder')}>
              <InputNumber min={0} max={999} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
          <Col xs={12}>
            <Form.Item name="isActive" label={t('admin.plans.fields.isActive')} valuePropName="checked">
              <Switch />
            </Form.Item>
          </Col>
        </Row>
      </Form>
      {save.isError && !save.error?.response?.data?.errors?.length && (
        <Alert type="error" showIcon title={getErrorMessage(save.error)} />
      )}
    </Modal>
  );
}

export default function PlanManagementPage() {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const queryClient = useQueryClient();
  const access = useAdminAccess();
  const [editor, setEditor] = useState({ open: false, plan: null, session: 0 });

  const query = useQuery({ queryKey: subscriptionKeys.platformPlans(), queryFn: platformApi.plans, enabled: !access.known || access.isSuperAdmin });
  const plans = useMemo(() => query.data?.plans ?? [], [query.data]);

  const remove = useMutation({
    mutationFn: (plan) => platformApi.deletePlan(plan.id),
    onSuccess: (_d, plan) => {
      message.success(t('admin.plans.deleted', { name: plan.name }));
      queryClient.invalidateQueries({ queryKey: subscriptionKeys.all });
    },
    onError: (error) => message.error(getErrorMessage(error, t('admin.plans.deleteFailed'))),
  });

  if (access.known && !access.isSuperAdmin) {
    return <Alert type="info" showIcon title={t('admin.plans.platformOnly')} />;
  }

  const openEditor = (plan = null) => setEditor((e) => ({ open: true, plan, session: e.session + 1 }));
  const confirmDelete = (plan) =>
    modal.confirm({
      title: t('admin.plans.confirmDelete', { name: plan.name }),
      content: t('admin.plans.confirmDeleteText'),
      okText: t('admin.plans.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common.actions.cancel'),
      onOk: () => remove.mutateAsync(plan).catch(() => {}),
    });

  const price = (fils) => formatJod(fils, t) ?? <Typography.Text type="secondary">{t('admin.subscription.onRequest')}</Typography.Text>;
  const inUse = (p) => p.clinicCount + p.requestCount > 0;
  const actionsFor = (plan, compact) => (
    <ActionButtons
      compact={compact}
      items={[
        { key: 'edit', label: compact ? t('admin.plans.editAria', { name: plan.name }) : t('admin.plans.edit'), onClick: () => openEditor(plan) },
        {
          key: 'delete',
          label: compact ? t('admin.plans.deleteAria', { name: plan.name }) : t('admin.plans.delete'),
          onClick: () => confirmDelete(plan),
          disabled: inUse(plan),
          tooltip: t('admin.plans.inUse', { count: plan.clinicCount }),
          loading: remove.isPending && remove.variables?.id === plan.id,
        },
      ]}
    />
  );
  const nameCell = (p) => (
    <Flex vertical>
      <Typography.Text strong>{p.name}</Typography.Text>
      {p.nameAr && <Typography.Text type="secondary" dir="rtl" lang="ar">{p.nameAr}</Typography.Text>}
      <Typography.Text type="secondary" className="text-ltr" style={{ fontSize: 12 }}>{p.code}</Typography.Text>
    </Flex>
  );
  const offeredTag = (p) => (
    <Tag color={p.isActive ? 'green' : 'default'} variant="filled" style={{ marginInlineEnd: 0 }}>
      {p.isActive ? t('admin.plans.offered') : t('admin.plans.hidden')}
    </Tag>
  );

  const columns = [
    { title: t('admin.plans.columns.plan'), dataIndex: 'name', render: (_, p) => nameCell(p) },
    { title: t('admin.plans.columns.doctors'), dataIndex: 'maxDoctors', render: (v) => doctorLimitLabel(v, t) },
    { title: t('admin.plans.columns.monthly'), dataIndex: 'monthlyPriceFils', render: price },
    { title: t('admin.plans.columns.yearly'), dataIndex: 'yearlyPriceFils', render: price },
    { title: t('admin.plans.columns.clinics'), dataIndex: 'clinicCount', width: 110 },
    { title: t('admin.plans.columns.status'), dataIndex: 'isActive', width: 120, render: (_, p) => offeredTag(p) },
    { title: t('admin.common.actions'), key: 'actions', width: 110, render: (_, p) => actionsFor(p, true) },
  ];

  const renderCard = (p) => (
    <>
      <Flex justify="space-between" align="start" gap={8}>{nameCell(p)}{offeredTag(p)}</Flex>
      <MetaList
        items={[
          { key: 'doctors', label: t('admin.plans.columns.doctors'), value: doctorLimitLabel(p.maxDoctors, t) },
          { key: 'monthly', label: t('admin.plans.columns.monthly'), value: price(p.monthlyPriceFils) },
          { key: 'yearly', label: t('admin.plans.columns.yearly'), value: price(p.yearlyPriceFils) },
          { key: 'clinics', label: t('admin.plans.columns.clinics'), value: p.clinicCount },
        ]}
      />
      <div style={{ marginTop: 12 }}>{actionsFor(p, false)}</div>
    </>
  );

  return (
    <div>
      <PageHeader
        icon={<AppstoreOutlined />}
        title={t('admin.plans.title')}
        subtitle={t('admin.plans.subtitle')}
        extra={
          <>
            <Button icon={<ReloadOutlined spin={query.isFetching} />} onClick={() => query.refetch()}>{t('common.actions.refresh')}</Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor()}>{t('admin.plans.add')}</Button>
          </>
        }
      />
      <Card className="surface-card">
        {query.error && !plans.length ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} title={t('admin.plans.loadError')} />
        ) : (
          <DataView
            columns={columns}
            data={plans}
            loading={query.isLoading}
            renderCard={renderCard}
            emptyText={t('admin.plans.empty')}
            ariaLabel={t('admin.plans.title')}
          />
        )}
      </Card>
      <PlanModal key={editor.session} open={editor.open} plan={editor.plan} onClose={() => setEditor((e) => ({ ...e, open: false }))} />
    </div>
  );
}
