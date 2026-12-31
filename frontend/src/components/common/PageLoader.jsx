import { Flex, Spin } from 'antd';

export default function PageLoader({ fullScreen = false }) {
  return (
    <Flex align="center" justify="center" style={{ minHeight: fullScreen ? '100vh' : 320, width: '100%' }}>
      <Spin size="large" />
    </Flex>
  );
}
