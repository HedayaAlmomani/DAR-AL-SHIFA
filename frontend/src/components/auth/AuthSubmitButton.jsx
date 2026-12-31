import { Button } from 'antd';
import { ArrowLeftOutlined, ArrowRightOutlined } from '@ant-design/icons';
import { useLanguage } from '../../hooks/useLanguage';

// The main action on sign-in and sign-up pages: brand gradient, full width, with an
// arrow that points the reading direction. Other Button props pass through.
export default function AuthSubmitButton({ children, loading, block = true, arrow = true, className = '', ...props }) {
  const { isRTL } = useLanguage();
  const Arrow = isRTL ? ArrowLeftOutlined : ArrowRightOutlined;
  return (
    <Button
      type="primary"
      size="large"
      block={block}
      loading={loading}
      className={`login-card__submit ${className}`.trim()}
      {...props}
    >
      {children}
      {arrow && !loading && <Arrow aria-hidden="true" />}
    </Button>
  );
}
