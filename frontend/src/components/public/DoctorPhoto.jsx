import { useState } from 'react';
import { MedicineBoxOutlined } from '@ant-design/icons';
import { doctorName, initials } from '../../utils/format';
import './public.css';

// Doctor photo that falls back to initials on the brand tint when there is no
// photo or the image fails to load (many seeded photo URLs no longer resolve).
export default function DoctorPhoto({ doctor, height, className = '' }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const src = doctor?.profilePhoto;
  const showImage = !!src && failedSrc !== src;

  return (
    <div className={`pub-doc-photo ${className}`} style={height ? { height } : undefined}>
      {showImage ? (
        <img src={src} alt={doctorName(doctor)} loading="lazy" onError={() => setFailedSrc(src)} />
      ) : (
        <>
          <span className="pub-doc-photo__initials" aria-hidden="true">{initials(doctor)}</span>
          <MedicineBoxOutlined className="pub-doc-photo__icon" aria-hidden="true" />
        </>
      )}
    </div>
  );
}
