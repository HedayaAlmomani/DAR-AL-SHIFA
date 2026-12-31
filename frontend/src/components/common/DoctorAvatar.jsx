import { Avatar } from 'antd';
import { initials } from '../../utils/format';

// Shows a profile photo when there is one, otherwise the person's initials.
export default function DoctorAvatar({ person, src, size = 48, shape = 'circle', style }) {
  const photo = src ?? person?.profilePhoto;
  return (
    <Avatar
      size={size}
      shape={shape}
      src={photo || undefined}
      style={{ background: photo ? undefined : 'linear-gradient(135deg, var(--app-primary), var(--app-secondary))', flexShrink: 0, fontWeight: 600, ...style }}
    >
      {initials(person)}
    </Avatar>
  );
}
