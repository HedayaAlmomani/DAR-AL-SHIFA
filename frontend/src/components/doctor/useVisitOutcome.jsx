import { useState } from 'react';
import { App, Button, Flex, Tooltip } from 'antd';
import { CheckCircleOutlined, StopOutlined, WarningFilled } from '@ant-design/icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import { getErrorMessage } from '../../services/api';
import { formatCurrency } from '../../utils/format';
import { displayTime, isPastOrToday } from './doctorUtils';
import { useDayFormat } from './useDayFormat';
import CompleteVisitModal from './CompleteVisitModal';
import { canRecordOutcome, nameOf } from './visitOutcome';

// Patients pay face-to-face at the clinic. After the visit the doctor records the outcome:
//  - Completed: the patient attended and paid (cash or card); the payment is recorded.
//  - No-Show: the patient did not come; it is added to the patient's no-show record.
// Both are only possible on or after the appointment day, for confirmed appointments
// (PAID = paid through the old online checkout).

// onDone(appointment, newStatus, response) lets a page update its own cached rows immediately.
export function useVisitOutcome({ onDone } = {}) {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const queryClient = useQueryClient();
  const { formatDay } = useDayFormat();
  const [target, setTarget] = useState(null);
  const [open, setOpen] = useState(false);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: doctorPortalKeys.all });
  };

  const complete = useMutation({
    mutationFn: ({ appt, method }) => doctorPortalApi.complete(appt.id, method),
    onSuccess: (res, { appt }) => {
      setOpen(false);
      onDone?.(appt, 'COMPLETED', res);
      refresh();
      message.success(
        res?.payment?.method && res.payment.method !== 'ONLINE_CARD'
          ? t('doctor.outcome.completedPaid', { amount: formatCurrency(res.payment.amount), method: t(`doctor.payment.${res.payment.method}`) })
          : t('doctor.appointments.completedMsg')
      );
    },
    onError: (error) => message.error(getErrorMessage(error, t('doctor.appointments.completeFailed'))),
  });

  const noShow = useMutation({
    mutationFn: (appt) => doctorPortalApi.noShow(appt.id),
    onSuccess: (res, appt) => {
      onDone?.(appt, 'MISSED', res);
      refresh();
      message.success(t('doctor.outcome.noShowDone', { name: nameOf(appt) }));
      if (res?.repeatNoShow) {
        message.warning(t('doctor.outcome.repeatWarning', { name: nameOf(appt), count: res.noShowCount }));
      }
    },
    onError: (error) => message.error(getErrorMessage(error, t('doctor.outcome.noShowFailed'))),
  });

  const openComplete = (appt) => {
    setTarget(appt);
    setOpen(true);
  };

  const confirmNoShow = (appt) =>
    modal.confirm({
      title: t('doctor.outcome.noShowTitle'),
      icon: <WarningFilled style={{ color: '#dc2626' }} />,
      content: t('doctor.outcome.noShowText', {
        name: nameOf(appt),
        date: appt.date ? formatDay(appt.date) : t('doctor.common.today'),
        time: displayTime(appt.time),
      }),
      okText: t('doctor.outcome.markNoShow'),
      okButtonProps: { danger: true },
      cancelText: t('common.actions.cancel'),
      onOk: () => noShow.mutateAsync(appt).catch(() => {}),
    });

  const busyId = (complete.isPending && complete.variables?.appt?.id) || (noShow.isPending && noShow.variables?.id) || null;

  // The two outcome buttons. Disabled (with a hint) before the appointment day.
  const renderActions = (appt, { block = false, size } = {}) => {
    if (!canRecordOutcome(appt)) return null;
    const allowed = !appt.date || isPastOrToday(appt.date);
    const busy = busyId === appt.id;
    const buttons = (
      <Flex gap={8} wrap={false} style={block ? { width: '100%' } : undefined}>
        <Button
          type="primary"
          ghost
          size={size}
          icon={<CheckCircleOutlined />}
          disabled={!allowed || (!!busyId && !busy)}
          loading={busy && complete.isPending}
          onClick={() => openComplete(appt)}
          block={block}
        >
          {t('doctor.appointments.markCompleted')}
        </Button>
        <Button
          danger
          size={size}
          icon={<StopOutlined />}
          disabled={!allowed || (!!busyId && !busy)}
          loading={busy && noShow.isPending}
          onClick={() => confirmNoShow(appt)}
          block={block}
        >
          {t('doctor.outcome.noShowButton')}
        </Button>
      </Flex>
    );
    return allowed ? buttons : <Tooltip title={t('doctor.outcome.notYet')}>{buttons}</Tooltip>;
  };

  const modalNode = (
    <CompleteVisitModal
      appointment={target}
      open={open && !!target}
      loading={complete.isPending}
      onClose={() => setOpen(false)}
      afterClose={() => setTarget(null)}
      onConfirm={(method) => complete.mutate({ appt: target, method })}
    />
  );

  return { renderActions, openComplete, confirmNoShow, modal: modalNode, busyId };
}
