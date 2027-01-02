import { useEffect, useMemo, useState } from 'react';
import {
  Alert, App, Button, Col, DatePicker, Empty, Flex, Form, Input, Modal, Radio, Row, Segmented, Select, Skeleton, Spin,
  Typography,
} from 'antd';
import { InfoCircleOutlined, ShopOutlined, UserAddOutlined, UserOutlined } from '@ant-design/icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { getErrorMessage } from '../../services/api';
import { toLocalDateStr } from '../../utils/booking';
import { displayTime } from '../doctor/doctorUtils';
import { useDayFormat } from '../doctor/useDayFormat';
import './walkIn.css';

const PHONE_CHARS = /^\+?[\d\s\-()]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_SEARCH = 2;

// The form scrolls inside the modal, so on short screens a calendar may have room
// neither above nor below its field: then it shifts to stay on screen.
const overflow = { adjustX: 1, adjustY: 1, shiftY: true };
const CALENDAR_PLACEMENTS = {
  bottomLeft:  { points: ['tl', 'bl'], offset: [0, 4], overflow },
  bottomRight: { points: ['tr', 'br'], offset: [0, 4], overflow },
  topLeft:     { points: ['bl', 'tl'], offset: [0, -4], overflow },
  topRight:    { points: ['br', 'tr'], offset: [0, -4], overflow },
};

const digitCount = (value) => String(value ?? '').replace(/\D/g, '').length;

// Debounce the patient search so each keystroke doesn't hit the API.
function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

function PatientOption({ patient }) {
  const { t } = useTranslation();
  return (
    <Flex vertical gap={0} style={{ minWidth: 0 }}>
      <Typography.Text strong ellipsis>{patient.name}</Typography.Text>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        <span className="text-ltr">{patient.phone}</span>
        {' · '}
        {patient.visits ? t('walkIn.visits', { count: patient.visits }) : t('walkIn.noVisits')}
      </Typography.Text>
    </Flex>
  );
}

/**
 * Book a walk-in appointment: a patient at the clinic without an account.
 *
 * api: { searchPatients(search), slots(doctorId, date), book(payload) } for the signed-in role.
 * doctors: the clinic's bookable doctors [{ id, name, specialisation }] — shown as a picker (clinic admins).
 *          Leave it out when a doctor books into their own schedule.
 * slotsKey(doctorId, date): the react-query key for the free slots.
 * onBooked(appointment): after a successful booking (refresh lists there).
 * defaultDate: the day the form opens on (a dayjs), e.g. the day the caller is showing.
 *              Today when left out or in the past.
 */
export default function WalkInBookingModal({ open, onClose, api, doctors, slotsKey, onBooked, defaultDate }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { formatDay } = useDayFormat();
  const [form] = Form.useForm();
  const [mode, setMode] = useState('existing');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState(null);
  const [duplicate, setDuplicate] = useState(null);
  const pickDoctor = Array.isArray(doctors);

  const doctorId = Form.useWatch('doctorId', form);
  const date = Form.useWatch('date', form);
  const time = Form.useWatch('time', form);
  const dateStr = date ? toLocalDateStr(date) : null;
  const slotsDoctor = pickDoctor ? doctorId : 'me';

  const term = useDebounced(search.trim());
  const patients = useQuery({
    queryKey: ['walk-in', 'clinic-patients', term],
    queryFn: () => api.searchPatients(term),
    enabled: open && mode === 'existing' && term.length >= MIN_SEARCH,
    staleTime: 10_000,
  });

  const slots = useQuery({
    queryKey: slotsKey(slotsDoctor, dateStr),
    queryFn: () => api.slots(slotsDoctor, dateStr),
    enabled: open && !!dateStr && !!slotsDoctor,
  });
  const freeSlots = useMemo(() => slots.data?.slots ?? [], [slots.data]);

  // Each time the form opens, start on the caller's day (never a past one).
  const startStr = defaultDate && !defaultDate.isBefore(dayjs(), 'day') ? toLocalDateStr(defaultDate) : null;
  useEffect(() => {
    if (open) form.setFieldValue('date', startStr ? dayjs(startStr) : dayjs().startOf('day'));
  }, [open, startStr, form]);

  // Keep a valid time selected: the first free one ("next free slot") unless the user chose another.
  useEffect(() => {
    if (!open || !slots.data) return;
    if (!freeSlots.includes(form.getFieldValue('time'))) form.setFieldValue('time', freeSlots[0]);
  }, [open, slots.data, freeSlots, form]);

  const options = useMemo(() => {
    const found = patients.data?.patients ?? [];
    const list = picked && !found.some((p) => p.id === picked.id) ? [picked, ...found] : found;
    return list.map((p) => ({ value: p.id, label: p.name, patient: p }));
  }, [patients.data, picked]);

  // After closing: an empty form for the next walk-in (the date is set again on opening).
  const reset = () => {
    form.resetFields();
    form.setFieldValue('date', dayjs().startOf('day'));
    setMode('existing');
    setSearch('');
    setPicked(null);
    setDuplicate(null);
  };

  const book = useMutation({
    mutationFn: api.book,
    onSuccess: (res) => {
      const appt = res.appointment;
      message.success(
        t('walkIn.booked', { name: appt.patientName, date: formatDay(appt.date, 'ddd, DD MMM'), time: displayTime(appt.time) })
      );
      onBooked?.(appt);
      onClose();
    },
    onError: (error) => {
      const data = error?.response?.data;
      if (data?.code === 'DUPLICATE_PATIENT' && data.patient) {
        setDuplicate(data.patient);
        return;
      }
      if (data?.code === 'CLINIC_UNAVAILABLE') {
        message.error(t('walkIn.errors.clinicUnavailable'));
        return;
      }
      if (error?.response?.status === 409) {
        message.error(t('walkIn.errors.slotTaken'));
        slots.refetch();
        return;
      }
      message.error(getErrorMessage(error, t('walkIn.errors.failed')));
    },
  });

  const useDuplicate = () => {
    setPicked(duplicate);
    setMode('existing');
    form.setFieldValue('clinicPatientId', duplicate.id);
    setDuplicate(null);
  };

  const submit = (values) => {
    const payload = {
      date: toLocalDateStr(values.date),
      time: values.time,
      reason: values.reason?.trim() || undefined,
      ...(pickDoctor ? { doctorId: values.doctorId } : {}),
    };
    if (mode === 'existing') {
      payload.clinicPatientId = values.clinicPatientId;
    } else {
      payload.patient = {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        phone: values.phone.trim(),
        email: values.email?.trim() || undefined,
        dateOfBirth: values.dateOfBirth ? toLocalDateStr(values.dateOfBirth) : undefined,
      };
    }
    setDuplicate(null);
    book.mutate(payload);
  };

  const slotArea = () => {
    if (pickDoctor && !doctorId) {
      return <Typography.Text type="secondary">{t('walkIn.chooseDoctorFirst')}</Typography.Text>;
    }
    // Until the first answer arrives (also while the date is being set), not "no free times".
    if (!slots.data && !slots.isError) return <Skeleton.Button active block size="small" />;
    if (slots.isError) {
      return (
        <Alert
          type="error"
          showIcon
          title={t('walkIn.slotsError')}
          action={<Button size="small" onClick={() => slots.refetch()}>{t('common.actions.retry')}</Button>}
        />
      );
    }
    if (!freeSlots.length) {
      return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('walkIn.noSlots')} className="walkin__no-slots" />;
    }
    // noStyle: the outer "Time" item shows the label and any error.
    return (
      <Form.Item name="time" noStyle rules={[{ required: true, message: t('walkIn.validation.time') }]}>
        <Radio.Group optionType="button" buttonStyle="solid" size="small" className="walkin__slots" aria-label={t('walkIn.time')}>
          {freeSlots.map((slot) => (
            <Radio.Button key={slot} value={slot}>
              <span className="text-ltr">{displayTime(slot)}</span>
            </Radio.Button>
          ))}
        </Radio.Group>
      </Form.Item>
    );
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      afterClose={reset}
      width={580}
      centered
      // Taller than the screen: the form scrolls inside, the title and buttons stay in view.
      classNames={{ container: 'walkin-modal__container', body: 'walkin-modal__body' }}
      title={
        <Flex align="center" gap={10}>
          <span className="walkin__icon"><ShopOutlined /></span>
          <div style={{ minWidth: 0 }}>
            <div>{t('walkIn.title')}</div>
            <Typography.Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>{t('walkIn.subtitle')}</Typography.Text>
          </div>
        </Flex>
      }
      footer={[
        <Button key="cancel" onClick={onClose}>{t('common.actions.cancel')}</Button>,
        <Button
          key="book"
          type="primary"
          loading={book.isPending}
          disabled={!freeSlots.length}
          onClick={() => form.submit()}
        >
          {t('walkIn.book')}
        </Button>,
      ]}
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        onFinish={submit}
        initialValues={{ date: dayjs().startOf('day') }}
        className="walkin"
      >
        {pickDoctor && (
          <Form.Item name="doctorId" label={t('walkIn.doctor')} rules={[{ required: true, message: t('walkIn.validation.doctor') }]}>
            <Select
              placeholder={t('walkIn.doctorPlaceholder')}
              showSearch={{ optionFilterProp: 'label' }}
              notFoundContent={t('walkIn.noDoctors')}
              options={doctors.map((d) => ({
                value: d.id,
                label: d.name,
                render: (
                  <Flex justify="space-between" gap={8}>
                    <span>{d.name}</span>
                    {d.specialisation && <Typography.Text type="secondary">{d.specialisation}</Typography.Text>}
                  </Flex>
                ),
              }))}
              optionRender={(option) => option.data.render}
            />
          </Form.Item>
        )}

        <Form.Item label={t('walkIn.patient')} required style={{ marginBottom: 8 }}>
          <Segmented
            block
            value={mode}
            onChange={(value) => { setMode(value); setDuplicate(null); }}
            options={[
              { value: 'existing', label: t('walkIn.existing'), icon: <UserOutlined /> },
              { value: 'new', label: t('walkIn.new'), icon: <UserAddOutlined /> },
            ]}
          />
        </Form.Item>

        {duplicate && (
          <Alert
            type="warning"
            showIcon
            className="walkin__alert"
            title={t('walkIn.duplicate', { name: duplicate.name, phone: duplicate.phone })}
            action={<Button size="small" type="primary" onClick={useDuplicate}>{t('walkIn.useFile')}</Button>}
          />
        )}

        {mode === 'existing' ? (
          <Form.Item name="clinicPatientId" rules={[{ required: true, message: t('walkIn.validation.patient') }]}>
            <Select
              showSearch={{ filterOption: false, onSearch: setSearch, searchValue: search }}
              placeholder={t('walkIn.searchPlaceholder')}
              aria-label={t('walkIn.searchPlaceholder')}
              options={options}
              optionRender={(option) => <PatientOption patient={option.data.patient} />}
              onChange={(id) => setPicked(options.find((o) => o.value === id)?.patient ?? null)}
              notFoundContent={
                term.length < MIN_SEARCH ? (
                  <Typography.Text type="secondary">{t('walkIn.searchHint')}</Typography.Text>
                ) : patients.isFetching ? (
                  <Flex gap={8} align="center"><Spin size="small" /> {t('walkIn.searching')}</Flex>
                ) : patients.isError ? (
                  <Typography.Text type="danger">{t('walkIn.searchError')}</Typography.Text>
                ) : (
                  <Typography.Text type="secondary">{t('walkIn.noMatch')}</Typography.Text>
                )
              }
            />
          </Form.Item>
        ) : (
          <>
            <Row gutter={12}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="firstName"
                  label={t('walkIn.firstName')}
                  rules={[{ required: true, whitespace: true, message: t('walkIn.validation.firstName') }, { max: 50 }]}
                >
                  <Input autoComplete="off" maxLength={50} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="lastName"
                  label={t('walkIn.lastName')}
                  rules={[{ required: true, whitespace: true, message: t('walkIn.validation.lastName') }, { max: 50 }]}
                >
                  <Input autoComplete="off" maxLength={50} />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={12}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="phone"
                  label={t('walkIn.phone')}
                  rules={[
                    {
                      validator: (_, value) =>
                        value && PHONE_CHARS.test(value.trim()) && digitCount(value) >= 7 && digitCount(value) <= 15
                          ? Promise.resolve()
                          : Promise.reject(new Error(t('walkIn.validation.phone'))),
                    },
                  ]}
                >
                  <Input type="tel" dir="ltr" autoComplete="off" inputMode="tel" maxLength={24} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="dateOfBirth" label={t('walkIn.dateOfBirth')}>
                  <DatePicker
                    style={{ width: '100%' }}
                    builtinPlacements={CALENDAR_PLACEMENTS}
                    disabledDate={(d) => d.isAfter(dayjs(), 'day') || d.isBefore(dayjs('1900-01-01'))}
                  />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item
              name="email"
              label={t('walkIn.email')}
              extra={t('walkIn.emailHint')}
              rules={[{ pattern: EMAIL, message: t('walkIn.validation.email') }]}
            >
              <Input type="email" dir="ltr" autoComplete="off" maxLength={254} />
            </Form.Item>
          </>
        )}

        <Row gutter={12}>
          <Col xs={24} sm={10}>
            <Form.Item name="date" label={t('walkIn.date')} rules={[{ required: true }]}>
              <DatePicker
                style={{ width: '100%' }}
                builtinPlacements={CALENDAR_PLACEMENTS}
                allowClear={false}
                disabledDate={(d) => d.isBefore(dayjs(), 'day')}
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          label={t('walkIn.time')}
          required
          extra={freeSlots.length > 0 && time === freeSlots[0] ? t('walkIn.nextFree') : undefined}
        >
          {slotArea()}
        </Form.Item>

        <Form.Item name="reason" label={t('walkIn.reason')} style={{ marginBottom: 4 }}>
          <Input.TextArea rows={2} maxLength={500} showCount placeholder={t('walkIn.reasonPlaceholder')} />
        </Form.Item>

        <Typography.Text type="secondary" className="walkin__note">
          <InfoCircleOutlined /> {t('walkIn.confirmedNote')}
        </Typography.Text>
      </Form>
    </Modal>
  );
}
