import { theme } from 'antd';
import { CheckCircleFilled } from '@ant-design/icons';

// Green variant of the AuthShell header icon, for "done" screens.
export default function SuccessIcon() {
  const { token } = theme.useToken();
  return (
    <span
      style={{
        width: '100%',
        height: '100%',
        borderRadius: 'inherit',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: token.colorSuccessBg,
        color: token.colorSuccess,
      }}
    >
      <CheckCircleFilled />
    </span>
  );
}
