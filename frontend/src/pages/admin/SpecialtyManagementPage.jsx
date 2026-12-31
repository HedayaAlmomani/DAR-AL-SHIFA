import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Flex, Form, Input, Modal, Tag, Typography } from 'antd';
import { PlusOutlined, ReloadOutlined, SearchOutlined, TagsOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import DataView from '../../components/admin/DataView';
import ActionButtons from '../../components/admin/ActionButtons';
import { MetaList } from '../../components/admin/PersonCell';
import { useAdminAccess } from '../../components/admin/adminUtils';
import { applyServerFieldErrors } from '../../components/auth/authUtils';
import { specialtyMeta } from '../../components/public/specialties';
import { specialtiesApi, specialtyKeys } from '../../services/specialties';
import { adminKeys } from '../../services/admin';
import { doctorKeys } from '../../services/doctors';
import { getErrorMessage } from '../../services/api';
import '../../components/admin/admin.css';

const NAME_MAX = 60;
const HAS_LETTER = /\p{L}/u;
const tidy = (value) => (value ?? '').trim().replace(/\s+/g, ' ');

function SpecialtyName({ specialty }) {
  const { icon: Icon, color } = specialtyMeta(specialty.name);
  return (
    <Flex align="center" gap={10}>
      <span className="admin-specialty-icon" style={{ '--spec': color }}><Icon aria-hidden="true" /></span>
      <Typography.Text strong className="text-ltr">{specialty.name}</Typography.Text>
    </Flex>
  );
}

// Add / edit form. `specialty` is null when adding. The page gives each opening its own
// key, so the form always starts from the chosen speciality's names.
function SpecialtyModal({ open, specialty, onClose }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm();
  const editing = !!specialty;

  const save = useMutation({
    mutationFn: (body) => (editing ? specialtiesApi.update(specialty.id, body) : specialtiesApi.create(body)),
    onSuccess: (data) => {
      const name = data?.specialty?.name ?? '';
      if (!editing) message.success(t('admin.specialties.created', { name }));
      else if (data?.doctorsUpdated) message.success(t('admin.specialties.renamed', { count: data.doctorsUpdated, name }));
      else message.success(t('admin.specialties.updated', { name }));
      // Names show up in the doctor directory and the admin doctor tables too.
      queryClient.invalidateQueries({ queryKey: specialtyKeys.all });
      queryClient.invalidateQueries({ queryKey: doctorKeys.all });
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
      onClose();
    },
    onError: (error) => {
      applyServerFieldErrors(form, error, ['name', 'nameAr']);
      if (!error?.response?.data?.errors?.length) message.error(getErrorMessage(error, t('admin.specialties.saveFailed')));
    },
  });

  const onFinish = ({ name, nameAr }) => save.mutate({ name: tidy(name), nameAr: tidy(nameAr) || null });

  const nameRules = [
    { required: true, whitespace: true, message: t('admin.specialties.validation.nameRequired') },
    {
      validator: (_, value) => {
        const name = tidy(value);
        if (!name) return Promise.resolve();
        if (name.length < 2 || name.length > NAME_MAX) return Promise.reject(new Error(t('admin.specialties.validation.nameLength')));
        if (!HAS_LETTER.test(name)) return Promise.reject(new Error(t('admin.specialties.validation.nameLetters')));
        return Promise.resolve();
      },
    },
  ];

  return (
    <Modal
      open={open}
      title={editing ? t('admin.specialties.modal.editTitle') : t('admin.specialties.modal.addTitle')}
      onCancel={onClose}
      okText={editing ? t('admin.specialties.modal.save') : t('admin.specialties.modal.create')}
      onOk={() => form.submit()}
      confirmLoading={save.isPending}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        requiredMark="optional"
        initialValues={{ name: specialty?.name ?? '', nameAr: specialty?.nameAr ?? '' }}
        style={{ marginTop: 16 }}
      >
        <Form.Item
          name="name"
          label={t('admin.specialties.modal.name')}
          extra={t('admin.specialties.modal.nameHelp')}
          rules={nameRules}
        >
          <Input dir="ltr" maxLength={NAME_MAX} placeholder={t('admin.specialties.modal.namePlaceholder')} autoFocus onPressEnter={() => form.submit()} />
        </Form.Item>
        <Form.Item
          name="nameAr"
          label={t('admin.specialties.modal.nameAr')}
          extra={t('admin.specialties.modal.nameArHelp')}
          rules={[{ max: NAME_MAX, message: t('admin.specialties.validation.nameArLength') }]}
        >
          <Input dir="rtl" lang="ar" maxLength={NAME_MAX} placeholder={t('admin.specialties.modal.nameArPlaceholder')} onPressEnter={() => form.submit()} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default function SpecialtyManagementPage() {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const queryClient = useQueryClient();
  const access = useAdminAccess();
  // Changing the list affects every clinic, so only platform admins may (the API enforces it too).
  const canManage = !access.known || access.isSuperAdmin;
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState({ open: false, specialty: null, session: 0 });

  const query = useQuery({ queryKey: specialtyKeys.admin(), queryFn: specialtiesApi.adminList });
  const specialties = useMemo(() => query.data?.specialties ?? [], [query.data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return specialties;
    return specialties.filter((s) => s.name.toLowerCase().includes(q) || (s.nameAr ?? '').toLowerCase().includes(q));
  }, [specialties, search]);

  const remove = useMutation({
    mutationFn: (specialty) => specialtiesApi.remove(specialty.id),
    onSuccess: (_data, specialty) => {
      message.success(t('admin.specialties.deleted', { name: specialty.name }));
      queryClient.invalidateQueries({ queryKey: specialtyKeys.all });
    },
    onError: (error) => {
      message.error(getErrorMessage(error, t('admin.specialties.deleteFailed')));
      queryClient.invalidateQueries({ queryKey: specialtyKeys.all });
    },
  });

  const openEditor = (specialty = null) => setEditor((e) => ({ open: true, specialty, session: e.session + 1 }));
  const closeEditor = () => setEditor((e) => ({ ...e, open: false }));
  const confirmDelete = (specialty) =>
    modal.confirm({
      title: t('admin.specialties.confirmDeleteTitle', { name: specialty.name }),
      content: t('admin.specialties.confirmDeleteText'),
      okText: t('admin.specialties.delete'),
      okButtonProps: { danger: true },
      cancelText: t('common.actions.cancel'),
      onOk: () => remove.mutateAsync(specialty).catch(() => {}),
    });

  const actionsFor = (specialty, compact) => (
    <ActionButtons
      compact={compact}
      items={[
        {
          key: 'edit',
          label: compact ? t('admin.specialties.editAria', { name: specialty.name }) : t('admin.specialties.edit'),
          onClick: () => openEditor(specialty),
        },
        {
          key: 'delete',
          label: compact ? t('admin.specialties.deleteAria', { name: specialty.name }) : t('admin.specialties.delete'),
          onClick: () => confirmDelete(specialty),
          loading: remove.isPending && remove.variables?.id === specialty.id,
          disabled: specialty.doctorCount > 0,
          tooltip: t('admin.specialties.inUse', { count: specialty.doctorCount }),
        },
      ]}
    />
  );

  const arabicName = (s) =>
    s.nameAr ? <span dir="rtl" lang="ar">{s.nameAr}</span> : <Typography.Text type="secondary">{t('admin.specialties.noArabic')}</Typography.Text>;
  const doctorsTag = (s) => (
    <Tag color={s.doctorCount ? 'blue' : 'default'} variant="filled" style={{ marginInlineEnd: 0 }}>
      {t('admin.specialties.doctorCount', { count: s.doctorCount })}
    </Tag>
  );

  const columns = [
    {
      title: t('admin.specialties.columns.name'),
      dataIndex: 'name',
      sorter: (a, b) => a.name.localeCompare(b.name),
      defaultSortOrder: 'ascend',
      render: (_, s) => <SpecialtyName specialty={s} />,
    },
    { title: t('admin.specialties.columns.nameAr'), dataIndex: 'nameAr', render: (_, s) => arabicName(s) },
    {
      title: t('admin.specialties.columns.doctors'),
      dataIndex: 'doctorCount',
      width: 140,
      sorter: (a, b) => a.doctorCount - b.doctorCount,
      render: (_, s) => doctorsTag(s),
    },
    canManage && {
      title: t('admin.common.actions'),
      key: 'actions',
      width: 110,
      render: (_, s) => actionsFor(s, true),
    },
  ].filter(Boolean);

  const renderCard = (s) => (
    <>
      <Flex justify="space-between" align="center" gap={8} wrap>
        <SpecialtyName specialty={s} />
        {doctorsTag(s)}
      </Flex>
      <MetaList items={[{ key: 'ar', label: t('admin.specialties.columns.nameAr'), value: arabicName(s) }]} />
      {canManage && <div style={{ marginTop: 12 }}>{actionsFor(s, false)}</div>}
    </>
  );

  return (
    <div>
      <PageHeader
        icon={<TagsOutlined />}
        title={t('admin.specialties.title')}
        subtitle={t('admin.specialties.subtitle')}
        extra={
          <>
            <Button icon={<ReloadOutlined spin={query.isFetching} />} onClick={() => query.refetch()}>
              {t('common.actions.refresh')}
            </Button>
            {canManage && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor()}>
                {t('admin.specialties.add')}
              </Button>
            )}
          </>
        }
      />

      {!canManage && <Alert type="info" showIcon style={{ marginBottom: 20 }} title={t('admin.specialties.readOnly')} />}

      <Card className="surface-card">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder={t('admin.specialties.searchPlaceholder')}
          aria-label={t('admin.specialties.searchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ maxWidth: 360, marginBottom: 16 }}
        />
        {query.error && !specialties.length ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} title={t('admin.specialties.loadError')} />
        ) : (
          <DataView
            columns={columns}
            data={rows}
            loading={query.isLoading}
            renderCard={renderCard}
            resetKey={search}
            scrollX={640}
            pageSize={20}
            ariaLabel={t('admin.specialties.title')}
            emptyText={search ? t('admin.specialties.emptyFiltered') : t('admin.specialties.empty')}
            emptyExtra={search && <Button onClick={() => setSearch('')}>{t('admin.common.clearFilters')}</Button>}
          />
        )}
      </Card>

      {canManage && <SpecialtyModal key={editor.session} open={editor.open} specialty={editor.specialty} onClose={closeEditor} />}
    </div>
  );
}
