package in.vigyanlens.app;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Two small things the WebView cannot do reliably: the magnetometer (TYPE_MAGNETIC_FIELD, in microtesla) and the
 * torch, as a fallback when the camera track does not accept a torch constraint. Sensors are registered only between
 * startMagnet and stopMagnet (and unregistered if the app is paused), so they cost nothing when unused.
 */
@CapacitorPlugin(name = "VigyanSensors")
public class VigyanSensorsPlugin extends Plugin implements SensorEventListener {
    private SensorManager manager;
    private boolean running = false;
    // motion: the accelerometer drives the events, the gyroscope's latest reading rides along
    private boolean motionRunning = false;
    private final float[] gyro = new float[3];
    private final SensorEventListener motionListener = new SensorEventListener() {
        @Override
        public void onSensorChanged(SensorEvent e) {
            if (e.sensor.getType() == Sensor.TYPE_GYROSCOPE) {
                gyro[0] = e.values[0]; gyro[1] = e.values[1]; gyro[2] = e.values[2];
                return;
            }
            JSObject o = new JSObject();
            o.put("t", e.timestamp / 1_000_000.0); // ms on the sensor clock
            o.put("ax", e.values[0]); o.put("ay", e.values[1]); o.put("az", e.values[2]);
            // rad/s to deg/s; x = beta, y = gamma, z = alpha as in the web's DeviceMotionEvent
            o.put("gx", Math.toDegrees(gyro[0])); o.put("gy", Math.toDegrees(gyro[1])); o.put("gz", Math.toDegrees(gyro[2]));
            notifyListeners("motion", o);
        }
        @Override
        public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    };

    @PluginMethod
    public void startMagnet(PluginCall call) {
        manager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        Sensor s = manager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
        if (s == null) { call.reject("no-magnetometer"); return; }
        int hz = call.getInt("hz", 20);
        int periodUs = 1_000_000 / Math.max(1, Math.min(hz, 50));
        running = manager.registerListener(this, s, periodUs);
        if (running) call.resolve(); else call.reject("could-not-start");
    }

    /**
     * Motion at full precision. The WebView's DeviceMotionEvent rounds the accelerometer to 0.1 m/s² and the gyroscope to
     * 0.1 deg/s (measured on the test phone), which hides a breathing signal. This delivers the raw values.
     */
    @PluginMethod
    public void startMotion(PluginCall call) {
        manager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        Sensor acc = manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER), gyr = manager.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        if (acc == null) { call.reject("no-accelerometer"); return; }
        int hz = Math.max(1, Math.min(call.getInt("hz", 50), 100)), periodUs = 1_000_000 / hz;
        stopMotionInternal();
        boolean ok = manager.registerListener(motionListener, acc, periodUs);
        if (gyr != null) manager.registerListener(motionListener, gyr, periodUs);
        motionRunning = ok;
        if (ok) call.resolve(new JSObject().put("gyro", gyr != null)); else call.reject("could-not-start");
    }

    @PluginMethod
    public void stopMotion(PluginCall call) {
        stopMotionInternal();
        call.resolve();
    }

    private void stopMotionInternal() {
        if (manager != null && motionRunning) manager.unregisterListener(motionListener);
        motionRunning = false;
    }

    @PluginMethod
    public void stopMagnet(PluginCall call) {
        stop();
        call.resolve();
    }

    @PluginMethod
    public void setTorch(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        try {
            CameraManager cm = (CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
            for (String id : cm.getCameraIdList()) {
                Boolean flash = cm.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                Integer facing = cm.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING);
                if (Boolean.TRUE.equals(flash) && facing != null && facing == CameraCharacteristics.LENS_FACING_BACK) {
                    cm.setTorchMode(id, on);
                    call.resolve();
                    return;
                }
            }
            call.reject("no-torch");
        } catch (CameraAccessException | RuntimeException e) {
            call.reject("torch-failed");
        }
    }

    @Override
    public void onSensorChanged(SensorEvent e) {
        JSObject o = new JSObject();
        o.put("x", e.values[0]);
        o.put("y", e.values[1]);
        o.put("z", e.values[2]);
        notifyListeners("magnet", o);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    private void stop() {
        if (manager != null && running) manager.unregisterListener(this);
        running = false;
    }

    @Override
    protected void handleOnPause() { stop(); stopMotionInternal(); }

    @Override
    protected void handleOnDestroy() { stop(); stopMotionInternal(); }
}
