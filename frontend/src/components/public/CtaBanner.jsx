import { Col, Flex, Row, Typography } from 'antd';
import doctorImg from '../../assets/public/ImgDoctor.png';
import './public.css';

// Brand-gradient call-to-action band with the doctor cut-out on the side.
export default function CtaBanner({ title, text, actions }) {
  return (
    <div className="pub-cta">
      <Row gutter={[32, 0]} align="bottom">
        <Col xs={24} md={14}>
          <div className="pub-cta__text">
            <Typography.Title level={2} style={{ marginTop: 0 }}>{title}</Typography.Title>
            <p>{text}</p>
            <Flex gap={12} wrap className="pub-cta__actions" style={{ marginTop: 24 }}>{actions}</Flex>
          </div>
        </Col>
        <Col xs={24} md={10}>
          <img src={doctorImg} alt="" className="pub-cta__img" loading="lazy" />
        </Col>
      </Row>
    </div>
  );
}
