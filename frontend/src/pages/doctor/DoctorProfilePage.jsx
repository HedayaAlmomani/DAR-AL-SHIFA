import { useState } from 'react';
import {
  Alert, App, Button, Card, Col, ConfigProvider, Descriptions, Divider, Flex, Form, Input, InputNumber, Modal, Row, Select,
  Typography,
} from 'antd';
import {
  CameraOutlined, ClockCircleOutlined, EditOutlined, FileTextOutlined, MedicineBoxOutlined, SafetyCertificateOutlined,
  SendOutlined, WalletOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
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
import { COMPACT_THEME } from '../../theme/compactTheme';
import '../../components/doctor/doctorProfile.css';

const feeNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';

// The public fields as the form starts them, from the stored profile.
const profileValues = (doctor) => ({
  bio: doctor.bio ?? '',
  qualifications: doctor.qualifications ?? '',
  experience: doctor.experience ?? '',
  specialisation: doctor.specialisation || undefined,
  consultationFee: doctor.consultationFee === null || doctor.consultationFee === '' ? null : doctor.consultationFee,
});

// "Rs. 2,500", or null when no valid fee is set.
const feeText = (value, t) =>
  isBlank(value) || !Number.isFinite(Number(value)) ? null : `${t('common.currency')} ${feeNumber.format(Number(value))}`;

// Status banner: account approval first, then the profile review state (as in the original page).
// A live profile has no banner: the header card shows a "Live, visible to patients" chip instead.
function StatusBanner({ status, profileStatus }) {
  const { t } = useTranslation();
  let banner = null;
  if (status === 'PENDING') banner = { type: 'warning', text: t('doctor.profile.banners.accountPending') };
  else if (status === 'REJECTED') banner = { type: 'error', text: t('doctor.profile.banners.accountRejected') };
  else if (status === 'SUSPENDED') banner = { type: 'error', text: t('doctor.profile.banners.accountSuspended') };
  else if (status === 'APPROVED') {
    if (profileStatus === 'NOT_SUBMITTED') banner = { type: 'info', text: t('doctor.profile.banners.notSubmitted') };
    else if (profileStatus === 'PENDING_REVIEW') banner = { type: 'warning', text: t('doctor.profile.banners.underReview') };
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

function InfoItem({ icon, label, children, empty, multiline }) {
  return (
    <div className="doctor-profile__info">
      <span className="doctor-profile__info-icon" aria-hidden="true">{icon}</span>
      <div className="doctor-profile__info-body">
        <span className="doctor-profile__info-label">{label}</span>
        <span className={`doctor-profile__info-value${empty ? ' is-empty' : ''}${multiline ? ' is-multiline' : ''}`}>{children}</span>
      </div>
    </div>
  );
}

// Read-only public information, laid out like the patient profile's Personal Information card.
function ProfileView({ values, specialisationLabel, locked, onEdit }) {
  const { t } = useTranslation();
  // Typed by the doctor, often in English: <bdi> keeps its own direction on the Arabic page.
  const text = (value) => (isBlank(value) ? null : <bdi>{String(value).trim()}</bdi>);
  const items = [
    { key: 'bio', icon: <FileTextOutlined />, label: t('doctor.profile.bio'), value: text(values.bio), wide: true, multiline: true },
    { key: 'qualifications', icon: <SafetyCertificateOutlined />, label: t('doctor.profile.qualifications'), value: text(values.qualifications) },
    { key: 'specialisation', icon: <MedicineBoxOutlined />, label: t('doctor.profile.specialisation'), value: values.specialisation ? specialisationLabel : null },
    { key: 'experience', icon: <ClockCircleOutlined />, label: t('doctor.profile.experience'), value: text(values.experience) },
    { key: 'fee', icon: <WalletOutlined />, label: t('doctor.profile.fee'), value: feeText(values.consultationFee, t) },
  ];

  return (
    <Card className="surface-card doctor-profile__form-card">
      <div className="doctor-profile__section-head">
        <Typography.Title level={5}>{t('doctor.profile.publicInfo')}</Typography.Title>
        <Typography.Text type="secondary">{t('doctor.profile.publicInfoHint')}</Typography.Text>
      </div>
      <Row gutter={[12, 12]}>
        {items.map((item) => (
          <Col key={item.key} xs={24} sm={item.wide ? 24 : 12}>
            <InfoItem icon={item.icon} label={item.label} empty={!item.value} multiline={item.multiline}>
              {item.value || t('doctor.profile.notProvided')}
            </InfoItem>
          </Col>
        ))}
      </Row>
      <div className="doctor-profile__form-footer">
        <Divider />
        <Flex justify="end">
          {/* Locked while the account is not approved or the profile is under review, as before. */}
          <Button type="primary" icon={<EditOutlined />} onClick={onEdit} disabled={locked}>
            {t('common.actions.edit')}
          </Button>
        </Flex>
      </div>
    </Card>
  );
}

// The public information form (same fields, rules and save flow as before), opened by Edit.
function ProfileEditForm({ doctor, initialValues, photo, options, locked, onValues, onCancel, onSaved, onStatus }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { updateUser } = useAuth();
  const [form] = Form.useForm();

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
      onSaved();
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

  const requiredText = (text) => ({ required: true, whitespace: true, message: text });
  const submitLabel =
    doctor.profileStatus === 'APPROVED'
      ? t('doctor.profile.saveLive')
      : doctor.profileStatus === 'REJECTED'
        ? t('doctor.profile.resubmit')
        : t('doctor.profile.submit');

  return (
    <Card className="surface-card doctor-profile__form-card">
      <div className="doctor-profile__section-head">
        <Typography.Title level={5}>{t('doctor.profile.editTitle')}</Typography.Title>
        <Typography.Text type="secondary">{t('doctor.profile.publicInfoHint')}</Typography.Text>
      </div>

      <Form
        form={form}
        layout="vertical"
        initialValues={initialValues}
        disabled={locked}
        onFinish={onFinish}
        onFinishFailed={() => onStatus({ type: 'error', text: t('doctor.profile.fillRequired') })}
        onValuesChange={(_, all) => {
          onStatus(null);
          onValues(all);
        }}
      >
        <Form.Item
          name="bio"
          label={t('doctor.profile.bio')}
          rules={[requiredText(t('doctor.profile.errors.bio')), { max: 1000, message: t('doctor.profile.errors.bioMax') }]}
        >
          <Input.TextArea rows={3} maxLength={1000} showCount placeholder={t('doctor.profile.bioPlaceholder')} />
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
              name="specialisation"
              label={t('doctor.profile.specialisation')}
              rules={[{ required: true, message: t('doctor.profile.errors.specialisation') }]}
            >
              <Select options={options} placeholder={t('doctor.profile.selectSpecialisation')} showSearch={{ optionFilterProp: 'label' }} />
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

        <div className="doctor-profile__form-footer">
          <Divider />
          <Flex align="center" gap={12} wrap>
            {doctor.profileStatus === 'APPROVED' && (
              <Typography.Text type="secondary" className="doctor-profile__footer-hint">{t('doctor.profile.liveHint')}</Typography.Text>
            )}
            <Flex gap={10} wrap className="doctor-profile__actions">
              {/* Cancel throws the changes away (form and photo) and goes back to the read-only view.
                  It stays usable if the form locks (profile sent for review), so the doctor can leave. */}
              <Button onClick={onCancel} htmlType="button" disabled={false}>
                {t('common.actions.cancel')}
              </Button>
              <Button type="primary" htmlType="submit" icon={<SendOutlined />} loading={save.isPending}>
                {submitLabel}
              </Button>
            </Flex>
          </Flex>
        </div>
      </Form>
    </Card>
  );
}

// Header card plus the public information, shown read-only until the doctor presses Edit.
function ProfileDetails({ doctor, onStatus }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [photo, setPhoto] = useState(doctor.profilePhoto || '');
  const [photoOpen, setPhotoOpen] = useState(false);
  const options = useSpecialisationOptions(doctor.specialisation);

  const isAccountApproved = doctor.status === 'APPROVED';
  const isUnderReview = doctor.profileStatus === 'PENDING_REVIEW';
  const locked = !isAccountApproved || isUnderReview;
  const isLive = isAccountApproved && doctor.profileStatus === 'APPROVED';
  const canChangePhoto = editing && !locked;

  const saved = profileValues(doctor);
  // While editing, the header card mirrors the form as the doctor types, like the speciality always did.
  const shown = editing && draft ? draft : saved;
  const labelFor = (value) => options.find((o) => o.value === value)?.label || value;

  const experienceText = isBlank(shown.experience) ? '—' : String(shown.experience).trim();
  const stats = [
    {
      key: 'experience',
      value: experienceText,
      label: /^\d+(\.\d+)?$/.test(experienceText) ? t('doctor.profile.hero.years') : t('doctor.profile.hero.experience'),
    },
    { key: 'fee', value: feeText(shown.consultationFee, t) || '—', label: t('doctor.profile.hero.fee') },
  ];

  const startEditing = () => {
    onStatus(null);
    setEditing(true);
  };
  const finishEditing = () => {
    setEditing(false);
    setDraft(null);
  };
  const cancelEditing = () => {
    finishEditing();
    setPhoto(doctor.profilePhoto || '');
    onStatus(null);
  };

  return (
    <>
      <div className="gradient-banner doctor-profile__hero">
        <div className="doctor-profile__photo">
          <DoctorAvatar person={doctor} src={photo || undefined} size={68} />
          {canChangePhoto && (
            <Button
              shape="circle"
              type="primary"
              size="small"
              icon={<CameraOutlined />}
              aria-label={t('doctor.profile.changePhoto')}
              onClick={() => setPhotoOpen(true)}
              className="doctor-profile__photo-btn"
            />
          )}
        </div>
        <div className="doctor-profile__identity">
          <Typography.Title level={4} className="doctor-profile__name">
            {t('doctor.common.drName', { name: fullName(doctor) })}
          </Typography.Title>
          <Typography.Text type="secondary" className="doctor-profile__meta">
            {[labelFor(shown.specialisation) || t('doctor.profile.noSpecialisation'), shown.qualifications?.trim()].filter(Boolean).join(' · ')}
          </Typography.Text>
          <div className="doctor-profile__badges">
            {isLive ? (
              <span className="doctor-profile__live-chip">
                <span className="doctor-profile__live-dot" aria-hidden="true" />
                {t('doctor.profile.liveChip')}
              </span>
            ) : (
              <StatusTag status={doctor.profileStatus} />
            )}
            {canChangePhoto && (
              <Button type="link" onClick={() => setPhotoOpen(true)} className="doctor-profile__hero-link">
                {t('doctor.profile.changePhoto')}
              </Button>
            )}
            {!editing && !locked && (
              <Button type="link" onClick={startEditing} className="doctor-profile__hero-link">
                {t('common.actions.edit')}
              </Button>
            )}
          </div>
        </div>
        <div className="doctor-profile__stats">
          {stats.map((stat) => (
            <div key={stat.key} className="doctor-profile__stat">
              <div className="doctor-profile__stat-value text-ltr">{stat.value}</div>
              <div className="doctor-profile__stat-label">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      {editing ? (
        <ProfileEditForm
          doctor={doctor}
          initialValues={saved}
          photo={photo}
          options={options}
          locked={locked}
          onValues={setDraft}
          onCancel={cancelEditing}
          onSaved={finishEditing}
          onStatus={onStatus}
        />
      ) : (
        <ProfileView values={saved} specialisationLabel={labelFor(saved.specialisation)} locked={locked} onEdit={startEditing} />
      )}

      <PhotoModal
        open={photoOpen}
        current={photo}
        onCancel={() => setPhotoOpen(false)}
        onSave={(url) => {
          if (url) setPhoto(url);
          setPhotoOpen(false);
        }}
      />
    </>
  );
}

export default function DoctorProfilePage() {
  const { t } = useTranslation();
  const { format } = useDayFormat();
  const [status, setStatus] = useState(null);
  const query = useQuery({ queryKey: doctorPortalKeys.profile(), queryFn: doctorPortalApi.profile });
  const doctor = query.data?.doctor;

  // No visible page title: the header card already says whose profile this is.
  // The heading stays for screen readers, so the page still has a name.
  const header = <h1 className="doctor-profile__sr-only">{t('doctor.profile.title')}</h1>;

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
    <div className="doctor-profile">
      {header}
      <StatusBanner status={doctor.status} profileStatus={doctor.profileStatus || 'NOT_SUBMITTED'} />
      <ConfigProvider theme={COMPACT_THEME}>
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={15} xl={16} className="doctor-profile__col">
            <ProfileDetails
              key={`${doctor.updatedAt}-${doctor.profileStatus}`}
              doctor={{ ...doctor, profileStatus: doctor.profileStatus || 'NOT_SUBMITTED' }}
              onStatus={setStatus}
            />
            {status && (
              <Alert type={status.type} showIcon title={status.text} />
            )}
          </Col>
          <Col xs={24} lg={9} xl={8} className="doctor-profile__col">
            <Card className="surface-card" title={t('doctor.profile.account')}>
              <Descriptions
                column={1}
                size="small"
                colon={false}
                className="doctor-profile__details"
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
          </Col>
        </Row>
      </ConfigProvider>
    </div>
  );
}
