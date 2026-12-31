import apiClient from './api';

export const notificationsApi = {
  list: ({ page = 1, limit = 10 } = {}) =>
    apiClient.get('/notifications', { params: { page, limit } }).then((r) => r.data),
  markRead: (id) => apiClient.patch(`/notifications/${id}/read`, {}).then((r) => r.data),
  markAllRead: () => apiClient.patch('/notifications/read-all', {}).then((r) => r.data),
};
