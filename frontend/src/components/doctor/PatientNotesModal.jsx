import { useState } from 'react';
import { Alert, App, Avatar, Button, Col, Empty, Flex, Input, Modal, Row, Spin, Tag, Typography } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import { getErrorMessage } from '../../services/api';
import { displayTime, nameInitials } from './doctorUtils';
import NoShowFlag from './NoShowFlag';

const sectionLabel = { fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' };

function NotesBody({ appointment, onClose }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [note, setNote] = useState(appointment.notes || '');
  const [openedAt] = useState(() => dayjs());
  // The patient is an account (patientId) or a walk-in's clinic file (clinicPatientId).
  const { patientId, clinicPatientId } = appointment;
  const patientKey = appointment.patientKey || (patientId ? `P${patientId}` : clinicPatientId ? `C${clinicPatientId}` : null);

  const history = useQuery({
    queryKey: doctorPortalKeys.patientNotes(patientKey),
    queryFn: () =>
      patientId ? doctorPortalApi.patientNotes(patientId) : doctorPortalApi.clinicPatientNotes(clinicPatientId),
    enabled: !!patientKey,
  });

  const save = useMutation({
    mutationFn: () => doctorPortalApi.saveNotes(appointment.id, note.trim()),
    onSuccess: () => {
      message.success(t('doctor.notes.saved'));
      // The original page reloaded the whole page here; refreshing the doctor queries is enough.
      queryClient.invalidateQueries({ queryKey: doctorPortalKeys.all });
      onClose();
    },
  });

  const previous = history.data?.notes || [];

  return (
    <>
      <Flex align="center" gap={12} style={{ marginBottom: 16, paddingInlineEnd: 28 }}>
        <Avatar size={44} style={{ background: 'var(--app-gradient)', flexShrink: 0, fontWeight: 600 }}>
          {nameInitials(appointment.name)}
        </Avatar>
        <div style={{ minWidth: 0 }}>
          <Flex align="center" gap={8} wrap>
            <Typography.Title level={5} style={{ margin: 0 }}>
              {t('doctor.notes.title', { name: appointment.name })}
            </Typography.Title>
            <Tag icon={<LockOutlined />} variant="outlined" style={{ marginInlineEnd: 0 }}>{t('doctor.notes.private')}</Tag>
            <NoShowFlag
              count={history.data?.noShowCount ?? appointment.noShowCount}
              repeat={history.data?.repeatNoShow ?? appointment.repeatNoShow}
              lastAt={history.data?.lastNoShowAt ?? appointment.lastNoShowAt}
            />
          </Flex>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {t('doctor.notes.lastUpdated', { time: openedAt.format('hh:mm A') })}
            {appointment.time && <> · <span className="text-ltr">{displayTime(appointment.time)}</span></>}
            {appointment.reason && <> · {appointment.reason}</>}
          </Typography.Text>
        </div>
      </Flex>

      <Row gutter={[20, 16]}>
        <Col xs={24} md={12}>
          <Typography.Text type="secondary" style={sectionLabel}>{t('doctor.notes.history')}</Typography.Text>
          <div style={{ marginTop: 10, maxHeight: 260, overflowY: 'auto' }}>
            {history.isLoading ? (
              <Flex justify="center" style={{ padding: 24 }}><Spin /></Flex>
            ) : history.isError ? (
              <Alert type="warning" showIcon title={getErrorMessage(history.error, t('doctor.notes.historyError'))} />
            ) : previous.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('doctor.notes.noHistory')} />
            ) : (
              <Flex vertical gap={8}>
                {previous.map((prev) => (
                  <div key={prev.id} style={{ border: '1px solid var(--app-border)', borderRadius: 10, padding: '8px 12px' }}>
                    <Flex justify="space-between" gap={8}>
                      <Typography.Text strong style={{ fontSize: 13 }}>{prev.date}</Typography.Text>
                      {prev.time && <Typography.Text type="secondary" className="text-ltr" style={{ fontSize: 12 }}>{displayTime(prev.time)}</Typography.Text>}
                    </Flex>
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, fontWeight: 500 }}>{prev.reason}</Typography.Text>
                    <Typography.Paragraph style={{ margin: '4px 0 0', fontSize: 13, whiteSpace: 'pre-wrap' }}>{prev.summary}</Typography.Paragraph>
                  </div>
                ))}
              </Flex>
            )}
          </div>
        </Col>
        <Col xs={24} md={12}>
          <label htmlFor="session-notes">
            <Typography.Text type="secondary" style={sectionLabel}>{t('doctor.notes.current')}</Typography.Text>
          </label>
          <Input.TextArea
            id="session-notes"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('doctor.notes.placeholder')}
            autoSize={{ minRows: 9, maxRows: 14 }}
            style={{ marginTop: 10 }}
          />
        </Col>
      </Row>

      {save.isError && (
        <Alert
          type="error"
          showIcon
          style={{ marginTop: 14 }}
          title={t('doctor.notes.saveError')}
          description={getErrorMessage(save.error, '')}
        />
      )}

      <Flex justify="end" gap={8} wrap style={{ marginTop: 20 }}>
        <Button onClick={onClose}>{t('common.actions.close')}</Button>
        <Button type="primary" loading={save.isPending} disabled={!note.trim()} onClick={() => save.mutate()}>
          {t('common.actions.saveChanges')}
        </Button>
      </Flex>
    </>
  );
}

// appointment: { id, patientId, clinicPatientId, patientKey, name, time, reason, notes }. Keep it set while the modal animates closed
// and clear it in afterClose.
export default function PatientNotesModal({ appointment, open, onClose, afterClose }) {
  return (
    <Modal
      open={open && !!appointment}
      onCancel={onClose}
      afterClose={afterClose}
      footer={null}
      width={760}
      destroyOnHidden
      centered
    >
      {appointment && <NotesBody key={appointment.id} appointment={appointment} onClose={onClose} />}
    </Modal>
  );
}
