import { useState } from 'react';
import {
  Alert, App, Button, Card, Col, Descriptions, Divider, Flex, Form, Input, InputNumber, Modal, Row, Select, Space,
  Typography,
} from 'antd';
import { CameraOutlined, SendOutlined, UndoOutlined, UserOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import PageLoader from '../../components/common/PageLoader';
import ErrorState from '../../components/common/ErrorState';
import StatusTag from '../../components/common/StatusTag';
import DoctorAvatar from '../../components/common/DoctorAvatar';
import ChangePasswordCard from '../../components/doctor/ChangePasswordCard';
import { useSpecialisationOptions } from '../../components/doctor/useSpecialisationOptions';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import { getErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/authContext';
import { fullName } from '../../utils/format';
import { useDayFormat } from '../../components/doctor/useDayFormat';

// Status banner: account approval first, then the profile review state (as in the original page).
function StatusBanner({ status, profileStatus }) {
  const { t } = useTranslation();
  let banner = null;
  if (status === 'PENDING') banner = { type: 'warning', text: t('doctor.profile.banners.accountPending') };
  else if (status === 'REJECTED') banner = { type: 'error', text: t('doctor.profile.banners.accountRejected') };
  else if (status === 'SUSPENDED') banner = { type: 'error', text: t('doctor.profile.banners.accountSuspended') };
  else if (status === 'APPROVED') {
    if (profileStatus === 'NOT_SUBMITTED') banner = { type: 'info', text: t('doctor.profile.banners.notSubmitted') };
    else if (profileStatus === 'PENDING_REVIEW') banner = { type: 'warning', text: t('doctor.profile.banners.underReview') };
    else if (profileStatus === 'APPROVED') banner = { type: 'success', text: t('doctor.profile.banners.live') };
    else if (profileStatus === 'REJECTED') banner = { type: 'error', text: t('doctor.profile.banners.profileRejected') };
  }
  if (!banner) return null;
  return <Alert type={banner.type} showIcon title={banner.text} style={{ marginBottom: 20 }} />;
}

function PhotoModal({ open, current, onCancel, onSave }) {
  const { t } = useTranslation();
  const [form] = Form.useForm();
  const url = Form.useWatch('photoUrl', form);

  const submit = () =>
    form
      .validateFields()
      .then(({ photoUrl }) => onSave(photoUrl?.trim() || ''))
      .catch(() => {});

  return (
    <Modal
      open={open}
      title={t('doctor.profile.photoTitle')}
      onCancel={onCancel}
      destroyOnHidden
      footer={[
        <Button key="cancel" onClick={onCancel}>{t('common.actions.cancel')}</Button>,
        <Button key="save" type="primary" onClick={submit}>{t('doctor.profile.savePhoto')}</Button>,
      ]}
    >
      <Form form={form} layout="vertical" name="photo" preserve={false} onFinish={submit}>
        <Flex justify="center" style={{ margin: '8px 0 16px' }}>
          <DoctorAvatar src={url?.trim() || current || undefined} size={88} />
        </Flex>
        <Form.Item
          name="photoUrl"
          label={t('doctor.profile.imageUrl')}
          rules={[{ type: 'url', message: t('doctor.profile.invalidUrl') }]}
          extra={t('doctor.profile.photoHint')}
        >
          <Input type="url" placeholder="https://example.com/photo.jpg" className="text-ltr" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

function ProfileForm({ doctor, onStatus }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { updateUser } = useAuth();
  const [form] = Form.useForm();
  const [photo, setPhoto] = useState(doctor.profilePhoto || '');
  const [photoOpen, setPhotoOpen] = useState(false);
  const specialisation = Form.useWatch('specialisation', form);
  const options = useSpecialisationOptions(doctor.specialisation);

  const isAccountApproved = doctor.status === 'APPROVED';
  const isUnderReview = doctor.profileStatus === 'PENDING_REVIEW';
  const locked = !isAccountApproved || isUnderReview;

  const initialValues = {
    bio: doctor.bio ?? '',
    qualifications: doctor.qualifications ?? '',
    experience: doctor.experience ?? '',
    specialisation: doctor.specialisation || undefined,
    consultationFee: doctor.consultationFee === null || doctor.consultationFee === '' ? null : doctor.consultationFee,
  };

  const save = useMutation({
    mutationFn: (payload) => doctorPortalApi.updateProfile(payload),
    onSuccess: (res) => {
      const updated = res?.doctor || {};
      const live = updated.profileStatus === 'APPROVED';
      message.success(live ? t('doctor.profile.savedLive') : t('doctor.profile.submitted'));
      onStatus(null);
      updateUser({
        firstName: updated.firstName ?? doctor.firstName,
        lastName: updated.lastName ?? doctor.lastName,
        profilePhoto: updated.profilePhoto ?? photo,
        specialisation: updated.specialisation,
      });
      queryClient.setQueryData(doctorPortalKeys.profile(), (old) => ({
        ...(old || {}),
        doctor: { ...(old?.doctor || doctor), ...updated },
      }));
      queryClient.invalidateQueries({ queryKey: doctorPortalKeys.profile() });
    },
    onError: (error) => onStatus({ type: 'error', text: getErrorMessage(error, t('doctor.profile.saveFailed')) }),
  });

  const onFinish = (values) => {
    onStatus(null);
    save.mutate({
      bio: values.bio,
      qualifications: values.qualifications,
      experience: values.experience,
      consultationFee: parseFloat(values.consultationFee),
      specialisation: values.specialisation,
      profilePhoto: photo || undefined,
    });
  };

  const discard = () => {
    form.resetFields();
    setPhoto(doctor.profilePhoto || '');
    onStatus(null);
  };

  const requiredText = (message) => ({ required: true, whitespace: true, message });
  const submitLabel =
    doctor.profileStatus === 'APPROVED'
      ? t('doctor.profile.saveLive')
      : doctor.profileStatus === 'REJECTED'
        ? t('doctor.profile.resubmit')
        : t('doctor.profile.submit');

  return (
    <Card className="surface-card">
      <Flex align="center" gap={20} wrap style={{ marginBottom: 4 }}>
        <div style={{ position: 'relative' }}>
          <DoctorAvatar person={doctor} src={photo || undefined} size={96} />
          {!locked && (
            <Button
              shape="circle"
              type="primary"
              size="small"
              icon={<CameraOutlined />}
              aria-label={t('doctor.profile.changePhoto')}
              onClick={() => setPhotoOpen(true)}
              style={{ position: 'absolute', bottom: 0, insetInlineEnd: 0 }}
            />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {t('doctor.common.drName', { name: fullName(doctor) })}
          </Typography.Title>
          <Typography.Text type="secondary">
            {options.find((o) => o.value === specialisation)?.label || specialisation || t('doctor.profile.noSpecialisation')}
          </Typography.Text>
          {!locked && (
            <div>
              <Button type="link" onClick={() => setPhotoOpen(true)} style={{ paddingInline: 0 }}>
                {t('doctor.profile.changePhoto')}
              </Button>
            </div>
          )}
        </div>
      </Flex>
      <Divider />

      <Form
        form={form}
        layout="vertical"
        initialValues={initialValues}
        disabled={locked}
        onFinish={onFinish}
        onFinishFailed={() => onStatus({ type: 'error', text: t('doctor.profile.fillRequired') })}
        onValuesChange={() => onStatus(null)}
        style={{ opacity: locked ? 0.8 : 1 }}
      >
        <Form.Item
          name="bio"
          label={t('doctor.profile.bio')}
          rules={[requiredText(t('doctor.profile.errors.bio')), { max: 1000, message: t('doctor.profile.errors.bioMax') }]}
        >
          <Input.TextArea rows={4} maxLength={1000} showCount placeholder={t('doctor.profile.bioPlaceholder')} />
        </Form.Item>
        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="qualifications"
              label={t('doctor.profile.qualifications')}
              rules={[requiredText(t('doctor.profile.errors.qualifications'))]}
            >
              <Input placeholder={t('doctor.profile.qualificationsPlaceholder')} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="experience"
              label={t('doctor.profile.experience')}
              rules={[requiredText(t('doctor.profile.errors.experience'))]}
            >
              <Input placeholder={t('doctor.profile.experiencePlaceholder')} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="specialisation"
              label={t('doctor.profile.specialisation')}
              rules={[{ required: true, message: t('doctor.profile.errors.specialisation') }]}
            >
              <Select options={options} placeholder={t('doctor.profile.selectSpecialisation')} showSearch={{ optionFilterProp: 'label' }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="consultationFee"
              label={t('doctor.profile.fee')}
              extra={t('doctor.profile.feeHint')}
              rules={[
                { required: true, message: t('doctor.profile.errors.fee') },
                {
                  validator: (_, value) =>
                    value === null || value === undefined || value === '' || Number(value) >= 0
                      ? Promise.resolve()
                      : Promise.reject(new Error(t('doctor.profile.errors.feeNegative'))),
                },
              ]}
            >
              <InputNumber min={0} step={50} prefix={t('common.currency')} placeholder="150" style={{ width: '100%' }} />
            </Form.Item>
          </Col>
        </Row>

        {doctor.profileStatus === 'APPROVED' && !locked && (
          <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>{t('doctor.profile.liveHint')}</Typography.Paragraph>
        )}

        <Divider style={{ margin: '8px 0 20px' }} />
        <Flex justify="end" gap={10} wrap>
          {!locked && (
            <Button icon={<UndoOutlined />} onClick={discard} htmlType="button">
              {t('doctor.profile.discard')}
            </Button>
          )}
          <Button type="primary" htmlType="submit" icon={<SendOutlined />} loading={save.isPending} disabled={locked}>
            {submitLabel}
          </Button>
        </Flex>
      </Form>

      <PhotoModal
        open={photoOpen}
        current={photo}
        onCancel={() => setPhotoOpen(false)}
        onSave={(url) => {
          if (url) setPhoto(url);
          setPhotoOpen(false);
        }}
      />
    </Card>
  );
}

export default function DoctorProfilePage() {
  const { t } = useTranslation();
  const { format } = useDayFormat();
  const [status, setStatus] = useState(null);
  const query = useQuery({ queryKey: doctorPortalKeys.profile(), queryFn: doctorPortalApi.profile });
  const doctor = query.data?.doctor;

  const header = (
    <PageHeader
      icon={<UserOutlined />}
      title={t('doctor.profile.title')}
      subtitle={doctor?.firstName ? t('doctor.profile.greeting', { name: doctor.firstName }) : t('doctor.profile.subtitle')}
    />
  );

  if (query.isLoading) return <div>{header}<PageLoader /></div>;
  if (query.isError || !doctor) {
    return (
      <div>
        {header}
        <ErrorState error={query.error} title={t('doctor.profile.loadError')} onRetry={query.refetch} />
      </div>
    );
  }

  return (
    <div>
      {header}
      <StatusBanner status={doctor.status} profileStatus={doctor.profileStatus || 'NOT_SUBMITTED'} />
      <Row gutter={[20, 20]}>
        <Col xs={24} lg={15} xl={16}>
          <ProfileForm
            key={`${doctor.updatedAt}-${doctor.profileStatus}`}
            doctor={{ ...doctor, profileStatus: doctor.profileStatus || 'NOT_SUBMITTED' }}
            onStatus={setStatus}
          />
          {status && (
            <Alert type={status.type} showIcon title={status.text} style={{ marginTop: 16 }} />
          )}
        </Col>
        <Col xs={24} lg={9} xl={8}>
          <Space orientation="vertical" size={20} style={{ width: '100%' }}>
            <Card className="surface-card" title={t('doctor.profile.account')}>
              <Descriptions
                column={1}
                size="small"
                items={[
                  { key: 'email', label: t('doctor.profile.email'), children: <span className="text-ltr">{doctor.email || '—'}</span> },
                  { key: 'phone', label: t('doctor.profile.phone'), children: <span className="text-ltr">{doctor.phone || '—'}</span> },
                  { key: 'status', label: t('doctor.profile.accountStatus'), children: <StatusTag status={doctor.status} /> },
                  { key: 'profileStatus', label: t('doctor.profile.profileStatus'), children: <StatusTag status={doctor.profileStatus || 'NOT_SUBMITTED'} /> },
                  { key: 'since', label: t('doctor.profile.memberSince'), children: format(doctor.createdAt) },
                  { key: 'updated', label: t('doctor.profile.lastUpdated'), children: format(doctor.updatedAt) },
                ]}
              />
            </Card>
            <ChangePasswordCard />
          </Space>
        </Col>
      </Row>
    </div>
  );
}
