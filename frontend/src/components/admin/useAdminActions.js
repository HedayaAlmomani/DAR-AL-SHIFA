import { App } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { adminApi, adminKeys } from '../../services/admin';
import { getErrorMessage } from '../../services/api';
import { fullName } from '../../utils/format';
import { isForbidden } from './adminUtils';

// Every doctor action the console offers and the endpoint behind it.
// "activate" re-approves a suspended doctor through PATCH /status, exactly like the
// original page (the doctor also gets the "account approved" notification).
export const DOCTOR_ACTIONS = {
  approve: (d) => adminApi.updateDoctorStatus(d.id, 'APPROVED'),
  reject: (d) => adminApi.updateDoctorStatus(d.id, 'REJECTED'),
  suspend: (d) => adminApi.toggleDoctorSuspension(d.id),
  activate: (d) => adminApi.updateDoctorStatus(d.id, 'APPROVED'),
  delete: (d) => adminApi.deleteDoctor(d.id),
  approveProfile: (d) => adminApi.updateProfileStatus(d.id, 'APPROVED'),
  rejectProfile: (d) => adminApi.updateProfileStatus(d.id, 'REJECTED'),
};

export const PATIENT_ACTIONS = {
  suspend: (p) => adminApi.togglePatientSuspension(p.id),
  activate: (p) => adminApi.togglePatientSuspension(p.id),
  delete: (p) => adminApi.deletePatient(p.id),
};

const DANGEROUS = new Set(['reject', 'suspend', 'delete', 'rejectProfile']);
const NEGATIVE = new Set(['reject', 'rejectProfile']);

// Confirmation modal -> mutation -> message -> refresh of every admin query.
function useConfirmedActions({ area, runners, nameOf, onDone, errorFor }) {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ type, record }) => runners[type](record),
    onSuccess: (_data, { type, record }) => {
      const text = t(`admin.${area}.success.${type}`, { name: nameOf(record) });
      if (NEGATIVE.has(type)) message.warning(text);
      else message.success(text);
      onDone?.(type, record);
    },
    onError: (error, { type }) => message.error(errorFor(error, type)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminKeys.all }),
  });

  const run = (type, record) => {
    const name = nameOf(record);
    modal.confirm({
      title: t(`admin.${area}.confirm.${type}.title`, { name }),
      content: t(`admin.${area}.confirm.${type}.content`, { name }),
      okText: t(`admin.${area}.actions.${type}`),
      cancelText: t('common.actions.cancel'),
      okButtonProps: { danger: DANGEROUS.has(type) },
      // Errors are reported by onError; swallow them so the dialog closes cleanly.
      onOk: () => mutation.mutateAsync({ type, record }).catch(() => {}),
    });
  };

  const pendingFor = (id) =>
    mutation.isPending && mutation.variables?.record?.id === id ? mutation.variables.type : null;

  return { run, pendingFor };
}

export function useDoctorActions({ onDone } = {}) {
  const { t } = useTranslation();
  return useConfirmedActions({
    area: 'doctors',
    runners: DOCTOR_ACTIONS,
    // Messages add the translated "Dr." prefix themselves.
    nameOf: fullName,
    onDone,
    errorFor: (error) => getErrorMessage(error, t('admin.doctors.errors.action')),
  });
}

export function usePatientActions({ onDone } = {}) {
  const { t } = useTranslation();
  return useConfirmedActions({
    area: 'patients',
    runners: PATIENT_ACTIONS,
    nameOf: (p) => p?.name || '',
    onDone,
    // Patient accounts are global: only platform super-admins may change them.
    errorFor: (error, type) =>
      isForbidden(error)
        ? t('admin.patients.errors.forbidden')
        : getErrorMessage(error, type === 'delete' ? t('admin.patients.errors.delete') : t('admin.patients.errors.action')),
  });
}
