// The camera's own picture in the corner, with a square on the patch that is being read. It shows the stream the sensor
// service already opened (nothing extra is started) and appears only while the camera channel is on.
import { useEffect, useRef, useState } from 'react';
import { sensors } from '../sensors/service';

export function CameraPreview({ frame }: { frame?: number }) {
  const v = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => sensors.watch(() => setOn(sensors.active().includes('camera') && !!sensors.cameraStream)), []);
  useEffect(() => { if (v.current) { v.current.srcObject = on ? sensors.cameraStream : null; if (on) void v.current.play().catch(() => {}); } }, [on]);
  if (!on) return null;
  // with a frame: a large view (as tall as the stage, same shape as the picture) with a square the student sizes to the reference square
  if (frame !== undefined) return <div className="cam-large" style={{ aspectRatio: String(sensors.cameraAspect) }}><video ref={v} muted playsInline /><i className="leaf-frame" style={{ height: `${frame}%`, aspectRatio: '1' }} /></div>;
  return <div className="cam-preview"><video ref={v} muted playsInline /><i /></div>;
}
