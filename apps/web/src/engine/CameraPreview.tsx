// The camera's own picture in the corner, with a square on the patch that is being read. It shows the stream the sensor
// service already opened (nothing extra is started) and appears only while the camera channel is on.
import { useEffect, useRef, useState } from 'react';
import { sensors } from '../sensors/service';

export function CameraPreview() {
  const v = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => sensors.watch(() => setOn(sensors.active().includes('camera') && !!sensors.cameraStream)), []);
  useEffect(() => { if (v.current) { v.current.srcObject = on ? sensors.cameraStream : null; if (on) void v.current.play().catch(() => {}); } }, [on]);
  return on ? <div className="cam-preview"><video ref={v} muted playsInline /><i /></div> : null;
}
